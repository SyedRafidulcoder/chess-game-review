import type { EngineLine, PositionEval, ScoreValue } from '../types/chess';
import { uciLineToSan } from './chessHelpers';

export interface SearchProgress {
  depth: number;
  nodes: number;
  nps: number;
}

interface PendingSearch {
  fen: string;
  targetDepth: number;
  resolve: (result: PositionEval) => void;
  reject: (err: Error) => void;
  onProgress?: (progress: SearchProgress) => void;
  lines: Map<number, EngineLine>;
  lastDepth: number;
  lastNodes: number;
  lastNps: number;
  aborted: boolean;
  early?: boolean;
  stopSent?: boolean;
}

/**
 * Parses a UCI info line emitted by Stockfish.
 * Note: Stockfish reports scores from the SIDE TO MOVE's perspective.
 * We normalize scores to WHITE's perspective immediately so every component stays consistent.
 */
function parseInfoLine(
  line: string,
  sideToMove: 'w' | 'b'
): { multipv: number; depth: number; score: ScoreValue; pv: string[]; nodes: number; nps: number } | null {
  if (!line.startsWith('info ') || !line.includes(' pv ') || !line.includes(' score ')) {
    return null;
  }
  // Ignore upperbound/lowerbound aspiration lines
  if (line.includes(' upperbound ') || line.includes(' lowerbound ')) {
    return null;
  }

  const depthMatch = line.match(/\bdepth (\d+)/);
  const multipvMatch = line.match(/\bmultipv (\d+)/);
  const nodesMatch = line.match(/\bnodes (\d+)/);
  const npsMatch = line.match(/\bnps (\d+)/);
  const cpMatch = line.match(/\bscore cp (-?\d+)/);
  const mateMatch = line.match(/\bscore mate (-?\d+)/);
  const pvMatch = line.match(/\bpv (.+)$/);

  if (!depthMatch || !pvMatch) return null;

  const sign = sideToMove === 'w' ? 1 : -1;
  let cp: number | null = null;
  let mate: number | null = null;

  if (mateMatch) {
    mate = parseInt(mateMatch[1], 10) * sign;
  } else if (cpMatch) {
    cp = parseInt(cpMatch[1], 10) * sign;
  } else {
    return null;
  }

  const pv = pvMatch[1].trim().split(/\s+/).filter(Boolean);
  if (pv.length === 0) return null;

  return {
    multipv: multipvMatch ? parseInt(multipvMatch[1], 10) : 1,
    depth: parseInt(depthMatch[1], 10),
    score: { cp, mate },
    pv,
    nodes: nodesMatch ? parseInt(nodesMatch[1], 10) : 0,
    nps: npsMatch ? parseInt(npsMatch[1], 10) : 0,
  };
}

function getSideToMove(fen: string): 'w' | 'b' {
  const parts = fen.split(' ');
  return parts[1] === 'b' ? 'b' : 'w';
}

// Turbo needs relaxed SIMD. The single-threaded build also needs JSPI (Chrome 137+);
// the multi-threaded one needs a cross-origin isolated page (never true in Android WebView).
const RELAXED =
  typeof WebAssembly === 'object' &&
  WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,1,253,15,65,2,253,15,253,128,2,11]));
const TURBO = RELAXED && 'Suspending' in WebAssembly;
export const THREADS_AVAILABLE = RELAXED && globalThis.crossOriginIsolated === true;
const SINGLE_URL = `/stockfish/stockfish-19-lite-${TURBO ? 'turbo-single' : 'single'}.js`;
const MULTI_URL = '/stockfish/stockfish-19-lite-turbo.js';

export class StockfishEngine {
  private worker: Worker | null = null;
  private ready = false;
  private initPromise: Promise<void> | null = null;
  private pending: PendingSearch | null = null;
  private engineName = 'Stockfish 19 Lite';
  private multiPv = 3;
  private onInitStatus?: (name: string) => void;

  private hashMb: number;

  private threads: number;

  constructor(hashMb = 32, onInitStatus?: (name: string) => void, threads = 1) {
    this.hashMb = hashMb;
    this.threads = THREADS_AVAILABLE ? threads : 1;
    this.onInitStatus = onInitStatus;
  }

  public getEngineName(): string {
    return this.engineName;
  }

