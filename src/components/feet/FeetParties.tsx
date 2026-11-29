import React, { useRef } from 'react';
import type { FeetActor, FeetPath } from '../../data/feetData';
import { gsap } from '../../motion/gsap';
import { useGsap } from '../../motion/useGsap';

/**
 * Who is involved in a FEET stage, and what moves between them — drawn as the
 * stage activates: connectors draw in, then a token travels each one.
 * Parties and flows come from FEET_FLOW (public FEET sources).
 */
const POS: Record<FeetActor, { x: number; y: number; label: string }> = {
  fund: { x: 160, y: 30, label: 'FEET fund' },
  owner: { x: 40, y: 104, label: 'Shipowner' },
  tech: { x: 280, y: 104, label: 'Technology provider' },
  vessel: { x: 92, y: 182, label: 'Vessel' },
  verifier: { x: 228, y: 182, label: 'Verifier' },
};
const FLOW: Record<FeetPath, { from: FeetActor; to: FeetActor; label: string }> = {
  assess: { from: 'tech', to: 'owner', label: 'proposal' },
  capital: { from: 'fund', to: 'tech', label: 'capital' },
  lease: { from: 'fund', to: 'owner', label: 'lease' },
  install: { from: 'tech', to: 'vessel', label: 'equipment' },
  operate: { from: 'vessel', to: 'owner', label: 'fuel savings' },
  data: { from: 'vessel', to: 'verifier', label: 'data' },
  statement: { from: 'verifier', to: 'fund', label: 'verified statement' },
  payments: { from: 'owner', to: 'fund', label: 'payments' },
  transfer: { from: 'fund', to: 'owner', label: 'ownership' },
};

const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y;
  return `M${a.x} ${a.y} Q ${mx - dy * 0.18} ${my + dx * 0.18} ${b.x} ${b.y}`;
};

export const FeetParties: React.FC<{ actors: FeetActor[]; paths: FeetPath[]; stageKey: string }> = ({ actors, paths, stageKey }) => {
  const ref = useRef<SVGSVGElement>(null);
  useGsap(ref, reduced => {
    const lines = gsap.utils.toArray<SVGPathElement>('[data-flow]');
    const dots = gsap.utils.toArray<SVGCircleElement>('[data-token]');
    if (reduced) { gsap.set(lines, { drawSVG: '100%' }); gsap.set(dots, { opacity: 0 }); return; }
    const tl = gsap.timeline();
    tl.fromTo('[data-node]', { scale: 0.6, opacity: 0, transformOrigin: '50% 50%' }, { scale: 1, opacity: 1, duration: 0.5, stagger: 0.06 });
    tl.fromTo(lines, { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.7, stagger: 0.18, ease: 'power2.inOut' }, '-=0.2');
    dots.forEach((dot, i) => {
      gsap.to(dot, { motionPath: { path: lines[i], align: lines[i], alignOrigin: [0.5, 0.5] }, duration: 1.8, repeat: -1, ease: 'none', delay: 0.8 + i * 0.25 });
      gsap.fromTo(dot, { opacity: 0 }, { opacity: 1, duration: 0.3, delay: 0.8 + i * 0.25 });
    });
  }, [stageKey]);
  return (
    <svg ref={ref} viewBox="-30 0 380 215" className="feet-parties" role="img" aria-label={`Parties: ${actors.map(a => POS[a].label).join(', ')}. Flows: ${paths.map(p => FLOW[p].label).join(', ')}.`}>
      {paths.map(p => <path key={p} data-flow d={curve(POS[FLOW[p].from], POS[FLOW[p].to])} className="fp-line" />)}
      {paths.map(p => {
        const a = POS[FLOW[p].from], b = POS[FLOW[p].to];
        return <text key={`${p}-t`} x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} textAnchor="middle" className="fp-flow-t">{FLOW[p].label}</text>;
      })}
      {(Object.keys(POS) as FeetActor[]).map(a => (
        <g key={a} data-node className={`fp-node ${actors.includes(a) ? 'is-on' : ''}`}>
          <circle cx={POS[a].x} cy={POS[a].y} r={9} />
          <text x={POS[a].x} y={POS[a].y + 24} textAnchor="middle" className="fp-node-t">{POS[a].label}</text>
        </g>
      ))}
      {paths.map(p => <circle key={`${p}-d`} data-token r={4} className="fp-token" />)}
    </svg>
  );
};
