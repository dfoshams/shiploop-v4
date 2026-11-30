import React, { useEffect, useMemo, useRef } from 'react';
import type { MotionValue } from 'motion/react';
import type { SimulationParams } from '../types';
import { anchors, type AnchorName, type StageFrame } from '../stage/director';
import { PLATFORM } from '../data/storyContent';
import { Beat, usePinProgress, useStageFrames } from './kit';
import { useProgressRange } from '../components/ux/useProgressRange';

const FRAMES: StageFrame[] = [
  { at: 0, state: { cam: [230, 26, 240], target: [10, 14, 0], fov: 34, mood: 1.1, ring: 0, rotors: 1, spin: 1, opacity: 0.7, drift: 0.5 } },
  { at: 0.55, state: { cam: [300, 12, 170], target: [40, 16, 0], opacity: 0.5 } },
  { at: 0.9, state: { opacity: 0 } },
  { at: 1, state: { opacity: 0 } },
];

/** Between the loop and the calculator: the ship dims behind its LoopEngine panel. */
export const ENGINE_FRAMES: StageFrame[] = [
  { at: 0, state: { cam: [-104, 560, 170], target: [-114, 0, 0], ring: 1, ringStep: 6, opacity: 1 } },
  { at: 0.3, state: { opacity: 0.4 } },
  { at: 1, state: { cam: [230, 26, 240], target: [10, 14, 0], ring: 0, opacity: 0.6, fov: 34 } },
];

export const EngineStage: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = useRef<HTMLDivElement>(null);
  useStageFrames(ref, 'engine', ENGINE_FRAMES, 'pass');
  return <div ref={ref} className="engine-wrap" data-stops="0" data-chapter="how-it-works">{children}</div>;
};

/**
 * The hand-off: the vessel's figures leave the ship and line up as the
 * calculator's first inputs — the same live values, about to become editable.
 */
export const Handoff: React.FC<{ params: SimulationParams }> = ({ params }) => {
  const ref = useRef<HTMLElement>(null);
  const p = usePinProgress(ref);
  useStageFrames(ref, 'handoff', FRAMES);
  const narrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;

  const chips = useMemo(() => [
    { k: 'Annual fuel', v: `${params.annualFuelConsumption.toLocaleString('en-IN')} t`, a: 'midship' as AnchorName },
    { k: 'Fuel price', v: `₹${params.fuelPricePerTonneINR.toLocaleString('en-IN')} / t`, a: 'bow' as AnchorName },
    { k: 'Days at sea', v: `${params.operatingDays}`, a: 'waterline' as AnchorName },
    { k: 'Retrofit CAPEX', v: `₹${params.retrofitCostINR} Cr`, a: 'rotor1' as AnchorName },
    { k: 'Fuel saving', v: `${params.efficiencyImprovementPercent}%`, a: 'funnel' as AnchorName },
  ], [params]);

  const scatter = narrow
    ? [[24, 60], [74, 56], [78, 70], [22, 74], [50, 66]]
    : [[16, 30], [80, 22], [86, 56], [22, 64], [60, 74]];
  const row = narrow
    ? chips.map((_, i) => [i < 3 ? 18 + i * 32 : 34 + (i - 3) * 32, i < 3 ? 76 : 86])
    : chips.map((_, i) => [50 + (i - 2) * 17, 80]);

  return (
    <section ref={ref} id="handoff" data-stops="0,0.75" data-chapter="voyage" aria-label="From the vessel to the calculator" className="story-pin h-[210vh] max-sm:h-[180vh]">
      <div className="story-sticky">
        <div className="handoff-glow" aria-hidden />
        <Beat p={p} from={0} to={1} className="beat-top-center">
          <p className="story-tag justify-center">From story to model</p>
          <h2 className="display-lg mt-4 text-center">Now run it on your vessel.</h2>
          <p className="story-body mx-auto mt-4 text-center">Every figure you have seen comes from one financial model. The calculator below opens it up — change anything and every result recalculates.</p>
          <ol className="pipeline mt-6" aria-label="What SHIPLOOP does">
            {PLATFORM.pipeline.map((s, i) => (
              <li key={s}><span className="font-mono">{String(i + 1).padStart(2, '0')}</span>{s}</li>
            ))}
          </ol>
          <p className="mx-auto mt-4 max-w-2xl text-center text-[12.5px] leading-relaxed text-fg-subtle">{PLATFORM.isNot}</p>
        </Beat>
        <FlipChips p={p} chips={chips} scatter={scatter} row={row} />
      </div>
    </section>
  );
};

/**
 * The vessel's figures detach from their live projected positions on the ship and fly into the
 * calculator's spec strip (where the 3D stage is unavailable they start from a fixed scatter).
 */
const FlipChips: React.FC<{ p: MotionValue<number>; chips: { k: string; v: string; a: AnchorName }[]; scatter: number[][]; row: number[][] }> = ({ p, chips, scatter, row }) => {
  const host = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    chips.forEach(c => anchors.watched.add(c.a));
    let raf = 0;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = p.get();
      if (v <= 0 || v >= 1 || !host.current) return;
      const box = host.current.getBoundingClientRect();
      chips.forEach((c, i) => {
        const el = els.current[i];
        if (!el) return;
        const a = anchors.pos.get(c.a);
        const from = a?.ok ? [((a.x - box.left) / box.width) * 100, ((a.y - box.top) / box.height) * 100] : scatter[i];
        const t = ease(Math.min(1, Math.max(0, (v - 0.12 - i * 0.025) / 0.5)));
        el.style.left = `${from[0] + (row[i][0] - from[0]) * t}%`;
        el.style.top = `${from[1] + (row[i][1] - from[1]) * t}%`;
        el.style.opacity = String(Math.min(1, v / 0.07) * (1 - Math.max(0, (v - 0.86) / 0.11)));
        el.style.borderColor = `rgb(34 211 238 / ${0.18 + 0.42 * Math.min(1, Math.max(0, (v - 0.55) / 0.15))})`;
        el.classList.toggle('is-attached', t < 0.02);
      });
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); chips.forEach(c => anchors.watched.delete(c.a)); };
  }, [p, chips, scatter, row]);
  return (
    <div ref={host} className="absolute inset-0" aria-hidden>
      {chips.map((c, i) => (
        <div key={c.k} ref={el => { els.current[i] = el; }} className="handoff-chip" style={{ left: `${scatter[i][0]}%`, top: `${scatter[i][1]}%`, opacity: 0 }}>
          <span className="handoff-chip-k">{c.k}</span>
          <span className="handoff-chip-v">{c.v}</span>
        </div>
      ))}
    </div>
  );
};
