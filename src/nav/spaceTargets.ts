import { useEffect, useRef } from 'react';

/**
 * Space plays or pauses an animation only while that animation is on screen
 * (the voyage). Elsewhere Space keeps its native meaning (scroll a page).
 */
type Target = { el: () => HTMLElement | null; fn: () => boolean };
const targets = new Set<Target>();

export function useSpaceTarget(ref: React.RefObject<HTMLElement | null>, fn: () => boolean) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    const t: Target = { el: () => ref.current, fn: () => f.current() };
    targets.add(t);
    return () => { targets.delete(t); };
  }, [ref]);
}

/** Called by the page's keyboard handler; true when an on-screen animation took the key. */
export function handleSpace(): boolean {
  const vh = window.innerHeight;
  for (const t of targets) {
    const el = t.el();
    if (!el) continue;
    const r = el.getBoundingClientRect();
    const visible = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    if (r.height > 0 && visible > Math.min(vh, r.height) * 0.55 && getComputedStyle(el).opacity !== '0') {
      if (t.fn()) return true;
    }
  }
  return false;
}
