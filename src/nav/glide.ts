/**
 * A cinematic scroll between two stops: eased in and out, slow enough for the
 * scroll-linked scenes to play, and cancelled the moment the visitor wheels,
 * touches or presses a scrolling key — the arrows never fight the user.
 */
let raf = 0;
let cleanup: (() => void) | null = null;
let target: number | null = null;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function isGliding() { return target !== null; }
export function glideTarget() { return target; }

export function cancelGlide() {
  cancelAnimationFrame(raf);
  raf = 0;
  target = null;
  cleanup?.();
  cleanup = null;
}

export function glideTo(y: number, reduced: boolean, onDone?: () => void) {
  cancelGlide();
  const start = window.scrollY;
  const dist = y - start;
  if (Math.abs(dist) < 2) { onDone?.(); return; }
  if (reduced) {
    window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
    onDone?.();
    return;
  }
  target = y;
  const vh = window.innerHeight || 800;
  // about 0.9 s for one screen, up to 1.8 s for long scenes
  const dur = Math.min(1800, Math.max(700, 650 + (Math.abs(dist) / vh) * 300));
  const t0 = performance.now();
  const stop = () => cancelGlide();
  const onKey = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) stop();
  };
  window.addEventListener('wheel', stop, { passive: true });
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('keydown', onKey);
  cleanup = () => {
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('keydown', onKey);
  };
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / dur);
    window.scrollTo({ top: start + dist * ease(t), behavior: 'instant' as ScrollBehavior });
    if (t < 1) raf = requestAnimationFrame(step);
    else { cancelGlide(); onDone?.(); }
  };
  raf = requestAnimationFrame(step);
}
