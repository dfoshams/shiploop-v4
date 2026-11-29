import React, { useEffect, useRef } from 'react';
import { animate, motion, useReducedMotion, useTransform, type MotionValue } from 'motion/react';
import { ArrowDown, ArrowRight } from 'lucide-react';
import type { SimulationParams, SimulationResult } from '../types';
import { DEMO_DATA } from '../data/demoData';
import { director, type StageFrame } from '../stage/director';
import { EASE_OUT, usePinProgress, useStageFrames } from './kit';
import { Magnetic } from './Magnetic';
import { useProgressRange } from '../components/ux/useProgressRange';
import { AnimatedNumber } from '../components/ux/AnimatedNumber';

/* The opening: on first load the stage plays an establishing sequence (director.intro: high and dark →
   light develops → the camera descends beside the ship → the rotors appear as a preview). Scrolling then
   dollies in while the preview fades — the story starts from the ship as it is today. */
const FRAMES: StageFrame[] = [
  { at: 0, state: { cam: [-205, 9, 300], target: [-62, 21, 0], fov: 32, mood: 0, rotors: 0, spin: 0, smoke: 0.8, ring: 0, ringStep: 0, wind: 0, opacity: 1, glow: 0, drift: 1, speed: 1, ghost: 1, retrofit: 0, orbit: 0 } },
  { at: 0.55, state: { ghost: 0.35 } },
  { at: 1, state: { cam: [-150, 12, 190], target: [-55, 19, 0], fov: 32, ghost: 0 } },
];

const isBaseCase = (p: SimulationParams) => {
  const d = DEMO_DATA.defaultSimulationParams;
  return p.annualFuelConsumption === d.annualFuelConsumption && p.fuelPricePerTonneINR === d.fuelPricePerTonneINR &&
    p.retrofitCostINR === d.retrofitCostINR && p.efficiencyImprovementPercent === d.efficiencyImprovementPercent && p.scenario === d.scenario;
};

