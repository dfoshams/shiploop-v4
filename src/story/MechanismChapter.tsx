import React, { useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useTransform } from 'motion/react';
import type { SimulationParams, SimulationResult } from '../types';
import type { StageFrame, AnchorName } from '../stage/director';
import { StageLabel } from '../stage/VesselStage';
import { loopSteps } from '../data/storyContent';
import { Term } from '../components/ux/Term';
import { Kicker, PlainWords, usePinProgress, useStageFrames, EASE_OUT } from './kit';
import { MERGED_LINES } from '../data/storyGuide';
import { useProgressRange } from '../components/ux/useProgressRange';

const A = 0.06, B = 0.94; // the loop lights up between these points of the scroll

const FRAMES: StageFrame[] = [
  { at: 0, state: { cam: [-122, 590, 205], target: [-122, 0, 0], fov: 40, mood: 1.1, ring: 1, ringStep: 0, rotors: 1, spin: 1, wind: 0, smoke: 0.8, retrofit: 1, drift: 0.4 } },
  { at: A, state: { ringStep: 0.02 } },
  { at: B, state: { ringStep: 6, cam: [-104, 560, 170], target: [-114, 0, 0] } },
  { at: 1, state: { ringStep: 6 } },
];

/** Phones: the ring sits in the top half, above the step panel. */
const FRAMES_NARROW: StageFrame[] = [
  { at: 0, state: { cam: [0, 760, 520], target: [0, 0, 175], fov: 40, mood: 1.1, ring: 1, ringStep: 0, rotors: 1, spin: 1, wind: 0, smoke: 0.8, retrofit: 1, drift: 0.3 } },
  { at: A, state: { ringStep: 0.02 } },
  { at: B, state: { ringStep: 6 } },
  { at: 1, state: { ringStep: 6 } },
];

const stepAt = (v: number) => Math.min(5, Math.max(0, Math.floor(((v - A) / (B - A)) * 6)));

/** 04 · How pay-as-you-save works — the loop drawn on the sea around the ship. */
export const MechanismChapter: React.FC<{ params: SimulationParams; result: SimulationResult }> = ({ params, result }) => {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const p = usePinProgress(ref);
  const narrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;
  useStageFrames(ref, 'how-it-works', narrow ? FRAMES_NARROW : FRAMES);
  const steps = loopSteps(params, result);
  const [active, setActive] = useState(0);
  useMotionValueEvent(p, 'change', v => { const s = stepAt(v); setActive(a => (a === s ? a : s)); });
  const fill = useTransform(p, [A, B], [0, 1]);
  const titleOpacity = useProgressRange(p, [0, 0.02, 0.97, 1], [1, 1, 1, 0.6]);
  const labelOpacity = useProgressRange(p, [0.005, 0.03, 0.97, 0.995], [0, 1, 1, 0]);
  const step = steps[active];

  return (
    <section ref={ref} id="how-it-works" data-stops="0,0.133,0.28,0.427,0.573,0.72,0.867" aria-label="How pay-as-you-save works in six steps" className="story-pin h-[560vh] max-sm:h-[440vh]">
      <div className="story-sticky">
        <div className="scene-scrim scene-scrim-left" aria-hidden />
        <motion.div style={{ opacity: titleOpacity }} className="beat beat-left mech-panel">
          <Kicker num="04">How pay-as-you-save works</Kicker>
          <h2 className="display-md mt-4">A lender pays. The ship saves. The saving repays.</h2>
          <ol className="mech-chips mt-6" aria-label="The six stages">
            {steps.map((s, i) => (
              <li key={s.key} className={`mech-chip ${i === active ? 'is-active' : i < active ? 'is-done' : ''}`}>
                <span className="font-mono">{s.n}</span>{s.label}
              </li>
            ))}
          </ol>
          <div className="mech-track mt-3" aria-hidden><motion.span style={{ scaleX: fill }} /></div>
          <div className="mech-card mt-6" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step.key}
                initial={reduce ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: EASE_OUT }}
              >
                <p className="mech-actor"><span className="font-mono text-accent">{String(step.n).padStart(2, '0')}</span> · {step.actor}</p>
                <h3 className="mech-title">{step.title}</h3>
                <p className="mech-body">{step.body}</p>
              </motion.div>
            </AnimatePresence>
          </div>
          <PlainWords id="how-it-works" extra={MERGED_LINES.engine} className="mt-4" />
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-fg-muted">
            Key ideas: <Term k="retrofit" /> <Term k="verification" /> <Term k="pay-as-you-save" />
          </p>
        </motion.div>
        {steps.map((s, i) => (
          <StageLabel key={s.key} anchor={`ring${i}` as AnchorName} opacity={labelOpacity} className={`stage-label-node ${i === active ? 'is-active' : i < active ? 'is-done' : ''}`}>
            <span className="stage-label-n">{s.n}</span>
            <span className="stage-label-v">{s.label}</span>
          </StageLabel>
        ))}
      </div>
    </section>
  );
};
