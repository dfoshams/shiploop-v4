import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { PlayCircle, Sliders, X } from 'lucide-react';
import { SimulationParams, SimulationResult } from '../types';
import { DEMO_DATA } from '../data/demoData';
import {
  AnalysisOptions, DEFAULT_ANALYSIS, SCENARIO_LABEL, analyseFinancingMatrix, analyseFinancingStructures,
  analyseProject, analyseScenarios, analyseSensitivity, screenProject,
} from '../logic/projectAnalysis';
import { PaybackCurvePanel } from './PaybackCurvePanel';
import { CarbonComplianceCalculator } from './CarbonComplianceCalculator';
import { CalculatorInputs } from './calculator/CalculatorInputs';
import { LiveSummary } from './calculator/LiveSummary';
import { CumulativeCashChart } from './calculator/charts/CumulativeCashChart';
import { FuelComparisonChart } from './calculator/charts/FuelComparisonChart';
import { AnnualCashChart } from './calculator/charts/AnnualCashChart';
import { ScenarioChart } from './calculator/charts/ScenarioChart';
import { SensitivityChart } from './calculator/charts/SensitivityChart';
import { FinancingComparison } from './calculator/FinancingComparison';
import { FinancingStructure } from './calculator/FinancingStructure';
import { VesselComparison } from './calculator/VesselComparison';
import { AssumptionsPanel } from './calculator/AssumptionsPanel';
import { buildAssumptions } from './calculator/assumptions';
import { MoneyFlow } from './calculator/MoneyFlow';
import { BeforeAfter } from './calculator/BeforeAfter';
import { Deferred } from './ux/Deferred';

interface VesselSimulatorProps {
  params: SimulationParams;
  onParamsChange: (newParams: SimulationParams) => void;
  result: SimulationResult;
  options?: AnalysisOptions;
  onOptionsChange?: (o: AnalysisOptions) => void;
  onOpenReport?: () => void;
  presetId?: string;
  onPresetChange?: (id: string) => void;
  isPresentationMode?: boolean;
  replayTrigger?: number;
  isPaused?: boolean;
}

const STEPS = [
  { id: 'calc-step-vessel', n: 1, label: 'Vessel profile' },
  { id: 'calc-step-retrofit', n: 2, label: 'Retrofit configuration' },
  { id: 'calc-step-finance', n: 3, label: 'Financial structure' },
  { id: 'calc-results', n: 4, label: 'Live results' },
];

/** Which step is in view: the last step whose top has passed 45% of the screen. */
function useActiveStep() {
  const [active, setActive] = useState(1);
  React.useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const line = window.innerHeight * 0.45;
      let a = 1;
      for (const s of STEPS.slice(0, 3)) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= line) a = s.n;
      }
      const analysis = document.getElementById('calc-analysis');
      if (analysis && analysis.getBoundingClientRect().top <= line) a = 4;
      setActive(prev => (prev === a ? prev : a));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, []);
  return active;
}

const JUMPS = [
  { id: 'calc-inputs', label: 'Inputs' },
  { id: 'calc-results', label: 'Results' },
  { id: 'calc-analysis', label: 'Analysis' },
  { id: 'calc-scenarios', label: 'Scenarios' },
  { id: 'calc-financing', label: 'Financing' },
  { id: 'calc-assumptions', label: 'Assumptions' },
];

/**
 * Retrofit calculator — the centrepiece of SHIPLOOP. Inputs on the left, a live
 * summary on the right, the full analysis below. Every figure comes from the
 * core model (calculateSimulation) via the project analysis layer.
 */
