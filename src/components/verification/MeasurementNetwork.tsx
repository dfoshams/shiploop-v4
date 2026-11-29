import React, { useRef, useState } from 'react';
import { gsap } from '../../motion/gsap';
import { useGsap } from '../../motion/useGsap';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { SourceButton } from '../SourceButton';
import { StatusBadge, EASE } from '../ui/kit';

/** Operating conditions that must be accounted for before a fuel saving can be trusted. */
const VARIABLES: { key: string; label: string; why: string; src?: string }[] = [
  { key: 'data', label: 'Vessel operating data', why: 'Noon reports, logs and position data are the raw record of how the ship actually ran — the starting point for every comparison.', src: 'VERIFICATION-001' },
  { key: 'fuel', label: 'Fuel consumption', why: 'The quantity being saved. Fuel-flow meters and bunker records measure it; everything else explains why it changed.', src: 'VERIFICATION-002' },
  { key: 'speed', label: 'Speed', why: 'Fuel use rises steeply with speed, so a slower voyage can look like a saving the retrofit did not create.', src: 'STD-ISO19030' },
  { key: 'route', label: 'Route', why: 'Different routes bring different currents, winds and distances. Before and after must be compared like for like.' },
  { key: 'weather', label: 'Weather & wind', why: 'Wind and waves add resistance — and for rotor sails the wind is also the energy source, so savings vary with it.', src: 'TECH-001' },
  { key: 'draft', label: 'Loading & draft', why: 'A laden ship sits deeper and needs more power than one in ballast.', src: 'STD-ISO19030' },
  { key: 'shaft', label: 'Shaft power (where available)', why: 'Measures propulsion demand directly. FEET’s Pacific Sentinel trial reported its saving in shaft power.', src: 'FEET-PILOT-001' },
  { key: 'status', label: 'Retrofit operating status', why: 'On/off records show when the technology was actually working — the trial above used an on–off testing protocol.', src: 'FEET-PILOT-001' },
];

const LEVELS = [
  { key: 'modelled', label: 'Modelled', who: 'This site’s calculator', body: 'Estimated from assumptions (fuel use, price, saving %). Useful for screening; proves nothing about a real ship.', here: true },
  { key: 'reported', label: 'Reported', who: 'Shipowner / crew', body: 'Figures from noon reports or the owner’s records — real data, but not independently checked or normalised.' },
  { key: 'measured', label: 'Measured', who: 'Sensors + agreed method', body: 'Measured on board and normalised for speed, weather, route and draft against an agreed baseline.' },
  { key: 'verified', label: 'Independently verified', who: 'Accredited third party', body: 'Checked by an independent verifier with full data access. Only this level should release repayments.' },
];

