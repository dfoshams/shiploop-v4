/**
 * Typed access to the generated voyage data (scripts/voyage-data/build_voyage_data.py)
 * and the geometry helpers that move the vessel along a route.
 */
import raw from '../data/voyage/voyageData.json';

export interface Port {
  id: string;
  name: string;
  neName: string;
  role: 'load' | 'discharge';
  country: string;
  lon: number;
  lat: number;
  neId: number;
  berthGapKm: number;
}
export interface Milestone { id: string; name: string; nm: number; lon: number; lat: number; source: string }
export interface Route {
  id: string;
  from: string;
  to: string;
  label: string;
  nm: number;
  km: number;
  kmSphere: number;
  passages: string[];
  milestones: Milestone[];
  variant: string;
  coordinates: [number, number][];
}
export interface Trade { id: string; from: string; to: string; routes: string[]; shortest: string; note: string | null }
export interface Source { id: string; name: string; licence: string; url: string; version: string; sha256?: string; notes?: string }
export interface VoyageData {
  generated: string;
  method: { routes: string; approach: string; distance: string; alternatives: string };
  sources: Source[];
  ports: Port[];
  trades: Trade[];
  routes: Route[];
}

export const VOYAGE = raw as unknown as VoyageData;
export const PORTS: Record<string, Port> = Object.fromEntries(VOYAGE.ports.map(p => [p.id, p]));
export const ROUTES: Record<string, Route> = Object.fromEntries(VOYAGE.routes.map(r => [r.id, r]));
export const LOAD_PORTS = VOYAGE.ports.filter(p => p.role === 'load');
export const DISCHARGE_PORTS = VOYAGE.ports.filter(p => p.role === 'discharge');
export const tradeOf = (from: string, to: string) => VOYAGE.trades.find(t => t.from === from && t.to === to) ?? VOYAGE.trades[0];

/** The opening trade: US East Coast → India, where Suez and the Cape are both real options. */
export const DEFAULT_TRADE = { from: 'newport-news', to: 'visakhapatnam' };

/* ── Geometry ─────────────────────────────────────────────────────────── */

const R = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;
export function havKm(a: [number, number], b: [number, number]) {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Initial bearing from a to b, degrees clockwise from north. */
export function bearing(a: [number, number], b: [number, number]) {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return (Math.atan2(y, x) * 180) / Math.PI;
}
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + rad(Math.max(-85, Math.min(85, lat))) / 2));

export interface Track {
  coords: [number, number][];
  /** cumulative great-circle km at each vertex */
  cum: number[];
  total: number;
  /** cumulative Web Mercator length at each vertex (what the map's line-progress measures) */
  mcum: number[];
  mtotal: number;
}

export function makeTrack(route: Route): Track {
  const c = route.coordinates;
  const cum = [0];
  const mcum = [0];
  for (let i = 1; i < c.length; i++) {
    cum.push(cum[i - 1] + havKm(c[i - 1], c[i]));
    const dx = rad(c[i][0] - c[i - 1][0]);
    const dy = mercY(c[i][1]) - mercY(c[i - 1][1]);
    mcum.push(mcum[i - 1] + Math.hypot(dx, dy));
  }
  return { coords: c, cum, total: cum[cum.length - 1], mcum, mtotal: mcum[mcum.length - 1] };
}

function locate(t: Track, km: number) {
  const d = Math.max(0, Math.min(t.total, km));
  let lo = 0;
  let hi = t.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t.cum[mid] <= d) lo = mid; else hi = mid;
  }
  const seg = t.cum[hi] - t.cum[lo];
  const f = seg > 0 ? (d - t.cum[lo]) / seg : 0;
  return { i: lo, f };
}

/** Position at a fraction (0–1) of the route's sailed distance, with a heading smoothed over ±40 km. */
export function pointAt(t: Track, frac: number) {
  const km = frac * t.total;
  const { i, f } = locate(t, km);
  const a = t.coords[i];
  const b = t.coords[Math.min(i + 1, t.coords.length - 1)];
  const lon = a[0] + (b[0] - a[0]) * f;
  const lat = a[1] + (b[1] - a[1]) * f;
  const back = locate(t, km - 40);
  const ahead = locate(t, km + 40);
  const pa = lerpPt(t, back);
  const pb = lerpPt(t, ahead);
  const heading = pa[0] === pb[0] && pa[1] === pb[1] ? bearing(a, b) : bearing(pa, pb);
  return { lon, lat, heading };
}
function lerpPt(t: Track, l: { i: number; f: number }): [number, number] {
  const a = t.coords[l.i];
  const b = t.coords[Math.min(l.i + 1, t.coords.length - 1)];
  return [a[0] + (b[0] - a[0]) * l.f, a[1] + (b[1] - a[1]) * l.f];
}

/** Converts a fraction of sailed distance into the map's line-progress (projected length) fraction. */
export function projectedFraction(t: Track, frac: number) {
  if (frac <= 0) return 0;
  if (frac >= 1) return 1;
  const { i, f } = locate(t, frac * t.total);
  const m = t.mcum[i] + (t.mcum[Math.min(i + 1, t.mcum.length - 1)] - t.mcum[i]) * f;
  return t.mtotal > 0 ? m / t.mtotal : frac;
}

export function boundsOf(coords: [number, number][]): [[number, number], [number, number]] {
  let w = 180, s = 90, e = -180, n = -90;
  for (const [x, y] of coords) {
    if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y;
  }
  return [[w, s], [e, n]];
}

/** Degrees and minutes, e.g. 17°41′N 83°17′E — the simulated position readout. */
export function formatLatLon(lat: number, lon: number) {
  const f = (v: number, pos: string, neg: string) => {
    const a = Math.abs(v);
    let d = Math.floor(a);
    let m = Math.round((a - d) * 60);
    if (m === 60) { d += 1; m = 0; }
    return `${d}°${String(m).padStart(2, '0')}′${v >= 0 ? pos : neg}`;
  };
  return `${f(lat, 'N', 'S')} ${f(lon, 'E', 'W')}`;
}
