import { Chess } from 'chess.js';
import type { Color, GameMeta, MoveRecord, ScoreValue } from '../types/chess';

export const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export interface MaterialState {
  whiteMaterial: number;
  blackMaterial: number;
  advantage: number; // positive = White up, negative = Black up
  capturedByWhite: string[]; // lowercase piece types captured by White (black pieces)
  capturedByBlack: string[]; // lowercase piece types captured by Black (white pieces)
}

/**
 * Exact logistic Win% formula specified by Chess.com Game Review:
 * Win% = 50 + 50 * (2 / (1 + exp(-0.00368208 * centipawns)) - 1)
 */
export function centipawnsToWinPct(cp: number): number {
  const clamped = Math.max(-2500, Math.min(2500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Converts a ScoreValue (White's perspective) into Win% from White's perspective (0..100).
 */
export function scoreToWhiteWinPct(score: ScoreValue): number {
  if (score.mate !== null) {
    if (score.mate > 0) return 100 - Math.min(0.5, score.mate * 0.02);
    if (score.mate < 0) return Math.min(0.5, Math.abs(score.mate) * 0.02);
    return 50;
  }
  return centipawnsToWinPct(score.cp ?? 0);
}

/**
 * Converts a ScoreValue (White's perspective) into Win% from `perspective`'s POV.
 */
export function scoreToWinPct(score: ScoreValue, perspective: Color): number {
  const whiteWin = scoreToWhiteWinPct(score);
  return perspective === 'w' ? whiteWin : 100 - whiteWin;
}

/**
 * Maps a ScoreValue into a numeric pawn score suitable for charting (clamped [-10, +10]).
 */
export function scoreToChartValue(score: ScoreValue): number {
  if (score.mate !== null) {
    return score.mate > 0 ? 10 : -10;
  }
  const pawns = (score.cp ?? 0) / 100;
  return Math.max(-10, Math.min(10, Number(pawns.toFixed(2))));
}

/**
 * Formats a ScoreValue (White's perspective) into human-readable Chess.com notation (e.g. +1.4, -0.8, M3, -M2).
 */
export function formatScore(score: ScoreValue | undefined | null): string {
  if (!score) return '0.0';
  if (score.mate !== null) {
    if (score.mate === 0) return '0.0';
    return score.mate > 0 ? `M${score.mate}` : `-M${Math.abs(score.mate)}`;
  }
  const cp = score.cp ?? 0;
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/**
 * Computes material counts & captured pieces directly from any FEN string.
 */
export function calculateMaterial(fen: string): MaterialState {
  const startingCounts: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const currentWhite: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const currentBlack: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };

  const placement = fen.split(' ')[0] || '';
  for (const ch of placement) {
    if (ch === '/' || (ch >= '1' && ch <= '8')) continue;
    const lower = ch.toLowerCase();
    if (lower === 'k' || !(lower in startingCounts)) continue;
    if (ch === lower) {
      currentBlack[lower]++;
    } else {
      currentWhite[lower]++;
    }
  }

  let whiteMaterial = 0;
  let blackMaterial = 0;
  const capturedByWhite: string[] = [];
  const capturedByBlack: string[] = [];
  const order = ['q', 'r', 'b', 'n', 'p'];

  for (const p of order) {
    whiteMaterial += currentWhite[p] * PIECE_VALUES[p];
    blackMaterial += currentBlack[p] * PIECE_VALUES[p];

    // Missing black pieces were captured by White
    const missingBlack = Math.max(0, startingCounts[p] - currentBlack[p]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(p);

    // Missing white pieces were captured by Black
    const missingWhite = Math.max(0, startingCounts[p] - currentWhite[p]);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(p);
  }

  return {
    whiteMaterial,
    blackMaterial,
    advantage: whiteMaterial - blackMaterial,
    capturedByWhite,
    capturedByBlack,
  };
}

/**
 * Returns material balance from a given color's perspective.
 */
export function getMaterialBalanceForColor(fen: string, color: Color): number {
  const m = calculateMaterial(fen);
  return color === 'w' ? m.advantage : -m.advantage;
}

/**
 * Converts a sequence of UCI moves into SAN moves from a given FEN.
 */
export function uciLineToSan(fen: string, uciMoves: string[], maxLen = 8): string[] {
  const result: string[] = [];
  try {
    const chess = new Chess(fen);
    for (let i = 0; i < Math.min(uciMoves.length, maxLen); i++) {
      const uci = uciMoves[i];
      if (!uci || uci.length < 4) break;
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.length > 4 ? uci[4] : undefined;
      const move = chess.move({ from, to, promotion });
      if (!move) break;
      result.push(move.san);
    }
  } catch {
    return result;
  }
  return result;
}

/**
 * Applies a UCI move to a FEN and returns the resulting FEN (or null if illegal).
 */
export function applyUciMove(fen: string, uci: string): { fen: string; san: string } | null {
  try {
    const chess = new Chess(fen);
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    const move = chess.move({ from, to, promotion });
    if (!move) return null;
    return { fen: chess.fen(), san: move.san };
  } catch {
    return null;
  }
}

export interface ParsedGame {
  meta: GameMeta;
  moves: MoveRecord[];
  fens: string[]; // fens[0] = startingFen, fens[i] = fen after ply i
}

/**
 * Parses either a PGN string OR a standalone FEN string into a structured game object.
 */
export function parseGameInput(rawInput: string, source: GameMeta['source'] = 'pgn'): ParsedGame {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Please enter a valid PGN or FEN string.');
  }

  // Detect standalone FEN string (single line with 4-6 space-separated parts and 7 slashes)
  const isLikelyFen =
    !trimmed.includes('\n') &&
    trimmed.split('/').length === 8 &&
    trimmed.split(/\s+/).length >= 4 &&
    !trimmed.includes('[Event');

  if (isLikelyFen) {
    const test = new Chess(trimmed);
    return {
      meta: {
        white: 'White',
        black: 'Black',
        result: '*',
        event: 'Custom Position Analysis',
        source: 'fen',
        startingFen: test.fen(),
        isFenOnly: true,
      },
      moves: [],
      fens: [test.fen()],
    };
  }

  // Otherwise parse as PGN
  const loader = new Chess();
  try {
    loader.loadPgn(trimmed, { strict: false });
  } catch {
    // Try stripping comments or weird clocks if strict failed
    const cleaned = trimmed
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ');
    try {
      loader.loadPgn(cleaned, { strict: false });
    } catch {
      throw new Error('Could not parse PGN. Please check the notation and try again.');
    }
  }

  const headers = loader.getHeaders();
  const startingFen =
    headers['FEN'] && headers['SetUp'] === '1'
      ? headers['FEN']
      : new Chess().fen();

  const history = loader.history({ verbose: true });
  const replay = new Chess(startingFen);
  const fens: string[] = [replay.fen()];
  const moves: MoveRecord[] = [];

  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    const fenBefore = replay.fen();
    const executed = replay.move(h.san);
    if (!executed) break;
    const fenAfter = replay.fen();

    moves.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: executed.color,
      san: executed.san,
      uci: executed.from + executed.to + (executed.promotion ?? ''),
      from: executed.from,
      to: executed.to,
      piece: executed.piece,
      captured: executed.captured,
      promotion: executed.promotion,
      flags: executed.flags,
      fenBefore,
      fenAfter,
      isCheck: replay.isCheck(),
      isCheckmate: replay.isCheckmate(),
      isStalemate: replay.isStalemate(),
      isDraw: replay.isDraw(),
      isCastle: executed.flags.includes('k') || executed.flags.includes('q'),
    });

    fens.push(fenAfter);
  }

  const whiteElo = headers['WhiteElo'] ? parseInt(headers['WhiteElo'], 10) : undefined;
  const blackElo = headers['BlackElo'] ? parseInt(headers['BlackElo'], 10) : undefined;

  return {
    meta: {
      white: headers['White'] || 'White',
      black: headers['Black'] || 'Black',
      whiteElo: Number.isFinite(whiteElo) ? whiteElo : undefined,
      blackElo: Number.isFinite(blackElo) ? blackElo : undefined,
      result: headers['Result'] || '*',
      event: headers['Event'],
      site: headers['Site'],
      date: headers['Date'],
      eco: headers['ECO'],
      opening: headers['Opening'],
      timeControl: headers['TimeControl'],
      source,
      startingFen,
    },
    moves,
    fens,
  };
}

/**
 * Finds the square of the king currently in check (if any) for red glow highlighting.
 */
export function getCheckedKingSquare(fen: string): string | null {
  try {
    const chess = new Chess(fen);
    if (!chess.isCheck()) return null;
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return piece.square;
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function formatNps(nps: number): string {
  if (!nps || nps <= 0) return '—';
  if (nps >= 1_000_000) return `${(nps / 1_000_000).toFixed(2)}M/s`;
  if (nps >= 1_000) return `${Math.round(nps / 1_000)}k/s`;
  return `${nps}/s`;
}

export function formatNodes(nodes: number): string {
  if (!nodes || nodes <= 0) return '—';
  if (nodes >= 1_000_000) return `${(nodes / 1_000_000).toFixed(2)}M`;
  if (nodes >= 1_000) return `${(nodes / 1_000).toFixed(1)}k`;
  return `${nodes}`;
}

export function formatTimeControl(tc?: string): string {
  if (!tc) return '';
  if (tc.includes('/')) return 'Daily';
  const [baseStr, incStr] = tc.split('+');
  const base = parseInt(baseStr, 10);
  if (!Number.isFinite(base)) return tc;
  const mins = Math.floor(base / 60);
  const inc = incStr ? `+${incStr}` : '';
  if (mins < 3) return `Bullet ${mins === 0 ? base + 's' : mins + 'm'}${inc}`;
  if (mins < 10) return `Blitz ${mins}${inc}`;
  return `Rapid ${mins}${inc}`;
}
