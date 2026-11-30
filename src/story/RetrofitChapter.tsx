import React, { useRef } from 'react';
import { motion } from 'motion/react';
import type { SimulationParams, SimulationResult } from '../types';
import { PANAMAX_MODEL } from '../data/demoData';
import type { StageFrame } from '../stage/director';
import { StageLabel } from '../stage/VesselStage';
import { GAP, TECHNOLOGIES, VOYAGE_LINES, insightSteps } from '../data/storyContent';
import { SourceButton } from '../components/SourceButton';
import { Beat, Kicker, PlainWords, SceneMeter, usePinProgress, useStageFrames } from './kit';
import { useProgressRange } from '../components/ux/useProgressRange';
import { MoneyGapChart } from './MoneyGapChart';
import type { AnchorName } from '../stage/director';
import { ROTOR_SPEC } from './rotorSpec';

/* Shots: bow quarter, high → down to deck level beside the hatches, looking up as each rotor rises out of its
   foundation → round to the aft quarter as they spin up in the wind → crane up for the money gap → top-down. */
const FRAMES: StageFrame[] = [
  { at: 0, state: { cam: [120, 56, 220], target: [-40, 16, 0], fov: 34, mood: 0.9, rotors: 0, spin: 0, wind: 0, smoke: 0.8, drift: 0.6, retrofit: 0 } },
  { at: 0.14, state: { rotors: 0, cam: [70, 17, 30], target: [-10, 22, -2], fov: 46 } },
  { at: 0.34, state: { rotors: 1, spin: 0.25, cam: [58, 15, 27], target: [-20, 26, -2], fov: 48 } },
  { at: 0.46, state: { spin: 1, wind: 1, retrofit: 1, cam: [-70, 34, 70], target: [10, 24, 0], fov: 42 } },
  { at: 0.56, state: { cam: [-40, 40, 110], target: [20, 18, 0], fov: 38 } },
  { at: 0.66, state: { cam: [55, 135, 280], target: [0, 8, 0], wind: 0.3, fov: 36 } },
  { at: 1, state: { cam: [0, 300, 160], target: [0, 0, 0], fov: 38, wind: 0, mood: 1.05 } },
];

const cr = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 1 : 0, maximumFractionDigits: 2 });

