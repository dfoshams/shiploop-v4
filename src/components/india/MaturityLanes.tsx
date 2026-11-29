import React, { useRef } from 'react';
import { FINANCING_PATHWAYS } from '../../data/indiaFinance';
import { taxonOf, type Maturity } from '../../data/indiaTaxonomy';
import { gsap } from '../../motion/gsap';
import { useGsap } from '../../motion/useGsap';

/**
 * Every Indian financing channel placed in its maturity lane — operating,
 * announced, draft or concept — and coloured by whether a maritime retrofit
 * is confirmed to qualify. Lanes draw in and channels drop into place as the
 * section enters view. Classification from indiaTaxonomy (existing research).
 */
const LANES: Maturity[] = ['Operational scheme', 'Announced framework', 'Draft', 'Concept'];

export const MaturityLanes: React.FC<{ onSelect: (key: string) => void }> = ({ onSelect }) => {
  const ref = useRef<HTMLDivElement>(null);
  const all = FINANCING_PATHWAYS.flatMap(pw => pw.instruments.map(ins => ({ pw, ins, t: taxonOf(ins.name) })));
  useGsap(ref, reduced => {
    if (reduced) return;
    const tl = gsap.timeline({ delay: 0.15 });
    tl.from('[data-lane-line]', { scaleX: 0, transformOrigin: '0 50%', duration: 0.9, stagger: 0.12, ease: 'power3.inOut' })
      .from('[data-lane-k]', { opacity: 0, x: -12, duration: 0.5, stagger: 0.1 }, '<0.2')
      .from('[data-chan]', { opacity: 0, y: -18, scale: 0.85, duration: 0.55, stagger: 0.05, ease: 'back.out(1.6)' }, '-=0.3');
  });
  return (
    <div ref={ref} className="ui-card mt-6 lanes">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="ui-card-title">How mature is each channel?</h4>
        <span className="flex flex-wrap gap-3 text-[11.5px] text-fg-muted">
          <span className="lane-key"><i className="is-confirmed" />Confirmed route</span>
          <span className="lane-key"><i className="is-potential" />Eligibility requires verification</span>
          <span className="lane-key"><i className="is-na" />Not for retrofits / not applicable</span>
        </span>
      </div>
      <div className="lanes-grid mt-3">
        {LANES.map(lane => (
          <div key={lane} className="lane">
            <span data-lane-k className="lane-k">{lane}</span>
            <div className="lane-track">
              <span data-lane-line className="lane-line" />
              {all.filter(c => c.t.maturity === lane).map(c => {
                const tone = c.t.eligibility.startsWith('Confirmed') ? 'is-confirmed' : c.t.eligibility.startsWith('Eligibility') ? 'is-potential' : 'is-na';
                return (
                  <button key={c.ins.name} data-chan type="button" className={`lane-chan ${tone}`} onClick={() => onSelect(c.pw.key)} title={`${c.ins.name} — ${c.t.form}; ${c.t.eligibility}`}>
                    {c.ins.name.replace(/\s*\(.*?\)/g, '').replace(/^Maritime Development Fund — /, 'MDF · ').slice(0, 42)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-fg-muted">Proposals are not schemes: the savings-backed SPV is SHIPLOOP’s concept, and no channel listed has approved, partnered with or pre-qualified SHIPLOOP.</p>
    </div>
  );
};
