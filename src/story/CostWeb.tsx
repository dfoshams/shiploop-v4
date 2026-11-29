import React, { useEffect, useRef } from 'react';
import type { MotionValue } from 'motion/react';
import type { SimulationParams } from '../types';
import { DEMO_DATA } from '../data/demoData';
import { anchors, type AnchorName } from '../stage/director';

/**
 * Problem chapter: the vessel's operating figures leave the ship one by one
 * along drawn connectors and assemble into its annual fuel bill. Lines start
 * at the anchors' live projected positions, so they stay attached to the
 * moving ship. Every figure comes from the calculator's inputs.
 */
const ROWS: { key: string; anchor: AnchorName; at: number }[] = [
  { key: 'day', anchor: 'funnel', at: 0.27 },
  { key: 'year', anchor: 'midship', at: 0.33 },
  { key: 'price', anchor: 'bow', at: 0.39 },
  { key: 'bill', anchor: 'hatch', at: 0.45 },
];
const SPAN = 0.055;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const inr = (n: number, d = 0) => n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });

export const CostWeb: React.FC<{ p: MotionValue<number>; params: SimulationParams }> = ({ p, params }) => {
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const nums = useRef<(HTMLSpanElement | null)[]>([]);
  const perDay = params.annualFuelConsumption / Math.max(1, params.operatingDays);
  const bill = (params.annualFuelConsumption * params.fuelPricePerTonneINR) / DEMO_DATA.constants.inrCroreToUnits;
  const values = [perDay, params.annualFuelConsumption, params.fuelPricePerTonneINR, bill];
  const fmt = [(v: number) => `≈ ${inr(v, 1)} t`, (v: number) => `${inr(v)} t`, (v: number) => `₹${inr(v)}`, (v: number) => `₹${inr(v, 1)} Cr`];
  const valRef = useRef(values);
  valRef.current = values;

  useEffect(() => {
    ROWS.forEach(r => anchors.watched.add(r.anchor));
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = p.get();
      const show = clamp01((v - 0.22) / 0.04) * (1 - clamp01((v - 0.6) / 0.04));
      if (wrap.current) wrap.current.style.opacity = String(show);
      if (show <= 0.001) return;
      const paths = svg.current?.querySelectorAll('path');
      const box = wrap.current?.getBoundingClientRect();
      ROWS.forEach((r, i) => {
        const t = clamp01((v - r.at) / SPAN);
        const row = rows.current[i];
        const path = paths?.[i] as SVGPathElement | undefined;
        if (row) { row.style.opacity = String(0.15 + 0.85 * t); row.style.transform = `translateX(${(1 - t) * 26}px)`; }
        const num = nums.current[i];
        if (num) num.textContent = fmt[i](valRef.current[i] * (t < 1 ? 1 - Math.pow(1 - t, 3) : 1));
        const a = anchors.pos.get(r.anchor);
        if (!path || !row || !box) return;
        if (!a?.ok) { path.style.opacity = '0'; return; }
        const rb = row.getBoundingClientRect();
        const x1 = a.x - box.left, y1 = a.y - box.top;
        const x2 = rb.left - box.left - 10, y2 = rb.top + rb.height / 2 - box.top;
        const mx = (x1 + x2) / 2;
        path.setAttribute('d', `M${x1.toFixed(1)} ${y1.toFixed(1)} C ${mx.toFixed(1)} ${y1.toFixed(1)}, ${mx.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`);
        path.style.opacity = '1';
        path.style.strokeDashoffset = String(1 - t);
        const dot = svg.current?.querySelectorAll('circle')[i] as SVGCircleElement | undefined;
        if (dot) { dot.setAttribute('cx', x1.toFixed(1)); dot.setAttribute('cy', y1.toFixed(1)); dot.style.opacity = String(t > 0 ? 1 : 0); }
      });
      const billRow = rows.current[3];
      if (billRow) billRow.classList.toggle('is-lit', v > ROWS[3].at + SPAN);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); ROWS.forEach(r => anchors.watched.delete(r.anchor)); };
    // values are read through a ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p]);

  const labels = ['Fuel burned per sailing day', 'Fuel burned per year', '× VLSFO price per tonne', '= Annual fuel bill'];
  return (
    <div ref={wrap} className="cost-web" aria-hidden style={{ opacity: 0 }}>
      <svg ref={svg} className="cost-web-svg">
        {ROWS.map(r => <path key={r.key} pathLength={1} className={r.key === 'bill' ? 'is-bill' : ''} />)}
        {ROWS.map(r => <circle key={r.key} r={3.5} />)}
      </svg>
      <div className="cost-panel">
        <p className="cost-panel-k">Operating cost · model inputs</p>
        {ROWS.map((r, i) => (
          <div key={r.key} ref={el => { rows.current[i] = el; }} className={`cost-row ${r.key === 'bill' ? 'cost-row-bill' : ''}`}>
            <span className="cost-row-l">{labels[i]}</span>
            <span ref={el => { nums.current[i] = el; }} className="cost-row-v">{fmt[i](values[i])}</span>
          </div>
        ))}
        <p className="cost-panel-note">Illustrative demonstration vessel — modelled, not measured.</p>
      </div>
    </div>
  );
};
