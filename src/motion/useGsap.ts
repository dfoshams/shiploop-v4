import { useLayoutEffect, type DependencyList, type RefObject } from 'react';
import { gsap, prefersReducedMotion } from './gsap';

/**
 * Runs a GSAP setup inside a scoped context that is reverted on unmount or when
 * deps change (so ScrollTriggers, SplitText splits and tweens never leak).
 *
 * With `whenNear` (default) the setup waits until the element is within about
 * one screen of the viewport: creating triggers and splitting text forces a
 * layout of the whole page, which must not happen while chapters are mounting.
 * With reduced motion the setup receives `reduced = true` and should leave the
 * final state in place.
 */
export function useGsap(scope: RefObject<HTMLElement | SVGElement | null>, setup: (reduced: boolean) => void, deps: DependencyList = [], whenNear = true) {
  useLayoutEffect(() => {
    const el = scope.current;
    if (!el) return;
    let ctx: gsap.Context | null = null;
    const run = () => { if (!ctx) ctx = gsap.context(() => setup(prefersReducedMotion()), el); };
    if (!whenNear || prefersReducedMotion()) { run(); return () => ctx?.revert(); }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); run(); } }, { rootMargin: '100% 0px' });
    io.observe(el);
    return () => { io.disconnect(); ctx?.revert(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
