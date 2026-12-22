import type { EngineLine, PositionEval } from '../types/chess';
import { uciLineToSan } from './chessHelpers';

// Lichess writes castling as "king takes rook"
const CASTLES: Record<string, string> = { e1h1: 'e1g1', e1a1: 'e1c1', e8h8: 'e8g8', e8a8: 'e8c8' };

/** Returns null on a miss or a too-shallow result. Throws when the service is unreachable or rate limiting. */
export async function cloudEval(fen: string, depth: number, multiPv: number): Promise<PositionEval | null> {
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
