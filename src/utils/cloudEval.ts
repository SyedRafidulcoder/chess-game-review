import type { EngineLine, PositionEval } from '../types/chess';
import { uciLineToSan } from './chessHelpers';

// Lichess writes castling as "king takes rook"
const CASTLES: Record<string, string> = { e1h1: 'e1g1', e1a1: 'e1c1', e8h8: 'e8g8', e8a8: 'e8c8' };

/** Returns null on a miss or a too-shallow result. Throws when the service is unreachable or rate limiting. */
async function lichess(fen: string, depth: number, multiPv: number): Promise<PositionEval | null> {
  const res = await fetch(
    `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=${multiPv}`,
    { signal: AbortSignal.timeout(4000) }
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Cloud ${res.status}`);
  const data: { depth: number; knodes: number; pvs: { moves: string; cp?: number; mate?: number }[] } = await res.json();
  if (data.depth < depth || data.pvs.length < multiPv) return null;

  const nodes = data.knodes * 1000;
  const lines: EngineLine[] = data.pvs.map((p, i) => {
    const pv = p.moves.split(' ');
    // Only rewrite castling when the king is the piece moving
    const san = uciLineToSan(fen, pv, 1)[0];
    if (san?.startsWith('O-O') || san === undefined) pv[0] = CASTLES[pv[0]] ?? pv[0];
    return {
      multipv: i + 1,
      depth: data.depth,
      score: { cp: p.cp ?? null, mate: p.mate ?? null }, // already from White's side
      pv,
      pvSan: uciLineToSan(fen, pv, 10),
      nodes,
      nps: 0,
    };
  });
  const best = lines[0].pv[0];
  return { fen, depth: data.depth, score: lines[0].score, bestMove: best, bestMoveSan: uciLineToSan(fen, [best], 1)[0] ?? best, lines, nodes, nps: 0 };
}

/** Builds a one-line result. Scores from both services are from White's side. */
function single(fen: string, depth: number, evaluation: unknown, mate: unknown, pv: string[]): PositionEval {
  const score = mate != null
    ? { cp: null, mate: Number(mate) }
    : { cp: Math.round(Number(evaluation) * 100), mate: null };
  const best = pv[0];
  const line: EngineLine = { multipv: 1, depth, score, pv, pvSan: uciLineToSan(fen, pv, 10), nodes: 0, nps: 0 };
  return { fen, depth, score, bestMove: best, bestMoveSan: line.pvSan[0] ?? best, lines: [line], nodes: 0, nps: 0 };
}

async function request(url: string, init?: RequestInit) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Cloud ${res.status}`);
  return res.json();
}

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

async function chessApi(fen: string, depth: number): Promise<PositionEval | null> {
  if (depth > 18) return null;
  const d = await request('https://chess-api.com/v1', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fen, depth, maxThinkingTime: 100 }),
  });
  if (!UCI.test(d.move) || !(d.depth >= depth) || (d.mate == null && d.eval == null)) return null;
  const rest = (d.continuationArr ?? []).filter((m: string) => UCI.test(m));
  return single(fen, d.depth, d.eval, d.mate, [d.move, ...rest]);
}

async function stockfishOnline(fen: string, depth: number): Promise<PositionEval | null> {
  if (depth > 15) return null;
  const d = await request(`https://stockfish.online/api/s/v2.php?fen=${encodeURIComponent(fen)}&depth=${depth}`);
  const move: string = d.bestmove?.split(' ')[1] ?? '';
  if (!d.success || !UCI.test(move) || (d.mate == null && d.evaluation == null)) return null;
  const pv: string[] = (d.continuation ?? '').split(' ').filter((m: string) => UCI.test(m));
  return single(fen, depth, d.evaluation, d.mate, pv[0] === move ? pv : [move]);
}

export const PROVIDERS = [
  { id: 'lichess', label: 'Lichess (stored analyses, up to 5 lines)', maxLines: 5, maxDepth: 99, run: lichess },
  { id: 'chessapi', label: 'chess-api.com (1 line, depth 18 or less)', maxLines: 1, maxDepth: 18, run: chessApi },
  { id: 'sfonline', label: 'stockfish.online (1 line, depth 15 or less)', maxLines: 1, maxDepth: 15, run: stockfishOnline },
];
