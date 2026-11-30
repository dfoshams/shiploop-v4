import React, { useRef } from 'react';
import { motion, useReducedMotion, useTransform } from 'motion/react';
import { ArrowUp, BookOpen, Calculator, Coins, Gauge, Leaf } from 'lucide-react';
import type { SimulationParams, SimulationResult } from '../types';
import type { StageFrame } from '../stage/director';
import { StageLabel } from '../stage/VesselStage';
import { CLOSING } from '../data/storyContent';
import { MERGED_LINES, chapterNum } from '../data/storyGuide';
import { Beat, Kicker, usePinProgress, useStageFrames } from './kit';
import { Magnetic } from './Magnetic';
import { useProgressRange } from '../components/ux/useProgressRange';
import { gsap, SplitText } from '../motion/gsap';
import { useGsap } from '../motion/useGsap';
import { SCRUB } from '../motion/tokens';
import { AnimatedNumber } from '../components/ux/AnimatedNumber';

/* The finale circles the ship (orbit) as night gives way to dawn; the retrofit is in service, so the exhaust is
   the baseline reduced by exactly the modelled fuel saving — lighter, never gone. */
const FRAMES: StageFrame[] = [
  { at: 0, state: { opacity: 0, mood: 1.35, rotors: 1, spin: 1, smoke: 0.8, retrofit: 0, ring: 0, ringStep: 6, glow: 0, wind: 0, cam: [270, 22, 200], target: [0, 16, 0], fov: 34, speed: 1, drift: 0.5, orbit: 0, ghost: 0 } },
  { at: 0.05, state: { opacity: 1 } },
  { at: 0.2, state: { cam: [215, 30, 205], orbit: 18 } },
  { at: 0.34, state: { ring: 0.85, cam: [150, 70, 220], target: [0, 12, 0], orbit: 40, retrofit: 0.4 } },
  { at: 0.52, state: { glow: 1, retrofit: 1, mood: 2, cam: [165, 36, 215], target: [-10, 16, 0], orbit: 72 } },
  { at: 0.72, state: { ring: 0, cam: [250, 34, 260], orbit: 110 } },
  { at: 1, state: { cam: [520, 150, 610], target: [0, 10, 0], glow: 0.7, fov: 34, orbit: 150 } },
];

const ICONS = { money: Coins, planet: Leaf, efficiency: Gauge } as const;

