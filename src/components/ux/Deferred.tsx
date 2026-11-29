import React, { useEffect, useRef, useState } from 'react';

/**
 * Mounts heavy, below-the-fold content in its own idle-time task instead of
 * inside its parent's render, so no single task blocks the page for long.
 * It mounts on the first idle moment (at most `timeout` ms later) or as soon
 * as the placeholder comes within ~1.5 screens of the viewport — whichever is
 * first. The placeholder reserves `minHeight` so nothing shifts.
 */
export const Deferred: React.FC<{ children: React.ReactNode; minHeight: number; timeout?: number; id?: string }> = ({ children, minHeight, timeout = 1200, id }) => {
  const [ready, setReady] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ready) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (h: number) => void };
    const go = () => setReady(true);
    const h = w.requestIdleCallback ? w.requestIdleCallback(go, { timeout }) : window.setTimeout(go, Math.min(timeout, 300));
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) go(); }, { rootMargin: '150% 0px' });
    if (ref.current) io.observe(ref.current);
    return () => { io.disconnect(); if (w.cancelIdleCallback) w.cancelIdleCallback(h as number); else window.clearTimeout(h as number); };
  }, [ready, timeout]);
  if (ready) return <>{children}</>;
  return <div ref={ref} id={id} style={{ minHeight }} aria-busy="true" />;
};
