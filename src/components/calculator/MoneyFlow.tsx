import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { SimulationParams, SimulationResult } from '../../types';
import { AnimatedNumber } from '../ux/AnimatedNumber';
import { cr } from './format';

/**
 * Pay-as-you-save, as money in motion. Six stages: capital → retrofit → fuel
 * savings → repayment → profit-period split → owner keeps. Particle density on
 * each path is proportional to the model's own figure for that flow
 * (calculateSimulation); nothing here is computed a second way.
 */
type Phase = { key: string; label: string; paths: string[]; text: string };

const NODES = {
  lender: { x: 70, y: 70, w: 150, label: 'Lender' },
  owner: { x: 70, y: 330, w: 150, label: 'Shipowner' },
  retrofit: { x: 330, y: 70, w: 170, label: 'Retrofit installed' },
  savings: { x: 480, y: 205, w: 170, label: 'Fuel savings' },
  charter: { x: 690, y: 60, w: 150, label: 'Charterer' },
  repay: { x: 860, y: 125, w: 170, label: 'Loan repayment' },
  split: { x: 860, y: 235, w: 170, label: 'Profit-period split' },
  keep: { x: 860, y: 345, w: 170, label: 'Owner keeps' },
} as const;

const PATHS: Record<string, string> = {
  capital: 'M145 70 C 220 70, 230 70, 245 70',
  equity: 'M145 330 C 260 330, 300 170, 330 105',
  install: 'M415 70 C 470 70, 480 120, 480 172',
  charter: 'M565 205 C 640 205, 640 60, 615 60',
  repay: 'M565 205 C 680 205, 700 125, 775 125',
  split: 'M565 205 C 680 205, 700 235, 775 235',
  keep: 'M565 205 C 680 205, 700 345, 775 345',
  back: 'M945 125 C 990 125, 990 10, 520 10 C 160 10, 70 10, 70 37',
};

