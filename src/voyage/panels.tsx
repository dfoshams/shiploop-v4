import React, { useEffect, useId, useRef } from 'react';
import { DEFAULT_ASSUMPTIONS, SAVING_BAND, SPEED_RANGE, type VoyageAssumptions, type VoyageFigures, type YearOnTrade } from '../logic/voyageModel';
import { DISCHARGE_PORTS, LOAD_PORTS, PORTS, VOYAGE, type Route, type Trade } from './data';
import { days1, money, moneySigned, n0, signed } from './format';

/* ── Left: configuration ─────────────────────────────────────────────── */

export const ConfigPanel: React.FC<{
  from: string;
  to: string;
  onTrade: (from: string, to: string) => void;
  a: VoyageAssumptions;
  onA: (patch: Partial<VoyageAssumptions>) => void;
  calcSavingPct: number;
  savingOverridden: boolean;
  onResetSaving: () => void;
  refDailyT: number;
  priceInrPerT: number;
  linked: boolean;
  onLink: () => void;
  year: YearOnTrade;
  routeLabel: string;
  className?: string;
}> = ({ from, to, onTrade, a, onA, calcSavingPct, savingOverridden, onResetSaving, refDailyT, priceInrPerT, linked, onLink, year, routeLabel, className }) => {
  const id = useId();
  return (
    <aside className={`vp vp-left ${className ?? ''}`} aria-labelledby={`${id}-h`}>
      <div className="vp-sec">
        <h3 id={`${id}-h`} className="vp-h">Voyage set-up</h3>
        <label className="vp-label mt-3" htmlFor={`${id}-from`}>Load port</label>
        <select id={`${id}-from`} className="vp-select" value={from} onChange={e => onTrade(e.target.value, to)}>
          {LOAD_PORTS.map(p => <option key={p.id} value={p.id}>{p.name} · {short(p.country)}</option>)}
        </select>
        <label className="vp-label mt-2.5" htmlFor={`${id}-to`}>Discharge port</label>
        <select id={`${id}-to`} className="vp-select" value={to} onChange={e => onTrade(from, e.target.value)}>
          {DISCHARGE_PORTS.map(p => <option key={p.id} value={p.id}>{p.name} · {short(p.country)}</option>)}
        </select>
        <p className="vp-note mt-2">Port positions: Natural Earth (public domain). Four load ports and three Indian discharge ports; every pair is computed.</p>
      </div>

      <div className="vp-sec">
        <h3 className="vp-h">Vessel and speed</h3>
        <p className="vp-note mt-1">75,000 DWT Panamax bulk carrier (the calculator’s vessel).</p>
        <label className="vp-label mt-3" htmlFor={`${id}-speed`}>Assumed speed <output htmlFor={`${id}-speed`}>{a.speedKn.toFixed(1)} kn</output></label>
        <input id={`${id}-speed`} type="range" className="calc-range w-full mt-2" min={SPEED_RANGE.min} max={SPEED_RANGE.max} step={SPEED_RANGE.step} value={a.speedKn} onChange={e => onA({ speedKn: Number(e.target.value) })} />
        <p className="vp-note mt-1.5">
          Daily fuel {n0(refDailyT * (a.speedKn / a.refSpeedKn) ** 3 * (1 + a.weatherPct / 100))} t at this speed — your calculator’s {n0(refDailyT)} t/day at {a.refSpeedKn} kn, scaled by the cube of speed (an approximation).
        </p>
        <label className="vp-label mt-3" htmlFor={`${id}-wx`}>Weather allowance <output htmlFor={`${id}-wx`}>+{a.weatherPct}%</output></label>
        <input id={`${id}-wx`} type="range" className="calc-range w-full mt-2" min={0} max={20} step={1} value={a.weatherPct} onChange={e => onA({ weatherPct: Number(e.target.value) })} />
        <label className="vp-check mt-3">
          <input type="checkbox" checked={a.roundTrip} onChange={e => onA({ roundTrip: e.target.checked })} />
          Include the ballast return ({Math.round(DEFAULT_ASSUMPTIONS.ballastShare * 100)}% of laden fuel)
        </label>
      </div>

      <div className="vp-sec">
        <h3 className="vp-h">Retrofit on this route</h3>
        <label className="vp-label mt-3" htmlFor={`${id}-save`}>Fuel saving (scenario) <output htmlFor={`${id}-save`}>{a.savingPct.toFixed(1)}%</output></label>
        <input id={`${id}-save`} type="range" className="calc-range w-full mt-2" min={0} max={20} step={0.5} value={a.savingPct} onChange={e => onA({ savingPct: Number(e.target.value) })} />
        <p className="vp-note mt-1.5">
          {savingOverridden
            ? <>Set for this route. Calculator: {calcSavingPct.toFixed(1)}%. <button type="button" className="vp-link" onClick={onResetSaving}>Use the calculator’s value</button></>
            : <>From your calculator ({calcSavingPct.toFixed(1)}%). Wind-assisted savings depend on wind strength and direction along the route, the season and speed — adjust it for this route.</>}
        </p>
        <p className="vp-note mt-1">Fuel price ₹{n0(priceInrPerT)} / t (the calculator’s scenario price).</p>
      </div>

      <div className="vp-sec">
        <h3 className="vp-h">Into the calculator</h3>
        <p className="vp-note mt-1.5">
          A year on this trade at {a.speedKn.toFixed(1)} kn: {year.voyagesPerYear.toFixed(1)} round voyages ({days1(year.roundVoyageDays)} each, incl. {a.portDays} port days), {n0(year.seaDaysPerYear)} days at sea, {n0(year.annualFuelT)} t of fuel.
        </p>
        <button type="button" className={`vp-btn mt-2.5 w-full ${linked ? 'is-on' : ''}`} aria-pressed={linked} onClick={onLink}>
          {linked ? 'Calculator follows this route' : 'Use this route in the calculator'}
        </button>
        <p className="vp-note mt-1.5">{linked ? `Annual fuel and days at sea in the calculator now come from ${routeLabel}. Switch off to restore your values.` : 'Sends annual fuel and days at sea to the calculator; its results then follow the selected route.'}</p>
      </div>
    </aside>
  );
};

