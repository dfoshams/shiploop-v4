import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { supportsWebGL } from '../stage/VesselStage';
import land110Url from '../data/voyage/land-110m.json?url';
import { PORTS, boundsOf, makeTrack, pointAt, type Route, type Trade } from './data';
import type { Hud, ViewMode, VoyageMap } from './map/VoyageMap';

export interface MapHandle {
  play(): void;
  pause(): void;
  toggle(): void;
  replay(): void;
  viewAll(): void;
  follow(): void;
  skip(): void;
  holdStart(): void;
  showStatic(): void;
  readonly kind: 'gl' | 'static' | 'loading';
}

interface Props {
  active: boolean;
  visible: boolean;
  low: boolean;
  reduced: boolean;
  trade: Trade;
  routes: Route[];
  selected: string;
  view: ViewMode;
  reduction: number;
  padding: { top: number; right: number; bottom: number; left: number };
  onHud: (h: Hud) => void;
  onAnnounce: (t: string) => void;
  onPortClick: (id: string) => void;
  onKind: (k: 'gl' | 'static') => void;
}

/**
 * Hosts the voyage map. MapLibre and the 3D vessel are fetched only when the
 * chapter is near; without a hardware-accelerated WebGL2 (or with ?gl=off) a
 * static SVG map of the same data stands in, with the same panels and figures.
 */
