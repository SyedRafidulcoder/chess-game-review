export type Color = 'w' | 'b';

export type Classification =
  | 'brilliant'
  | 'great'
  | 'tricky'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export type BoardThemeId = 'green' | 'slate' | 'walnut' | 'charcoal';

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  light: string;
  dark: string;
  lastMoveLight: string;
  lastMoveDark: string;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardTheme> = {
  green: {
    id: 'green',
    name: 'Classic Green',
    light: '#ebecd0',
    dark: '#739552',
    lastMoveLight: '#f5f682',
    lastMoveDark: '#b9ca43',
  },
  slate: {
    id: 'slate',
    name: 'Slate Ice',
    light: '#dee3e6',
    dark: '#5b768f',
    lastMoveLight: '#b8d7f0',
    lastMoveDark: '#6999c4',
  },
  walnut: {
    id: 'walnut',
    name: 'Walnut',
    light: '#f0d9b5',
    dark: '#b58863',
    lastMoveLight: '#f7ec75',
    lastMoveDark: '#dac34b',
  },
  charcoal: {
    id: 'charcoal',
    name: 'Charcoal',
    light: '#c4c7cc',
    dark: '#595e66',
    lastMoveLight: '#9fb8d4',
    lastMoveDark: '#5b7a9c',
  },
};

export interface ScoreValue {
  /** Score in centipawns from White's perspective */
  cp: number | null;
  /** Mate in N moves from White's perspective (+N = White mates, -N = Black mates) */
  mate: number | null;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  score: ScoreValue;
  pv: string[]; // UCI moves
  pvSan: string[]; // SAN moves computed from position
  nodes: number;
  nps: number;
}

export interface PositionEval {
  fen: string;
  depth: number;
  score: ScoreValue; // White's perspective
  bestMove: string | null; // UCI
  bestMoveSan: string | null;
  lines: EngineLine[]; // Top 3 lines sorted by multipv
  nodes: number;
  nps: number;
}

export interface MoveRecord {
  ply: number; // 1-indexed (0 = starting position)
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: string;
  captured?: string;
  promotion?: string;
  flags: string;
  fenBefore: string;
  fenAfter: string;
  isCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
  isDraw: boolean;
  isCastle: boolean;
}

export interface MoveAnalysis {
  ply: number;
  classification: Classification;
  winPctBefore: number; // Mover's perspective (0..100)
  winPctAfter: number; // Mover's perspective (0..100)
  winPctLoss: number; // >= 0
  accuracy: number; // 0..100
  evalBefore: ScoreValue; // White's perspective
  evalAfter: ScoreValue; // White's perspective
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  secondBestWinPctGap: number; // For Great Move detection
  isSacrifice: boolean;
  isMissedMate: boolean;
  coachHeadline: string;
  coachText: string;
  linesBefore: EngineLine[]; // Top 3 candidate moves BEFORE this move
  linesAfter: EngineLine[]; // Top 3 replies AFTER this move
  openingName?: string;
  openingEco?: string;
}

export interface ClassificationCounts {
  brilliant: number;
  tricky: number;
  great: number;
  best: number;
  excellent: number;
  good: number;
  book: number;
  inaccuracy: number;
  mistake: number;
  miss: number;
  blunder: number;
}

export interface PlayerSummary {
  accuracy: number;
  estimatedRating: number;
  counts: ClassificationCounts;
  avgWinPctLoss: number;
}

export interface ReviewSummary {
  white: PlayerSummary;
  black: PlayerSummary;
  opening?: { eco: string; name: string };
}

export interface GameMeta {
  white: string;
  black: string;
  whiteElo?: number;
  blackElo?: number;
  result: string;
  event?: string;
  site?: string;
  date?: string;
  eco?: string;
  opening?: string;
  timeControl?: string;
  source?: 'pgn' | 'fen' | 'chesscom' | 'sample';
  startingFen: string;
  isFenOnly?: boolean;
}

export interface EngineTelemetry {
  status: 'idle' | 'initializing' | 'analyzing' | 'live' | 'error';
  depth: number;
  targetDepth: number;
  nodes: number;
  nps: number;
  currentPly: number;
  totalPlies: number;
  errorMessage?: string;
  engineName?: string;
}

export interface ClassificationMeta {
  id: Classification;
  label: string;
  symbol: string;
  color: string;
  bgClass: string;
  description: string;
}

export const CLASSIFICATION_ORDER: Classification[] = [
  'brilliant',
  'great',
  'tricky',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export const CLASSIFICATION_META: Record<Classification, ClassificationMeta> = {
  brilliant: {
    id: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    color: '#1baca6',
    bgClass: 'bg-[#1baca6]',
    description: 'A good piece sacrifice that is best or nearly best.',
  },
  great: {
    id: 'great',
    label: 'Great',
    symbol: '!',
    color: '#5c8bb0',
    bgClass: 'bg-[#5c8bb0]',
    description: 'The one move that was critical to the outcome.',
  },
  tricky: {
    id: 'tricky',
    label: 'Tricky',
    symbol: '!?',
    color: '#9b59d0',
    bgClass: 'bg-[#9b59d0]',
    description: 'A good move or inaccuracy that is hard to answer.',
  },
  best: {
    id: 'best',
    label: 'Best',
    symbol: '★',
    color: '#81b64c',
    bgClass: 'bg-[#81b64c]',
    description: 'Matches the engine’s top recommendation.',
  },
  excellent: {
    id: 'excellent',
    label: 'Excellent',
    symbol: '✓',
    color: '#96bc4b',
    bgClass: 'bg-[#96bc4b]',
    description: 'Loses no more than 2% winning chances.',
  },
  good: {
    id: 'good',
    label: 'Good',
    symbol: '•',
    color: '#96af8b',
    bgClass: 'bg-[#96af8b]',
    description: 'Loses 2% to 5% winning chances.',
  },
  book: {
    id: 'book',
    label: 'Book',
    symbol: '📖',
    color: '#a88865',
    bgClass: 'bg-[#a88865]',
    description: 'Established opening theory.',
  },
  inaccuracy: {
    id: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#f7c631',
    bgClass: 'bg-[#f7c631]',
    description: 'Drops between 5% and 10% winning chances.',
  },
  mistake: {
    id: 'mistake',
    label: 'Mistake',
    symbol: '?',
    color: '#ffa459',
    bgClass: 'bg-[#ffa459]',
    description: 'Drops between 10% and 20% winning chances.',
  },
  miss: {
    id: 'miss',
    label: 'Miss',
    symbol: '✕',
    color: '#ee6b55',
    bgClass: 'bg-[#ee6b55]',
    description: 'Failed to punish the opponent’s error or finish a forced mate.',
  },
  blunder: {
    id: 'blunder',
    label: 'Blunder',
    symbol: '??',
    color: '#fa412d',
    bgClass: 'bg-[#fa412d]',
    description: 'Loses more than 20% winning chances.',
  },
};