/** 15 · Finale — the same ship returns at dawn, more efficient. */
export const ClosingVoyage: React.FC<{
  params: SimulationParams;
  result: SimulationResult;
  onRestart: () => void;
  onGoToSimulator: () => void;
  onOpenSources: () => void;
}> = ({ params, result, onRestart, onGoToSimulator, onOpenSources }) => {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const p = usePinProgress(ref);
  useStageFrames(ref, 'closing', FRAMES);
  const finaleRef = useRef<HTMLHeadingElement>(null);
  // The final headline assembles letter by letter as the visitor scrolls (GSAP SplitText, scrubbed)
  useGsap(finaleRef, reduced => {
    const section = ref.current;
    if (reduced || !section || !finaleRef.current) return;
    const split = SplitText.create(finaleRef.current, { type: 'lines,chars', mask: 'lines' });
    const at = (f: number) => () => `top+=${Math.max(1, section.offsetHeight - window.innerHeight) * f} top`;
    gsap.from(split.chars, { yPercent: 115, rotate: 6, opacity: 0, stagger: 0.012, ease: 'power3.out', scrollTrigger: { trigger: section, start: at(0.785), end: at(0.9), scrub: SCRUB } });
    const word = section.querySelector('.brand-reveal-word');
    if (word) {
      const w = SplitText.create(word, { type: 'chars', aria: 'hidden' });
      gsap.from(w.chars, { opacity: 0, yPercent: 70, stagger: { each: 0.05, from: 'center' }, ease: 'expo.out', scrollTrigger: { trigger: section, start: at(0.92), end: at(0.975), scrub: SCRUB } });
    }
  }, []);
  const dataLabel = useProgressRange(p, [0.3, 0.35, 0.5, 0.55], [0, 1, 1, 0]);
  const glowLabel = useProgressRange(p, [0.42, 0.47, 0.6, 0.64], [0, 1, 1, 0]);

  return (
    <section ref={ref} id="closing" data-stops="0.1,0.28,0.47,0.67,0.9" aria-label="A better tomorrow starts at sea" className="story-pin closing-pin h-[620vh] max-sm:h-[520vh]">
      <div className="story-sticky">
        <div className="scene-scrim scene-scrim-left" aria-hidden />

        <Beat p={p} from={0.04} to={0.2} className="beat-left">
          <Kicker num={chapterNum('closing')}>Finale</Kicker>
          <h2 className="display-lg mt-5">{CLOSING.opening}</h2>
          <p className="story-body mt-5 text-[1.05rem]">{CLOSING.today}</p>
          <ul className="closing-tags mt-5">
            {CLOSING.todayItems.map(t => <li key={t}>{t}</li>)}
          </ul>
        </Beat>

        <Beat p={p} from={0.18} to={0.38} className="beat-left">
          <h2 className="display-md">{CLOSING.connects}</h2>
          <ol className="closing-list mt-6">
            {CLOSING.transforms.map((t, i) => <Transform key={t} p={p} i={i} text={t} />)}
          </ol>
        </Beat>
        <StageLabel anchor="rotor2" opacity={dataLabel}>
          <span className="stage-label-k">Measured · verified · financed</span>
          <span className="stage-label-v">Data around the retrofit</span>
        </StageLabel>

        <Beat p={p} from={0.36} to={0.58} className="beat-left">
          <p className="story-tag"><span className="story-dot story-dot-good" />Your modelled scenario</p>
          <h2 className="display-md mt-4">The vessel becomes more efficient — and its savings become visible.</h2>
          <dl className="closing-figures mt-6">
            <div><dt>Fuel saved</dt><dd><AnimatedNumber value={result.annualFuelSavedTonnes} format={v => `${Math.round(v).toLocaleString('en-IN')} t / yr`} /></dd></div>
            <div><dt>CO₂ avoided</dt><dd><AnimatedNumber value={result.emissionsAvoidedCO2eTonnes} format={v => `${Math.round(v).toLocaleString('en-IN')} t / yr`} /></dd></div>
            <div><dt>Fuel cost saved</dt><dd><AnimatedNumber value={result.grossAnnualSavingsINR} format={v => `₹${v.toFixed(2)} Cr / yr`} /></dd></div>
            <div><dt>Owner benefit, 10 years</dt><dd><AnimatedNumber value={result.tenYearCumulativeNetOwnerBenefitINR} format={v => `₹${v.toFixed(2)} Cr`} /></dd></div>
          </dl>
          <p className="mt-4 text-[12.5px] leading-relaxed text-fg-subtle max-w-md">
            Modelled from the calculator ({params.efficiencyImprovementPercent}% fuel saving, ₹{params.retrofitCostINR} Cr retrofit) — not measured. Emissions are reduced, not eliminated; the exhaust in the scene is lightened by the same modelled share.
          </p>
        </Beat>
        <StageLabel anchor="waterline" opacity={glowLabel} className="stage-label-good">
          <span className="stage-label-k">Less fuel burned</span>
          <span className="stage-label-v">−{result.annualFuelSavedTonnes.toLocaleString('en-IN')} t / yr (modelled)</span>
        </StageLabel>

        <Beat p={p} from={0.56} to={0.78} className="beat-wide beat-bottom">
          <p className="story-tag">{CLOSING.course}</p>
          <div className="outcome-grid mt-5">
            {CLOSING.outcomes.map((o, i) => {
              const Icon = ICONS[o.key as keyof typeof ICONS];
              return <Outcome key={o.key} p={p} i={i} icon={<Icon className="w-5 h-5" aria-hidden />} title={o.title} body={o.body} />;
            })}
          </div>
        </Beat>

        <Beat p={p} from={0.76} to={1} className="beat-center finale" interactive>
          <h2 ref={finaleRef} className="display-finale">
            {CLOSING.finale.map((l, i) => <span key={l} className={`block ${i === 2 ? 'finale-accent' : ''}`}>{l}</span>)}
          </h2>
          <Signoff p={p} />
          <BrandReveal p={p} />
          <Ctas p={p} onGoToSimulator={onGoToSimulator} onOpenSources={onOpenSources} onRestart={onRestart} />
        </Beat>
      </div>
    </section>
  );
};

type P = ReturnType<typeof usePinProgress>;

