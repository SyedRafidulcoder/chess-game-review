import type { Settings } from './settings';

export function applyLook(s: Settings) {
  const r = document.documentElement;
  Object.assign(r.dataset, { glass: s.glass, motion: s.motion, aurora: String(s.aurora), refract: String(s.refract && 'chrome' in window) });
  r.style.setProperty('--ac', s.accent);
  r.style.setProperty('--blur', s.blur + 'px');
}

// Lens filter used by the refraction option
document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="lens"><feTurbulence type="fractalNoise" baseFrequency="0.008" numOctaves="2" seed="7"/><feGaussianBlur stdDeviation="2"/><feDisplacementMap in="SourceGraphic" scale="38" xChannelSelector="R" yChannelSelector="G"/></filter></svg>');

// Light follows the pointer across glass panels
addEventListener('pointermove', (e) => {
  const el = (e.target as Element).closest?.('aside, header') as HTMLElement | null;
  if (!el) return;
  const b = el.getBoundingClientRect();
  el.style.setProperty('--mx', e.clientX - b.left + 'px');
  el.style.setProperty('--my', e.clientY - b.top + 'px');
}, { passive: true });

// Ring pulse on every button press
addEventListener('pointerdown', (e) => {
  if (document.documentElement.dataset.motion !== 'full') return;
  (e.target as Element).closest?.('button')?.animate(
    [{ boxShadow: '0 0 0 0 var(--ac)' }, { boxShadow: '0 0 0 12px transparent' }],
    { duration: 500, easing: 'ease-out' });
});
