import React, { useEffect, useMemo, useRef } from 'react';
import type { MotionValue } from 'motion/react';
import type { SimulationParams, SimulationResult } from '../types';
import { GAP } from '../data/storyContent';

/**
 * The money gap, drawn by the scroll: the retrofit investment lands at year 0,
 * then each year's fuel saving rises; the part that services the loan is
 * shaded, the cumulative line climbs out of the hole and crosses zero at the
 * model's simple payback. Every bar is a model output (calculateSimulation);
 * the distribution follows the model: during the base term savings repay the
 * loan and any surplus goes to the owner; in an additional profit period the
 * lender/owner split applies; afterwards the owner keeps the savings.
 */
const W = 760, H = 330, PAD = { l: 58, r: 20, t: 26, b: 42 };
const YEARS = 10;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const MoneyGapChart: React.FC<{ p: MotionValue<number>; from: number; to: number; params: SimulationParams; result: SimulationResult }> = ({ p, from, to, params, result }) => {
  const root = useRef<SVGSVGElement>(null);
  const model = useMemo(() => {
    const capex = params.retrofitCostINR;
    const save = result.grossAnnualSavingsINR;
    const avail = result.availableVerifiedSavingsINR;
    const charter = result.charterDeductionINR;
    const term = result.baseTenureYears;
    const app = result.additionalProfitPeriodYears;
    const years = Array.from({ length: YEARS }, (_, i) => {
      const y = i + 1;
      const inTerm = y <= term;
      const appShare = !inTerm ? Math.max(0, Math.min(1, term + app - (y - 1))) : 0; // fraction of this year inside the profit period
      const repay = inTerm ? Math.min(avail, result.annualRepaymentINR) : 0;
      const lender = repay + appShare * avail * (result.bankSharePercent / 100);
      const owner = avail - lender;
      return { y, save, charter, lender, owner };
    });
    const cum = years.reduce<number[]>((acc, r) => { acc.push((acc.length ? acc[acc.length - 1] : -capex) + r.save); return acc; }, []);
    const minV = -capex, maxV = Math.max(save, cum[cum.length - 1], 1);
    return { capex, save, years, cum, minV, maxV, payback: result.retrofitPaybackYears };
  }, [params, result]);

  const x = (yr: number) => PAD.l + (yr / YEARS) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + ((model.maxV - v) / (model.maxV - model.minV)) * (H - PAD.t - PAD.b);
  const bw = ((W - PAD.l - PAD.r) / YEARS) * 0.56;
  const ticks = useMemo(() => {
    const step = model.maxV - model.minV > 60 ? 20 : 10;
    const out: number[] = [];
    for (let v = Math.ceil(model.minV / step) * step; v <= model.maxV; v += step) out.push(v);
    return out;
  }, [model]);
  const cumPath = useMemo(() => [`M${x(0)} ${y(-model.capex)}`, ...model.cum.map((c, i) => `L${x(i + 1)} ${y(c)}`)].join(' '), [model]);

  useEffect(() => {
    const svg = root.current;
    if (!svg) return;
    const capexBar = svg.querySelector<SVGRectElement>('[data-capex]');
    const bars = [...svg.querySelectorAll<SVGGElement>('[data-year]')];
    const line = svg.querySelector<SVGPathElement>('[data-cum]');
    const pay = svg.querySelector<SVGGElement>('[data-payback]');
    const update = (v: number) => {
      const t = clamp01((v - from) / (to - from));
      const tc = clamp01(t / 0.18);
      if (capexBar) capexBar.style.transform = `scaleY(${tc})`;
      bars.forEach((g, i) => {
        const ti = clamp01((t - 0.2 - i * 0.055) / 0.08);
        g.style.transform = `scaleY(${ti})`;
        g.style.opacity = String(ti > 0 ? 1 : 0);
      });
      if (line) line.style.strokeDashoffset = String(1 - clamp01((t - 0.2) / 0.62));
      if (pay) pay.style.opacity = String(clamp01((t - 0.2 - (model.payback / YEARS) * 0.62) / 0.06));
    };
    update(p.get());
    return p.on('change', update);
  }, [p, from, to, model]);

  const base = y(0);
  return (
    <figure className="gap-chart">
      <svg ref={root} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Retrofit investment of ₹${model.capex} crore in year 0 against fuel savings of ₹${model.save.toFixed(2)} crore a year; simple payback ${model.payback} years.`}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'gc-zero' : 'gc-grid'} />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" className="gc-tick">{t > 0 ? `+${t}` : t}</text>
          </g>
        ))}
        <text x={PAD.l - 8} y={PAD.t - 10} textAnchor="end" className="gc-tick">₹ Cr</text>
        {Array.from({ length: YEARS + 1 }, (_, i) => <text key={i} x={x(i)} y={H - PAD.b + 18} textAnchor="middle" className="gc-tick">{i === 0 ? 'Today' : `Y${i}`}</text>)}
        <rect data-capex x={x(0) - bw / 2} y={base} width={bw} height={y(-model.capex) - base} className="gc-capex" style={{ transformOrigin: `0 ${base}px`, transformBox: 'view-box' } as React.CSSProperties} />
        {model.years.map(r => {
          const cx = x(r.y) - bw / 2;
          const hL = base - y(r.lender), hO = base - y(r.owner), hC = base - y(r.charter);
          return (
            <g key={r.y} data-year style={{ transformOrigin: `0 ${base}px`, transformBox: 'view-box' } as React.CSSProperties}>
              {r.lender > 0 && <rect x={cx} y={base - hL} width={bw} height={hL} className="gc-lender" />}
              {r.owner > 0 && <rect x={cx} y={base - hL - hO} width={bw} height={hO} className="gc-owner" />}
              {r.charter > 0 && <rect x={cx} y={base - hL - hO - hC} width={bw} height={hC} className="gc-charter" />}
            </g>
          );
        })}
        <path data-cum d={cumPath} pathLength={1} className="gc-cum" />
        {model.payback > 0 && model.payback <= YEARS && (
          <g data-payback style={{ opacity: 0 }}>
            <line x1={x(model.payback)} x2={x(model.payback)} y1={PAD.t} y2={H - PAD.b} className="gc-pay" />
            <text x={x(model.payback) + 6} y={PAD.t + 12} className="gc-pay-t">Simple payback ≈ {model.payback} yrs</text>
          </g>
        )}
        <text x={x(0) + bw / 2 + 6} y={y(-model.capex) + 4} className="gc-capex-t">₹{model.capex} Cr {GAP.todayTitle.toLowerCase()}</text>
      </svg>
      <figcaption className="gc-legend">
        <span><i className="gc-k gc-k-capex" />Retrofit investment</span>
        <span><i className="gc-k gc-k-lender" />Savings that repay the loan</span>
        <span><i className="gc-k gc-k-owner" />Savings kept by the owner</span>
        {model.years.some(r => r.charter > 0) && <span><i className="gc-k gc-k-charter" />Charterer’s share</span>}
        <span><i className="gc-k gc-k-cum" />Cumulative, vessel level</span>
      </figcaption>
    </figure>
  );
};