const short = (c: string) => (c === 'United States of America' ? 'USA' : c);

/* ── Right: routes and comparison ────────────────────────────────────── */

export const RoutePanel: React.FC<{
  trade: Trade;
  routes: Route[];
  figures: Record<string, VoyageFigures>;
  savings: Record<string, number>;
  selected: string;
  onSelect: (id: string) => void;
  progress: number;
  done: boolean;
  onOpenMethod: () => void;
  className?: string;
}> = ({ trade, routes, figures, savings, selected, onSelect, progress, done, onOpenMethod, className }) => {
  const id = useId();
  const from = PORTS[trade.from];
  const to = PORTS[trade.to];
  const sel = routes.find(r => r.id === selected) ?? routes[0];
  const base = figures[routes[0].id];
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    // radio group: arrow keys move the selection (the page's arrow navigation ignores this group)
    const k = e.key;
    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(k)) return;
    e.preventDefault();
    e.stopPropagation();
    const n = routes.length;
    const j = (i + (k === 'ArrowDown' || k === 'ArrowRight' ? 1 : n - 1)) % n;
    onSelect(routes[j].id);
    refs.current[j]?.focus();
  };
  return (
    <aside className={`vp vp-right ${className ?? ''}`} aria-labelledby={`${id}-h`}>
      <div className="vp-sec">
        <div className="flex items-start justify-between gap-2">
          <h3 id={`${id}-h`} className="vp-h">Routes</h3>
          <button type="button" className="vp-link" onClick={onOpenMethod}>Data &amp; method</button>
        </div>
        <p className="mt-1.5 font-display text-[15px] font-semibold text-fg">{from.name} → {to.name}</p>
        <div className="vp-tags mt-2">
          <span className="calc-tag is-input">Geography · Natural Earth</span>
          <span className="calc-tag is-verified">Route · approximate</span>
        </div>
        <div role="radiogroup" aria-label="Routes for this trade" className="vp-routes" data-arrow-local>
          {routes.map((r, i) => {
            const f = figures[r.id];
            const d = i > 0 ? { nm: f.nm - base.nm, days: f.seaDays - base.seaDays, cost: f.fuelCostInr - base.fuelCostInr } : null;
            return (
              <button
                key={r.id}
                ref={el => { refs.current[i] = el; }}
                type="button"
                role="radio"
                aria-checked={r.id === sel.id}
                tabIndex={r.id === sel.id ? 0 : -1}
                className="vp-route"
                onClick={() => onSelect(r.id)}
                onKeyDown={e => onKey(e, i)}
              >
                <span className="vp-route-name"><span>{r.label}</span>{i === 0 && routes.length > 1 && <span className="text-[11px] font-sans font-medium" style={{ color: 'var(--vp-subtle)' }}>shortest</span>}</span>
                <dl className="vp-route-grid">
                  <div><dt>Distance</dt><dd>{n0(r.nm)} nm</dd></div>
                  <div><dt>{f.seaDays > f.passageDays ? 'Sea days' : 'Passage'}</dt><dd>{days1(f.seaDays)}</dd></div>
                  <div><dt>Fuel</dt><dd>{n0(f.baselineFuelT)} t</dd></div>
                  <div><dt>Fuel cost</dt><dd>{money(f.fuelCostInr)}</dd></div>
                  <div><dt>Saving</dt><dd>{money(f.savedCostInr)}</dd></div>
                  <div><dt>At</dt><dd>{(savings[r.id] ?? 0).toFixed(1)}%</dd></div>
                </dl>
                {d && (
                  <p className="vp-delta mt-1.5">{signed(d.nm, ' nm')} · {d.days >= 0 ? '+' : '−'}{Math.abs(d.days).toFixed(1)} days · fuel bill {moneySigned(d.cost)} vs shortest</p>
                )}
                {r.passages.length > 0 && <span className="vp-passages">{r.passages.map(p => <span key={p}>{p}</span>)}</span>}
              </button>
            );
          })}
        </div>
        {trade.note && <p className="vp-note mt-2">{trade.note} Alternatives are shown only when they are real options.</p>}
        {routes.length > 1 && (
          <p className="vp-note mt-2">Not included: canal tolls, insurance (for example war-risk premiums), port and charter costs, waiting times. In practice these, security and weather decide between routes.</p>
        )}
      </div>

      <div className="vp-sec">
        <h3 className="vp-h">Along {sel.label.toLowerCase()}</h3>
        <ul className="vp-milestones">
          <li className={progress > 0 || done ? 'is-reached' : ''}><b>Depart {from.name}</b><span>0 nm</span></li>
          {sel.milestones.map(m => (
            <li key={m.id + m.nm} className={done || progress * sel.nm >= m.nm ? 'is-reached' : ''}><b>{m.name}</b><span>{n0(m.nm)} nm</span></li>
          ))}
          <li className={done || progress >= 1 ? 'is-reached' : ''}><b>Arrive {to.name}</b><span>{n0(sel.nm)} nm</span></li>
        </ul>
        <p className="vp-note mt-2">Distance: calculated along the drawn route on the WGS84 ellipsoid. Passages: from the network’s passage tags and the route geometry.</p>
      </div>
    </aside>
  );
};