/** 03 · The retrofit — rotor sails rise; the money gap; "That is SHIPLOOP". */
export const RetrofitChapter: React.FC<{ params: SimulationParams; result: SimulationResult }> = ({ params, result }) => {
  const ref = useRef<HTMLElement>(null);
  const p = usePinProgress(ref);
  useStageFrames(ref, 'retrofit', FRAMES);
  const savingLabel = useProgressRange(p, [0.38, 0.44, 0.55, 0.6], [0, 1, 1, 0]);
  const steps = insightSteps(params, result);

  return (
    <section ref={ref} id="retrofit" data-stops="0,0.38,0.74,0.9" aria-label="The retrofit and the money gap" className="story-pin h-[440vh] max-sm:h-[360vh]">
      <div className="story-sticky">
        <div className="scene-scrim scene-scrim-left" aria-hidden />
        <SceneMeter p={p} steps={['question', 'rotors', 'gap', 'reveal']} />

        <Beat p={p} from={0} to={0.2} className="beat-left">
          <Kicker num="03">The retrofit</Kicker>
          <h2 className="display-lg mt-5">{VOYAGE_LINES.question}</h2>
          <p className="display-md mt-4 text-accent">{VOYAGE_LINES.answer}</p>
          <p className="story-body mt-5">{TECHNOLOGIES.list}</p>
          <PlainWords id="retrofit" />
        </Beat>

        <Beat p={p} from={0.18} to={0.58} className="beat-left" interactive>
          <p className="story-tag"><span className="story-dot" />Base case · {PANAMAX_MODEL.rotorCount}</p>
          <h2 className="display-lg mt-4">Four Flettner rotor sails.</h2>
          <p className="story-body mt-5">{TECHNOLOGIES.rotorBody}</p>
          <div className="ref-list mt-6">
            <div className="flex items-center gap-2 text-[12px] text-fg-muted">Fuel-saving reference points used on this site <SourceButton evidenceId="TECH-001" /></div>
            {TECHNOLOGIES.references.map(r => (
              <div key={r.label} className={`ref-row ${r.value === '7.5%' ? 'is-base' : ''}`}><span>{r.label}</span><span className="font-mono">{r.value}</span></div>
            ))}
          </div>
        </Beat>

        {[0, 1, 2, 3].map(i => <RotorLabel key={i} p={p} i={i} />)}
        <StageLabel anchor="waterline" opacity={savingLabel} className="stage-label-good" below>
          <span className="stage-label-k">Modelled fuel saving</span>
          <span className="stage-label-v">−{params.efficiencyImprovementPercent}% · {result.annualFuelSavedTonnes.toLocaleString('en-IN')} t / yr</span>
        </StageLabel>

        <Beat p={p} from={0.56} to={0.78} className="beat-center">
          <h2 className="display-lg">{GAP.canSave}</h2>
          <p className="story-body mx-auto mt-3 text-center">{GAP.todayTitle}: ₹{cr(params.retrofitCostINR)} Cr needed now — {GAP.todayBody.toLowerCase()} {GAP.tomorrowTitle}: ₹{result.grossAnnualSavingsINR.toFixed(2)} Cr a year saved later. {GAP.tomorrowBody}</p>
          <MoneyGapChart p={p} from={0.57} to={0.76} params={params} result={result} />
          <p className="story-body mx-auto mt-4 text-center">{GAP.capexNote} {GAP.bridge}</p>
        </Beat>

        <Beat p={p} from={0.76} to={1} className="beat-center">
          <p className="story-tag justify-center">The core idea</p>
          <h2 className="display-lg mt-4 max-w-4xl mx-auto">{GAP.reveal}</h2>
          <Reveal p={p} />
          <div className="insight-row mt-9">
            {steps.map((s, i) => <InsightStep key={s.k} s={s} p={p} start={0.86 + i * 0.035} last={i === steps.length - 1} />)}
          </div>
          <p className="mt-7 text-center text-[12.5px] tracking-[0.12em] uppercase text-fg-subtle">{GAP.tagline}</p>
        </Beat>
      </div>
    </section>
  );
};

const Reveal: React.FC<{ p: ReturnType<typeof usePinProgress> }> = ({ p }) => {
  const o = useProgressRange(p, [0.81, 0.85], [0, 1]);
  const s = useProgressRange(p, [0.81, 0.86], [0.94, 1]);
  return (
    <motion.p style={{ opacity: o, scale: s }} className="reveal-that mt-6">
      That is <span className="reveal-brand">SHIP<span>LOOP</span></span>.
    </motion.p>
  );
};

const InsightStep: React.FC<{ s: ReturnType<typeof insightSteps>[number]; p: ReturnType<typeof usePinProgress>; start: number; last: boolean }> = ({ s, p, start, last }) => {
  const o = useProgressRange(p, [start, start + 0.04], [0, 1]);
  const y = useProgressRange(p, [start, start + 0.04], [18, 0]);
  return (
    <>
      <motion.div style={{ opacity: o, y }} className="insight-step">
        <span className="insight-k">{s.k} · {s.label}</span>
        <span className="insight-v">{s.value}</span>
        <p>{s.body}</p>
      </motion.div>
      {!last && <span className="insight-arrow" aria-hidden>→</span>}
    </>
  );
};

/** Each rotor is labelled as it rises. */
const RotorLabel: React.FC<{ p: ReturnType<typeof usePinProgress>; i: number }> = ({ p, i }) => {
  const s = 0.2 + i * 0.045;
  const o = useProgressRange(p, [s, s + 0.04, 0.5, 0.55], [0, 1, 1, 0]);
  return (
    <StageLabel anchor={`rotor${i}` as AnchorName} opacity={o}>
      <span className="stage-label-k">Rotor {i + 1} of 4</span>
      <span className="stage-label-v">{i === 0 ? ROTOR_SPEC : 'installed'}</span>
    </StageLabel>
  );
};
