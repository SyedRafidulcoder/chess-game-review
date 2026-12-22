import type { BoardThemeId } from '../types/chess';

export const CORES = navigator.hardwareConcurrency || 4;
export interface Settings { themeId: BoardThemeId; muted: boolean; arrows: boolean; lines: number; engines: number; hashMb: number; sources: string[]; saver: boolean }
const DEFAULTS: Settings = { themeId: 'green', muted: false, arrows: false, lines: 3, engines: Math.max(1, Math.min(8, CORES - 1)), hashMb: 32, sources: [], saver: false };
const KEY = 'chess-review-settings';

export function loadSettings(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULTS; }
}
export function saveSettings(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