  public async init(): Promise<void> {
    if (this.ready && this.worker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker(this.threads > 1 ? MULTI_URL : SINGLE_URL);
        this.worker = worker;

        let uciOk = false;
        const timeout = window.setTimeout(() => {
          if (!this.ready) {
            reject(new Error('Stockfish Web Worker timed out during initialization.'));
          }
        }, 20000);

        worker.addEventListener('message', (e: MessageEvent<string>) => {
          const msg = typeof e.data === 'string' ? e.data.trim() : '';
          if (!msg) return;

          if (msg.startsWith('id name ')) {
            this.engineName = msg.replace('id name ', '').trim() + (this.threads > 1 || TURBO ? ' Turbo' : '');
            this.onInitStatus?.(this.engineName);
          }

          if (msg === 'uciok' && !uciOk) {
            uciOk = true;
            if (this.threads > 1) worker.postMessage(`setoption name Threads value ${this.threads}`);
            worker.postMessage(`setoption name Hash value ${this.hashMb}`);
            worker.postMessage(`setoption name MultiPV value ${this.multiPv}`);
            worker.postMessage('isready');
            return;
          }

          if (msg === 'readyok' && !this.ready) {
            this.ready = true;
            window.clearTimeout(timeout);
            resolve();
            return;
          }

          this.handleMessage(msg);
        });

        worker.addEventListener('error', (err) => {
          window.clearTimeout(timeout);
          if (!this.ready) {
            reject(new Error(err.message || 'Failed to start Stockfish Web Worker'));
          } else if (this.pending) {
            const p = this.pending;
            this.pending = null;
            p.reject(new Error(err.message || 'Stockfish worker error'));
          }
        });

        worker.postMessage('uci');
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to create Stockfish worker'));
      }
    });

    return this.initPromise;
  }

  private handleMessage(msg: string) {
    const p = this.pending;
    if (!p) return;

    if (msg.startsWith('info ')) {
      const side = getSideToMove(p.fen);
      const parsed = parseInfoLine(msg, side);
      if (parsed) {
        p.lastDepth = Math.max(p.lastDepth, parsed.depth);
        p.lastNodes = Math.max(p.lastNodes, parsed.nodes);
        if (parsed.nps > 0) p.lastNps = parsed.nps;

        const existing = p.lines.get(parsed.multipv);
        // Only overwrite if deeper or same depth. SAN is built once, at bestmove.
        if (!existing || parsed.depth >= existing.depth) {
          p.lines.set(parsed.multipv, {
            multipv: parsed.multipv,
            depth: parsed.depth,
            score: parsed.score,
            pv: parsed.pv,
            pvSan: [],
            nodes: parsed.nodes,
            nps: parsed.nps,
          });
        }

        // decided games: a forced mate or +/-9 pawns will not change the verdict
        const decided = parsed.score.mate !== null || Math.abs(parsed.score.cp ?? 0) >= 900;
        if (p.early && !p.stopSent && parsed.multipv === 1 && parsed.depth >= 12 && decided) {
          p.stopSent = true;
          this.worker?.postMessage('stop');
        }

        if (!p.aborted) {
          p.onProgress?.({ depth: p.lastDepth, nodes: p.lastNodes, nps: p.lastNps });
        }
      }
      return;
    }

    if (msg.startsWith('bestmove ')) {
      this.pending = null;
      const parts = msg.split(/\s+/);
      const rawBest = parts[1];
      const bestMove = rawBest && rawBest !== '(none)' ? rawBest : null;

      const sortedLines = Array.from(p.lines.values())
        .sort((a, b) => a.multipv - b.multipv)
        .slice(0, this.multiPv);
      for (const line of sortedLines) line.pvSan = uciLineToSan(p.fen, line.pv, 10);

      const topLine = sortedLines[0];
      const score: ScoreValue = topLine ? topLine.score : { cp: 0, mate: null };
      const resolvedBest = bestMove ?? topLine?.pv[0] ?? null;
      const bestMoveSan = resolvedBest ? uciLineToSan(p.fen, [resolvedBest], 1)[0] ?? resolvedBest : null;

      p.resolve({
        fen: p.fen,
        depth: p.lastDepth,
        score,
        bestMove: resolvedBest,
        bestMoveSan,
        lines: sortedLines,
        nodes: p.lastNodes,
        nps: p.lastNps,
      });
    }
  }

  public async analyzePosition(
    fen: string,
    targetDepth: number,
    onProgress?: (progress: SearchProgress) => void,
    options?: { multiPv?: number; early?: boolean }
  ): Promise<PositionEval> {
    await this.init();
    if (!this.worker) throw new Error('Stockfish worker is not available.');

    // Cancel any active search first cleanly
    if (this.pending) {
      await this.stopSearch();
    }

    const desiredMultiPv = options?.multiPv ?? 3;
    if (desiredMultiPv !== this.multiPv) {
      this.multiPv = desiredMultiPv;
      this.worker.postMessage(`setoption name MultiPV value ${this.multiPv}`);
    }

    // Clamp depth defensively
    const safeDepth = Math.max(1, Math.min(24, targetDepth));

    return new Promise<PositionEval>((resolve, reject) => {
      this.pending = {
        fen,
        targetDepth: safeDepth,
        resolve,
        reject,
        onProgress,
        lines: new Map(),
        lastDepth: 0,
        lastNodes: 0,
        lastNps: 0,
        aborted: false,
        early: options?.early,
      };

      this.worker!.postMessage(`position fen ${fen}`);
      this.worker!.postMessage(`go depth ${safeDepth}`);
    });
  }

  public stopSearch(): Promise<void> {
    return new Promise<void>((resolve) => {
      if (!this.worker || !this.pending) {
        resolve();
        return;
      }
      const prev = this.pending;
      prev.aborted = true;
      const originalResolve = prev.resolve;
      const originalReject = prev.reject;
      prev.resolve = (res) => {
        originalResolve(res);
        resolve();
      };
      prev.reject = (err) => {
        originalReject(err);
        resolve();
      };
      this.worker.postMessage('stop');
      // Safety fallback in case worker doesn't emit bestmove immediately
      window.setTimeout(() => resolve(), 5000);
    });
  }

  public terminate() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.ready = false;
    this.initPromise = null;
    this.pending = null;
  }
}
