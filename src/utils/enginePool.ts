import type { PositionEval } from '../types/chess';
import { Chess } from 'chess.js';
import { load, save } from './library';
import { PROVIDERS } from './cloudEval';
import { StockfishEngine } from './stockfishWorker';

export interface PoolStats {
  depth: number;
  nodes: number;
  nps: number;
}

/** Searches many positions at once, one per worker. */
export class EnginePool {
  private engines: StockfishEngine[] = [];
  private starting: Promise<void> | null = null;
  private generation = 0;
  private onName?: (name: string) => void;

  private cache = new Map<string, PositionEval>(load<[string, PositionEval][]>('evals', []));
  public stats: Record<string, number> = {};

  private persist() {
    save('evals', [...this.cache].slice(-1500));
  }

  private count(source: string) {
    this.stats[source] = (this.stats[source] ?? 0) + 1;
  }

  /** Re-searches positions deeper and stores them as the answers for `depth`. */
  public async deepen(fens: string[], depth: number) {
    const deep = Math.min(24, depth + 4);
    const found = new Map<number, PositionEval>();
    await this.analyzeAll(fens.map((fen, index) => ({ index, fen })), deep, (i, r) => found.set(i, r), () => {});
    found.forEach((r, i) => this.cache.set(this.key(depth, fens[i]), r));
    this.persist();
  }
  private size = 1;
  private hashMb = 32;
  private threads = 1;
  private lines = 3;
  public sources: string[] = [];
  private shown = 3;
  private fast = true;

  // fast results are cached apart from full ones
  private key(depth: number, fen: string) {
    return `${this.fast ? 'f' : ''}${depth} ${fen}`;
  }

  public configure(size: number, hashMb: number, lines: number, fast = true, threads = 1) {
    this.fast = fast;
    if (size !== this.size || hashMb !== this.hashMb || threads !== this.threads) this.terminate();
    this.threads = threads;
    this.size = size;
    this.hashMb = hashMb;
    this.shown = fast ? Math.min(2, lines) : lines;
    this.lines = fast ? 2 : Math.max(2, lines); // move classification compares the top two
  }

  constructor(onName?: (name: string) => void) {
    this.onName = onName;
  }

  public init(): Promise<void> {
    if (!this.starting) {
      const all = Array.from({ length: this.size }, () => new StockfishEngine(this.hashMb, undefined, this.threads));
      this.engines = all;
      this.starting = Promise.allSettled(all.map((e) => e.init())).then((results): void | Promise<void> => {
        const alive = all.filter((_, i) => results[i].status === 'fulfilled');
        all.filter((e) => !alive.includes(e)).forEach((e) => e.terminate());
        if (this.engines !== all) return;
        this.engines = alive;
        if (!alive.length) {
          this.starting = null;
          // multi-threaded engine failed to start: use one single-threaded engine per core
          if (this.threads > 1) {
            this.size = this.threads;
            this.hashMb = Math.max(16, Math.floor(this.hashMb / this.threads));
            this.threads = 1;
            return this.init();
          }
          throw (results[0] as PromiseRejectedResult).reason;
        }
        const count = this.threads > 1 ? `${this.threads} threads` : `\u00d7${alive.length}`;
        this.onName?.(`${alive[0].getEngineName()} ${count}`);
      });
    }
    return this.starting;
  }

  /** Calls onResult as each position finishes (not necessarily in order). */
  public async analyzeAll(
    jobs: { index: number; fen: string }[],
    depth: number,
    onResult: (index: number, result: PositionEval) => void,
    onStats: (stats: PoolStats) => void
  ): Promise<void> {
    await this.stopSearch();
    const run = this.generation;
    await this.init();
    if (run !== this.generation) return;

    const live: PoolStats[] = this.engines.map(() => ({ depth: 0, nodes: 0, nps: 0 }));
    const startedAt = performance.now();
    let finishedNodes = 0;
    let lastEmit = 0;
    let next = 0;

    // Positions already searched at this depth are answered instantly.
    const multiPv = this.lines;
    // With one line shown, a one-line cloud answer is enough.
    const need = this.shown === 1 && this.sources.length ? 1 : multiPv;
    this.stats = {};
    let todo = jobs.filter((job) => {
      const hit = this.cache.get(this.key(depth, job.fen));
      if (hit && hit.lines.length >= need) { this.count('saved'); onResult(job.index, hit); }
      return !hit || hit.lines.length < need;
    });
    // Ask the chosen services, one position at a time. A service is dropped for this run
    // after an error or 3 misses in a row.
    const usable = PROVIDERS.filter(
      (p) => this.sources.includes(p.id) && depth <= p.maxDepth && p.maxLines >= need
    );
    if (usable.length) {
      const misses = new Map<string, number>();
      const local: typeof todo = [];
      for (const job of todo) {
        let hit: PositionEval | null = null;
        for (const p of usable) {
          if ((misses.get(p.id) ?? 0) >= 3) continue;
          try {
            hit = await p.run(job.fen, depth, need);
            misses.set(p.id, hit ? 0 : (misses.get(p.id) ?? 0) + 1);
          } catch {
            misses.set(p.id, 3);
          }
          if (run !== this.generation) return;
          if (hit) break;
        }
        if (hit) {
          this.cache.set(this.key(depth, job.fen), hit);
          this.count('cloud');
          onResult(job.index, hit);
        } else local.push(job);
      }
      todo = local;
    }

    // Neighbouring positions go to one engine, last first, so its hash gets reused.
    const chunks: (typeof jobs)[] = [];
    for (let i = 0; i < todo.length; i += 6) chunks.push(todo.slice(i, i + 6).reverse());

    const emit = (force = false) => {
      const now = performance.now();
      if (!force && now - lastEmit < 250) return;
      lastEmit = now;
      const nodes = live.reduce((sum, s) => sum + s.nodes, finishedNodes);
      onStats({
        depth: Math.max(...live.map((s) => s.depth)),
        nodes,
        nps: Math.round((nodes * 1000) / Math.max(1, now - startedAt)),
      });
    };

    await Promise.all(
      this.engines.map(async (engine, slot) => {
        let chunk: typeof jobs = [];
        while (run === this.generation && (chunk.length || next < chunks.length)) {
          if (!chunk.length) chunk = [...chunks[next++]];
          const job = chunk.shift()!;
          // a forced move needs no deep search
          const forced = this.fast && new Chess(job.fen).moves().length === 1;
          const result = await engine.analyzePosition(job.fen, forced ? Math.min(8, depth) : depth, (progress) => {
            if (run !== this.generation) return;
            live[slot] = progress;
            emit();
          }, { multiPv, early: this.fast });
          if (run !== this.generation) return;
          if (this.cache.size > 4000) this.cache.clear();
          this.cache.set(this.key(depth, job.fen), result);
          finishedNodes += result.nodes;
          live[slot] = { depth: result.depth, nodes: 0, nps: 0 };
          this.count('device');
          onResult(job.index, result);
          emit();
        }
      })
    );
    if (run === this.generation) {
      emit(true);
      this.persist();
    }
  }

  public async stopSearch(): Promise<void> {
    this.generation++;
    await Promise.all(this.engines.map((e) => e.stopSearch()));
  }

  public terminate() {
    this.generation++;
    this.engines.forEach((e) => e.terminate());
    this.engines = [];
    this.starting = null;
  }
}
