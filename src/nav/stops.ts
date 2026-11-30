/**
 * Navigation stops: where ← / → take the visitor.
 *
 * Every chapter opener is a stop; pinned story scenes add one stop per beat
 * (declared on the section as data-stops="0,0.3,…" — fractions of the pinned
 * scroll), so the arrows play a scene beat by beat, like cuts in a film.
 * Ordinary scrolling is never changed: stops only exist for the arrows.
 */
import { CHAPTERS } from '../data/storyGuide';

export interface Stop { y: number; chapter: string }

const MIN_GAP = 48;

let cache: { key: string; at: number; stops: Stop[] } | null = null;

export function collectStops(): Stop[] {
  const key = `${document.documentElement.scrollHeight}|${window.innerWidth}|${window.innerHeight}`;
  const now = performance.now();
  if (cache && cache.key === key && now - cache.at < 800) return cache.stops;
  const stops = measureStops();
  cache = { key, at: now, stops };
  return stops;
}

function measureStops(): Stop[] {
  const sy = window.scrollY;
  const vh = window.innerHeight;
  const out: Stop[] = [];
  for (const ch of CHAPTERS) {
    const el = document.getElementById(`guide-${ch.id}`) ?? document.getElementById(ch.id);
    if (!el) continue;
    const y = ch.id === 'intro' ? 0 : el.getBoundingClientRect().top + sy - 8;
    out.push({ y: Math.max(0, y), chapter: ch.id });
  }
  document.querySelectorAll<HTMLElement>('[data-stops]').forEach(el => {
    if (!el.isConnected || el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return;
    const r = el.getBoundingClientRect();
    const top = r.top + sy;
    const span = Math.max(0, r.height - vh);
    const chapter = el.dataset.chapter ?? el.id;
    for (const f of (el.dataset.stops ?? '').split(',').map(Number).filter(Number.isFinite)) {
      out.push({ y: Math.max(0, top + f * span), chapter });
    }
  });
  out.sort((a, b) => a.y - b.y);
  const dedup: Stop[] = [];
  for (const s of out) {
    if (!dedup.length || s.y - dedup[dedup.length - 1].y > MIN_GAP) dedup.push(s);
  }
  const max = Math.max(0, document.documentElement.scrollHeight - vh);
  return dedup.map(s => ({ ...s, y: Math.min(s.y, max) }));
}

/** The next stop below (dir 1) or above (dir −1) the current scroll position. */
export function neighbourStop(dir: 1 | -1, from = window.scrollY): Stop | null {
  const stops = collectStops();
  if (dir > 0) return stops.find(s => s.y > from + 6) ?? null;
  for (let i = stops.length - 1; i >= 0; i--) if (stops[i].y < from - 6) return stops[i];
  return null;
}
