/**
 * Plain-English story layer for SHIPLOOP.
 *
 * Every chapter of the site gets a short, jargon-free explanation so that a
 * first-time visitor (banker, policymaker, student, investor) understands
 * what they are looking at, why it matters, and what they can do on screen.
 * Nothing here replaces the detailed sections — it frames them.
 */

export interface Chapter {
  id: string;            // DOM id of the section this chapter introduces
  num: string;           // chapter number shown to the visitor
  nav: string;           // short label for navigation
  title: string;         // friendly chapter title
  oneLiner: string;      // the whole chapter in one sentence
  why: string;           // why a non-expert should care
  doThis: string;        // what the visitor can do / look for in this section
  terms: string[];       // glossary keys that appear in this section
  accent: string;        // accent colour for the chapter
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'intro',
    num: '00',
    nav: 'Opening',
    title: 'Turn fuel savings into financing',
    oneLiner: 'SHIPLOOP lets a ship pay for its green upgrade using the fuel money that upgrade saves.',
    why: 'Ships burn huge amounts of fuel. Cleaner technology exists, but owners struggle to pay for it upfront.',
    doThis: 'Scroll to follow the vessel, or jump straight to the financial model.',
    terms: [],
    accent: '#22D3EE',
  },
  {
    id: 'problem',
    num: '01',
    nav: 'Problem',
    title: 'Why ships are not upgrading',
    oneLiner: 'The technology works — the money to buy it does not reach the ship.',
    why: 'Upgrades cost ₹8–30 Crore, the payback feels uncertain to banks, and the person paying for fuel is often not the person who owns the ship.',
    doThis: 'Scroll through the voyage. Tap the eye icon next to any claim to see its source.',
    terms: ['capex', 'payback', 'split-incentive', 'crore'],
    accent: '#F43F5E',
  },
  {
    id: 'vessel',
    num: '02',
    nav: 'Vessel',
    title: 'The vessel and its fuel bill',
    oneLiner: 'The demonstration vessel: a 75,000 DWT Panamax bulk carrier and the fuel it burns.',
    why: 'Every figure in the model starts here — fuel burned, at a fuel price, over the days at sea.',
    doThis: 'Watch the data appear on the ship. Change a value in the calculator and the ship shows it.',
    terms: ['vlsfo', 'bunker'],
    accent: '#22D3EE',
  },
  {
    id: 'retrofit',
    num: '03',
    nav: 'Retrofit',
    title: 'The retrofit — and the money gap',
    oneLiner: 'What if the fuel savings themselves were the loan repayment?',
    why: 'The owner no longer has to risk their own cash — the upgrade pays for itself out of money that would otherwise be spent on fuel.',
    doThis: 'Watch the rotor sails rise, then follow it through: fuel not burned → cash saved → loan repaid.',
    terms: ['retrofit', 'capex', 'spv', 'amortization'],
    accent: '#22D3EE',
  },
  {
    id: 'how-it-works',
    num: '04',
    nav: 'Mechanism',
    title: 'How pay-as-you-save works',
    oneLiner: 'A lender pays for the upgrade, the fuel saved is measured and independently verified, and the saved money repays the loan.',
    why: 'Once you understand this loop, every other chapter is just detail on one step of it.',
    doThis: 'Scroll — each stage of the loop lights up around the ship. Then press “Play cash flow loop” to open each stage.',
    terms: ['retrofit', 'verification', 'pay-as-you-save', 'escrow', 'telemetry'],
    accent: '#22D3EE',
  },
  {
    id: 'voyage',
    num: '05',
    nav: 'Voyage',
    title: 'Real routes, distances and fuel',
    oneLiner: 'The same ship on real sea routes: how far, how long, how much fuel, and what the retrofit saves on each.',
    why: 'Savings happen voyage by voyage. Distance, speed and the route chosen decide the fuel bill — and how much a retrofit can cut it.',
    doThis: 'Pick a load and a discharge port, compare the real alternatives, switch between baseline and retrofit, and press play — or use ← → to move on.',
    terms: ['vlsfo', 'co2e'],
    accent: '#22D3EE',
  },
  {
    id: 'simulator',
    num: '06',
    nav: 'Calculator',
    title: 'Run the model on your vessel',
    oneLiner: 'Move the sliders and every number on the page recalculates instantly.',
    why: 'You can test whether the idea works for a big bulk carrier, a tanker, or a small cargo ship — with your own fuel price and costs.',
    doThis: 'Work through the steps — vessel, retrofit, financing — and watch the live results respond.',
    terms: ['vlsfo', 'interest', 'tenure', 'additional-profit-period', 'dscr', 'cii'],
    accent: '#FFB347',
  },
  {
    id: 'waterfall',
    num: '07',
    nav: 'Money flow',
    title: 'Where every rupee of savings goes',
    oneLiner: 'Savings flow down in a fixed order: first the loan, then any extra profit, then the owner.',
    why: 'A fixed order protects the lender, which is what makes them willing to lend at all.',
    doThis: 'Switch between Conservative / Base / Optimistic to see how the split changes.',
    terms: ['waterfall', 'principal', 'senior-debt'],
    accent: '#10B981',
  },
  {
    id: 'charter',
    num: '08',
    nav: 'Contracts',
    title: 'Who pays for fuel? It depends on the contract',
    oneLiner: 'Ships are rented out under four common contract types, and each one decides who keeps the savings.',
    why: 'This solves the “split incentive” — SHIPLOOP shares the savings fairly so both owner and renter benefit.',
    doThis: 'Click each contract card to see who pays for fuel and how the savings are shared.',
    terms: ['voyage-charter', 'time-charter', 'bareboat', 'coa', 'bimco', 'split-incentive'],
    accent: '#A78BFA',
  },
  {
    id: 'carbon',
    num: '09',
    nav: 'Carbon',
    title: 'From baseline emissions to a modelled retrofit',
    oneLiner: 'The same ship before and after the retrofit — fuel, CO₂ and exhaust from your calculator inputs.',
    why: 'Burning less fuel means emitting less CO₂. The reduction follows the modelled fuel saving exactly — it is reduced, not eliminated.',
    doThis: 'Scroll to watch the exhaust lighten by the modelled share and the CO₂ figures update with your inputs.',
    terms: ['co2e', 'vlsfo'],
    accent: '#34D399',
  },
  {
    id: 'feet',
    num: '10',
    nav: 'Real example',
    title: 'This already works in the real world',
    oneLiner: 'FEET, a real programme, already funds ship upgrades out of future fuel savings.',
    why: 'SHIPLOOP is not a theory — it adapts a working international model for India and proposes the verification and banking workflows around it.',
    doThis: 'Compare FEET side-by-side with SHIPLOOP, and open the data explorer for the evidence.',
    terms: ['feet', 'pay-as-you-save'],
    accent: '#34D399',
  },
  {
    id: 'india',
    num: '11',
    nav: 'India',
    title: 'How this fits India',
    oneLiner: 'A proposed rollout using Indian banks, shipyards and government green-finance programmes.',
    why: 'India has national targets for cleaner shipping and new green-finance channels — SHIPLOOP connects them to real vessels.',
    doThis: 'Look for the badges: Verified (real fact), Proposed (our design), Illustrative (example numbers).',
    terms: ['maritime-india-vision', 'harit-nauka', 'green-bond', 'sagarmala'],
    accent: '#FB923C',
  },
  {
    id: 'ecosystem',
    num: '12',
    nav: 'Who’s involved',
    title: 'Everyone who wins, and how SHIPLOOP earns',
    oneLiner: 'Six partners — owner, bank, tech maker, renter, inspector, insurer — each with a clear reason to join.',
    why: 'A system only works if every participant gains. This map shows each one’s role and reward.',
    doThis: 'Click any partner to see what they do, what they get, and why they would sign up.',
    terms: ['oem', 'saas'],
    accent: '#22D3EE',
  },
  {
    id: 'scale',
    num: '13',
    nav: 'Scale',
    title: 'From one ship to a whole fleet',
    oneLiner: 'Bundle many upgraded ships together and their savings become an investable product.',
    why: 'Big investors buy large, steady pools of repayments. A fleet turns small loans into a green bond market.',
    doThis: 'Pick a fleet size (1 → 1,000 ships) and watch capital, savings and CO₂ avoided grow.',
    terms: ['securitization', 'green-bond', 'co2e'],
    accent: '#22D3EE',
  },
  {
    id: 'verification',
    num: '14',
    nav: 'Proof',
    title: 'Proving the savings are real',
    oneLiner: 'Fuel use is measured on board, normalised for conditions, and an independent verifier checks the saving.',
    why: 'Banks will not lend against a promise. They will lend against a measured, independently audited number.',
    doThis: 'Follow the pipeline from vessel data to settlement, and compare the baseline vs. actual fuel curve.',
    terms: ['baseline', 'oracle', 'class-society', 'iot', 'mrv'],
    accent: '#22D3EE',
  },
  {
    id: 'risk',
    num: '15',
    nav: 'Stress test',
    title: 'What if things go wrong?',
    oneLiner: 'Push the model through bad scenarios — fuel price crash, dirty hull, ship stuck in port.',
    why: 'Every loan has risks. This shows how much can go wrong before repayments are missed, and the safety nets that kick in.',
    doThis: 'Click a stress scenario, or drag the sliders down, and watch the coverage ratio and safety nets react.',
    terms: ['stress-test', 'dscr', 'hull-fouling', 'off-hire', 'debt-reserve'],
    accent: '#F59E0B',
  },
  {
    id: 'sources',
    num: '16',
    nav: 'Sources',
    title: 'The evidence library',
    oneLiner: 'Every claim on this site, traced to its source.',
    why: 'A financing model is only as credible as its evidence. Each source says what it supports and how strong it is.',
    doThis: 'Filter by theme, search, and open any original document.',
    terms: [],
    accent: '#22D3EE',
  },
  {
    id: 'closing',
    num: '17',
    nav: 'Finale',
    title: 'A better tomorrow starts at sea',
    oneLiner: 'Better economics, smarter shipping and a cleaner tomorrow — connected.',
    why: '',
    doThis: '',
    terms: [],
    accent: '#22D3EE',
  },
];