const Transform: React.FC<{ p: P; i: number; text: string }> = ({ p, i, text }) => {
  const s = 0.21 + i * 0.025;
  const o = useProgressRange(p, [s, s + 0.03], [0.2, 1]);
  const x = useProgressRange(p, [s, s + 0.03], [-10, 0]);
  return <motion.li style={{ opacity: o, x }}><span className="font-mono text-accent">{i + 1}</span>{text}</motion.li>;
};

const Outcome: React.FC<{ p: P; i: number; icon: React.ReactNode; title: string; body: string }> = ({ p, i, icon, title, body }) => {
  const s = 0.58 + i * 0.03;
  const o = useProgressRange(p, [s, s + 0.04], [0, 1]);
  const y = useProgressRange(p, [s, s + 0.04], [24, 0]);
  return (
    <motion.article style={{ opacity: o, y }} className="outcome-card">
      <span className="outcome-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{body}</p>
    </motion.article>
  );
};

const FinaleLine: React.FC<{ p: P; i: number; text: string; reduce: boolean }> = ({ p, i, text, reduce }) => {
  const s = 0.79 + i * 0.03;
  const o = useProgressRange(p, [s, s + 0.03], [0, 1]);
  const y = useProgressRange(p, [s, s + 0.04], [40, 0]);
  return (
    <span className="mask-line" aria-hidden>
      <motion.span className={`block ${i === 2 ? 'hero-accent' : ''}`} style={{ opacity: o, y: reduce ? 0 : y }}>{text}</motion.span>
    </span>
  );
};

const Signoff: React.FC<{ p: P }> = ({ p }) => {
  const o = useProgressRange(p, [0.89, 0.92], [0, 1]);
  return (
    <motion.div style={{ opacity: o }} className="mt-6 space-y-2">
      <p className="text-center text-[1.05rem] text-fg">{CLOSING.signoff}</p>
      <p className="mx-auto max-w-2xl text-center text-[13.5px] leading-relaxed text-fg-muted">{MERGED_LINES.takeaway} The vessel does not need to delay until balance sheets permit — the verified savings finance the conversion.</p>
    </motion.div>
  );
};

const BrandReveal: React.FC<{ p: P }> = ({ p }) => {
  const o = useProgressRange(p, [0.92, 0.96], [0, 1]);
  const ls = useProgressRange(p, [0.92, 0.98], [0.5, 0.18]);
  const letterSpacing = useTransform(ls, x => `${x}em`);
  return (
    <motion.div style={{ opacity: o }} className="brand-reveal">
      <span className="hero-mark hero-mark-lg" aria-hidden><span /></span>
      <span className="sr-only">SHIPLOOP</span>
      <motion.span style={{ letterSpacing }} className="brand-reveal-word" aria-hidden>SHIP<span>LOOP</span></motion.span>
      <span className="brand-reveal-tag">Finance the transition · from the energy it saves</span>
    </motion.div>
  );
};

const Ctas: React.FC<{ p: P; onGoToSimulator: () => void; onOpenSources: () => void; onRestart: () => void }> = ({ p, onGoToSimulator, onOpenSources, onRestart }) => {
  const o = useProgressRange(p, [0.94, 0.97], [0, 1]);
  return (
    <motion.div style={{ opacity: o }} className="mt-8 flex flex-col items-center gap-5">
      <div className="flex flex-wrap justify-center gap-3">
        <Magnetic><button type="button" onClick={onGoToSimulator} className="btn-primary"><Calculator className="w-4 h-4" aria-hidden /> Run another simulation</button></Magnetic>
        <button type="button" onClick={onOpenSources} className="btn-ghost"><BookOpen className="w-4 h-4" aria-hidden /> Sources &amp; evidence</button>
        <button type="button" onClick={onRestart} className="btn-ghost"><ArrowUp className="w-4 h-4" aria-hidden /> Back to the start</button>
      </div>
      <p className="max-w-2xl text-center text-[12px] leading-relaxed text-fg-subtle">
        <strong className="font-semibold text-fg-muted">Demonstration prototype.</strong> Developed for a university innovation showcase. Financial models, equipment performance figures and policy links use simulated or illustrative values for demonstration. Real-world deployment would require independent verification, engineering approval and bilateral lending agreements. The vessel scene is illustrative: after the retrofit its exhaust is lightened by the modelled fuel saving — reduced, not eliminated.
      </p>
    </motion.div>
  );
};
