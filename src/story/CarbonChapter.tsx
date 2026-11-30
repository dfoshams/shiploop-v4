import React, { useRef } from 'react';
import { motion, useTransform } from 'motion/react';
import type { SimulationParams, SimulationResult } from '../types';
import { DEMO_DATA } from '../data/demoData';
import type { StageFrame } from '../stage/director';
import { StageLabel } from '../stage/VesselStage';
import { SourceButton } from '../components/SourceButton';
import { Beat, Kicker, usePinProgress, useStageFrames } from './kit';
import { useProgressRange } from '../components/ux/useProgressRange';
import { chapterNum } from '../data/storyGuide';

/* Baseline exhaust beside the funnel → rotors installed → in service, exhaust lightened by exactly the modelled
   share → the light opens up into morning. The stage fades in from, and back out to, the product surfaces. */
const FRAMES: StageFrame[] = [
  { at: 0, state: { opacity: 0, mood: 1.2, rotors: 0, spin: 0, retrofit: 0, smoke: 0.8, ring: 0, wind: 0, glow: 0, orbit: 0, ghost: 0, drift: 0.5, cam: [-170, 36, 150], target: [-140, 26, 0], fov: 36, speed: 1 } },
  { at: 0.06, state: { opacity: 1 } },
  { at: 0.3, state: { cam: [-70, 42, 215], target: [-35, 20, 0], fov: 34 } },
  { at: 0.42, state: { rotors: 1, spin: 0.5, cam: [30, 44, 235], target: [-15, 20, 0] } },
  { at: 0.56, state: { retrofit: 1, spin: 1, wind: 0.6, mood: 1.6 } },
  { at: 0.82, state: { mood: 2, wind: 0.2, glow: 0.5, cam: [190, 40, 265], target: [0, 14, 0] } },
  { at: 0.94, state: { opacity: 1 } },
  { at: 1, state: { opacity: 0 } },
];

const F = DEMO_DATA.constants.co2PerTonneFuelVLSFO;
const int = (n: number) => Math.round(n).toLocaleString('en-IN');