/* ── Bottom: metrics with the baseline / retrofit switch ─────────────── */

export const MetricsBar: React.FC<{
  view: 'baseline' | 'retrofit';
  onView: (v: 'baseline' | 'retrofit') => void;
  f: VoyageFigures;
  route: Route;
  roundTrip: boolean;
  className?: string;
}> = ({ view, onView, f, route, roundTrip, className }) => {
  const id = useId();
  const retro = view === 'retrofit';
  const fuel = retro ? f.retrofitFuelT : f.baselineFuelT;
  const cost = retro ? f.retrofitFuelCostInr : f.fuelCostInr;
  const co2 = retro ? f.co2RetrofitT : f.co2BaselineT;
  return (
    <section className={`vp vp-bottom ${className ?? ''}`} aria-labelledby={`${id}-h`}>
      <div className="vp-metrics-head">
        <h3 id={`${id}-h`} className="vp-h">{roundTrip ? 'Round voyage' : 'This voyage'} · {route.label}</h3>
        <div className="vp-seg" role="radiogroup" aria-label="Baseline or retrofit" data-arrow-local>
          <button type="button" role="radio" aria-checked={!retro} onClick={() => onView('baseline')}>Baseline</button>
          <button type="button" role="radio" aria-checked={retro} className="is-retrofit" onClick={() => onView('retrofit')}>Modelled retrofit</button>
        </div>
        <div className="vp-tags">
          <span className="calc-tag is-calc">Calculated · distance</span>
          <span className="calc-tag is-input">Assumption · speed</span>
          <span className="calc-tag is-calc">Modelled · fuel, cost, CO₂</span>
          <span className="calc-tag is-verified">Measured · not available</span>
        </div>
      </div>
      <dl className="vp-kpis" aria-live="polite">
        <div className="vp-kpi"><dt>Distance</dt><dd>{n0(route.nm)} nm<small>{n0(route.km)} km</small></dd></div>
        <div className="vp-kpi"><dt>At sea</dt><dd>{days1(f.seaDays)}<small>at {f.speedKn.toFixed(1)} kn, assumed</small></dd></div>
        <div className="vp-kpi"><dt>Fuel</dt><dd>{n0(fuel)} t<small>{retro ? `−${n0(f.savedFuelT)} t vs baseline` : `${n0(f.dailyFuelT)} t/day laden`}</small></dd></div>
        <div className="vp-kpi"><dt>Fuel cost</dt><dd>{money(cost)}<small>{retro ? `−${money(f.savedCostInr)}` : 'fuel × price'}</small></dd></div>
        <div className={`vp-kpi ${retro ? 'is-good' : ''}`}><dt>Saved this voyage</dt><dd>{money(f.savedCostInr)}<small>range {money(f.savedCostLowInr)} – {money(f.savedCostHighInr)}</small></dd></div>
        <div className="vp-kpi"><dt>CO₂</dt><dd>{n0(co2)} t<small>{retro ? `−${n0(f.co2AvoidedT)} t avoided` : 'fuel × 3.114'}</small></dd></div>
        <div className={`vp-kpi ${retro ? 'is-good' : ''}`}><dt>Fuel saved</dt><dd>{n0(f.savedFuelT)} t<small>{n0(f.savedFuelLowT)} – {n0(f.savedFuelHighT)} t (×{SAVING_BAND.low}–×{SAVING_BAND.high})</small></dd></div>
      </dl>
    </section>
  );
};

