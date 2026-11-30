/**
 * The voyage map: MapLibre with local Natural Earth data (no tile service, no
 * key), the curated sea routes, the ports, and the 3D vessel — plus the
 * time-based cinematic sequence:
 *
 *   region → origin → destination → route draws → vessel sets off → camera follows
 *   → milestones → arrival → whole route and comparison
 *
 * Everything shown is either geographic data (coastlines, ports), approximate
 * route geometry from the Eurostat SeaRoute network, or a simulation of the
 * vessel moving along it at the assumed speed. Nothing is live.
 */
import maplibregl, { type GeoJSONSource, type Map as MLMap, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import land110Url from '../../data/voyage/land-110m.json?url';
import land50Url from '../../data/voyage/land-50m.json?url';
import bordersUrl from '../../data/voyage/borders-50m.json?url';
import { createVesselLayer, type VesselLayer } from './vesselLayer';
import { PORTS, VOYAGE, boundsOf, makeTrack, pointAt, projectedFraction, type Route, type Track, type Trade } from '../data';

export type Phase = 'idle' | 'region' | 'origin' | 'destination' | 'draw' | 'depart' | 'sail' | 'arrive' | 'summary' | 'done';
export type CameraMode = 'auto' | 'overview' | 'free';
export type ViewMode = 'baseline' | 'retrofit';

export interface Hud {
  phase: Phase;
  playing: boolean;
  /** fraction of the selected route sailed, 0–1 */
  progress: number;
  lon: number;
  lat: number;
  heading: number;
  milestone: string | null;
  cameraMode: CameraMode;
}

export interface VoyageMapOptions {
  container: HTMLElement;
  low: boolean;
  reduced: boolean;
  onHud: (h: Hud) => void;
  onAnnounce: (text: string) => void;
  onPortClick: (portId: string) => void;
}

const COLORS = { baseline: '#22d3ee', retrofit: '#34d399', alt: '#8193ab' };
const SAIL_S = (nm: number) => Math.min(22, Math.max(9, 5 + nm / 700));
const PHASES: { id: Phase; dur: number }[] = [
  { id: 'region', dur: 2.6 },
  { id: 'origin', dur: 1.7 },
  { id: 'destination', dur: 1.7 },
  { id: 'draw', dur: 3.0 },
  { id: 'depart', dur: 1.3 },
  { id: 'sail', dur: 12 },
  { id: 'arrive', dur: 1.6 },
  { id: 'summary', dur: 1.8 },
];

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function graticule(step = 10) {
  const lines: [number, number][][] = [];
  for (let lon = -180; lon <= 180; lon += step) lines.push(Array.from({ length: 33 }, (_, i) => [lon, -80 + i * 5] as [number, number]));
  for (let lat = -80; lat <= 80; lat += step) lines.push(Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat] as [number, number]));
  return { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'MultiLineString' as const, coordinates: lines } }] };
}

/** MapLibre fetches GeoJSON inside its worker, so data URLs must be absolute. */
const abs = (u: string) => new URL(u, document.baseURI).href;

function style(): StyleSpecification {
  return {
    version: 8,
    sources: {
      land: { type: 'geojson', data: abs(land110Url), tolerance: 0.6 },
      graticule: { type: 'geojson', data: graticule() },
      routes: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, lineMetrics: true },
    },
    sky: {
      'sky-color': '#05101f',
      'horizon-color': '#0c2747',
      'fog-color': '#08172b',
      'sky-horizon-blend': 0.7,
      'horizon-fog-blend': 0.6,
      'fog-ground-blend': 0.85,
      'atmosphere-blend': 0,
    },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': '#071629' } },
      { id: 'graticule', type: 'line', source: 'graticule', paint: { 'line-color': '#8aa0bd', 'line-opacity': 0.07, 'line-width': 0.6 } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#132a45', 'fill-antialias': true } },
      { id: 'coast', type: 'line', source: 'land', paint: { 'line-color': '#3d6690', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 6, 1.4], 'line-opacity': 0.9 } },
      { id: 'route-alt', type: 'line', source: 'routes', filter: ['==', ['get', 'sel'], 0], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': COLORS.alt, 'line-width': 1.6, 'line-opacity': 0.0, 'line-dasharray': [2, 2.2] } },
      { id: 'route-glow', type: 'line', source: 'routes', filter: ['==', ['get', 'sel'], 1], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 9, 'line-blur': 7, 'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0)'] } },
      { id: 'route-sel', type: 'line', source: 'routes', filter: ['==', ['get', 'sel'], 1], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.8, 6, 3], 'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0)'] } },
    ],
  };
}

const hexToRgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

export class VoyageMap {
  readonly map: MLMap;
  private o: VoyageMapOptions;
  private vessel: VesselLayer | null = null;
  private trade: Trade | null = null;
  private routes: Route[] = [];
  private tracks = new Map<string, Track>();
  private selected = '';
  private view: ViewMode = 'baseline';
  private viewMix = 0; // 0 baseline colour → 1 retrofit colour
  private portMarkers = new Map<string, { marker: maplibregl.Marker; el: HTMLElement }>();
  private milestoneMarkers: { el: HTMLElement; marker: maplibregl.Marker; frac: number; name: string; reached: boolean }[] = [];
  private ready = false;
  private pending: (() => void)[] = [];
  // sequence
  private playing = false;
  private t = 0;
  private phase: Phase = 'idle';
  private phaseStart: number[] = [];
  private total = 0;
  private draw = 0;
  private progress = 0;
  private cameraMode: CameraMode = 'auto';
  private raf = 0;
  private last = 0;
  private lastHud = 0;
  private lastGradient = '';
  private followBearing = 0;
  private padding = { top: 60, right: 60, bottom: 60, left: 60 };
  private visibleOnScreen = true;
  private destroyed = false;
  private userMoving = false;
  private highDetail = false;
  private debug = new URLSearchParams(location.search).has('debug');

