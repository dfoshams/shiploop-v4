import React from 'react';
import { Award } from 'lucide-react';
import { FeetJourney } from './feet/FeetJourney';
import { FeetFacts } from './feet/FeetFacts';
import { FeetEvidence } from './feet/FeetEvidence';
import { FeetVsShiploop } from './feet/FeetVsShiploop';
import { SectionShell, SubHeading } from './ui/kit';
import { Deferred } from './ux/Deferred';

interface FeetBenchmarkProps {
  isPresentationMode?: boolean;
  replayTrigger?: number;
  isPaused?: boolean;
}

/**
 * Chapter 08 — FEET, the real-world proof that future fuel savings can finance
 * today's retrofit. FEET belongs to GCMD and AIM Horizon Investments; SHIPLOOP
 * uses it as a benchmark and proposes how the same logic could work in India.
 */
export const FeetBenchmark: React.FC<FeetBenchmarkProps> = () => (
  <SectionShell
    id="feet"
    eyebrow={<><Award className="w-3.5 h-3.5" aria-hidden /> Real-world benchmark · FEET</>}
    title="The model already exists."
    lede="FEET — the Fund for Energy Efficiency Technologies, set up by the Global Centre for Maritime Decarbonisation and AIM Horizon Investments — shows that future fuel savings can finance today’s retrofit. So what does SHIPLOOP add? An India-focused deployment layer, a live screening model and a banking workflow."
  >
    <FeetFacts />
    <div className="mt-10"><FeetJourney /></div>
    <Deferred minHeight={1500} timeout={1400}>
    <div className="mt-12">
      <SubHeading eyebrow="Evidence" title="Proof that savings can be measured — and how far adoption has to go" />
      <div className="mt-5"><FeetEvidence /></div>
    </div>
    <div className="mt-14"><FeetVsShiploop /></div>
    </Deferred>
  </SectionShell>
);
