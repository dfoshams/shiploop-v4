import React, { useState } from 'react';
import { Globe2 } from 'lucide-react';
import { SimulationParams, SimulationResult } from '../types';
import { DEMO_DATA } from '../data/demoData';
import { BankabilityPathway } from './india/BankabilityPathway';
import { ChannelMatrix, FinancingPathways } from './india/FinancingPathways';
import { MaturityLanes } from './india/MaturityLanes';
import { DeploymentJourney } from './india/DeploymentJourney';
import { LenderProtections, PolicyContext, PortClusters, RolesMatrix } from './india/IndiaContext';
import { SourceButton } from './SourceButton';
import { Caveat, SectionShell, StatusBadge, SubHeading } from './ui/kit';
import { Deferred } from './ux/Deferred';

interface GlobalAndIndiaProps {
  isPresentationMode?: boolean;
  replayTrigger?: number;
  isPaused?: boolean;
  params?: SimulationParams;
  result?: SimulationResult;
}

/**
 * Chapter 10 — how SHIPLOOP’s proposed model could become bankable in India,
 * and how it would be deployed. Research-based and explicitly qualified: a
 * route towards bankability, not a claim of approval or eligibility.
 */
export const GlobalAndIndia: React.FC<GlobalAndIndiaProps> = ({ params }) => {
  const [pathway, setPathway] = useState('bank');
  const p = params ?? DEMO_DATA.defaultSimulationParams;
  const explore = (key: string) => {
    if (!key) return;
    setPathway(key);
    requestAnimationFrame(() => {
      const el = document.getElementById('india-pathways');
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  };

  return (
    <SectionShell
      id="india"
      eyebrow={<><Globe2 className="w-3.5 h-3.5" aria-hidden /> India · bankability &amp; deployment</>}
      title="From global proof to Indian deployment"
      lede="SHIPLOOP adapts the pay-as-you-save retrofit model to India’s maritime, banking and green-finance ecosystem. This chapter maps a realistic route towards bankability — it is an illustrative deployment architecture, not an existing banking product."
      aside={
        <div className="flex flex-wrap gap-1.5 max-w-[20rem] lg:justify-end">
          <StatusBadge kind="confirmed" /><StatusBadge kind="potential" /><StatusBadge kind="proposed" /><StatusBadge kind="illustrative" /><StatusBadge kind="draft" />
        </div>
      }
    >
      <BankabilityPathway params={p} onExplorePathway={explore} />
      <div id="india-pathways-wrap" className="mt-6"><FinancingPathways active={pathway} onSelect={setPathway} /></div>
      <MaturityLanes onSelect={explore} />
      <ChannelMatrix active={pathway} onSelect={explore} />

      <Deferred minHeight={2600} timeout={1500}>
      <div className="mt-14">
        <SubHeading eyebrow="Policy context" title="The policy environment a lender would see" lede="Direction-setting documents and new public funds. Policy creates context; it does not by itself make a retrofit eligible for any fund." />
        <div className="mt-5"><PolicyContext /></div>
      </div>

      <div className="mt-14">
        <SubHeading eyebrow="Institutional responsibility" title="Who does what" />
        <div className="mt-5"><RolesMatrix /></div>
      </div>

      <div className="mt-6"><LenderProtections /></div>

      <div id="india-deployment" className="mt-14 scroll-mt-24">
        <SubHeading eyebrow="Deployment" title="How SHIPLOOP could be deployed" lede="From an initial vessel assessment to financing coordination, measurement and ongoing monitoring." />
        <div className="mt-5"><DeploymentJourney /></div>
      </div>

      <div className="mt-14">
        <SubHeading eyebrow="Maritime geography" title="Domestic port corridors" />
        <div className="mt-5"><PortClusters /></div>
      </div>

      <div className="mt-6 ui-card flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2"><span className="ui-label">Global signal · FEET</span><StatusBadge kind="confirmed" label="Real-world reference" /><SourceButton evidenceId="FEET-001" /></div>
          <p className="mt-1.5 text-[14px] leading-relaxed text-fg">FEET closed with commitments of up to US$35M (Nov 2025) and targets US$500M by 2030 (~200 ships), using an equipment lease with performance-linked payments. It shows pay-as-you-save retrofits can attract private capital when savings are independently verified.</p>
        </div>
      </div>

      </Deferred>
      <Caveat className="mt-6">Research reflects public sources reviewed in November 2026. Scheme rules change — confirm current eligibility with the administering institution before relying on any pathway.</Caveat>
    </SectionShell>
  );
};