  constructor(o: VoyageMapOptions) {
    this.o = o;
    this.map = new maplibregl.Map({
      container: o.container,
      style: style(),
      center: [60, 10],
      zoom: 2,
      attributionControl: { compact: true, customAttribution: 'Coastlines & ports: Natural Earth (public domain) · Routes: Eurostat SeaRoute network (EUPL-1.2), approximate' },
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      maxPitch: 60,
      renderWorldCopies: true,
      fadeDuration: 0,
      pixelRatio: Math.min(window.devicePixelRatio || 1, o.low ? 1.5 : 2),
      canvasContextAttributes: { contextType: 'webgl2', antialias: !o.low },
      reduceMotion: o.reduced,
    });
    this.map.getCanvas().setAttribute('aria-label', 'Voyage map. The route, ports and figures are also listed beside the map.');
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __voyageMap: VoyageMap }).__voyageMap = this;
    this.map.on('error', e => { if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) console.warn('voyage map:', e.error?.message ?? e); });
    this.map.on('load', () => {
      this.ready = true;
      this.vessel = createVesselLayer(o.low ? 'low' : 'high', o.reduced);
      this.vessel.state.visible = 0;
      this.map.addLayer(this.vessel.layer);
      this.pending.splice(0).forEach(fn => fn());
      // phones: the attribution starts folded into its (i) button so it does not cover the map
      if (this.map.getContainer().clientWidth < 700) this.map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      // the detailed coastline and the borders arrive once the first map is on screen
      this.map.once('idle', () => this.upgradeDetail());
    });
    // a visitor dragging or zooming takes over the camera until they ask to follow again
    const takeOver = (e: { originalEvent?: Event }) => {
      if (!e.originalEvent) return;
      this.userMoving = true;
      if (this.cameraMode !== 'free') { this.cameraMode = 'free'; this.emitHud(true); }
    };
    this.map.on('dragstart', takeOver);
    this.map.on('zoomstart', takeOver);
    this.map.on('moveend', () => { this.userMoving = false; });
  }

  private whenReady(fn: () => void) {
    if (this.ready) fn(); else this.pending.push(fn);
  }

  private upgradeDetail() {
    if (this.destroyed || this.highDetail) return;
    this.highDetail = true;
    (this.map.getSource('land') as GeoJSONSource | undefined)?.setData(abs(land50Url));
    if (!this.o.low) {
      this.map.addSource('borders', { type: 'geojson', data: abs(bordersUrl), tolerance: 0.8 });
      this.map.addLayer({ id: 'borders', type: 'line', source: 'borders', minzoom: 2, paint: { 'line-color': '#2a4364', 'line-width': 0.6, 'line-opacity': 0.55, 'line-dasharray': [2, 2] } }, 'route-alt');
    }
  }

  /* ── Public API ─────────────────────────────────────────────────────── */

  setPadding(p: { top: number; right: number; bottom: number; left: number }) {
    this.padding = p;
    this.whenReady(() => this.map.setPadding(p));
  }

  setVisible(on: boolean) {
    this.visibleOnScreen = on;
    if (on) this.kick(); // resume the loop if the voyage was playing
  }

  /** Show a trade and its routes; `selected` is the highlighted route. Starts from a held frame (no flight). */
  setTrade(trade: Trade, routeList: Route[], selected: string) {
    this.trade = trade;
    this.routes = routeList;
    this.tracks.clear();
    routeList.forEach(r => this.tracks.set(r.id, makeTrack(r)));
    this.selected = selected;
    this.whenReady(() => {
      this.updateRouteSource();
      this.placePorts();
      this.placeMilestones();
      this.applyGradient(true);
      this.positionVessel();
    });
  }

  selectRoute(id: string) {
    if (!this.tracks.has(id) || id === this.selected) return;
    this.selected = id;
    this.whenReady(() => {
      this.updateRouteSource();
      this.placeMilestones();
      this.applyGradient(true);
      this.positionVessel();
      if (this.cameraMode === 'overview' || this.phase === 'done' || this.phase === 'summary') this.viewAll(false);
      this.emitHud(true);
    });
  }

  setView(v: ViewMode) {
    this.view = v;
    if (this.vessel) {
      this.vessel.state.rotorsTarget = v === 'retrofit' ? 1 : 0;
      this.vessel.setAccent(v === 'retrofit' ? COLORS.retrofit : COLORS.baseline);
    }
    this.kick();
  }

  /** Exhaust strength in the retrofit view, from the modelled fuel saving (0–1). */
  private reduction = 0.075;
  setReduction(r: number) { this.reduction = clamp01(r); }

  /** Frame at the start of the chapter: close on the vessel at the load port, heading to screen-right like the stage ship. */
  holdStart() {
    this.whenReady(() => {
      const tr = this.tracks.get(this.selected);
      if (!tr || !this.vessel) return;
      const p = pointAt(tr, 0.004);
      this.vessel.state.visible = 1;
      this.vessel.state.screenPx = this.o.low ? 150 : 210;
      this.map.jumpTo({ center: [p.lon, p.lat], zoom: 7.2, bearing: p.heading - 90, pitch: 0 });
      this.progress = 0;
      this.positionVessel();
      this.kick();
    });
  }

  /** Static final frame (reduced motion, or a jump into the chapter): whole route drawn, vessel at the load port. */
  showStatic() {
    this.whenReady(() => {
      this.stopLoop();
      this.playing = false;
      this.phase = 'idle';
      this.draw = 1;
      this.progress = 0;
      if (this.vessel) { this.vessel.state.visible = 1; this.vessel.state.screenPx = this.o.low ? 52 : 66; }
      this.applyGradient(true);
      this.positionVessel();
      this.setAltOpacity(0.75);
      this.viewAll(false);
      this.emitHud(true);
    });
  }

  play() {
    if (this.phase === 'done' || this.phase === 'idle') return this.replay();
    this.playing = true;
    this.kick();
    this.emitHud(true);
  }
  pause() { this.playing = false; this.emitHud(true); }
  toggle() { if (this.playing) this.pause(); else this.play(); }
  get isPlaying() { return this.playing; }
  get currentPhase() { return this.phase; }

  replay() {
    if (this.debug) console.info('voyage replay requested');
    this.whenReady(() => {
      const tr = this.tracks.get(this.selected);
      if (!tr) return;
      this.buildTimeline(tr);
      this.t = 0;
      this.phase = 'idle';
      this.draw = 0;
      this.progress = 0;
      this.milestoneMarkers.forEach(m => { m.reached = false; m.el.classList.remove('is-reached'); });
      this.lastMilestone = null;
      this.setAltOpacity(0);
      this.cameraMode = 'auto';
      this.playing = true;
      if (this.o.reduced) {
        // reduced motion: no camera flights or drawing; the vessel still moves along the route
        this.draw = 1;
        this.setAltOpacity(0.75);
        this.viewAll(false);
        this.t = this.phaseStart[PHASES.findIndex(p => p.id === 'sail')];
      }
      this.kick();
      this.emitHud(true);
    });
  }

  /** The whole route in view; the voyage keeps playing if it was. */
  viewAll(animate = true) {
    this.whenReady(() => {
      const tr = this.tracks.get(this.selected);
      if (!tr) return;
      const all = this.routes.flatMap(r => r.coordinates);
      this.cameraMode = this.playing ? 'overview' : this.cameraMode === 'free' ? 'free' : 'overview';
      this.map.fitBounds(boundsOf(all), { padding: this.fitPadding(), bearing: 0, pitch: 0, duration: animate && !this.o.reduced ? 1400 : 0, maxZoom: 6 });
      if (this.vessel) this.vessel.state.screenPx = this.o.low ? 52 : 66;
      this.emitHud(true);
    });
  }

  follow() {
    this.cameraMode = 'auto';
    if (this.phase === 'done' || this.phase === 'idle') this.viewAll(true);
    this.kick();
    this.emitHud(true);
  }

  /** Jump the vessel to the end of the voyage (keeps the sequence state consistent). */
  skipToArrival() {
    const tr = this.tracks.get(this.selected);
    if (!tr) return;
    if (!this.phaseStart.length) this.buildTimeline(tr);
    this.t = this.phaseStart[PHASES.findIndex(p => p.id === 'arrive')];
    this.draw = 1;
    this.setAltOpacity(0.75);
    this.playing = true;
    this.kick();
  }

  destroy() {
    this.destroyed = true;
    this.stopLoop();
    this.portMarkers.forEach(p => p.marker.remove());
    this.milestoneMarkers.forEach(m => m.marker.remove());
    this.map.remove();
  }

  /* ── Internals ──────────────────────────────────────────────────────── */

  /** Extra margin around a fitted route. MapLibre adds this to the map's own padding (the panels), set with setPadding. */
  private fitPadding() {
    const w = this.map.getContainer().clientWidth;
    const m = Math.round(Math.min(48, Math.max(16, w * 0.03)));
    // room for the port names, which sit to the right of their markers
    return { top: m, bottom: m, left: m, right: m + Math.min(110, w * 0.08) };
  }

  private buildTimeline(tr: Track) {
    this.phaseStart = [];
    let acc = 0;
    for (const p of PHASES) {
      this.phaseStart.push(acc);
      acc += p.id === 'sail' ? SAIL_S(tr.total / 1.852) : p.dur;
    }
    this.total = acc;
  }

  private updateRouteSource() {
    const src = this.map.getSource('routes') as GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: 'FeatureCollection',
      features: this.routes.map(r => ({ type: 'Feature', properties: { id: r.id, sel: r.id === this.selected ? 1 : 0 }, geometry: { type: 'LineString', coordinates: r.coordinates } })),
    });
  }

  private setAltOpacity(v: number) {
    if (this.map.getLayer('route-alt')) this.map.setPaintProperty('route-alt', 'line-opacity', v);
  }

  private placePorts() {
    if (!this.trade) return;
    const ids = new Set([this.trade.from, this.trade.to]);
    for (const port of VOYAGE.ports) {
      let entry = this.portMarkers.get(port.id);
      if (!entry) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'vmap-port';
        el.innerHTML = `<span class="vmap-port-dot"></span><span class="vmap-port-label"><b></b><i></i></span>`;
        (el.querySelector('b') as HTMLElement).textContent = port.name;
        (el.querySelector('i') as HTMLElement).textContent = port.country === 'United States of America' ? 'USA' : port.country;
        el.setAttribute('aria-label', `${port.name}, ${port.country} — ${port.role === 'load' ? 'select as load port' : 'select as discharge port'}`);
        el.addEventListener('click', ev => { ev.stopPropagation(); this.o.onPortClick(port.id); });
        const marker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([port.lon, port.lat]).addTo(this.map);
        entry = { marker, el };
        this.portMarkers.set(port.id, entry);
      }
      entry.el.classList.toggle('is-active', ids.has(port.id));
      entry.el.classList.toggle('is-origin', port.id === this.trade.from);
      entry.el.classList.toggle('is-dest', port.id === this.trade.to);
      entry.el.classList.remove('is-pulse');
    }
  }

  private placeMilestones() {
    this.milestoneMarkers.forEach(m => m.marker.remove());
    this.milestoneMarkers = [];
    const r = this.routes.find(x => x.id === this.selected);
    const tr = this.tracks.get(this.selected);
    if (!r || !tr) return;
    const totalNm = r.nm;
    let lastNm = -1e9;
    let lastEl: HTMLElement | null = null;
    for (const ms of r.milestones) {
      // passages a few dozen miles apart (Singapore Strait, then Malacca) would print on top of each other:
      // the later, better-known name keeps its label
      if (ms.nm - lastNm < 120) lastEl?.classList.add('is-quiet');
      lastNm = ms.nm;
      const el = document.createElement('div');
      el.className = 'vmap-milestone';
      lastEl = el;
      el.innerHTML = `<span class="vmap-ms-dot"></span><span class="vmap-ms-label"></span>`;
      (el.querySelector('.vmap-ms-label') as HTMLElement).textContent = ms.name;
      el.setAttribute('aria-hidden', 'true');
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([ms.lon, ms.lat]).addTo(this.map);
      const frac = Math.min(1, ms.nm / totalNm);
      const reached = this.phase === 'done' || frac <= this.progress;
      if (reached) el.classList.add('is-reached');
      this.milestoneMarkers.push({ el, marker, frac, name: ms.name, reached });
    }
  }

  private colorNow() {
    // blend baseline → retrofit colour
    const a = parseInt(COLORS.baseline.slice(1), 16);
    const b = parseInt(COLORS.retrofit.slice(1), 16);
    const m = this.viewMix;
    const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - m) + ((b >> s) & 255) * m);
    return `#${[16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('')}`;
  }

  /** Route line: sailed (bright), drawn ahead (accent), not yet drawn (hidden). */
  private applyGradient(force = false) {
    const tr = this.tracks.get(this.selected);
    if (!tr || !this.map.getLayer('route-sel')) return;
    const c = this.colorNow();
    const sailed = projectedFraction(tr, this.progress);
    const drawn = this.draw >= 1 ? 1 : projectedFraction(tr, this.draw);
    const key = `${c}|${sailed.toFixed(4)}|${drawn.toFixed(4)}`;
    if (!force && key === this.lastGradient) return;
    this.lastGradient = key;
    const stops: (number | string)[] = [];
    const push = (p: number, col: string) => {
      const prev = stops.length ? (stops[stops.length - 2] as number) : -1;
      const q = Math.max(p, prev + 1e-6);
      if (q > 1) return;
      stops.push(q, col);
    };
    const bright = '#e6fbff';
    const ahead = hexToRgba(c, 0.95);
    const none = hexToRgba(c, 0);
    push(0, sailed > 0 ? bright : ahead);
    if (sailed > 0 && sailed < 1) { push(sailed, bright); push(sailed + 1e-4, ahead); }
    if (drawn < 1) { push(Math.max(drawn, 2e-4), ahead); push(Math.max(drawn, 2e-4) + 1e-4, none); push(1, none); }
    else push(1, sailed >= 1 ? bright : ahead);
    const expr = ['interpolate', ['linear'], ['line-progress'], ...stops];
    this.map.setPaintProperty('route-sel', 'line-gradient', expr as unknown as maplibregl.ExpressionSpecification);
    const glowStops = stops.map((s, i) => (i % 2 === 1 ? (s === none ? hexToRgba(c, 0) : hexToRgba(c, 0.34)) : s));
    this.map.setPaintProperty('route-glow', 'line-gradient', ['interpolate', ['linear'], ['line-progress'], ...glowStops] as unknown as maplibregl.ExpressionSpecification);
  }

  private positionVessel() {
    const tr = this.tracks.get(this.selected);
    if (!tr || !this.vessel) return;
    const p = pointAt(tr, Math.max(0.0005, this.progress));
    const s = this.vessel.state;
    s.lng = p.lon; s.lat = p.lat; s.heading = p.heading;
    const target = this.view === 'retrofit' ? 1 - this.reduction : 1;
    s.smoke += (0.85 * target - s.smoke) * 0.2;
    this.map.triggerRepaint();
  }

  private kick() {
    if (this.raf || this.destroyed) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }
  private stopLoop() { cancelAnimationFrame(this.raf); this.raf = 0; }

  private loop = (now: number) => {
    this.raf = 0;
    if (this.destroyed) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    let busy = false;

    // colour and rotor transitions between the baseline and retrofit views
    const mixTarget = this.view === 'retrofit' ? 1 : 0;
    if (Math.abs(this.viewMix - mixTarget) > 0.002) {
      this.viewMix += (mixTarget - this.viewMix) * Math.min(1, dt * (this.o.reduced ? 60 : 3));
      busy = true;
    } else this.viewMix = mixTarget;
    if (this.vessel && Math.abs(this.vessel.state.rotors - this.vessel.state.rotorsTarget) > 0.003) busy = true;

    if (this.playing && this.visibleOnScreen) {
      this.t += dt;
      this.stepSequence(dt);
      busy = true;
    }
    this.applyGradient();
    this.positionVessel();
    // the vessel's wake and rotors animate while it is on screen and the voyage is live
    if (busy || (this.visibleOnScreen && this.playing)) this.map.triggerRepaint();
    this.emitHud(false);
    if ((busy || this.playing) && this.visibleOnScreen) this.kick();
  };

  private stepSequence(dt: number) {
    const tr = this.tracks.get(this.selected);
    if (!tr || !this.vessel) return;
    if (!this.phaseStart.length) this.buildTimeline(tr);
    let idx = PHASES.length - 1;
    for (let i = 0; i < PHASES.length; i++) if (this.t >= this.phaseStart[i]) idx = i;
    const end = this.t >= this.total;
    const ph: Phase = end ? 'done' : PHASES[idx].id;
    const local = end ? 1 : clamp01((this.t - this.phaseStart[idx]) / (idx + 1 < PHASES.length ? this.phaseStart[idx + 1] - this.phaseStart[idx] : this.total - this.phaseStart[idx]));
    if (ph !== this.phase) this.enterPhase(ph, tr);
    const v = this.vessel.state;
    const sailIdx = PHASES.findIndex(p => p.id === 'sail');
    switch (ph) {
      case 'region': {
        v.visible = 1;
        v.screenPx += ((this.o.low ? 52 : 66) - v.screenPx) * Math.min(1, dt * 3);
        break;
      }
      case 'draw':
        this.draw = easeInOut(local);
        this.setAltOpacity(0.75 * clamp01((local - 0.6) / 0.4));
        break;
      case 'depart':
        this.draw = 1;
        v.speed = local;
        break;
      case 'sail': {
        this.draw = 1;
        v.speed = 1;
        // ease in and out of the passage; constant speed in between
        const sailT = clamp01((this.t - this.phaseStart[sailIdx]) / (this.phaseStart[sailIdx + 1] - this.phaseStart[sailIdx]));
        const e = sailT < 0.06 ? (sailT * sailT) / 0.12 : sailT > 0.94 ? 1 - ((1 - sailT) * (1 - sailT)) / 0.12 : sailT - 0.03;
        this.progress = clamp01(e / 0.94);
        this.checkMilestones();
        if (this.cameraMode === 'auto' && !this.userMoving) this.followCamera(tr, dt);
        break;
      }
      case 'arrive':
      case 'summary':
      case 'done':
        this.progress = 1;
        this.draw = 1;
        this.setAltOpacity(0.75);
        v.speed = ph === 'arrive' ? 1 - local * 0.8 : 0.2;
        this.checkMilestones();
        break;
    }
    if (end) { this.playing = false; this.phase = 'done'; this.emitHud(true); }
  }

  private enterPhase(ph: Phase, tr: Track) {
    if (this.debug) console.info(`voyage phase ${this.phase} → ${ph} at t=${this.t.toFixed(2)} progress=${this.progress.toFixed(3)}`);
    this.phase = ph;
    const r = this.routes.find(x => x.id === this.selected);
    const from = this.trade ? PORTS[this.trade.from] : null;
    const to = this.trade ? PORTS[this.trade.to] : null;
    const reduced = this.o.reduced;
    const fly = (opts: maplibregl.EaseToOptions, ms: number) => {
      if (this.cameraMode !== 'auto') return;
      this.map.easeTo({ ...opts, duration: reduced ? 0 : ms, essential: false });
    };
    this.portMarkers.forEach(p => p.el.classList.remove('is-pulse'));
    switch (ph) {
      case 'region': {
        const all = this.routes.flatMap(x => x.coordinates);
        if (this.cameraMode === 'auto') this.map.fitBounds(boundsOf(all), { padding: this.fitPadding(), bearing: 0, pitch: 0, duration: reduced ? 0 : 2400, maxZoom: 6 });
        if (r && from && to) this.o.onAnnounce(`${from.name} to ${to.name}: ${this.routes.length > 1 ? `${this.routes.length} routes` : 'one route'}.`);
        break;
      }
      case 'origin':
        if (from) { this.portMarkers.get(from.id)?.el.classList.add('is-pulse'); this.o.onAnnounce(`Load port: ${from.name}, ${from.country}.`); }
        break;
      case 'destination':
        if (to) { this.portMarkers.get(to.id)?.el.classList.add('is-pulse'); this.o.onAnnounce(`Discharge port: ${to.name}, ${to.country}.`); }
        break;
      case 'draw':
        if (r) this.o.onAnnounce(`Route ${r.label}: ${Math.round(r.nm).toLocaleString('en-IN')} nautical miles (approximate).`);
        break;
      case 'depart': {
        const p = pointAt(tr, 0.002);
        fly({ center: [p.lon, p.lat], zoom: this.followZoom(tr), pitch: 48, bearing: 0, padding: this.padding }, 1300);
        this.followBearing = 0;
        if (from) this.o.onAnnounce(`Departing ${from.name}.`);
        break;
      }
      case 'arrive':
        if (to) {
          fly({ center: [to.lon, to.lat], zoom: this.followZoom(tr) + 0.4, pitch: 40, bearing: 0 }, 1500);
          this.portMarkers.get(to.id)?.el.classList.add('is-pulse');
          this.o.onAnnounce(`Arrived at ${to.name}.`);
        }
        break;
      case 'summary':
        if (this.cameraMode !== 'free') {
          const all = this.routes.flatMap(x => x.coordinates);
          this.map.fitBounds(boundsOf(all), { padding: this.fitPadding(), bearing: 0, pitch: 0, duration: reduced ? 0 : 1600, maxZoom: 6 });
          if (this.vessel) this.vessel.state.screenPx = this.o.low ? 52 : 66;
        }
        break;
      case 'done':
        break;
    }
    this.emitHud(true);
  }

  private followZoom(tr: Track) {
    const nm = tr.total / 1.852;
    const z = nm > 9000 ? 4.1 : nm > 5000 ? 4.4 : 4.8;
    return this.o.low ? z - 0.5 : z;
  }

  private followCamera(tr: Track, dt: number) {
    const p = pointAt(tr, this.progress);
    const c = this.map.getCenter();
    const k = Math.min(1, dt * 3.2);
    // a slight lead in the direction of travel keeps the ship from sitting dead centre
    const lead = 1.2;
    const hx = Math.sin((p.heading * Math.PI) / 180) * lead;
    const hy = Math.cos((p.heading * Math.PI) / 180) * lead * 0.6;
    const lng = c.lng + (p.lon + hx - c.lng) * k;
    const lat = c.lat + (p.lat + hy - c.lat) * k;
    this.map.jumpTo({ center: [lng, lat] });
  }

  private checkMilestones() {
    for (const m of this.milestoneMarkers) {
      if (!m.reached && this.progress >= m.frac) {
        m.reached = true;
        m.el.classList.add('is-reached');
        this.o.onAnnounce(`Passing ${m.name}.`);
        this.emitHud(true, m.name);
      }
    }
  }

  private lastMilestone: string | null = null;
  private emitHud(force: boolean, milestone?: string) {
    const now = performance.now();
    if (milestone) this.lastMilestone = milestone;
    if (!force && now - this.lastHud < 110) return;
    this.lastHud = now;
    const tr = this.tracks.get(this.selected);
    const p = tr ? pointAt(tr, Math.max(0.0005, this.progress)) : { lon: 0, lat: 0, heading: 0 };
    this.o.onHud({ phase: this.phase, playing: this.playing, progress: this.progress, lon: p.lon, lat: p.lat, heading: p.heading, milestone: this.lastMilestone, cameraMode: this.cameraMode });
  }
}
