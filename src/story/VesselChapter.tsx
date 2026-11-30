import React, { useRef } from 'react';
import { motion } from 'motion/react';
import type { SimulationParams } from '../types';
import { DEMO_DATA } from '../data/demoData';
import type { StageFrame, AnchorName } from '../stage/director';
import { StageLabel } from '../stage/VesselStage';
import { SourceButton } from '../components/SourceButton';
import { Beat, Kicker, PlainWords, usePinProgress, useStageFrames } from './kit';
import { useProgressRange } from '../components/ux/useProgressRange';

const FRAMES: StageFrame[] = [
  { at: 0, state: { cam: [-75, 52, 392], target: [-96, 14, 0], fov: 36, mood: 0.5, smoke: 0.8, drift: 0.7, retrofit: 0 } },
  { at: 1, state: { cam: [-40, 62, 380], target: [-88, 14, 0], fov: 36, mood: 0.8 } },
];

const inr = (n: number, d = 0) => n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });

/** 02 · The vessel and its fuel bill — the calculator's inputs, pinned to the ship. */
export const VesselChapter: React.FC<{ params: SimulationParams; presetId: string }> = ({ params, presetId }) => {
  const ref = useRef<HTMLElement>(null);
  const p = usePinProgress(ref);
  useStageFrames(ref, 'vessel', FRAMES);
  const preset = DEMO_DATA.vesselPresets.find(v => v.id === presetId) ?? DEMO_DATA.vesselPresets[0];
  const isBase = preset.id === 'panamax-bulk';
  const perDay = params.annualFuelConsumption / Math.max(1, params.operatingDays);
  const bill = (params.annualFuelConsumption * params.fuelPricePerTonneINR) / DEMO_DATA.constants.inrCroreToUnits;

  const rows: Row[] = [
    { k: 'Deadweight', v: `${inr(preset.dwt)} DWT`, anchor: 'deck', label: preset.type.replace(/\s*\(.*\)/, '') },
    { k: 'Annual fuel', v: `${inr(params.annualFuelConsumption)} t`, anchor: 'midship', label: 'VLSFO burned a year', below: true },
    { k: 'Per sailing day', v: `≈ ${perDay.toFixed(1)} t`, anchor: 'funnel', label: 'fuel per day' },
    { k: 'Days at sea', v: `${params.operatingDays}`, anchor: 'waterline', label: 'operating days a year', below: true },
    { k: 'Fuel price', v: `₹${inr(params.fuelPricePerTonneINR)} / t`, anchor: 'bow', label: 'VLSFO', source: 'MARKET-001' },
    { k: 'Annual fuel bill', v: `₹${bill.toFixed(1)} Cr`, anchor: 'hatch', label: 'fuel spend a year' },
  ];

  return (
    <section ref={ref} id="vessel" data-stops="0,0.55" aria-label="The vessel and its fuel bill" className="story-pin h-[300vh] max-sm:h-[240vh]">
      <div className="story-sticky">
        <div className="scene-scrim scene-scrim-left" aria-hidden />
        <Beat p={p} from={0} to={1} className="beat-left beat-left-tall" interactive>
          <Kicker num="02">The vessel</Kicker>
          <h2 className="display-lg mt-5">{isBase ? 'A 75,000 DWT Panamax bulk carrier.' : `${preset.name}.`}</h2>
          <p className="story-body mt-4">
            {isBase
              ? 'The demonstration vessel behind every figure on this site — illustrative commercial bulk-carrier data, not a real ship’s records.'
              : `Your selected vessel type (${inr(preset.dwt)} DWT). The 3D model shows the base-case Panamax bulk carrier.`}
          </p>
          <dl className="vessel-grid mt-7">
            {rows.map((r, i) => <VesselRow key={r.k} r={r} p={p} i={i} />)}
          </dl>
          <p className="mt-6 text-[12.5px] leading-relaxed text-fg-subtle max-w-md">
            Movement costs money. These are the calculator’s live inputs — change them in the model and the ship shows the new values.
          </p>
          <PlainWords id="vessel" />
        </Beat>
        {rows.map((r, i) => <VesselLabel key={r.k} r={r} p={p} i={i} />)}
      </div>
    </section>
  );
};

type Row = { k: string; v: string; anchor: AnchorName; label: string; source?: string; below?: boolean };

const VesselRow: React.FC<{ r: Row; p: ReturnType<typeof usePinProgress>; i: number }> = ({ r, p, i }) => {
  const start = 0.05 + i * 0.09;
  const o = useProgressRange(p, [start, start + 0.06], [0.25, 1]);
  return (
    <motion.div style={{ opacity: o }} className="vessel-row">
      <dt>{r.k}</dt>
      <dd>{r.v}{r.source && <SourceButton evidenceId={r.source} />}</dd>
    </motion.div>
  );
};

const VesselLabel: React.FC<{ r: Row; p: ReturnType<typeof usePinProgress>; i: number }> = ({ r, p, i }) => {
  const start = 0.05 + i * 0.09;
  const o = useProgressRange(p, [start, start + 0.06, 0.9, 0.98], [0, 1, 1, 0]);
  return (
    <StageLabel anchor={r.anchor} opacity={o} below={r.below}>
      <span className="stage-label-k">{r.label}</span>
      <span className="stage-label-v">{r.v}</span>
    </StageLabel>
  );
};
