import { useEffect } from 'react';
import { CLASSIFICATION_META, type Classification } from '../types/chess';
import { isSoundMuted } from '../utils/audio';
import './moveFx.css';

const FX: Partial<Record<Classification, { sparks: number; notes: number[] }>> = {
  brilliant: { sparks: 14, notes: [784, 988, 1175, 1568] },
  great: { sparks: 8, notes: [659, 880] },
  tricky: { sparks: 10, notes: [740, 622, 932] },
};
let ctx: AudioContext | undefined;

function chime(notes: number[]) {
  if (isSoundMuted()) return;
  ctx ??= new AudioContext();
  void ctx.resume();
  notes.forEach((f, i) => {
    const t = ctx!.currentTime + 0.12 + i * 0.07;
    const osc = ctx!.createOscillator(), gain = ctx!.createGain();
    osc.type = 'triangle';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  });
}

export function MoveFx({ kind }: { kind: Classification }) {
  const fx = FX[kind];
  useEffect(() => {
    if (!fx) return;
    const timer = window.setTimeout(() => chime(fx.notes), 0);
    return () => window.clearTimeout(timer);
  }, [fx]);
  if (!fx) return null;
  return (
    <div className={'fx fx-' + kind} style={{ '--fx': CLASSIFICATION_META[kind].color } as React.CSSProperties} aria-hidden="true">
      <i className="flash" /><i className="ring" /><i className="ring late" />
      {Array.from({ length: fx.sparks }, (_, i) => (
        <b key={i} style={{ '--a': (360 / fx.sparks) * i + 'deg', '--d': (i % 2 ? 95 : 140) + '%' } as React.CSSProperties} />
      ))}
      <span>{CLASSIFICATION_META[kind].label}!</span>
    </div>
  );
}