export const MapHost = forwardRef<MapHandle, Props>(function MapHost(props, ref) {
  const { active, visible, low, reduced, trade, routes, selected, view, reduction, padding, onHud, onAnnounce, onPortClick, onKind } = props;
  const box = useRef<HTMLDivElement>(null);
  const vm = useRef<VoyageMap | null>(null);
  const [kind, setKind] = useState<'gl' | 'static' | 'loading'>('loading');
  const cbs = useRef({ onHud, onAnnounce, onPortClick });
  cbs.current = { onHud, onAnnounce, onPortClick };

  useEffect(() => {
    if (!active || kind !== 'loading') return;
    if (!supportsWebGL()) { setKind('static'); onKind('static'); return; }
    let alive = true;
    import('./map/VoyageMap')
      .then(({ VoyageMap }) => {
        if (!alive || !box.current) return;
        try {
          vm.current = new VoyageMap({
            container: box.current,
            low,
            reduced,
            onHud: h => cbs.current.onHud(h),
            onAnnounce: t => cbs.current.onAnnounce(t),
            onPortClick: id => cbs.current.onPortClick(id),
          });
          setKind('gl');
          onKind('gl');
        } catch {
          setKind('static');
          onKind('static');
        }
      })
      .catch(() => { if (alive) { setKind('static'); onKind('static'); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => () => { vm.current?.destroy(); vm.current = null; }, []);

  useEffect(() => { vm.current?.setTrade(trade, routes, selected); }, [kind, trade]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { vm.current?.selectRoute(selected); }, [kind, selected]);
  useEffect(() => { vm.current?.setView(view); }, [kind, view]);
  useEffect(() => { vm.current?.setReduction(reduction); }, [kind, reduction]);
  useEffect(() => { vm.current?.setPadding(padding); }, [kind, padding.top, padding.right, padding.bottom, padding.left]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { vm.current?.setVisible(visible); }, [kind, visible]);

  useImperativeHandle(ref, () => ({
    play: () => vm.current?.play(),
    pause: () => vm.current?.pause(),
    toggle: () => vm.current?.toggle(),
    replay: () => vm.current?.replay(),
    viewAll: () => vm.current?.viewAll(true),
    follow: () => vm.current?.follow(),
    skip: () => vm.current?.skipToArrival(),
    holdStart: () => vm.current?.holdStart(),
    showStatic: () => vm.current?.showStatic(),
    get kind() { return kind; },
  }), [kind]);

  return (
    <div className="voyage-map-inner absolute inset-0">
      <div ref={box} style={{ position: 'absolute', inset: 0, display: kind === 'static' ? 'none' : undefined }} />
      {kind === 'static' && <StaticMap trade={trade} routes={routes} selected={selected} view={view} padding={padding} />}
    </div>
  );
});

/* ── Static fallback: the same data as an SVG (Web Mercator) ─────────── */

type FC = { type: 'FeatureCollection'; features: { geometry: { type: string; coordinates: number[][][] } }[] };
let landCache: Promise<FC> | null = null;
const loadLand = () => (landCache ??= fetch(land110Url).then(r => r.json() as Promise<FC>));

const StaticMap: React.FC<{ trade: Trade; routes: Route[]; selected: string; view: ViewMode; padding: Props['padding'] }> = ({ trade, routes, selected, view, padding }) => {
  const [land, setLand] = useState<FC | null>(null);
  const box = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 620 });
  useEffect(() => { let on = true; loadLand().then(d => { if (on) setLand(d); }).catch(() => {}); return () => { on = false; }; }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(200, e.contentRect.width), h: Math.max(200, e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w: W, h: H } = size;
  // Web Mercator, fitted to the trade's routes inside the area the panels leave free
  const proj = useMemo(() => {
    const [[w, s], [e, n]] = boundsOf(routes.flatMap(r => r.coordinates));
    const my = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-80, Math.min(80, lat)) * Math.PI) / 360));
    const x0 = (w * Math.PI) / 180, x1 = (e * Math.PI) / 180, y0 = my(s), y1 = my(n);
    const m = 28;
    const L = padding.left + m, R = padding.right + m + 90, T = padding.top + m, B = padding.bottom + m;
    const k = Math.min((W - L - R) / (x1 - x0 || 1), (H - T - B) / (y1 - y0 || 1));
    const ox = L + (W - L - R - k * (x1 - x0)) / 2;
    const oy = B + (H - T - B - k * (y1 - y0)) / 2;
    return (lon: number, lat: number): [number, number] => [ox + k * ((lon * Math.PI) / 180 - x0), H - (oy + k * (my(lat) - y0))];
  }, [routes, W, H, padding.left, padding.right, padding.top, padding.bottom]);
  const path = (pts: number[][]) => pts.map((p, i) => { const [x, y] = proj(p[0], p[1]); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join('');
  const sel = routes.find(r => r.id === selected) ?? routes[0];
  const color = view === 'retrofit' ? '#34d399' : '#22d3ee';
  const start = pointAt(makeTrack(sel), 0.01);
  const [vx, vy] = proj(start.lon, start.lat);
  return (
    <svg ref={box} className="vmap-static" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Static map: ${PORTS[trade.from].name} to ${PORTS[trade.to].name}, ${sel.label}, ${Math.round(sel.nm).toLocaleString('en-IN')} nautical miles (approximate).`}>
      {land?.features.map((f, i) => (
        <path key={i} className="land" d={(f.geometry.coordinates as number[][][]).map(r => path(r) + 'Z').join('')} />
      ))}
      {routes.filter(r => r.id !== sel.id).map(r => <path key={r.id} className="route" d={path(r.coordinates)} stroke="#8193ab" strokeWidth={1.6} strokeDasharray="5 5" opacity={0.8} />)}
      <path className="route" d={path(sel.coordinates)} stroke={color} strokeWidth={2.6} />
      {sel.milestones.map(m => { const [x, y] = proj(m.lon, m.lat); return <g key={m.id}><circle cx={x} cy={y} r={3.5} fill="#e6fbff" /><text x={x + 7} y={y + 4} fontSize={11.5} fill="#cbd5e1">{m.name}</text></g>; })}
      {[trade.from, trade.to].map(id => { const p = PORTS[id]; const [x, y] = proj(p.lon, p.lat); return <g key={id}><circle cx={x} cy={y} r={5} fill={id === trade.from ? '#fde68a' : '#67e8f9'} stroke="#071629" strokeWidth={2} /><text x={x + 9} y={y - 8} fontSize={13} fontWeight={600} fill="#e8eef6">{p.name}</text></g>; })}
      <g transform={`translate(${vx} ${vy}) rotate(${start.heading - 90})`}><path d="M-13 -4 L9 -4 L15 0 L9 4 L-13 4 Z" fill="#e8eef6" stroke="#071629" strokeWidth={1.2} /></g>
    </svg>
  );
};
