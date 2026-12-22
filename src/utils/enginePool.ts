import type { PositionEval } from '../types/chess';
import { StockfishEngine } from './stockfishWorker';

export interface PoolStats {
  depth: number;
  nodes: number;
  nps: number;
}

/** One single-threaded engine per spare CPU core, leaving one core for the UI. */
function defaultPoolSize(): number {
  const cores = navigator.hardwareConcurrency || 4;
  const memoryGb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const cap = memoryGb <= 2 ? 2 : memoryGb <= 4 ? 4 : 8;
  return Math.max(1, Math.min(cap, cores - 1));
}

/** Searches many positions at once, one per worker. */
export class EnginePool {
  private engines: StockfishEngine[] = [];
  private starting: Promise<void> | null = null;
  private generation = 0;
  private onName?: (name: string) => void;

  constructor(onName?: (name: string) => void) {
    this.onName = onName;
  }

  public init(): Promise<void> {
    if (!this.starting) {
      const all = Array.from({ length: defaultPoolSize() }, () => new StockfishEngine());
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
        while (run === this.generation && next < jobs.length) {
          const job = jobs[next++];
          const result = await engine.analyzePosition(job.fen, depth, (progress) => {
            if (run !== this.generation) return;
            live[slot] = progress;
            emit();
          });
          if (run !== this.generation) return;
          finishedNodes += result.nodes;
          live[slot] = { depth: result.depth, nodes: 0, nps: 0 };
          onResult(job.index, result);
          emit(next >= jobs.length);
        }
      })
    );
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
