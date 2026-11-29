import React, { useId, useState } from 'react';
import type { SimulationParams, SimulationResult } from '../../types';
import type { PreciseRun } from '../../logic/projectAnalysis';
import { DEMO_DATA } from '../../data/demoData';
import { RealisticShip } from '../ux/RealisticShip';
import { AnimatedNumber } from '../ux/AnimatedNumber';
import { SourceButton } from '../SourceButton';
import { cr, int } from './format';

/**
 * Baseline versus the modelled retrofit scenario for the same vessel, with a
 * draggable divider. Figures: fuel and CO₂ use the model's inputs, outputs and
 * its IMO factor (3.114 t CO₂ per t fuel); the fuel bill uses the scenario's
 * effective price as the model applies it. Reported, measured and verified
 * performance are named — and shown as not available in a prototype.
 */
const F = DEMO_DATA.constants.co2PerTonneFuelVLSFO;

export const BeforeAfter: React.FC<{ params: SimulationParams; result: SimulationResult; run: PreciseRun }> = ({ params, result, run }) => {
  const id = useId();
  const [split, setSplit] = useState(50);
  const priceEff = run.fuelSavedTonnes > 0 ? (run.grossSavingsCr * 1e7) / run.fuelSavedTonnes : params.fuelPricePerTonneINR;
  const base = {
    fuel: params.annualFuelConsumption,
    bill: (params.annualFuelConsumption * priceEff) / 1e7,
    co2: params.annualFuelConsumption * F,
  };
  const after = {
    fuel: run.postRetrofitFuelTonnes,
    bill: (run.postRetrofitFuelTonnes * priceEff) / 1e7,
    co2: run.postRetrofitFuelTonnes * F,
  };
  const pct = base.fuel > 0 ? ((base.fuel - after.fuel) / base.fuel) * 100 : 0;
  const reduction = Math.min(1, pct / 100);

  const rows = [
    { k: 'Fuel consumption', b: `${int(base.fuel)} t/yr`, a: `${int(after.fuel)} t/yr`, d: `−${int(base.fuel - after.fuel)} t` },
    { k: 'Fuel expenditure', b: cr(base.bill), a: cr(after.bill), d: `−${cr(base.bill - after.bill)}` },
    { k: 'CO₂ from fuel', b: `${int(base.co2)} t/yr`, a: `${int(after.co2)} t/yr`, d: `−${int(result.emissionsAvoidedCO2eTonnes)} t`, src: 'EMISSIONS-001' },
    { k: 'Retrofit investment', b: '—', a: cr(params.retrofitCostINR), d: `${cr(result.financedAmountINR)} financed` },
    { k: 'Loan repayment', b: '—', a: `${cr(result.annualRepaymentINR)}/yr`, d: `${result.baseTenureYears} yrs · DSCR ${result.debtServiceCoverageRatio.toFixed(2)}×` },
    { k: 'Owner benefit, 10 yrs', b: '—', a: cr(result.tenYearCumulativeNetOwnerBenefitINR), d: 'after repayment & sharing' },
  ];

  return (
    <section className="calc-card before-after" aria-labelledby={`${id}-t`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 id={`${id}-t`} className="calc-card-title">Before and after — the same vessel</h3>
          <p className="mt-0.5 text-[12.5px] text-fg-muted">Drag the divider. Left: the baseline you entered. Right: the modelled retrofit scenario. Results differ by vessel, route and operation; nothing here is measured.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="calc-tag is-input">Baseline · input</span>
          <span className="calc-tag is-calc">Modelled retrofit · calculated</span>
        </div>
      </div>

      <div className="ba-stage" style={{ ['--split' as string]: `${split}%` }}>
        <div className="ba-pane ba-before">
          <span className="ba-badge">Baseline</span>
          <RealisticShip className="ba-ship" rotors={false} rotorsSpinning={false} smoke={0.8} animate={false} showReflection={false} />
          <div className="ba-big"><AnimatedNumber value={base.co2} format={v => `${int(v)} t CO₂/yr`} /></div>
        </div>
        <div className="ba-pane ba-after" aria-hidden={split > 96}>
          <span className="ba-badge ba-badge-after">Modelled retrofit</span>
          <RealisticShip className="ba-ship" rotors rotorsSpinning smoke={0.8 * (1 - reduction)} accent="#34D399" animate showReflection={false} />
          <div className="ba-big ba-big-after"><AnimatedNumber value={after.co2} format={v => `${int(v)} t CO₂/yr`} /> <span>−{pct.toFixed(1)}%</span></div>
        </div>
        <div className="ba-divider" aria-hidden><span /></div>
        <label className="sr-only" htmlFor={`${id}-r`}>Position of the before/after divider</label>
        <input id={`${id}-r`} type="range" min={4} max={96} value={split} onChange={e => setSplit(Number(e.target.value))} className="ba-range" />
      </div>

      <table className="ba-table">
        <thead><tr><th scope="col">Measure</th><th scope="col">Baseline</th><th scope="col">Modelled retrofit</th><th scope="col">Change</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.k}>
              <th scope="row">{r.k}{r.src && <SourceButton evidenceId={r.src} />}</th>
              <td>{r.b}</td><td className="ba-after-cell">{r.a}</td><td className="ba-delta">{r.d}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ba-levels" aria-label="Levels of evidence">
        <span className="calc-tag is-input">Baseline · your input</span>
        <span className="calc-tag is-calc">Modelled · this calculator</span>
        <span className="calc-tag is-verified">Reported · not available</span>
        <span className="calc-tag is-verified">Measured · not available</span>
        <span className="calc-tag is-verified">Independently verified · not available</span>
      </div>
      <p className="mt-2 text-[12px] text-fg-subtle">CO₂ = fuel × {F} t CO₂ per tonne (IMO conversion factor, applied to VLSFO). The fuel bill uses the scenario’s effective price as the model applies it. Emissions are reduced, not eliminated.</p>
    </section>
  );
};