export const CarbonChapter: React.FC<{ params: SimulationParams; result: SimulationResult }> = ({ params, result }) => {
  const ref = useRef<HTMLElement>(null);
  const p = usePinProgress(ref);
  useStageFrames(ref, 'carbon', FRAMES);
  const baseCo2 = params.annualFuelConsumption * F;
  const afterCo2 = result.postRetrofitFuelConsumptionTonnes * F;
  const pct = params.annualFuelConsumption > 0 ? (result.annualFuelSavedTonnes / params.annualFuelConsumption) * 100 : 0;
  const lab1 = useProgressRange(p, [0.08, 0.12, 0.38, 0.42], [0, 1, 1, 0]);
  const lab2 = useProgressRange(p, [0.52, 0.56, 0.74, 0.78], [0, 1, 1, 0]);
  const grow = useProgressRange(p, [0.34, 0.5], [0, 1]);
  const shrink = useProgressRange(p, [0.5, 0.6], [0, 1]);
  const afterW = useTransform([grow, shrink], ([g, s]: number[]) => `${(g * (1 - (s * pct) / 100)) * 100}%`);
  const baseW = useTransform(grow, g => `${g * 100}%`);
  const counted = useTransform(useProgressRange(p, [0.64, 0.8], [0, 1]), v => `${int(result.emissionsAvoidedCO2eTonnes * v)} t`);

  return (
    <section ref={ref} id="carbon" data-stops="0.15,0.46,0.85" aria-label="Carbon impact: baseline and modelled retrofit" className="story-pin h-[380vh] max-sm:h-[320vh]">
      <div className="story-sticky">
        <div className="scene-scrim scene-scrim-left" aria-hidden />

        <Beat p={p} from={0.03} to={0.32} className="beat-left" interactive>
          <Kicker num={chapterNum('carbon')}>Carbon impact</Kicker>
          <h2 className="display-lg mt-5">The baseline: the ship as it runs today.</h2>
          <dl className="carbon-figs mt-6">
            <div><dt>Fuel burned</dt><dd>{int(params.annualFuelConsumption)} t / yr</dd></div>
            <div><dt>CO₂ from that fuel <SourceButton evidenceId="EMISSIONS-001" /></dt><dd>{int(baseCo2)} t / yr</dd></div>
          </dl>
          <p className="mt-4 text-[12.5px] leading-relaxed text-fg-subtle max-w-md">CO₂ = fuel × {F} t per tonne — the IMO conversion factor the model applies to VLSFO. Your calculator inputs; not measured.</p>
        </Beat>
        <StageLabel anchor="funnel" opacity={lab1} className="stage-label-warn" mobile>
          <span className="stage-label-k">Exhaust · baseline</span>
          <span className="stage-label-v">{int(baseCo2)} t CO₂ / yr</span>
        </StageLabel>

        <Beat p={p} from={0.3} to={0.62} className="beat-left">
          <h2 className="display-lg">The modelled retrofit.</h2>
          <p className="story-body mt-4">Four rotor sails in service. Under your assumptions the ship burns {pct.toFixed(1)}% less fuel — so the exhaust in the scene is lightened by that same share, and no more.</p>
          <div className="carbon-bars mt-6" aria-label={`CO₂ per year: baseline ${int(baseCo2)} tonnes, modelled retrofit ${int(afterCo2)} tonnes`}>
            <div className="carbon-bar"><span className="carbon-bar-k">Baseline</span><div className="carbon-track"><motion.i className="is-base" style={{ width: baseW }} /></div><span className="carbon-bar-v">{int(baseCo2)} t</span></div>
            <div className="carbon-bar"><span className="carbon-bar-k">Modelled retrofit</span><div className="carbon-track"><motion.i className="is-after" style={{ width: afterW }} /></div><span className="carbon-bar-v">{int(afterCo2)} t</span></div>
          </div>
          <p className="mt-3 font-mono text-[15px] text-positive">−{int(result.emissionsAvoidedCO2eTonnes)} t CO₂ a year (−{pct.toFixed(1)}%)</p>
        </Beat>
        <StageLabel anchor="funnel" opacity={lab2} className="stage-label-good" mobile>
          <span className="stage-label-k">Exhaust · modelled retrofit</span>
          <span className="stage-label-v">−{pct.toFixed(1)}% · {int(afterCo2)} t CO₂ / yr</span>
        </StageLabel>

        <Beat p={p} from={0.6} to={0.97} className="beat-center">
          <p className="story-tag justify-center"><span className="story-dot story-dot-good" />Modelled for your scenario</p>
          <p className="carbon-big mt-4"><motion.span>{counted}</motion.span><span className="carbon-big-u">CO₂ avoided a year</span></p>
          <p className="mx-auto mt-3 max-w-xl text-[13px] leading-relaxed text-fg-muted">{int(result.annualFuelSavedTonnes)} t of fuel not burned. Progress, not perfection: emissions are reduced, not eliminated, and real savings must be measured and independently verified.</p>
          <h2 className="carbon-final mt-8" aria-label="Reducing emissions. Improving efficiency. Building a better maritime future.">
            {['Reducing emissions.', 'Improving efficiency.', 'Building a better maritime future.'].map((l, i) => <FinalLine key={l} p={p} i={i} text={l} />)}
          </h2>
        </Beat>
      </div>
    </section>
  );
};

const FinalLine: React.FC<{ p: ReturnType<typeof usePinProgress>; i: number; text: string }> = ({ p, i, text }) => {
  const s = 0.78 + i * 0.04;
  const y = useProgressRange(p, [s, s + 0.05], [110, 0]);
  const yy = useTransform(y, v => `${v}%`);
  return (
    <span className="mask-line" aria-hidden>
      <motion.span className={`block ${i === 2 ? 'hero-accent' : ''}`} style={{ y: yy }}>{text}</motion.span>
    </span>
  );
};
