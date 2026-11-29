/**
 * The eight-stage financing journey shown in the FEET chapter.
 *
 * Each stage puts the real-world FEET benchmark (from FEET_FLOW and the
 * evidence registry — what public sources confirm) beside the SHIPLOOP
 * model (proposed, built from the calculator, verification, risk and India
 * content). Where public FEET sources say nothing, the stage says so instead
 * of guessing. SHIPLOOP is not partnered with FEET.
 */
import { FEET_FLOW } from './feetData';

const flow = (key: string) => FEET_FLOW.find(f => f.key === key)!;

export interface JourneyStage {
  key: string;
  label: string;
  feet: { title?: string; what: string; moves?: string; confirmed: string; note?: string; evidenceId?: string };
  flowKey?: string;
  pathsOverride?: string[];
  shiploop: { what: string; who: string; info: string; evidence: string; risks: string; contribution: string };
}

export const FEET_JOURNEY: JourneyStage[] = [
  {
    key: 'identify', label: 'Retrofit identification',
    feet: { title: flow('opportunity').title, moves: flow('opportunity').moves, what: flow('opportunity').body, confirmed: flow('opportunity').confirmed, evidenceId: flow('opportunity').evidenceId },
    shiploop: {
      what: 'A candidate ship and technology are screened against the vessel’s operating profile.',
      who: 'Shipowner · technology provider',
      info: 'Vessel type and size, annual fuel use, days at sea, trading pattern and charter type — the calculator’s Step 1.',
      evidence: 'Fuel records and noon reports, not brochures.',
      risks: 'A technology unsuited to the route or wind profile; under a time charter the owner does not pay for fuel (split incentive).',
      contribution: 'Proposed: vessel-data intake and an initial screening of the opportunity.',
    },
  },
  {
    key: 'assess', label: 'Technology assessment',
    feet: { what: 'How FEET assesses each technology and vessel before investing is not described in the public sources reviewed.', confirmed: 'Investments follow FEET’s own criteria.', note: 'Assessment method not public.' },
    shiploop: {
      what: 'The expected fuel saving and its uncertainty are estimated for this ship, and the installation is checked for feasibility.',
      who: 'Technology provider · naval architect / class society',
      info: 'Manufacturer performance data, deck space and air draught, drydock window, route weather and speed profile.',
      evidence: 'Manufacturer data (for Flettner rotors, a 5–12% range is cited) and, ideally, an independent P50 / P90 estimate.',
      risks: 'Performance below expectation — tested in the Risk Lab with a 50–120% technology performance factor.',
      contribution: 'Proposed: fuel-saving estimation with conservative, expected and optimistic scenarios (the calculator’s Step 2).',
    },
  },
  {
    key: 'finance', label: 'Upfront financing',
    feet: { title: flow('financing').title, moves: flow('financing').moves, what: flow('financing').body, confirmed: flow('financing').confirmed, evidenceId: flow('financing').evidenceId },
    shiploop: {
      what: 'A lender funds the retrofit cost; repayment is scheduled from the verified savings.',
      who: 'Lender · shipowner',
      info: 'Firm CAPEX quotation, financed share, interest rate and repayment period — the calculator’s Step 3.',
      evidence: 'Supplier quotation and the owner’s credit information (not modelled here).',
      risks: 'Coverage near 1.0× leaves little cushion; interest raises the annual repayment.',
      contribution: 'Proposed: financial feasibility — payback, cash flows and debt-service coverage. SHIPLOOP is not a lender and approves no loan.',
    },
  },
  {
    key: 'install', label: 'Retrofit implementation',
    feet: { title: flow('install').title, moves: flow('install').moves, what: flow('install').body, confirmed: flow('install').confirmed, note: flow('install').note, evidenceId: flow('install').evidenceId },
    shiploop: {
      what: 'The equipment is fitted at a scheduled drydock and commissioned; the baseline period is agreed.',
      who: 'Technology provider · shipyard · class society',
      info: 'Drydock slot, class approval, commissioning date.',
      evidence: 'Commissioning records and class approval.',
      risks: 'Installation delay or extra off-hire — the calculator’s optional downtime input prices lost savings.',
      contribution: 'Proposed: records the commissioning date and baseline period in the project file.',
    },
  },
  {
    key: 'measure', label: 'Fuel-saving measurement',
    feet: { title: flow('operate').title, moves: flow('operate').moves, what: flow('operate').body, confirmed: flow('operate').confirmed, evidenceId: flow('operate').evidenceId },
    shiploop: {
      what: 'Fuel use is measured on board and compared with the agreed baseline, normalised for operating conditions.',
      who: 'Shipowner · sensor supplier',
      info: 'Fuel flow, speed, route, weather and wind, loading and draft, shaft power where available, rotor operating status.',
      evidence: 'Measured data normalised for conditions (ISO 19030-style), not a raw before-and-after comparison.',
      risks: 'Weather variability, hull fouling and measurement error can hide or exaggerate the saving.',
      contribution: 'Proposed: the measurement framework and normalisation. This prototype has no live sensor integration.',
    },
  },
  {
    key: 'verify', label: 'Independent verification',
    feet: { title: flow('verify').title, moves: flow('verify').moves, what: flow('verify').body, confirmed: flow('verify').confirmed, evidenceId: flow('verify').evidenceId },
    shiploop: {
      what: 'An accredited independent verifier checks the calculated savings before they count towards repayment.',
      who: 'Independent verifier · lender · shipowner',
      info: 'The agreed baseline, method, full data access.',
      evidence: 'A verified-savings statement issued by the verifier.',
      risks: 'Disputes over baseline or method; incomplete data.',
      contribution: 'Proposed: prepares the data and calculations for the verifier. SHIPLOOP does not certify savings.',
    },
  },
  {
    key: 'repay', label: 'Pay-as-you-save repayment',
    feet: { title: flow('repay').title, moves: flow('repay').moves, what: flow('repay').body, confirmed: flow('repay').confirmed, note: flow('repay').note, evidenceId: flow('repay').evidenceId },
    shiploop: {
      what: 'Verified savings fund scheduled instalments over the base loan term until 100% of principal is repaid.',
      who: 'Lender / escrow trustee · shipowner',
      info: 'Verified savings, the repayment schedule and any charterer savings share.',
      evidence: 'Verified-savings statements and the financing contract.',
      risks: 'A savings shortfall (coverage below 1.0×) — covered in the model by a debt-service reserve or term extension.',
      contribution: 'Proposed: calculates the savings-linked schedule. The lender or trustee executes payments; SHIPLOOP guarantees no repayment.',
    },
  },
  {
    key: 'future', label: 'Future savings',
    feet: { what: 'At the end of the lease, ownership of the equipment transfers to the shipowner for a nominal fee.', confirmed: 'End-of-lease transfer as reported by Riviera Maritime Media and Lloyd’s Register.', evidenceId: flow('repay').evidenceId },
    shiploop: {
      what: 'After repayment — and any optional additional profit period of up to 36 months — the owner keeps the savings.',
      who: 'Shipowner (and charterer, where a savings share is agreed)',
      info: 'Remaining equipment life, maintenance cost, fuel price.',
      evidence: 'Continued performance monitoring.',
      risks: 'Equipment ageing and maintenance — entered as an optional annual cost in the calculator.',
      contribution: 'Proposed: ongoing monitoring and reporting, if the owner wants it.',
    },
  },
];

/** FEET's own summary of the relationship (from the v3 FEET flow). */
export const FEET_RELATIONSHIP = 'The relationship in one line: FEET finances the retrofit upfront → the ship saves fuel → independently verified savings determine the performance part of the shipowner’s payments, which repay FEET. FEET is a fund of the Global Centre for Maritime Decarbonisation and AIM Horizon Investments — not a SHIPLOOP scheme — and individual agreements can differ.';
