import React, { useRef } from 'react';
import { motion, useTransform } from 'motion/react';
import type { SimulationParams } from '../types';
import type { StageFrame } from '../stage/director';
import { StageLabel } from '../stage/VesselStage';
import { BARRIERS, STATUS_QUO, VOYAGE_LINES } from '../data/storyContent';
import { SourceButton } from '../components/SourceButton';
import { Beat, Kicker, PlainWords, SceneMeter, usePinProgress, useStageFrames } from './kit';
import { useProgressRange } from '../components/ux/useProgressRange';
import { CostWeb } from './CostWeb';

/* Shots: aft quarter → funnel close-up (the fuel burns) → elevated three-quarter so the cost connectors can
   reach funnel, hull and deck → low along the waterline past the draft marks (the barriers) → pull back. */
const FRAMES: StageFrame[] = [
  { at: 0, state: { cam: [-178, 18, 150], target: [-70, 20, 0], fov: 33, mood: 0.12, smoke: 0.8, drift: 0.8, ghost: 0, retrofit: 0 } },
  { at: 0.22, state: { cam: [-150, 40, 64], target: [-104, 32, 0], fov: 30 } },
  { at: 0.3, state: { cam: [-128, 44, 92], target: [-98, 30, 0], fov: 32 } },
  { at: 0.42, state: { cam: [40, 78, 330], target: [-20, 6, 0], fov: 34 } },
  { at: 0.6, state: { cam: [10, 70, 310], target: [-25, 6, 0], fov: 34, mood: 0.35 } },
  { at: 0.8, state: { cam: [-30, 4.5, 64], target: [40, 5, 10], fov: 40 } },
  { at: 1, state: { cam: [-40, 36, 220], target: [-10, 13, 0], fov: 34, mood: 0.55 } },
];

const fmt = (n: number, d = 1) => n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });

/** 01 · The maritime problem — the voyage, its fuel bill, and why retrofits stall. */
export const ProblemChapter: React.FC<{ params: SimulationParams }> = ({ params }) => {
  const ref = useRef<HTMLElement>(null);
  const p = usePinProgress(ref);
  useStageFrames(ref, 'problem', FRAMES);
  const perDay = params.annualFuelConsumption / Math.max(1, params.operatingDays);
  const labelOpacity = useProgressRange(p, [0.2, 0.27, 0.5, 0.56], [0, 1, 1, 0]);
  const burnCounter = useTransform(p, [0.2, 0.45], [0, perDay]);
  const burnText = useTransform(burnCounter, v => `${fmt(Math.max(0, v))} t`);

  return (
    <section ref={ref} id="problem" data-stops="0,0.32,0.53,0.82" aria-label="The maritime problem" className="story-pin h-[400vh] max-sm:h-[330vh]">
      <div className="story-sticky">
        <div className="scene-scrim scene-scrim-left" aria-hidden />
        <SceneMeter p={p} steps={['voyage', 'fuel', 'cost', 'barriers']} />
        <CostWeb p={p} params={params} />

        <Beat p={p} from={0} to={0.22} className="beat-left">
          <Kicker num="01">The maritime problem</Kicker>
          <h2 className="display-lg mt-5">{VOYAGE_LINES.movement}</h2>
          <p className="story-body mt-5">{VOYAGE_LINES.telemetry} {VOYAGE_LINES.telemetryBody}</p>
          <PlainWords id="problem" />
        </Beat>

        <Beat p={p} from={0.2} to={0.45} className="beat-left">
          <p className="story-tag"><span className="story-dot story-dot-warn" />Fuel burn continuously increasing</p>
          <h2 className="display-lg mt-4">{VOYAGE_LINES.burns[0]} <span className="text-warning">{VOYAGE_LINES.burns[1]}</span></h2>
          <div className="story-counter mt-6">
            <span className="story-counter-label">Fuel burned per sailing day</span>
            <motion.span className="story-counter-value">{burnText}</motion.span>
            <span className="story-counter-note">≈ {fmt(perDay)} t of VLSFO a day · {params.annualFuelConsumption.toLocaleString('en-IN')} t a year over {params.operatingDays} days (model input)</span>
          </div>
        </Beat>

        <StageLabel anchor="funnel" className="stage-label-warn" opacity={labelOpacity} mobile>
          <span className="stage-label-k">Exhaust</span>
          <span className="stage-label-v">≈ {fmt(perDay)} t fuel / day</span>
        </StageLabel>

        <Beat p={p} from={0.43} to={0.62} className="beat-left">
          <h2 className="display-xl">{VOYAGE_LINES.mile}</h2>
          <p className="story-body mt-5 text-[1.1rem]">{VOYAGE_LINES.mileBody}</p>
        </Beat>

        <Beat p={p} from={0.6} to={1} className="beat-wide" interactive>
          <div className="max-w-2xl">
            <Kicker num="01">Why ships are not upgrading</Kicker>
            <h2 className="display-md mt-4">Shipping has a green capital bottleneck.</h2>
            <p className="story-body mt-3 !max-w-2xl">
              The engineering solutions already exist. Rotor sails, air lubrication and high-efficiency hydrodynamics are proven <SourceButton evidenceId="TECH-001" />. The failure is how maritime retrofits are underwritten and financed.
            </p>
          </div>
          <div className="barrier-grid mt-7">
            {BARRIERS.map((b, i) => (
              <BarrierCard key={b.key} b={b} p={p} start={0.63 + i * 0.06} />
            ))}
          </div>
          <BarrierFoot p={p} days={params.operatingDays} />
        </Beat>
      </div>
    </section>
  );
};

const BarrierCard: React.FC<{ b: (typeof BARRIERS)[number]; p: ReturnType<typeof usePinProgress>; start: number }> = ({ b, p, start }) => {
  const o = useProgressRange(p, [start, start + 0.05], [0, 1]);
  const y = useProgressRange(p, [start, start + 0.05], [26, 0]);
  return (
    <motion.article style={{ opacity: o, y }} className="barrier-card">
      <div className="flex items-center justify-between gap-2">
        <span className="barrier-label">{b.label}</span>
        <SourceButton evidenceId={b.evidenceId} />
      </div>
      <div className="barrier-metric">{b.metric}</div>
      {b.metricSecondary && <div className="barrier-sub">{b.metricSecondary}</div>}
      <h3 className="barrier-title">{b.title === b.metric ? b.subtitle : b.title}</h3>
      <p className="barrier-desc">{b.desc}</p>
    </motion.article>
  );
};

const BarrierFoot: React.FC<{ p: ReturnType<typeof usePinProgress>; days: number }> = ({ p, days }) => {
  const o = useProgressRange(p, [0.84, 0.9], [0, 1]);
  return (
    <motion.div style={{ opacity: o }} className="barrier-foot">
      <div className="barrier-stream">
        <span className="barrier-stream-k">{STATUS_QUO.title}</span>
        <span>{STATUS_QUO.vessel.replace('{days}', String(days))}</span>
        <span className="barrier-stream-arrow" aria-hidden>→</span>
        <span className="text-negative font-semibold">{STATUS_QUO.outcome}</span>
        <span className="text-fg-subtle">{STATUS_QUO.reasons}</span>
      </div>
      <blockquote className="barrier-quote">“{STATUS_QUO.tension}”</blockquote>
    </motion.div>
  );
};
