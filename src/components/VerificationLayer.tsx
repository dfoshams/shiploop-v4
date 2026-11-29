import React, { useMemo, useState } from 'react';
import { MeasurementNetwork } from './verification/MeasurementNetwork';
import { Deferred } from './ux/Deferred';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Activity, Cpu, FileCheck, Gauge, Ruler, ShieldCheck } from 'lucide-react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DEMO_DATA } from '../data/demoData';
import { SimulationParams, SimulationResult } from '../types';
import { SourceButton } from './SourceButton';
import { ChartCard, Legend, WhenVisible } from './calculator/charts/ChartCard';
import { TooltipBox } from './calculator/charts/ChartTooltip';
import { CHART, axisLine, tickStyle } from './calculator/charts/theme';
import { SectionShell, StageRail, StatusBadge, useAutoAdvance, EASE } from './ui/kit';

interface VerificationLayerProps {
  params: SimulationParams;
  result: SimulationResult;
  isPresentationMode?: boolean;
  replayTrigger?: number;
  isPaused?: boolean;
}

const PIPELINE = [
  { key: 'data', label: 'Vessel data', sub: 'Torque & flow sensors', Icon: Cpu, who: 'Shipowner · sensor supplier', role: 'other',
    body: 'Fuel-flow meters, shaft-torque sensors, GPS and weather feeds record how the ship actually runs, alongside the crew’s noon reports.',
    output: 'Raw operating data' },
  { key: 'measure', label: 'Measurement', sub: 'Normalised for weather', Icon: Activity, who: 'SHIPLOOP data platform (proposed)', role: 'shiploop', source: 'VERIFICATION-001',
    body: 'Readings are cleaned and normalised for speed, draught, wind and sea state, so a calm week is not mistaken for a saving.',
    output: 'Comparable daily performance' },
  { key: 'baseline', label: 'Baseline', sub: 'Pre-retrofit reference', Icon: Ruler, who: 'Agreed by owner, lender and verifier', role: 'shared',
    body: 'The fuel the ship would have burned without the retrofit — from pre-retrofit data, sea trials or a speed-power model — fixed in the contract before any money moves.',
    output: 'Contracted reference curve' },
  { key: 'actuals', label: 'Actuals', sub: 'Real voyage fuel burn', Icon: Gauge, who: 'SHIPLOOP data platform (proposed)', role: 'shiploop',
    body: 'After the retrofit the same measurements continue. Savings = baseline − actual, voyage by voyage.',
    output: 'Calculated savings' },
  { key: 'audit', label: 'Independent verification', sub: 'Accredited third party', Icon: ShieldCheck, who: 'Independent verifier (e.g. a classification society)', role: 'other', source: 'VERIFICATION-002',
    body: 'An accredited, independent verifier checks the data and the method and confirms the saving — the same kind of third-party check already required for ship emissions reporting.',
    output: 'Verified-savings statement' },
  { key: 'settle', label: 'Settlement', sub: 'Release to the lender', Icon: FileCheck, who: 'Escrow trustee / lender, under the financing contract', role: 'other',
    body: 'Under the agreed contract, an escrow trustee releases the instalment to the lender once the verifier’s statement is accepted. SHIPLOOP does not hold or move the money.',
    output: 'Instalment paid' },
];

/**
 * Chapter 07 — proving the savings are real. SHIPLOOP's proposed role is the
 * data workflow; certification belongs to independent verifiers and payment
 * release to the lender / escrow under contract.
 */