export const MeasurementNetwork: React.FC = () => {
  const reduce = useReducedMotion();
  const [sel, setSel] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  // On entry: conditions connect one by one to the baseline comparison, then to the verifier;
  // a marker then climbs the four evidence levels and settles on "modelled" — where this site is.
  useGsap(root, reduced => {
    if (reduced) return;
    const tl = gsap.timeline({ delay: 0.15 });
    tl.from('[data-net-node]', { opacity: 0, scale: 0.4, transformOrigin: '50% 50%', duration: 0.45, stagger: 0.07 })
      .fromTo('[data-net-line]', { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.6, stagger: 0.07, ease: 'power2.inOut' }, '-=0.4')
      .from('[data-net-box]', { opacity: 0, x: -14, duration: 0.5, stagger: 0.25 }, '-=0.3');
    const ladder = gsap.timeline({ delay: 1.6 });
    ladder.from('[data-level]', { opacity: 0, y: 18, duration: 0.5, stagger: 0.14 })
      .fromTo('[data-level-marker]', { left: '0%' }, { left: '100%', duration: 1.6, ease: 'power2.inOut' })
      .to('[data-level-marker]', { left: '0%', duration: 1.1, ease: 'power3.inOut', delay: 0.4 });
  });
  const v = VARIABLES[sel];
  const n = VARIABLES.length;
  // node positions on a half-ring feeding the comparison on the right
  const pos = VARIABLES.map((_, i) => {
    const a = (-70 + (140 * i) / (n - 1)) * (Math.PI / 180);
    return { x: 330 - Math.cos(a) * 150, y: 200 + Math.sin(a) * 165 };
  });

  return (
    <div ref={root} className="ui-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 className="ui-subtitle">Why operating conditions matter</h3>
          <p className="mt-1 text-[13.5px] text-fg-muted">A raw before-and-after fuel comparison can mislead. Each condition below changes fuel use on its own, so it must be accounted for before a saving is credited to the retrofit. Select one.</p>
        </div>
        <StatusBadge kind="proposed" label="Proposed method · no live sensor integration in this prototype" className="!whitespace-normal !h-auto !py-1 max-w-full" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] items-center">
        <div className="relative">
          <svg viewBox="0 0 660 400" className="w-full h-auto" role="img" aria-label="Operating variables feed a normalised baseline comparison, which an independent verifier checks">
            <defs>
              <linearGradient id="mn-line" x1="0" x2="1"><stop offset="0" stopColor="#22d3ee" stopOpacity="0.15" /><stop offset="1" stopColor="#22d3ee" stopOpacity="0.8" /></linearGradient>
            </defs>
            {pos.map((p, i) => (
              <path key={i} data-net-line d={`M${p.x} ${p.y} C ${p.x + 80} ${p.y}, 380 200, 430 200`} fill="none"
                stroke={i === sel ? 'url(#mn-line)' : 'rgb(148 163 184 / 0.22)'} strokeWidth={i === sel ? 2.2 : 1.2}
                strokeDasharray={i === sel ? '6 6' : undefined} className={i === sel && !reduce ? 'mn-flow' : undefined} />
            ))}
             <path d="M502 200 L 560 200" stroke="url(#mn-line)" strokeWidth="2" strokeDasharray="6 6" className={reduce ? undefined : 'mn-flow'} />
            <g data-net-box>
              <rect x="430" y="168" width="72" height="64" rx="12" fill="#0a1527" stroke="#22d3ee" strokeOpacity="0.6" />
              <text x="466" y="196" textAnchor="middle" className="mn-t">Baseline</text>
              <text x="466" y="212" textAnchor="middle" className="mn-t">comparison</text>
            </g>
            <g data-net-box>
              <rect x="560" y="168" width="94" height="64" rx="12" fill="#0b1f1a" stroke="#34d399" strokeOpacity="0.7" />
              <text x="607" y="196" textAnchor="middle" className="mn-t">Independent</text>
              <text x="607" y="212" textAnchor="middle" className="mn-t">verification</text>
            </g>
            {pos.map((p, i) => (
              <g key={VARIABLES[i].key} data-net-node className="mn-node" onClick={() => setSel(i)} role="presentation">
                <circle cx={p.x} cy={p.y} r={i === sel ? 9 : 6} fill={i === sel ? '#22d3ee' : '#0a1527'} stroke="#22d3ee" strokeOpacity={i === sel ? 1 : 0.5} />
                <text x={p.x - 16} y={p.y + 4} textAnchor="end" className={`mn-l ${i === sel ? 'is-active' : ''}`}>{VARIABLES[i].label}</text>
              </g>
            ))}
          </svg>
          <div className="sr-only">
            {VARIABLES.map((x, i) => <button key={x.key} type="button" onClick={() => setSel(i)}>{x.label}</button>)}
          </div>
        </div>
        <div>
          <div role="tablist" aria-label="Operating variables" className="flex flex-wrap gap-1.5 lg:hidden">
            {VARIABLES.map((x, i) => (
              <button key={x.key} type="button" role="tab" aria-selected={i === sel} onClick={() => setSel(i)} className={`lib-theme ${i === sel ? 'is-active' : ''}`}>{x.label}</button>
            ))}
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={v.key} initial={reduce ? false : { opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.25, ease: EASE }}
              className="mt-3 lg:mt-0 rounded-xl border border-line bg-ink-950/60 p-4">
              <div className="flex items-center justify-between gap-2"><span className="ui-label">{v.label}</span>{v.src && <SourceButton evidenceId={v.src} />}</div>
              <p className="mt-2 text-[15px] leading-relaxed text-fg">{v.why}</p>
              <p className="mt-3 text-[12.5px] text-fg-muted">All conditions feed one normalised comparison against the pre-retrofit baseline; the verifier then checks the method and the data.</p>
            </motion.div>
          </AnimatePresence>
          <div className="mt-3 hidden lg:flex flex-wrap gap-1.5">
            {VARIABLES.map((x, i) => (
              <button key={x.key} type="button" onClick={() => setSel(i)} className={`lib-theme ${i === sel ? 'is-active' : ''}`} aria-pressed={i === sel}>{x.label}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-8">
        <h4 className="ui-card-title">Four levels of a saving</h4>
        <div className="levels-rail mt-3" data-levels aria-hidden><span className="levels-rail-line" /><span className="levels-marker" data-level-marker /></div>
        <ol className="levels mt-2">
          {LEVELS.map((l, i) => (
            <li key={l.key} data-level className={`level ${l.here ? 'is-here' : ''}`}>
              <span className="level-n font-mono">{i + 1}</span>
              <div>
                <div className="flex flex-wrap items-center gap-2"><span className="level-t">{l.label}</span>{l.here && <span className="calc-tag is-input">What this site shows</span>}</div>
                <p className="level-who">{l.who}</p>
                <p className="level-b">{l.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};