/** 00 · Opening — the vessel crosses at dusk; the SHIPLOOP promise. */
export const Opening: React.FC<{ params: SimulationParams; result: SimulationResult; onExplore: () => void; onModel: () => void }> = ({ params, result, onExplore, onModel }) => {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const p = usePinProgress(ref);
  useStageFrames(ref, 'intro', FRAMES);
  const textY = useTransform(p, [0, 1], reduce ? [0, 0] : [0, -60]);
  // the establishing shot plays once the 3D stage is ready (skipped with reduced motion)
  useEffect(() => {
    if (reduce) { director.intro = 1; return; }
    let ctl: ReturnType<typeof animate> | null = null;
    const start = () => { if (director.intro >= 1) return; ctl = animate(0, 1, { duration: 3.8, ease: 'linear', onUpdate: v => { director.intro = v; } }); };
    window.addEventListener('shiploop:stage-ready', start, { once: true });
    const skip = () => { ctl?.stop(); director.intro = 1; };
    window.addEventListener('wheel', skip, { once: true, passive: true });
    window.addEventListener('touchmove', skip, { once: true, passive: true });
    return () => { ctl?.stop(); window.removeEventListener('shiploop:stage-ready', start); window.removeEventListener('wheel', skip); window.removeEventListener('touchmove', skip); };
  }, [reduce]);
  const textOpacity = useProgressRange(p, [0.15, 0.62], [1, 0]);
  const statsOpacity = useProgressRange(p, [0.05, 0.4], [1, 0]);
  const cueOpacity = useProgressRange(p, [0, 0.12], [1, 0]);
  const base = isBaseCase(params);

  const rise = (d: number) => (reduce ? {} : { initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.9, ease: EASE_OUT, delay: d } });
  const lines = ['Turn fuel', 'savings into', 'financing.'];

  return (
    <section ref={ref} id="intro" aria-label="SHIPLOOP — turn fuel savings into financing" className="story-pin h-[190vh] max-sm:h-[165vh]">
      <div className="story-sticky">
        <div className="hero-scrim" aria-hidden />
        <motion.div style={{ y: textY, opacity: textOpacity }} className="hero-copy">
          <motion.p {...rise(0.05)} className="hero-eyebrow">
            <span className="hero-mark" aria-hidden><span /></span>
            SHIPLOOP <span className="text-fg-subtle">·</span> Retrofit decision &amp; financing platform
          </motion.p>
          <h1 className="display-hero" aria-label="Turn fuel savings into financing.">
            {lines.map((l, i) => <HeroLine key={l} text={l} i={i} p={p} reduce={!!reduce} />)}
          </h1>
          <motion.p className="hero-lede">
            A smarter way to evaluate maritime efficiency retrofits, model their financial value and connect verified savings with financing.
          </motion.p>
          <motion.div {...rise(0.68)} className="mt-7 flex flex-wrap items-center gap-3">
            <Magnetic>
              <button type="button" onClick={onExplore} className="btn-primary" id="hero-explore">
                Explore SHIPLOOP <ArrowDown className="w-4 h-4" aria-hidden />
              </button>
            </Magnetic>
            <Magnetic strength={7}>
              <button type="button" onClick={onModel} className="btn-ghost" id="hero-model">
                Explore the financial model <ArrowRight className="w-4 h-4" aria-hidden />
              </button>
            </Magnetic>
          </motion.div>
          <motion.p {...rise(0.8)} className="mt-4 text-[13px] text-fg-muted">In plain words: a ship’s green upgrade, paid for by the fuel it saves.</motion.p>
        </motion.div>

        <motion.div style={{ opacity: statsOpacity }} className="hero-stats">
          <dl className="hero-stats-row">
            <div>
              <dt>Fuel cost saved per year</dt>
              <dd><AnimatedNumber value={result.grossAnnualSavingsINR} format={v => `₹${v.toFixed(2)} Cr`} /></dd>
            </div>
            <div>
              <dt>Retrofit investment</dt>
              <dd><AnimatedNumber value={params.retrofitCostINR} format={v => `₹${v.toFixed(params.retrofitCostINR % 1 ? 1 : 0)} Cr`} /></dd>
            </div>
            <div>
              <dt>Simple payback</dt>
              <dd><AnimatedNumber value={result.retrofitPaybackYears} format={v => `${v.toFixed(1)} yrs`} /></dd>
            </div>
          </dl>
          <p className="hero-stats-note">
            {base ? 'Base case: Panamax bulk carrier, 75,000 DWT, four Flettner rotors · expected scenario' : 'Your scenario from the calculator'} · modelled, not measured
          </p>
        </motion.div>

        <motion.div style={{ opacity: cueOpacity }} className="hero-cue" aria-hidden>
          <span>Scroll to follow the voyage</span>
          <span className="hero-cue-line"><span /></span>
        </motion.div>
      </div>
    </section>
  );
};

/** A headline line: letters rise out of a mask on load (staggered), and lines part at different speeds on scroll. */
const HeroLine: React.FC<{ text: string; i: number; p: MotionValue<number>; reduce: boolean }> = ({ text, i, p, reduce }) => {
  const y = useTransform(p, [0, 1], reduce ? [0, 0] : [0, -(40 + i * 46)]);
  return (
    <motion.span className="mask-line" aria-hidden style={{ y }}>
      {i === 2 ? (
        // gradient text cannot be split per letter (background-clip), so the accent line rises as one
        <motion.span className="block hero-accent" initial={reduce ? false : { y: '108%' }} animate={{ y: '0%' }} transition={{ duration: 1.1, ease: EASE_OUT, delay: 0.62 }}>{text}</motion.span>
      ) : (
      <span className="block">
        {[...text].map((ch, k) => (
          <motion.span
            key={k}
            className="inline-block"
            initial={reduce ? false : { y: '108%', rotate: 6 }}
            animate={{ y: '0%', rotate: 0 }}
            transition={{ duration: 0.95, ease: EASE_OUT, delay: 0.2 + i * 0.16 + k * 0.022 }}
          >
            {ch === ' ' ? '\u00a0' : ch}
          </motion.span>
        ))}
      </span>
      )}
    </motion.span>
  );
};
