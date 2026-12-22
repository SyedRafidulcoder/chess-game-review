import { Chess } from 'chess.js';
import type { GameMeta, MoveAnalysis, MoveRecord } from '../types/chess';

export interface Saved { pgn: string; white: string; black: string; result: string; date: string; opening: string;
  plies: { color: 'w' | 'b'; cls: string; acc: number; phase: string }[]; mistakes: { fen: string; best: string }[] }

export function load<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem('cr-' + key) ?? 'null') ?? fallback; } catch { return fallback; }
}
export function save(key: string, value: unknown) {
  try { localStorage.setItem('cr-' + key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

export function saveGame(meta: GameMeta, moves: MoveRecord[], analyses: Map<number, MoveAnalysis>) {
  if (!moves.length) return;
  const chess = new Chess(meta.startingFen);
  moves.forEach((m) => chess.move(m.san));
  chess.setHeader('White', meta.white);
  chess.setHeader('Black', meta.black);
  chess.setHeader('Result', meta.result);
  const game: Saved = {
    pgn: chess.pgn(), white: meta.white, black: meta.black, result: meta.result,
    date: meta.date ?? new Date().toLocaleDateString(), opening: meta.opening ?? meta.eco ?? 'Unknown',
    plies: moves.flatMap((m) => {
      const a = analyses.get(m.ply);
      return a ? [{ color: m.color, cls: a.classification, acc: a.accuracy, phase: m.ply <= 20 ? 'opening' : m.ply <= 60 ? 'middlegame' : 'endgame' }] : [];
    }),
    mistakes: moves.flatMap((m) => {
      const a = analyses.get(m.ply);
      return a?.bestMoveUci && ['blunder', 'mistake', 'miss'].includes(a.classification) ? [{ fen: m.fenBefore, best: a.bestMoveUci }] : [];
    }),
  };
  save('games', [game, ...load<Saved[]>('games', []).filter((g) => g.pgn !== game.pgn)].slice(0, 30));
}