/* ── Data & method ───────────────────────────────────────────────────── */

export const MethodDialog: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    prev.current = document.activeElement as HTMLElement;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); prev.current?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="vp-dialog" role="presentation" onClick={onClose}>
      <div ref={ref} className="vp-dialog-card" role="dialog" aria-modal="true" aria-labelledby="vp-method-h" tabIndex={-1} onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <h3 id="vp-method-h">Voyage data and method</h3>
          <button type="button" className="vp-btn" onClick={onClose}>Close <kbd className="kbd ml-1">Esc</kbd></button>
        </div>
        <h4>What each figure is</h4>
        <table>
          <tbody>
            <tr><th>Actual geographic data</th><td>Coastlines and port positions — Natural Earth (public domain). Ports are taken by name; no coordinate is typed in.</td></tr>
            <tr><th>Published route geometry</th><td>None is used: no provider publishes these voyages as open data.</td></tr>
            <tr><th>Approximate route geometry</th><td>{VOYAGE.method.routes}</td></tr>
            <tr><th>Port approach</th><td>{VOYAGE.method.approach}</td></tr>
            <tr><th>Calculated distance</th><td>{VOYAGE.method.distance}</td></tr>
            <tr><th>Assumed speed</th><td>Constant, chosen by you (default 14 kn). No weather routing, currents, canal convoys or waiting.</td></tr>
            <tr><th>Modelled fuel and savings</th><td>Daily fuel = calculator annual fuel ÷ sailing days at 14 kn, scaled by (speed ÷ 14)³ — an approximation. Saving = fuel × your scenario % for this route, with a ±50% band. CO₂ = fuel × 3.114.</td></tr>
            <tr><th>Measured</th><td>Not available — this is a prototype.</td></tr>
            <tr><th>Independently verified</th><td>Not available.</td></tr>
            <tr><th>Live position / AIS</th><td>None. The vessel’s position is a simulation along the route; no live vessel data is used or implied.</td></tr>
          </tbody>
        </table>
        <h4>Alternatives</h4>
        <p>{VOYAGE.method.alternatives} The Palk Strait between India and Sri Lanka is closed: it is too shallow for a Panamax.</p>
        <h4>Not for navigation</h4>
        <p>The routes are approximate, for illustration and economic comparison only. They are not navigational guidance and say nothing about safe passage, security, weather or regulations.</p>
        <h4>Sources and licences</h4>
        <ul className="list-disc pl-5">
          {VOYAGE.sources.map(s => (
            <li key={s.id}><a href={s.url} target="_blank" rel="noreferrer" className="vp-link">{s.name}</a> — {s.licence}; {s.version}.{s.notes ? ` ${s.notes}` : ''}</li>
          ))}
          <li>Map rendering: MapLibre GL JS (BSD-3-Clause), from local files — no tile service, no API key, no account.</li>
        </ul>
        <p className="mt-2">Rebuild and audit: <code>python3 scripts/voyage-data/build_voyage_data.py</code> (inputs pinned by commit and SHA-256). Generated checks: <code>docs/VOYAGE_DATA_CHECKS.md</code>.</p>
      </div>
    </div>
  );
};
