import { PROVIDERS } from '../utils/cloudEval';
import { BOARD_THEMES, type BoardThemeId } from '../types/chess';
import { CORES, type Settings } from '../utils/settings';
import { THREADS_AVAILABLE } from '../utils/stockfishWorker';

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
    <div role="dialog" aria-modal="true" aria-label="Settings" className="fixed inset-0 z-50 overflow-y-auto bg-[#302e2b] text-[#e8e6e3]">
      <div className="mx-auto max-w-lg space-y-4 p-5">
        <div className="sticky top-0 z-10 -mx-5 -mt-5 flex items-center justify-between bg-[#1f1e1b] p-5">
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
        <label className="block space-y-1 text-sm">
          <span>Glass style</span>
          <select className={field} value={s.glass} onChange={(e) => onChange({ glass: e.target.value } as Partial<Settings>)}>
            <option value="liquid">Liquid glass</option><option value="frosted">Frosted</option><option value="off">Solid</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span>Animations</span>
          <select className={field} value={s.motion} onChange={(e) => onChange({ motion: e.target.value } as Partial<Settings>)}>
            <option value="full">Full</option><option value="subtle">Subtle</option><option value="off">Off</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span>Accent colour</span>
          <select className={field} value={s.accent} onChange={(e) => onChange({ accent: e.target.value } as Partial<Settings>)}>
            <option value="#81b64c">Green</option><option value="#4cc3ff">Ice blue</option><option value="#b794ff">Violet</option><option value="#ffb340">Amber</option><option value="#ff6b8b">Rose</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span>Glass blur: {s.blur}px</span>
          <input type="range" min={4} max={36} value={s.blur} className="w-full" onChange={(e) => onChange({ blur: Number(e.target.value) })} />
        </label>
        {toggle('Moving background', s.aurora, (v) => onChange({ aurora: v }))}
        {toggle('Edge refraction (Chrome and Android)', s.refract, (v) => onChange({ refract: v }))}
        {toggle('Fast analysis (2 lines, stops early when the game is decided)', s.fast, (v) => onChange({ fast: v }))}
        {toggle('Sound', !s.muted, (v) => onChange({ muted: !v }))}
        {toggle('Engine arrows (up to 3)', s.arrows, (v) => onChange({ arrows: v }))}
        <h3 className="font-bold">Engine</h3>
        <h4 className="text-sm font-bold">Cloud Stockfish</h4>
        {PROVIDERS.map((p) => (
          <div key={p.id}>
            {toggle(p.label, s.sources.includes(p.id), (v) =>
              onChange({ sources: v ? [...s.sources, p.id] : s.sources.filter((x) => x !== p.id) })
            )}
          </div>
        ))}
        <p className="text-xs text-[#a5a29b]">Positions are sent to the services you turn on. One-line services are used only when “Engine lines shown” is 1. Your device calculates anything they can't answer at your depth.</p>
        {toggle('Battery saver (2 cores, 16 MB each)', s.saver, (v) => onChange({ saver: v }))}
        {num('Engine lines shown', 'lines', [1, 2, 3, 4, 5])}
        {num(`CPU cores to use (this device has ${CORES})`, 'engines', Array.from({ length: CORES }, (_, i) => i + 1))}
        {THREADS_AVAILABLE ? (
          toggle('Multi-threaded engine (all cores on one position)', s.multiThread, (v) => onChange({ multiThread: v }))
        ) : (
          <p className="text-xs text-[#a5a29b]">Multi-threading is not available here; each core runs its own engine. It needs the app served to a browser such as Chrome (see the README).</p>
        )}
        {num('Memory per core', 'hashMb', [16, 32, 64, 128, 256], ' MB')}
        <p className="text-xs text-[#a5a29b]">Hash memory in total: {s.engines * s.hashMb} MB, plus the engines themselves. If the app crashes or reloads, lower cores or memory. Using every core can make scrolling less smooth.</p>
      </div>
    </div>
  );
}
