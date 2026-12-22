import type { PositionEval } from '../types/chess';
import { cloudEval } from './cloudEval';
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

  private cache = new Map<string, PositionEval>();
  private size = 1;
  private hashMb = 32;
  private lines = 3;
  public cloud = false;

  public configure(size: number, hashMb: number, lines: number) {
    if (size !== this.size || hashMb !== this.hashMb) this.terminate();
    this.size = size;
    this.hashMb = hashMb;
    this.lines = Math.max(2, lines); // move classification compares the top two
  }

  constructor(onName?: (name: string) => void) {
    this.onName = onName;
  }

  public init(): Promise<void> {
    if (!this.starting) {
      const all = Array.from({ length: this.size }, () => new StockfishEngine(this.hashMb));
      this.engines = all;
      this.starting = Promise.allSettled(all.map((e) => e.init())).then((results) => {
        const alive = all.filter((_, i) => results[i].status === 'fulfilled');
        all.filter((e) => !alive.includes(e)).forEach((e) => e.terminate());
        if (this.engines !== all) return;
        this.engines = alive;
        if (!alive.length) {
          this.starting = null;
          throw (results[0] as PromiseRejectedResult).reason;
        }
        this.onName?.(`${alive[0].getEngineName()} \u00d7${alive.length}`);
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
    let todo = jobs.filter((job) => {
      const hit = this.cache.get(`${depth} ${job.fen}`);
      if (hit && hit.lines.length >= multiPv) onResult(job.index, hit);
      return !hit || hit.lines.length < multiPv;
    });
    // Ask the cloud one position at a time. Stop after 3 misses in a row (the game has left
    // well-known positions) or on any error, such as a rate limit or being offline.
    if (this.cloud) {
      const local: typeof todo = [];
      let misses = 0;
      for (const job of todo) {
        let hit: PositionEval | null = null;
        if (misses < 3) {
          try {
            hit = await cloudEval(job.fen, depth, multiPv);
            misses = hit ? 0 : misses + 1;
          } catch {
            misses = 3;
          }
        }
        if (run !== this.generation) return;
        if (hit) {
          this.cache.set(`${depth} ${job.fen}`, hit);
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
          const result = await engine.analyzePosition(job.fen, depth, (progress) => {
            if (run !== this.generation) return;
            live[slot] = progress;
            emit();
          }, { multiPv });
          if (run !== this.generation) return;
          if (this.cache.size > 4000) this.cache.clear();
          this.cache.set(`${depth} ${job.fen}`, result);
          finishedNodes += result.nodes;
          live[slot] = { depth: result.depth, nodes: 0, nps: 0 };
          onResult(job.index, result);
          emit();
        }
      })
    );
    if (run === this.generation) emit(true);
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
