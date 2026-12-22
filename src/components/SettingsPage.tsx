import { BOARD_THEMES, type BoardThemeId } from '../types/chess';
import { CORES, type Settings } from '../utils/settings';

interface Props { settings: Settings; onChange: (patch: Partial<Settings>) => void; onClose: () => void }
const field = 'w-full rounded-lg bg-[#22201d] p-2.5 text-sm ring-1 ring-white/10';

export function SettingsPage({ settings: s, onChange, onClose }: Props) {
  const num = (label: string, key: 'lines' | 'engines' | 'hashMb', values: number[], unit = '') => (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      <select className={field} value={s[key]} onChange={(e) => onChange({ [key]: Number(e.target.value) })}>
        {values.map((v) => <option key={v} value={v}>{v}{unit}</option>)}
      </select>
    </label>
  );
  const toggle = (label: string, checked: boolean, set: (v: boolean) => void) => (
    <label className="flex items-center justify-between py-2 text-sm">
      {label}
      <input type="checkbox" className="h-5 w-5 accent-[#81b64c]" checked={checked} onChange={(e) => set(e.target.checked)} />
    </label>
  );
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#302e2b] text-[#e8e6e3]">
      <div className="mx-auto max-w-lg space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Settings</h2>
          <button onClick={onClose} className="rounded-lg bg-[#81b64c] px-4 py-2 text-sm font-bold text-[#141d0b]">Done</button>
        </div>
        <h3 className="font-bold">Appearance and sound</h3>
        <label className="block space-y-1 text-sm">
          <span>Board theme</span>
          <select className={field} value={s.themeId} onChange={(e) => onChange({ themeId: e.target.value as BoardThemeId })}>
            {Object.values(BOARD_THEMES).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        {toggle('Sound', !s.muted, (v) => onChange({ muted: !v }))}
        {toggle('Engine arrows (up to 3)', s.arrows, (v) => onChange({ arrows: v }))}
        <h3 className="font-bold">Engine</h3>
        {toggle('Cloud Stockfish (Lichess)', s.cloud, (v) => onChange({ cloud: v }))}
        <p className="text-xs text-[#a5a29b]">Sends positions to lichess.org. It is used when Lichess has a stored analysis at your depth or deeper; your device calculates the rest.</p>
        {num('Engine lines shown', 'lines', [1, 2, 3, 4, 5])}
        {num(`CPU cores to use (this device has ${CORES})`, 'engines', Array.from({ length: CORES }, (_, i) => i + 1))}
        {num('Memory per core', 'hashMb', [16, 32, 64, 128, 256], ' MB')}
        <p className="text-xs text-[#a5a29b]">Hash memory in total: {s.engines * s.hashMb} MB, plus the engines themselves. If the app crashes or reloads, lower cores or memory. Using every core can make scrolling less smooth.</p>
      </div>
    </div>
  );
}