/** Plain-English lines from chapters that were merged into others in the immersive redesign. */
export const MERGED_LINES = {
  engine: 'Each stage has a clear owner (bank, shipyard, ship, verifier, smart contract, owner) so nobody has to trust a promise.',
  takeaway: 'The ship does not wait for spare cash. The fuel it saves pays for the change.',
};

export const CHAPTER_BY_ID: Record<string, Chapter> = Object.fromEntries(
  CHAPTERS.map(c => [c.id, c]),
);

export interface GlossaryTerm {
  key: string;
  term: string;
  plain: string;         // definition a non-expert understands
  example?: string;      // concrete example in SHIPLOOP context
  group: 'Money' | 'Shipping' | 'Technology' | 'Proof' | 'Policy';
}

export const GLOSSARY: GlossaryTerm[] = [
  // ── Money ──────────────────────────────────────────────
  { key: 'capex', term: 'CAPEX', group: 'Money', plain: 'Capital expenditure — the one-time upfront cost of buying and installing equipment.', example: 'Four rotor sails on a Panamax ship: about ₹30 Crore.' },
  { key: 'crore', term: '₹ Crore (Cr)', group: 'Money', plain: 'An Indian number unit equal to 10 million rupees (1,00,00,000).', example: '₹30 Cr ≈ US$3.2 million (at ~₹92.7 per US$, Nov 2026).' },
  { key: 'payback', term: 'Payback period', group: 'Money', plain: 'How long it takes for the savings to add up to the original cost.', example: '₹30 Cr ÷ ₹5.06 Cr saved per year ≈ 5.9 years.' },
  { key: 'pay-as-you-save', term: 'Pay-as-you-save', group: 'Money', plain: 'A financing model where you repay a loan only out of the money the upgrade saves you.' },
  { key: 'spv', term: 'SPV (Special Purpose Vehicle)', group: 'Money', plain: 'A separate company created only to hold one project’s money, so its risks stay ring-fenced from everything else.' },
  { key: 'amortization', term: 'Amortization', group: 'Money', plain: 'Paying off a loan in regular instalments until nothing is owed.' },
  { key: 'principal', term: 'Principal', group: 'Money', plain: 'The original amount borrowed, not counting interest.' },
  { key: 'interest', term: 'Interest rate', group: 'Money', plain: 'The extra percentage a lender charges each year for lending money. The model defaults to 0% to show the pure savings effect — you can raise it.' },
  { key: 'tenure', term: 'Loan tenure / base loan term', group: 'Money', plain: 'How many years the loan lasts until it is fully repaid.', example: 'Default: 6 years (72 months).' },
  { key: 'additional-profit-period', term: 'Additional profit period', group: 'Money', plain: 'Optional extra months AFTER the loan is fully repaid, during which savings are shared between bank and owner (default 90% / 10%). Set to 0 to switch it off.' },
  { key: 'escrow', term: 'Escrow', group: 'Money', plain: 'Money held by a neutral party and released only when agreed conditions are met.' },
  { key: 'senior-debt', term: 'Senior debt', group: 'Money', plain: 'A loan that gets repaid first, before anyone else takes a share. Safer for the lender.' },
  { key: 'waterfall', term: 'Cash waterfall', group: 'Money', plain: 'A fixed order in which money is paid out — the first bucket fills before anything spills into the next.' },
  { key: 'dscr', term: 'DSCR (Debt Service Coverage Ratio)', group: 'Money', plain: 'Savings available ÷ loan repayment due. Above 1.0× means savings cover the repayment; below 1.0× means a shortfall.', example: '₹5.06 Cr saved ÷ ₹5.00 Cr due = 1.01×.' },
  { key: 'debt-reserve', term: 'Debt service reserve', group: 'Money', plain: 'A cash cushion set aside upfront to cover repayments during a bad month or year.' },
  { key: 'stress-test', term: 'Stress test', group: 'Money', plain: 'Deliberately running a plan through bad scenarios to see where it breaks.' },
  { key: 'securitization', term: 'Securitization', group: 'Money', plain: 'Bundling many small loans into one larger investment that big investors can buy.' },
  { key: 'green-bond', term: 'Green bond', group: 'Money', plain: 'A bond whose money must be spent on environmental projects. Investors get regular repayments.' },
  { key: 'saas', term: 'SaaS', group: 'Money', plain: 'Software-as-a-Service — a recurring subscription fee for using software, here the monitoring platform.' },

  // ── Shipping ───────────────────────────────────────────
  { key: 'bunker', term: 'Bunker fuel', group: 'Shipping', plain: 'The heavy fuel oil that powers large ships. “Bunkering” means refuelling.' },
  { key: 'vlsfo', term: 'VLSFO', group: 'Shipping', plain: 'Very Low Sulphur Fuel Oil — the standard marine fuel since 2020.', example: 'Model default: ₹67,500 per tonne.' },
  { key: 'retrofit', term: 'Retrofit', group: 'Shipping', plain: 'Adding new equipment to an existing ship rather than building a new one.' },
  { key: 'split-incentive', term: 'Split incentive', group: 'Shipping', plain: 'When the person who would pay for an upgrade (owner) is not the person who enjoys its savings (the renter who buys fuel), so nobody upgrades.' },
  { key: 'voyage-charter', term: 'Voyage charter', group: 'Shipping', plain: 'The ship is hired for one trip. The OWNER pays for fuel, so the owner keeps the savings.' },
  { key: 'time-charter', term: 'Time charter', group: 'Shipping', plain: 'The ship is hired for a period of time. The RENTER (charterer) pays for fuel, so savings must be shared by agreement.' },
  { key: 'bareboat', term: 'Bareboat charter', group: 'Shipping', plain: 'The renter takes over the whole ship — crew, running costs and fuel — almost like a long lease.' },
  { key: 'coa', term: 'COA (Contract of Affreightment)', group: 'Shipping', plain: 'A deal to carry a set amount of cargo over time, on whichever ships the owner chooses.' },
  { key: 'bimco', term: 'BIMCO clause', group: 'Shipping', plain: 'Standard contract wording published by BIMCO, the global shipping association. SHIPLOOP proposes a “green clause” to share savings.' },
  { key: 'hull-fouling', term: 'Hull fouling', group: 'Shipping', plain: 'Barnacles and algae growing on the hull, which slows the ship and increases fuel use.' },
  { key: 'off-hire', term: 'Off-hire', group: 'Shipping', plain: 'Time when a ship is not earning — e.g. stuck in repair or waiting in port.' },
  { key: 'drydock', term: 'Drydock', group: 'Shipping', plain: 'Taking a ship out of the water for maintenance; the ideal time to install upgrades.' },

  // ── Technology ─────────────────────────────────────────
  { key: 'flettner', term: 'Flettner rotor sail', group: 'Technology', plain: 'A tall spinning cylinder on deck that uses wind to push the ship forward, reducing engine load.', example: 'Four medium rotors ≈ 7.5% fuel saving in the base case.' },
  { key: 'air-lubrication', term: 'Air lubrication', group: 'Technology', plain: 'A carpet of tiny bubbles pumped under the hull to reduce water drag.' },
  { key: 'telemetry', term: 'Telemetry', group: 'Technology', plain: 'Data automatically collected by sensors and sent to a remote system.' },
  { key: 'iot', term: 'IoT sensors', group: 'Technology', plain: 'Internet-connected devices on board — fuel flow meters, shaft torque sensors, GPS — that report data continuously.' },
  { key: 'trl', term: 'TRL-9', group: 'Technology', plain: 'Technology Readiness Level 9 — the highest level, meaning it is proven in real commercial operation.' },
  { key: 'oem', term: 'OEM', group: 'Technology', plain: 'Original Equipment Manufacturer — the company that makes the rotor sails or other hardware.' },

  // ── Proof ──────────────────────────────────────────────
  { key: 'verification', term: 'Verified savings', group: 'Proof', plain: 'Fuel savings that are measured by sensors and certified by an independent inspector — not just estimated.' },
  { key: 'baseline', term: 'Baseline', group: 'Proof', plain: 'How much fuel the ship WOULD have burned without the upgrade, adjusted for speed, weather and load. Savings = baseline − actual.' },
  { key: 'oracle', term: 'Oracle', group: 'Proof', plain: 'A trusted data feed that brings real-world measurements into the payment system so repayments happen automatically.' },
  { key: 'class-society', term: 'Classification society', group: 'Proof', plain: 'Independent ship inspectors such as DNV or Bureau Veritas, who certify ships and their performance.' },
  { key: 'mrv', term: 'MRV', group: 'Proof', plain: 'Monitoring, Reporting and Verification — the official process for measuring a ship’s fuel and emissions.' },
  { key: 'co2e', term: 'CO₂e', group: 'Proof', plain: 'Carbon dioxide equivalent — a single number for all greenhouse gases. Burning 1 tonne of marine fuel releases roughly 3.1 tonnes of CO₂.' },

  // ── Policy ─────────────────────────────────────────────
  { key: 'cii', term: 'CII rating', group: 'Policy', plain: 'Carbon Intensity Indicator — an A-to-E grade the IMO gives each ship yearly for how efficiently it carries cargo. A ship rated E once, or D three years in a row, must file a corrective action plan.', example: 'Base case improves a ship from D to C.' },
  { key: 'eu-ets', term: 'EU ETS', group: 'Policy', plain: 'The EU Emissions Trading System — ships of 5,000 GT+ must surrender allowances for 100% of emissions within/between EU ports and 50% on voyages into or out of the EU (fully phased in from 2026).' },
  { key: 'fueleu', term: 'FuelEU Maritime', group: 'Policy', plain: 'An EU rule from 2025 that limits how carbon-intensive a ship’s fuel can be, with penalties for exceeding it.' },
  { key: 'imo', term: 'IMO Net-Zero', group: 'Policy', plain: 'The International Maritime Organization’s goal of net-zero shipping emissions by or around 2050. Its Net-Zero Framework (fuel standard + GHG pricing) was approved in draft in 2025; formal adoption is scheduled for decision in December 2026.' },
  { key: 'feet', term: 'FEET', group: 'Policy', plain: 'Fund for Energy Efficiency Technologies — launched by GCMD and AIM Horizon Investments, closed Nov 2025 at up to US$35M. It finances ship efficiency upgrades that are repaid from verified savings. SHIPLOOP’s real-world benchmark.' },
  { key: 'maritime-india-vision', term: 'Maritime India Vision 2030', group: 'Policy', plain: 'The Government of India’s 10-year plan to modernise ports, shipping and shipbuilding — including a 30% cut in carbon intensity per tonne of cargo handled at ports by 2030.' },
  { key: 'harit-nauka', term: 'Harit Nauka', group: 'Policy', plain: 'India’s guidelines for greener inland vessels — a national push towards clean shipping.' },
  { key: 'sagarmala', term: 'Sagarmala', group: 'Policy', plain: 'India’s national programme for port-led development and coastal shipping.' },
];

export const GLOSSARY_BY_KEY: Record<string, GlossaryTerm> = Object.fromEntries(
  GLOSSARY.map(g => [g.key, g]),
);

/** The chapter number shown for a chapter id (e.g. "05"), so in-page kickers follow the guide. */
export const chapterNum = (id: string) => CHAPTER_BY_ID[id]?.num ?? '';