export const VerificationLayer: React.FC<VerificationLayerProps> = ({ params, result, replayTrigger = 0 }) => {
  const reduce = useReducedMotion();
  const telemetry = DEMO_DATA.telemetrySample;
  const [point, setPoint] = useState(telemetry.length - 1);
  const [stage, setStage] = useState(0);
  const auto = useAutoAdvance(PIPELINE.length, stage, setStage, 4000);
  React.useEffect(() => { setPoint(telemetry.length - 1); setStage(0); }, [replayTrigger, telemetry.length]);

  const data = useMemo(() => telemetry.map(d => ({ ...d, gap: Number((d.baselineTonnes - d.postRetrofitTonnes).toFixed(2)) })), [telemetry]);
  const cur = data[point] ?? data[0];
  const meanSaving = data.reduce((s, d) => s + d.gap / d.baselineTonnes, 0) / data.length;
  const s = PIPELINE[stage];

  return (
    <SectionShell
      id="verification"
      eyebrow={<><ShieldCheck className="w-3.5 h-3.5" aria-hidden /> Measurement &amp; verification</>}
      title={<>Don’t finance the promise. <span className="is-accent">Finance the verified saving.</span></>}
      lede="Lenders cannot underwrite unverified claims. SHIPLOOP proposes a continuous, sensor-based measurement baseline whose savings are checked by an independent, accredited verifier before any repayment is released."
    >
      {/* Conditions → baseline → verifier, and the four levels of a saving */}
      <Deferred minHeight={900} timeout={1400}><MeasurementNetwork /></Deferred>

      {/* Pipeline */}
      <div ref={auto.ref} {...auto.hoverProps} className="ui-card mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="ui-card-title">From sensor reading to repayment</h3>
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <StatusBadge kind="proposed" label="SHIPLOOP role" />
            <StatusBadge kind="confirmed" label="Independent party" />
          </div>
        </div>
        <div className="mt-5">
          <StageRail stages={PIPELINE.map(p => ({ key: p.key, label: p.label, sub: p.sub }))} active={stage} onSelect={i => { auto.hold(); setStage(i); }} idPrefix="mv" ariaLabel="Measurement and verification steps" playing={auto.playing} />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={s.key}
            id="mv-panel"
            role="tabpanel"
            aria-labelledby={`mv-tab-${stage}`}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="mt-5 grid gap-4 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,0.8fr)] items-start rounded-lg border border-line bg-ink-950/50 p-4"
          >
            <span className="inline-flex w-10 h-10 items-center justify-center rounded-lg border border-line-strong text-accent"><s.Icon className="w-5 h-5" aria-hidden /></span>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-display text-[16px] font-bold text-fg">{String(stage + 1).padStart(2, '0')} · {s.label}</h4>
                {s.source && <SourceButton evidenceId={s.source} />}
              </div>
              <p className="mt-1 text-[14px] leading-relaxed text-fg-muted">{s.body}</p>
            </div>
            <dl className="grid gap-2 text-[13px]">
              <div><dt className="ui-label">Who does it</dt><dd className="mt-0.5 flex items-center gap-2 text-fg">{s.who}</dd></div>
              <div><dt className="ui-label">Output</dt><dd className="mt-0.5 text-fg">{s.output}</dd></div>
              <div><dt className="sr-only">Role</dt><dd><StatusBadge kind={s.role === 'shiploop' ? 'proposed' : s.role === 'shared' ? 'potential' : 'confirmed'} label={s.role === 'shiploop' ? 'SHIPLOOP role (proposed)' : s.role === 'shared' ? 'Agreed jointly' : 'Not SHIPLOOP'} /></dd></div>
            </dl>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <ChartCard
          title="Normalised fuel profile — before and after"
          subtitle={<>Daily fuel burn, tonnes per day, normalised for weather (ISO 19030-style). Illustrative sample data for the base-case ship. <SourceButton evidenceId="VERIFICATION-001" /></>}
          legend={<Legend items={[{ label: 'Baseline (expected without retrofit)', color: CHART.divDown, kind: 'line' }, { label: 'Measured after retrofit', color: CHART.slot3, kind: 'line' }]} />}
          table={{ caption: 'Sample telemetry', columns: ['Voyage day', 'Baseline t/day', 'Actual t/day', 'Saving t/day', 'Wind kn'], rows: data.map(d => [`Day ${d.day}`, d.baselineTonnes.toFixed(1), d.postRetrofitTonnes.toFixed(1), d.gap.toFixed(1), d.windKnots]) }}
          footer={<span>Inspected point: <strong className="text-fg font-medium">voyage day {cur.day}</strong> — baseline {cur.baselineTonnes} t/day, actual {cur.postRetrofitTonnes} t/day, saving {cur.gap.toFixed(1)} t/day ({((cur.gap / cur.baselineTonnes) * 100).toFixed(1)}%). Average across the sample: {(meanSaving * 100).toFixed(1)}%.</span>}
        >
          <div className="h-[250px]">
            <WhenVisible>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} onMouseMove={st => { if (st && typeof st.activeTooltipIndex === 'number') setPoint(st.activeTooltipIndex); }}>
                  <CartesianGrid vertical={false} stroke={CHART.grid} />
                  <XAxis dataKey="day" tickFormatter={v => `D${v}`} tick={tickStyle} axisLine={axisLine} tickLine={false} />
                  <YAxis domain={[28, 38]} allowDataOverflow tick={tickStyle} axisLine={false} tickLine={false} width={34} />
                  <Tooltip cursor={{ stroke: CHART.axis }} content={({ active, payload, label }) => active && payload?.length ? (
                    <TooltipBox title={`Voyage day ${label}`} rows={[
                      { label: 'baseline t/day', value: String(payload[0].payload.baselineTonnes), color: CHART.divDown },
                      { label: 'actual t/day', value: String(payload[0].payload.postRetrofitTonnes), color: CHART.slot3 },
                      { label: 'saved t/day', value: String(payload[0].payload.gap) },
                    ]} />
                  ) : null} />
                  <Area type="monotone" dataKey="postRetrofitTonnes" stackId="b" stroke="none" fill="transparent" isAnimationActive={false} />
                  <Area type="monotone" dataKey="gap" stackId="b" stroke="none" fill={CHART.slot3} fillOpacity={0.12} isAnimationActive={!reduce} />
                  <Line type="monotone" dataKey="baselineTonnes" stroke={CHART.divDown} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={!reduce} />
                  <Line type="monotone" dataKey="postRetrofitTonnes" stroke={CHART.slot3} strokeWidth={2} dot={{ r: 2.5, fill: CHART.slot3 }} isAnimationActive={!reduce} />
                </ComposedChart>
              </ResponsiveContainer>
            </WhenVisible>
          </div>
        </ChartCard>

        <div className="ui-card flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h3 className="ui-card-title">Verification record</h3>
            <StatusBadge kind="illustrative" label="Illustrative sample" />
          </div>
          <dl className="mt-4 divide-y divide-line rounded-lg border border-line text-[13px]">
            {[
              ['Record ID', 'SL-VER-849201 (sample)'],
              ['Asset', 'DEMO-001 · Panamax bulk carrier'],
              ['Baseline consumption', `${params.annualFuelConsumption.toLocaleString('en-IN')} t / yr`],
              ['Post-retrofit consumption', `${result.postRetrofitFuelConsumptionTonnes.toLocaleString('en-IN')} t / yr`],
              ['Measured efficiency', `${params.efficiencyImprovementPercent.toFixed(1)}%`],
              ['Savings value', `₹${result.grossAnnualSavingsINR.toFixed(2)} Cr / yr`],
              ['Verifier', 'Accredited independent verifier — e.g. a classification society (no partnership implied)'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-fg-muted shrink-0">{k}</dt><dd className={`text-[13px] text-right text-fg ${k === 'Verifier' ? 'text-[12.5px] leading-snug max-w-[16rem]' : 'ui-figure'}`}>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-auto pt-4 text-[12.5px] leading-relaxed text-fg-muted">
            In SHIPLOOP’s proposal, an escrow trustee releases each instalment to the lender once the independent verification statement is accepted under the financing contract. SHIPLOOP provides the data workflow; it does not certify savings, approve loans or move money.
          </p>
        </div>
      </div>
    </SectionShell>
  );
};
