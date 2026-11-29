import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { FEET_JOURNEY, FEET_RELATIONSHIP } from '../../data/feetJourney';
import { FEET_FLOW, type FeetActor, type FeetPath } from '../../data/feetData';
import { FeetParties } from './FeetParties';

/** Which FEET_FLOW stage (parties and flows) each journey stage draws. */
const FLOW_OF: Record<string, { key: string; paths?: FeetPath[] }> = {
  identify: { key: 'opportunity' }, assess: { key: 'opportunity' }, finance: { key: 'financing' }, install: { key: 'install' },
  measure: { key: 'operate' }, verify: { key: 'verify' }, repay: { key: 'repay', paths: ['payments'] }, future: { key: 'repay', paths: ['transfer'] },
};
import { SourceButton } from '../SourceButton';
import { StatusBadge, EASE } from '../ui/kit';

/**
 * Eight-stage interactive financing journey: the real-world FEET benchmark
 * beside SHIPLOOP's proposed model, one stage at a time.
 */
export const FeetJourney: React.FC = () => {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const st = FEET_JOURNEY[active];
  const go = (i: number) => setActive((i + FEET_JOURNEY.length) % FEET_JOURNEY.length);

  return (
    <div className="ui-card journey">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 className="ui-subtitle">From a retrofit idea to future savings — eight stages</h3>
          <p className="mt-1 text-[13.5px] text-fg-muted">Select a stage. The left column is what public sources confirm about FEET; the right column is SHIPLOOP’s proposed model for the same step. SHIPLOOP is not partnered with FEET.</p>
        </div>
        <div className="flex flex-wrap gap-1.5"><StatusBadge kind="confirmed" label="FEET · real-world" /><StatusBadge kind="proposed" label="SHIPLOOP · proposed" /></div>
      </div>

      <div className="journey-track mt-6" role="tablist" aria-label="Financing stages">
        <div className="journey-line" aria-hidden>
          <motion.span className="journey-line-fill" animate={{ scaleX: active / (FEET_JOURNEY.length - 1) }} transition={{ duration: reduce ? 0 : 0.6, ease: EASE }} />
          {!reduce && <span className="journey-pulse" />}
        </div>
        {FEET_JOURNEY.map((s, i) => (
          <button
            key={s.key}
            id={`journey-tab-${i}`}
            role="tab"
            type="button"
            aria-selected={i === active}
            aria-controls="journey-panel"
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={e => {
              const n = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1
                : e.key === 'Home' ? 0 : e.key === 'End' ? FEET_JOURNEY.length - 1 : null;
              if (n === null) return;
              e.preventDefault();
              go(n);
              document.getElementById(`journey-tab-${(n + FEET_JOURNEY.length) % FEET_JOURNEY.length}`)?.focus();
            }}
            className={`journey-node ${i === active ? 'is-active' : i < active ? 'is-done' : ''}`}
          >
            <span className="journey-dot"><span className="font-mono">{i + 1}</span></span>
            <span className="journey-label">{s.label}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={st.key}
          id="journey-panel"
          role="tabpanel"
          aria-labelledby={`journey-tab-${active}`}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.28, ease: EASE }}
          className="mt-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-display text-[20px] font-bold text-fg">Stage {active + 1} · {st.label}</h4>
            <div className="flex gap-1.5">
              <button type="button" className="calc-btn-secondary !h-8 !px-3" onClick={() => go(active - 1)} aria-label="Previous stage">←</button>
              <button type="button" className="calc-btn-secondary !h-8 !px-3" onClick={() => go(active + 1)} aria-label="Next stage">→</button>
            </div>
          </div>
          <div className="journey-cols mt-4">
            <section className="journey-col journey-col-feet" aria-label="FEET benchmark">
              <div className="flex items-center justify-between gap-2">
                <span className="journey-col-k">FEET benchmark · real-world</span>
                {st.feet.evidenceId && <SourceButton evidenceId={st.feet.evidenceId} />}
              </div>
              {st.feet.title && <p className="mt-2 font-display text-[15.5px] font-semibold text-fg">{st.feet.title}</p>}
              <p className="mt-2 text-[14.5px] leading-relaxed text-fg">{st.feet.what}</p>
              {st.feet.moves && <p className="mt-2 text-[13px] text-fg-muted"><span className="text-fg-subtle">What moves: </span>{st.feet.moves}</p>}
              {(() => {
                const f = FLOW_OF[st.key];
                const flow = f && FEET_FLOW.find(x => x.key === f.key);
                return flow ? <FeetParties stageKey={st.key} actors={flow.actors as FeetActor[]} paths={(f.paths ?? flow.paths) as FeetPath[]} /> : null;
              })()}
              <p className="mt-3 text-[13px] leading-relaxed text-fg-muted"><span className="text-positive font-semibold">Public sources confirm: </span>{st.feet.confirmed}</p>
              {st.feet.note && <p className="mt-2 text-[12.5px] text-warning">{st.feet.note}</p>}
            </section>
            <section className="journey-col journey-col-ship" aria-label="SHIPLOOP proposed model">
              <span className="journey-col-k">SHIPLOOP model · proposed</span>
              <p className="mt-2 text-[14.5px] leading-relaxed text-fg">{st.shiploop.what}</p>
              <dl className="journey-dl mt-3">
                <div><dt>Who is involved</dt><dd>{st.shiploop.who}</dd></div>
                <div><dt>Information required</dt><dd>{st.shiploop.info}</dd></div>
                <div><dt>Evidence needed</dt><dd>{st.shiploop.evidence}</dd></div>
                <div><dt>Risks</dt><dd>{st.shiploop.risks}</dd></div>
                <div className="journey-dl-wide"><dt>How SHIPLOOP contributes</dt><dd>{st.shiploop.contribution}</dd></div>
              </dl>
            </section>
          </div>
        </motion.div>
      </AnimatePresence>
      <p className="mt-5 max-w-4xl text-[13px] leading-relaxed text-fg-muted">{FEET_RELATIONSHIP}</p>
    </div>
  );
};
