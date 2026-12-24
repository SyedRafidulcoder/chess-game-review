import type { BoardThemeId } from '../types/chess';
import { applyLook } from './look';

export const CORES = navigator.hardwareConcurrency || 4;
export interface Settings { themeId: BoardThemeId; muted: boolean; arrows: boolean; lines: number; engines: number; hashMb: number; sources: string[]; saver: boolean; fast: boolean; multiThread: boolean; glass: 'off' | 'frosted' | 'liquid'; motion: 'off' | 'subtle' | 'full'; accent: string; blur: number; aurora: boolean; refract: boolean }
const DEFAULTS: Settings = { themeId: 'green', muted: false, arrows: false, lines: 3, engines: Math.max(1, Math.min(8, CORES - 1)), hashMb: 32, sources: [], saver: false, fast: true, multiThread: false, glass: 'off', motion: 'full', accent: '#81b64c', blur: 18, aurora: true, refract: false };
const KEY = 'chess-review-settings';

export function loadSettings(): Settings {
  let s = DEFAULTS;
  try { s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* use defaults */ }
  applyLook(s);
  return s;
}
export function saveSettings(s: Settings) {
  applyLook(s);
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