export const MoneyFlow: React.FC<{ params: SimulationParams; result: SimulationResult }> = ({ params, result: r }) => {
  const reduce = useReducedMotion();
  const svg = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const [held, setHeld] = useState(false);

  const equity = Math.max(0, params.retrofitCostINR - r.financedAmountINR);
  const hasApp = r.additionalProfitPeriodMonths > 0;
  const flows = useMemo(() => ({
    capital: r.financedAmountINR,
    equity,
    install: params.retrofitCostINR,
    charter: r.charterDeductionINR,
    repay: Math.min(r.availableVerifiedSavingsINR, r.annualRepaymentINR),
    split: hasApp ? r.availableVerifiedSavingsINR : 0,
    keep: r.postDebtAnnualOwnerINR,
    back: r.annualRepaymentINR,
  }), [r, params.retrofitCostINR, equity, hasApp]);

  const phases: Phase[] = useMemo(() => [
    { key: 'capital', label: 'Capital', paths: ['capital', 'equity'],
      text: `The lender provides ${cr(r.financedAmountINR)} — ${params.financingPercentage}% of the ${cr(params.retrofitCostINR)} retrofit.${equity > 0 ? ` The owner pays ${cr(equity)} upfront.` : ' The owner pays nothing upfront.'}` },
    { key: 'retrofit', label: 'Retrofit', paths: ['install'],
      text: `The equipment is installed. The model assumes a ${params.efficiencyImprovementPercent}% fuel saving (${params.scenario === 'BASE' ? 'expected' : params.scenario.toLowerCase()} scenario).` },
    { key: 'savings', label: 'Savings', paths: ['charter', 'repay', 'keep', 'split'],
      text: `Fuel not bought: ${cr(r.grossAnnualSavingsINR)} a year at vessel level.${r.charterDeductionINR > 0 ? ` Under this charter ${cr(r.charterDeductionINR)} a year goes to the charterer, leaving ${cr(r.availableVerifiedSavingsINR)}.` : ''}` },
    { key: 'repay', label: 'Repayment', paths: ['repay', 'back'],
      text: `${cr(r.annualRepaymentINR)} a year repays the lender over ${r.baseTenureYears} years — 100% of principal${r.totalInterestINR > 0 ? ` plus ${cr(r.totalInterestINR)} interest` : ''}. Coverage: ${r.debtServiceCoverageRatio.toFixed(2)}×.${r.ownerBaseTermAnnualSurplusINR > 0 ? ` The owner keeps the surplus of ${cr(r.ownerBaseTermAnnualSurplusINR)} a year meanwhile.` : ''}` },
    { key: 'split', label: 'Profit period', paths: ['split'],
      text: hasApp
        ? `Only after the loan is fully repaid: for ${r.additionalProfitPeriodMonths} months savings are split ${r.bankSharePercent}% lender / ${r.ownerSharePercent}% owner — ${cr(r.additionalBankProfitINR)} to the lender and ${cr(r.additionalOwnerProfitINR)} to the owner in total.`
        : 'No additional profit period is set (0 months), so nothing is shared after repayment.' },
    { key: 'keep', label: 'Owner keeps', paths: ['keep'],
      text: `Afterwards the owner keeps the savings: ${cr(r.postDebtAnnualOwnerINR)} a year. Over the model’s 10-year horizon the owner’s benefit is ${cr(r.tenYearCumulativeNetOwnerBenefitINR)}; the lender’s total return is ${cr(r.bankTotalReturnINR)}.` },
  ], [r, params, equity, hasApp]);

  // advance through the stages while visible, until the visitor takes over
  useEffect(() => {
    const el = svg.current?.parentElement;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (reduce || held || !inView) return;
    const t = window.setInterval(() => setActive(a => (a + 1) % 6), 4200);
    return () => window.clearInterval(t);
  }, [reduce, held, inView]);

  const litRef = useRef<Set<string>>(new Set());
  litRef.current = new Set(phases[active].paths);
  const viewRef = useRef(false);
  viewRef.current = inView;

  // particles: count ∝ flow value, constant speed; only while on screen
  useEffect(() => {
    const root = svg.current;
    if (!root || reduce) return;
    const layer = root.querySelector<SVGGElement>('[data-particles]');
    if (!layer) return;
    layer.innerHTML = '';
    const max = Math.max(...Object.values(flows).filter(v => v > 0), 0.0001);
    const items: { el: SVGCircleElement; path: SVGPathElement; len: number; phase: number; key: string }[] = [];
    Object.entries(flows).forEach(([key, v]) => {
      if (v <= 0.0049) return;
      const path = root.querySelector<SVGPathElement>(`[data-path="${key}"]`);
      if (!path) return;
      const len = path.getTotalLength();
      const n = Math.max(1, Math.min(14, Math.round((v / max) * 14)));
      for (let i = 0; i < n; i++) {
        const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        el.setAttribute('r', key === 'capital' || key === 'equity' || key === 'install' ? '3.4' : '2.8');
        el.setAttribute('class', `mf-dot mf-dot-${key}`);
        layer.appendChild(el);
        items.push({ el, path, len, phase: i / n, key });
      }
    });
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!viewRef.current) return;
      const t = (now - t0) / 1000;
      const lit = litRef.current;
      for (const it of items) {
        const u = (it.phase + t * (90 / it.len)) % 1;
        const pt = it.path.getPointAtLength(u * it.len);
        it.el.setAttribute('cx', pt.x.toFixed(1));
        it.el.setAttribute('cy', pt.y.toFixed(1));
        it.el.style.opacity = String((lit.has(it.key) ? 1 : 0.22) * Math.sin(u * Math.PI));
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [flows, reduce]);

  const lit = new Set(phases[active].paths);
  const node = (k: keyof typeof NODES, value: React.ReactNode, sub?: string, dim = false) => {
    const n = NODES[k];
    return (
      <g className={`mf-node ${dim ? 'is-dim' : ''}`} transform={`translate(${n.x - n.w / 2} ${n.y - 33})`}>
        <rect width={n.w} height={66} rx={12} />
        <text x={14} y={22} className="mf-node-k">{n.label}</text>
        <text x={14} y={45} className="mf-node-v">{value}</text>
        {sub && <text x={14} y={59} className="mf-node-s">{sub}</text>}
      </g>
    );
  };

  return (
    <section className="calc-card money-flow" aria-labelledby="mf-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 id="mf-title" className="calc-card-title">Follow the money</h3>
          <p className="mt-0.5 text-[12.5px] text-fg-muted">Pay-as-you-save as it moves. Particle density on each path is proportional to the model’s figure for that flow; every number updates with your inputs.</p>
        </div>
        <span className="calc-tag is-calc">Calculated by the model</span>
      </div>
      <div className="mf-canvas">
        <svg ref={svg} viewBox="0 0 1020 400" role="img" aria-label="Money flow between lender, retrofit, fuel savings, repayment, profit-period split and owner">
          {Object.entries(PATHS).map(([k, d]) => {
            const v = flows[k as keyof typeof flows];
            const off = !(v > 0.0049);
            return <path key={k} data-path={k} d={d} className={`mf-path ${lit.has(k) ? 'is-lit' : ''} ${off ? 'is-off' : ''} ${k === 'back' ? 'is-back' : ''}`} />;
          })}
          <g data-particles />
          {node('lender', cr(r.financedAmountINR), 'capital, one-off')}
          {node('owner', equity > 0 ? cr(equity) : '₹0 upfront', equity > 0 ? 'equity, one-off' : 'fully financed')}
          {node('retrofit', cr(params.retrofitCostINR), `${params.efficiencyImprovementPercent}% modelled saving`)}
          {node('savings', `${cr(r.grossAnnualSavingsINR)} / yr`, `${r.annualFuelSavedTonnes.toLocaleString('en-IN')} t fuel not bought`)}
          {node('charter', `${cr(r.charterDeductionINR)} / yr`, 'charterer’s share', !(r.charterDeductionINR > 0))}
          {node('repay', `${cr(r.annualRepaymentINR)} / yr`, `for ${r.baseTenureYears} yrs · DSCR ${r.debtServiceCoverageRatio.toFixed(2)}×`)}
          {node('split', hasApp ? `${r.bankSharePercent} / ${r.ownerSharePercent}` : 'Not used', hasApp ? `${r.additionalProfitPeriodMonths} months, after repayment` : '0 months', !hasApp)}
          {node('keep', `${cr(r.postDebtAnnualOwnerINR)} / yr`, 'after repayment')}
          <text x={520} y={28} textAnchor="middle" className="mf-back-t">repayments return to the lender</text>
        </svg>
      </div>
      <div className="mf-steps" role="tablist" aria-label="Money flow stages">
        {phases.map((ph, i) => (
          <button key={ph.key} type="button" role="tab" aria-selected={i === active} onClick={() => { setHeld(true); setActive(i); }} className={`mf-step ${i === active ? 'is-active' : i < active ? 'is-done' : ''}`}>
            <span className="font-mono">{i + 1}</span>{ph.label}
          </button>
        ))}
      </div>
      <div className="mf-text" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={phases[active].key} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -6 }} transition={{ duration: 0.3 }}>
            {phases[active].text}
          </motion.p>
        </AnimatePresence>
      </div>
      <dl className="mf-totals">
        <div><dt>Owner benefit, 10 years</dt><dd><AnimatedNumber value={r.tenYearCumulativeNetOwnerBenefitINR} format={cr} /></dd></div>
        <div><dt>Lender total return</dt><dd><AnimatedNumber value={r.bankTotalReturnINR} format={cr} /></dd></div>
        <div><dt>Repaid by</dt><dd>Year {r.baseTenureYears}</dd></div>
      </dl>
    </section>
  );
};
