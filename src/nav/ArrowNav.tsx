import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { CHAPTERS } from '../data/storyGuide';
import { collectStops, neighbourStop } from './stops';
import { glideTarget, glideTo } from './glide';

const LAST = CHAPTERS[CHAPTERS.length - 1].num;

/**
 * Move one stop forward or back. Chains from a glide already under way, so
 * pressing → twice moves two stops. If the next chapter has not been rendered
 * yet (chapters mount progressively), `fallback` renders and jumps to it.
 */
export function stepStop(dir: 1 | -1, reduced: boolean, activeSection: string, fallback: (id: string) => void) {
  const from = glideTarget() ?? window.scrollY;
  const s = neighbourStop(dir, from);
  if (s) { glideTo(s.y, reduced); return; }
  const i = CHAPTERS.findIndex(c => c.id === activeSection);
  const next = CHAPTERS[i + dir];
  if (next) fallback(next.id);
}

/** Horizontal swipes step through stops on touch screens — never on the map, a slider or anything that scrolls sideways. */
export function useSwipeNav(onStep: (dir: 1 | -1) => void, enabled: boolean) {
  const cb = useRef(onStep);
  cb.current = onStep;
  useEffect(() => {
    if (!enabled) return;
    let x0 = 0, y0 = 0, t0 = 0, ok = false;
    const blocked = (t: EventTarget | null) => {
      if (!(t instanceof Element)) return true;
      if (t.closest('input, select, textarea, [role="slider"], [contenteditable], .voyage-stage, .maplibregl-map, [data-no-swipe], [aria-modal="true"], .ba-stage')) return true;
      for (let el: Element | null = t; el && el !== document.body; el = el.parentElement) {
        const cs = getComputedStyle(el);
        if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2) return true;
      }
      return false;
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) { ok = false; return; }
      ok = !blocked(e.target);
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = performance.now();
    };
    const end = (e: TouchEvent) => {
      if (!ok) return;
      ok = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - x0, dy = t.clientY - y0;
      if (performance.now() - t0 < 650 && Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.7) cb.current(dx < 0 ? 1 : -1);
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchend', end, { passive: true });
    return () => { window.removeEventListener('touchstart', start); window.removeEventListener('touchend', end); };
  }, [enabled]);
}

/**
 * The arrow control, bottom-right: back / forward one stop, the chapter
 * number and name, and how far through the chapter the visitor is. It keeps
 * one size (no width animation, so it never shifts the layout); the next
 * chapter's title appears as a tooltip on hover or focus.
 */
export const ArrowNav: React.FC<{
  activeSection: string;
  onNavigate: (id: string) => void;
  hidden?: boolean;
  reduced: boolean;
}> = ({ activeSection, onNavigate, hidden, reduced }) => {
  const idx = CHAPTERS.findIndex(c => c.id === activeSection);
  const cur = CHAPTERS[Math.max(0, idx)];
  const next = CHAPTERS[idx + 1];
  const bar = useRef<HTMLSpanElement>(null);
  const [tip, setTip] = useState(false);
  const [atTop, setAtTop] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  // progress through the current chapter, written straight to the bar (no re-render per frame)
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const stops = collectStops();
      const y = window.scrollY;
      const starts = CHAPTERS.map(c => stops.find(s => s.chapter === c.id)?.y).filter((v): v is number => v !== undefined);
      const i = CHAPTERS.findIndex(c => c.id === activeSection);
      const a = stops.find(s => s.chapter === CHAPTERS[i]?.id)?.y ?? 0;
      const later = starts.filter(v => v > a + 1);
      const b = later.length ? Math.min(...later) : document.documentElement.scrollHeight - window.innerHeight;
      const f = b > a ? Math.min(1, Math.max(0, (y - a) / (b - a))) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${f})`;
      setAtTop(y < 4);
      setAtEnd(y >= document.documentElement.scrollHeight - window.innerHeight - 4);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, [activeSection]);

  const show = !hidden && !!cur;
  const go = (dir: 1 | -1) => stepStop(dir, reduced, activeSection, onNavigate);

  return (
    <AnimatePresence>
      {show && (
        <motion.nav
          aria-label="Chapter navigation"
          initial={reduced ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? undefined : { opacity: 0, y: 24 }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          className="arrow-nav fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[60] flex items-center gap-1 p-1.5 rounded-2xl bg-[#0B1224]/88 backdrop-blur-xl border border-white/10 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8)]"
        >
          <button
            type="button"
            onClick={() => go(-1)}
            disabled={atTop}
            aria-label="Back (←)"
            className="w-11 h-11 rounded-xl flex items-center justify-center text-white/75 hover:bg-white/10 disabled:opacity-30"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden />
          </button>

          <div className="arrow-nav-label" aria-live="polite">
            <span className="arrow-nav-num"><span className="font-mono text-white/90">{cur.num}</span><span className="text-white/40"> / {LAST}</span></span>
            <span className="arrow-nav-name" style={{ color: cur.accent }}>{cur.nav}</span>
            <span className="arrow-nav-track" aria-hidden><span ref={bar} className="arrow-nav-bar" style={{ background: cur.accent }} /></span>
          </div>

          {!atEnd || next ? (
            <span className="relative" onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)}>
              <button
                type="button"
                onClick={() => go(1)}
                onFocus={() => setTip(true)}
                onBlur={() => setTip(false)}
                aria-label={next ? `Forward (→) — next: ${next.title}` : 'Forward (→)'}
                className="w-11 h-11 rounded-xl flex items-center justify-center bg-[#22D3EE] text-black hover:bg-white transition-colors"
              >
                <ChevronRight className="w-5 h-5" aria-hidden />
              </button>
              {tip && next && (
                <span className="arrow-nav-tip" aria-hidden>
                  Next: {next.title}<span className="hidden md:inline text-white/45"> · <kbd className="kbd">→</kbd></span>
                </span>
              )}
            </span>
          ) : (
            <button type="button" onClick={() => onNavigate('intro')} aria-label="Back to the start" className="w-11 h-11 rounded-xl flex items-center justify-center bg-[#22D3EE] text-black hover:bg-white transition-colors">
              <ArrowUp className="w-5 h-5" aria-hidden />
            </button>
          )}
        </motion.nav>
      )}
    </AnimatePresence>
  );
};
