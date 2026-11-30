import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useReducedMotion, useTransform } from 'motion/react';
import { Crosshair, Maximize2, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import type { SimulationParams, SimulationResult } from '../types';
import { DEMO_DATA } from '../data/demoData';
import { chapterNum } from '../data/storyGuide';
import type { StageFrame } from '../stage/director';
import { usePinProgress, useStageFrames, Kicker } from '../story/kit';
import { DEFAULT_ASSUMPTIONS, referenceDailyFuel, voyageFigures, yearOnTrade, type CalculatorBasis, type VoyageAssumptions } from '../logic/voyageModel';
import { DEFAULT_TRADE, PORTS, ROUTES, formatLatLon, tradeOf } from './data';
import { MapHost, type MapHandle } from './MapHost';
import type { Hud, ViewMode } from './map/VoyageMap';
import { ConfigPanel, MethodDialog, MetricsBar, RoutePanel } from './panels';
import { useSpaceTarget } from '../nav/spaceTargets';
import { n0 } from './format';
import './voyage.css';

/* The stage lifts off the ship to a top-down shot; at the top of the climb the map takes over. */
const FRAMES: StageFrame[] = [
  { at: 0, state: { cam: [230, 26, 240], target: [10, 14, 0], fov: 34, mood: 1.1, rotors: 1, spin: 1, retrofit: 1, ring: 0, opacity: 0.85, drift: 0.3, glow: 0, ghost: 0, orbit: 0, wind: 0 } },
  { at: 0.1, state: { cam: [120, 220, 210], target: [0, 0, 0], fov: 33, opacity: 1 } },
  { at: 0.26, state: { cam: [0, 1350, 45], target: [0, 0, 0], fov: 30, drift: 0, mood: 1 } },
  { at: 0.34, state: { opacity: 0 } },
  { at: 1, state: { opacity: 0 } },
];

export interface VoyageLink { label: string; annualFuelT: number; sailingDays: number }

export const VoyageChapter: React.FC<{
  params: SimulationParams;
  /** The visitor's own annual fuel and sailing days (before any link), for the reference consumption. */
  basisParams: SimulationParams;
  result: SimulationResult;
  linked: boolean;
  onLink: (link: VoyageLink | null) => void;
}> = ({ params, basisParams, result, linked, onLink }) => {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapHandle>(null);
  const p = usePinProgress(ref);
  useStageFrames(ref, 'voyage', FRAMES);
  const reduced = !!useReducedMotion();
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1100px)').matches);
  const low = useMemo(() => window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 700, []);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1100px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  /* ── trade, route and scenario state ─────────────────────────────── */
  const [from, setFrom] = useState(DEFAULT_TRADE.from);
  const [to, setTo] = useState(DEFAULT_TRADE.to);
  const trade = useMemo(() => tradeOf(from, to), [from, to]);
  const routes = useMemo(() => trade.routes.map(id => ROUTES[id]), [trade]);
  const [selected, setSelected] = useState(trade.shortest);
  useEffect(() => { setSelected(trade.shortest); }, [trade]);
  // the selected route must belong to the current trade (selection resets after a trade change)
  const route = routes.find(r => r.id === selected) ?? routes[0];
  const [view, setView] = useState<ViewMode>('baseline');
  const viewTouched = useRef(false);
  const [assume, setAssume] = useState<Omit<VoyageAssumptions, 'savingPct'>>(DEFAULT_ASSUMPTIONS);
  const [savingOverride, setSavingOverride] = useState<Record<string, number>>({});
  const [methodOpen, setMethodOpen] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const [announce, setAnnounce] = useState('');
  const [mapKind, setMapKind] = useState<'gl' | 'static' | null>(null);

  const basis: CalculatorBasis = useMemo(() => {
    const saved = result.annualFuelSavedTonnes;
    const price = saved > 0 ? (result.grossAnnualSavingsINR * DEMO_DATA.constants.inrCroreToUnits) / saved : params.fuelPricePerTonneINR;
    return {
      annualFuelT: basisParams.annualFuelConsumption,
      sailingDays: basisParams.operatingDays,
      priceInrPerT: price,
      calcSavingPct: params.annualFuelConsumption > 0 ? (saved / params.annualFuelConsumption) * 100 : 0,
      co2PerT: DEMO_DATA.constants.co2PerTonneFuelVLSFO,
    };
  }, [basisParams.annualFuelConsumption, basisParams.operatingDays, params.annualFuelConsumption, params.fuelPricePerTonneINR, result]);

  const savingFor = useCallback((id: string) => savingOverride[id] ?? basis.calcSavingPct, [savingOverride, basis.calcSavingPct]);
  const a: VoyageAssumptions = { ...assume, savingPct: savingFor(route.id) };
  const figures = useMemo(() => Object.fromEntries(routes.map(r => [r.id, voyageFigures(r.nm, { ...assume, savingPct: savingFor(r.id) }, basis)])), [routes, assume, savingFor, basis]);
  const savings = useMemo(() => Object.fromEntries(routes.map(r => [r.id, savingFor(r.id)])), [routes, savingFor]);
  const f = figures[route.id];
  const year = useMemo(() => yearOnTrade(route.nm, a, basis), [route.nm, a.speedKn, a.refSpeedKn, a.weatherPct, a.portDays, a.offHireDays, a.ballastShare, a.savingPct, basis]); // eslint-disable-line react-hooks/exhaustive-deps

  const onA = (patch: Partial<VoyageAssumptions>) => {
    const { savingPct, ...rest } = patch;
    if (savingPct !== undefined) setSavingOverride(o => ({ ...o, [route.id]: savingPct }));
    if (Object.keys(rest).length) setAssume(s => ({ ...s, ...rest }));
  };
  const onTrade = (nf: string, nt: string) => { setFrom(nf); setTo(nt); };
  const onPortClick = useCallback((id: string) => {
    const port = PORTS[id];
    if (!port) return;
    if (port.role === 'load') setFrom(id); else setTo(id);
  }, []);
  const chooseView = (v: ViewMode) => { viewTouched.current = true; setView(v); };

  // calculator link: annual fuel and days at sea from a year on the selected route
  const linkLabel = `${PORTS[trade.from].name} → ${PORTS[trade.to].name} ${route.label}, ${a.speedKn.toFixed(1)} kn`;
  useEffect(() => {
    if (!linked) return;
    onLink({ label: linkLabel, annualFuelT: Math.round(year.annualFuelT), sailingDays: Math.round(year.seaDaysPerYear) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked, linkLabel, Math.round(year.annualFuelT), Math.round(year.seaDaysPerYear)]);
  const toggleLink = () => {
    if (linked) onLink(null);
    else onLink({ label: linkLabel, annualFuelT: Math.round(year.annualFuelT), sailingDays: Math.round(year.seaDaysPerYear) });
  };

  /* ── loading, visibility and the cinematic sequence ──────────────── */
  const [near, setNear] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: '120% 0px 120% 0px' });
    io.observe(el);
    const io2 = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0 });
    if (stageRef.current) io2.observe(stageRef.current);
    return () => { io.disconnect(); io2.disconnect(); };
  }, []);

  const started = useRef(false);
  const [mapShown, setMapShown] = useState(!wide);
  useMotionValueEvent(p, 'change', v => {
    if (!wide) return;
    setMapShown(v > 0.2);
    if (mapKind !== 'gl') return;
    if (!started.current && v < 0.2) mapRef.current?.holdStart();
    if (!started.current && v >= 0.3) {
      started.current = true;
      if (reduced) mapRef.current?.showStatic(); else mapRef.current?.replay();
    }
  });
  // phones and tablets: start when the map is mostly on screen
  useEffect(() => {
    if (wide || mapKind !== 'gl' || started.current || !stageRef.current) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.intersectionRatio >= 0.6 && !started.current) {
        started.current = true;
        if (reduced) mapRef.current?.showStatic(); else mapRef.current?.replay();
      }
    }, { threshold: [0, 0.6] });
    io.observe(stageRef.current);
    return () => io.disconnect();
  }, [wide, mapKind, reduced]);
  // a jump straight past the rise: the map is already in view when it is ready
  useEffect(() => {
    if (mapKind !== 'gl' || !wide) return;
    const v = p.get();
    if (v < 0.3) mapRef.current?.holdStart();
    else if (!started.current) { started.current = true; if (reduced) mapRef.current?.showStatic(); else mapRef.current?.replay(); }
  }, [mapKind]); // eslint-disable-line react-hooks/exhaustive-deps
  // a new trade replays the sequence from the region shot
  const firstTrade = useRef(true);
  useEffect(() => {
    if (firstTrade.current) { firstTrade.current = false; return; }
    if (!started.current || mapKind !== 'gl') return;
    if (reduced) mapRef.current?.showStatic(); else mapRef.current?.replay();
  }, [trade]); // eslint-disable-line react-hooks/exhaustive-deps

  const onHud = useCallback((h: Hud) => {
    setHud(h);
    if (h.phase === 'summary' && !viewTouched.current) setView('retrofit');
  }, []);

  useSpaceTarget(stageRef, () => { mapRef.current?.toggle(); return mapKind === 'gl'; });

  /* ── scroll-linked reveal (desktop) ──────────────────────────────── */
  const mapOpacity = useTransform(p, [0.2, 0.33], [0, 1]);
  const backdrop = useTransform(p, [0.24, 0.34], [0, 1]);
  const titleOpacity = useTransform(p, [0, 0.03, 0.2, 0.27], [0, 1, 1, 0]);
  const uiOpacity = useTransform(p, [0.32, 0.42], [0, 1]);
  const edge = useTransform(p, [0.9, 1], [0, 1]);
  const padding = wide
    ? { top: 150, left: (window.innerWidth <= 1360 ? 268 : 296) + 30, right: (window.innerWidth <= 1360 ? 300 : 334) + 30, bottom: window.innerWidth <= 1360 ? 214 : 176 }
    : { top: 96, left: 20, right: 20, bottom: 70 };

  const playing = !!hud?.playing;
  const progress = hud?.progress ?? 0;
  const done = hud?.phase === 'done' || hud?.phase === 'summary';
  const sailedNm = progress * route.nm;
  const dayNow = f.passageDays * progress;
  // fuel burned so far on the laden passage the map is animating
  const fuelSoFar = f.dailyFuelT * dayNow * (view === 'retrofit' ? 1 - a.savingPct / 100 : 1);
  const phaseText: Record<string, string> = {
    idle: 'Ready', region: 'The region', origin: 'Load port', destination: 'Discharge port', draw: 'Drawing the route',
    depart: 'Departing', sail: hud?.milestone ? `Passed ${hud.milestone}` : 'At sea', arrive: 'Arriving', summary: 'Voyage complete', done: 'Voyage complete',
  };

  const style = (o: unknown) => (wide && !reduced ? o : undefined) as React.CSSProperties | undefined;

  return (
    <section ref={ref} id="voyage" className="voyage" data-stops="0,0.45" aria-label="The voyage: real routes, distances, fuel and savings">
      <div className="voyage-sticky">
        <motion.div className="voyage-backdrop" style={style({ opacity: backdrop })} aria-hidden />
        <motion.div className="voyage-title" style={style({ opacity: titleOpacity })}>
          <Kicker num={chapterNum('voyage')}>The voyage</Kicker>
          <p className="display-lg mt-4">From one ship to the ocean it crosses.</p>
          <p className="story-body mt-4">Real coastlines, real ports, real alternatives — and what each route costs in fuel, money and CO₂.</p>
        </motion.div>

        <motion.div ref={stageRef} className="voyage-stage" style={style({ opacity: mapOpacity })}>
          <div className="voyage-map" style={{ opacity: 1 }} aria-hidden={!mapShown && wide}>
            <MapHost
              ref={mapRef}
              active={near}
              visible={onScreen && (mapShown || !wide)}
              low={low}
              reduced={reduced}
              trade={trade}
              routes={routes}
              selected={route.id}
              view={view}
              reduction={a.savingPct / 100}
              padding={padding}
              onHud={onHud}
              onAnnounce={setAnnounce}
              onPortClick={onPortClick}
              onKind={setMapKind}
            />
          </div>
        </motion.div>

        <motion.div className="voyage-ui" style={style({ opacity: uiOpacity })} aria-hidden={false}>
          <div className="vp-top">
            <div className="vp vp-hud" role="status" aria-live="off">
              <span className="is-live">Simulated · not live AIS</span>
              <span><b>{phaseText[hud?.phase ?? 'idle']}</b></span>
              <span>Day <b>{dayNow.toFixed(1)}</b> / {f.passageDays.toFixed(1)}</span>
              <span><b>{n0(sailedNm)}</b> / {n0(route.nm)} nm</span>
              {hud && <span className="hidden sm:inline">{formatLatLon(hud.lat, hud.lon)} · {Math.round((hud.heading + 360) % 360)}°</span>}
              <span>Fuel <b>{n0(fuelSoFar)} t</b></span>
            </div>
            {mapKind === 'gl' && (
              <div className="vp vp-ctrls" role="toolbar" aria-label="Voyage controls">
                <button type="button" className="vp-ctrl" onClick={() => mapRef.current?.toggle()} aria-label={playing ? 'Pause the voyage (Space)' : 'Play the voyage (Space)'}>
                  {playing ? <Pause aria-hidden /> : <Play aria-hidden />}<span className="vp-ctrl-text">{playing ? 'Pause' : done ? 'Play again' : 'Play'}</span>
                </button>
                <button type="button" className="vp-ctrl" onClick={() => mapRef.current?.replay()} aria-label="Replay the voyage from the start"><RotateCcw aria-hidden /><span className="vp-ctrl-text">Replay</span></button>
                <button type="button" className="vp-ctrl" aria-pressed={hud?.cameraMode === 'overview'} onClick={() => mapRef.current?.viewAll()} aria-label="View the entire route"><Maximize2 aria-hidden /><span className="vp-ctrl-text">Entire route</span></button>
                <button type="button" className="vp-ctrl" aria-pressed={hud?.cameraMode === 'auto' && playing} onClick={() => mapRef.current?.follow()} aria-label="Follow the vessel"><Crosshair aria-hidden /><span className="vp-ctrl-text">Follow</span></button>
                <button type="button" className="vp-ctrl" onClick={() => mapRef.current?.skip()} aria-label="Skip to arrival"><SkipForward aria-hidden /><span className="vp-ctrl-text">Arrival</span></button>
              </div>
            )}
            <p className="vp-scale-note">Vessel drawn enlarged, not to scale · routes approximate, not for navigation</p>
          </div>

          <ConfigPanel
              from={from}
              to={to}
              onTrade={onTrade}
              a={a}
              onA={onA}
              calcSavingPct={basis.calcSavingPct}
              savingOverridden={savingOverride[route.id] !== undefined}
              onResetSaving={() => setSavingOverride(o => { const n = { ...o }; delete n[route.id]; return n; })}
              refDailyT={referenceDailyFuel(basis)}
              priceInrPerT={basis.priceInrPerT}
              linked={linked}
              onLink={toggleLink}
              year={year}
              routeLabel={linkLabel}
          />
          <RoutePanel
            trade={trade}
            routes={routes}
            figures={figures}
            savings={savings}
            selected={route.id}
            onSelect={setSelected}
            progress={progress}
            done={done}
            onOpenMethod={() => setMethodOpen(true)}
          />
          <MetricsBar view={view} onView={chooseView} f={f} route={route} roundTrip={a.roundTrip} />
        </motion.div>
        <motion.div className="voyage-edge" style={style({ opacity: edge })} aria-hidden />
        <p className="sr-only" aria-live="polite">{announce}</p>
      </div>
      <MethodDialog open={methodOpen} onClose={() => setMethodOpen(false)} />
    </section>
  );
};

export default VoyageChapter;