export const VesselSimulator: React.FC<VesselSimulatorProps> = ({
  params, onParamsChange, result, options: optionsProp, onOptionsChange, onOpenReport, presetId: presetProp, onPresetChange, replayTrigger = 0,
}) => {
  const reduce = useReducedMotion();
  const [localPreset, setLocalPreset] = useState<string>('panamax-bulk');
  const presetId = presetProp ?? localPreset;
  const setPresetId = onPresetChange ?? setLocalPreset;
  const [localOptions, setLocalOptions] = useState<AnalysisOptions>(DEFAULT_ANALYSIS);
  const [showReplay, setShowReplay] = useState(false);
  const options = optionsProp ?? localOptions;
  const setOptions = onOptionsChange ?? setLocalOptions;

  React.useEffect(() => { setPresetId('panamax-bulk'); }, [replayTrigger]);

  const applyPreset = (id: string) => {
    const preset = DEMO_DATA.vesselPresets.find(p => p.id === id);
    if (!preset) return;
    setPresetId(id);
    onParamsChange({
      ...params,
      annualFuelConsumption: preset.annualFuelTonnes,
      fuelPricePerTonneINR: preset.fuelPricePerTonneINR,
      operatingDays: preset.operatingDaysPerYear,
      retrofitCostINR: preset.typicalRetrofitCostINR,
      efficiencyImprovementPercent: preset.expectedEfficiencyPercent,
    });
  };

  const reset = () => {
    setPresetId('panamax-bulk');
    setOptions(DEFAULT_ANALYSIS);
    onParamsChange(DEMO_DATA.defaultSimulationParams);
  };

  const analysis = useMemo(() => analyseProject(params, options), [params, options]);
  const screening = useMemo(() => screenProject(analysis), [analysis]);
  const scenarios = useMemo(() => analyseScenarios(params, options), [params, options]);
  const sensitivity = useMemo(() => analyseSensitivity(params, options), [params, options]);
  const matrix = useMemo(() => analyseFinancingMatrix(params), [params]);
  const structures = useMemo(() => analyseFinancingStructures(params, options), [params, options]);
  const assumptions = useMemo(() => buildAssumptions(params, analysis), [params, analysis]);

  const jump = (id: string) => {
    const el = document.getElementById(id);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 128, behavior: reduce ? 'auto' : 'smooth' });
  };
  const activeStep = useActiveStep();
  const preset = DEMO_DATA.vesselPresets.find(p => p.id === presetId);
  const spec = [
    { k: 'Annual fuel', v: `${params.annualFuelConsumption.toLocaleString('en-IN')} t` },
    { k: 'Fuel price', v: `₹${params.fuelPricePerTonneINR.toLocaleString('en-IN')} / t` },
    { k: 'Days at sea', v: `${params.operatingDays}` },
    { k: 'Retrofit CAPEX', v: `₹${params.retrofitCostINR} Cr` },
    { k: 'Fuel saving', v: `${params.efficiencyImprovementPercent}%` },
  ];

  return (
    <section id="simulator" className="calc-root py-16 sm:py-20 border-t border-line relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">

        {/* Header */}
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-[12px] font-medium text-accent">
              <Sliders className="w-3.5 h-3.5" aria-hidden /> Retrofit calculator · the same model that drives the story
            </div>
            <h2 className="mt-2 text-3xl sm:text-[2.6rem] font-bold text-fg tracking-tight leading-[1.08]">Evaluate a retrofit, end to end</h2>
            <p className="mt-2 max-w-2xl text-[15px] text-fg-muted leading-relaxed">
              Describe the vessel, the retrofit and the financing. Fuel savings, cash flows, payback and lender coverage recalculate as you type.
            </p>
          </div>
          <nav aria-label="Calculator sections" className="flex flex-wrap gap-1.5">
            {JUMPS.map(j => (
              <button key={j.id} type="button" onClick={() => jump(j.id)} className="calc-jump">{j.label}</button>
            ))}
          </nav>
        </header>

        {/* The vessel's figures, carried over from the story — live */}
        <div className="calc-spec mt-7" aria-label="Your vessel">
          <div className="calc-spec-head">
            <span className="calc-step-kicker">Your vessel</span>
            <span className="text-[12.5px] text-fg">{preset ? `${preset.name} · ${preset.dwt.toLocaleString('en-IN')} DWT` : 'Custom vessel'}</span>
          </div>
          <dl className="calc-spec-row">
            {spec.map(c => <div key={c.k}><dt>{c.k}</dt><dd>{c.v}</dd></div>)}
          </dl>
          <div className="calc-legend" aria-label="Kinds of value">
            <span className="calc-tag is-input">Your assumptions</span>
            <span className="calc-tag is-calc">Calculated by the model</span>
            <span className="calc-tag is-verified">Externally verified — none yet; a prototype has no measured data</span>
          </div>
        </div>

        {/* Steps 1–4 */}
        <nav className="calc-rail" aria-label="Calculator steps">
          {STEPS.map(st => (
            <button key={st.id} type="button" aria-current={activeStep === st.n ? 'step' : undefined}
              onClick={() => jump(st.n === 4 && window.innerWidth >= 1024 ? 'calc-analysis' : st.id)}
              className={`calc-rail-step ${activeStep === st.n ? 'is-active' : activeStep > st.n ? 'is-done' : ''}`}>
              <span className="font-mono">{String(st.n).padStart(2, '0')}</span>{st.label}
            </button>
          ))}
        </nav>

        {/* Split screen: steps 1–3 | step 4 live results */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-6 items-start">
          <div id="calc-inputs" className="calc-panel">
            <CalculatorInputs
              params={params}
              onParamsChange={onParamsChange}
              options={options}
              onOptionsChange={setOptions}
              presetId={presetId}
              onPreset={applyPreset}
            />
          </div>
          <div id="calc-results" className="lg:sticky lg:top-[7.5rem]">
            <div className="calc-step-head calc-step-head-results">
              <span className="calc-step-num" aria-hidden>04</span>
              <div>
                <div className="flex flex-wrap items-center gap-2"><span className="calc-step-kicker">Step 4</span><span className="calc-tag is-calc">Calculated by the model</span></div>
                <h3 className="calc-step-title">Live results</h3>
              </div>
            </div>
            <LiveSummary
              analysis={analysis}
              screening={screening}
              scenarioLabel={SCENARIO_LABEL[params.scenario]}
              onOpenReport={() => onOpenReport?.()}
              onReset={reset}
            />
          </div>
        </div>

        {/* The money in motion, and the vessel before and after — both from the live model */}
        <div id="calc-flow" className="mt-10 grid grid-cols-1 gap-4">
          <Deferred minHeight={640} timeout={900}><MoneyFlow params={params} result={result} /></Deferred>
          <Deferred minHeight={720} timeout={1100}><BeforeAfter params={params} result={result} run={analysis.run} /></Deferred>
        </div>

        {/* Detailed analysis and the remaining cards mount in their own idle-time tasks */}
        <Deferred minHeight={1500} timeout={1300} id="calc-analysis">
        {/* Detailed analysis */}
        <div id="calc-analysis" className="mt-14 scroll-mt-32">
          <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
            <h3 className="text-xl sm:text-2xl font-bold text-fg tracking-tight">Explore the results</h3>
            <span className="text-[12.5px] text-fg-muted">Every chart is drawn from the inputs above · switch any chart to a table</span>
          </div>
          <CumulativeCashChart analysis={analysis} height={280} />
          <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <FuelComparisonChart run={analysis.run} baselineTonnes={params.annualFuelConsumption} />
            <AnnualCashChart analysis={analysis} />
            <ScenarioChart id="calc-scenarios" scenarios={scenarios} active={params.scenario} />
            <SensitivityChart base={sensitivity.base} rows={sensitivity.rows} lifetime={options.lifetimeYears} />
          </div>
          <div className="mt-4">
            <FinancingComparison
              id="calc-financing"
              matrix={matrix}
              structures={structures}
              currentRate={params.interestRateAnnualPercent ?? 0}
              currentTerm={params.financingDurationYears}
              currentLtv={params.financingPercentage}
              lifetime={options.lifetimeYears}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4">
          <FinancingStructure params={params} result={result} />
          <VesselComparison params={params} run={analysis.run} />

          {/* Animated repayment replay (existing visualisation) */}
          <div className="calc-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="calc-card-title">Repayment replay</h3>
                <p className="mt-0.5 text-[12.5px] text-fg-muted">An animated, year-by-year replay of savings, outstanding financing and owner value.</p>
              </div>
              <button id="btn-view-payback-curve" type="button" onClick={() => setShowReplay(s => !s)} className="calc-btn-secondary">
                {showReplay ? <><X className="w-4 h-4" aria-hidden /> Close replay</> : <><PlayCircle className="w-4 h-4" aria-hidden /> Play repayment replay</>}
              </button>
            </div>
            {showReplay && (
              <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="mt-4">
                <PaybackCurvePanel params={params} result={result} onClose={() => setShowReplay(false)} />
              </motion.div>
            )}
          </div>

          {/* Optional regulatory layer (existing module) */}
          <CarbonComplianceCalculator params={params} result={result} />

          <AssumptionsPanel rows={assumptions} />
        </div>
        </Deferred>
      </div>
    </section>
  );
};
