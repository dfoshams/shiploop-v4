/**
 * The opening's words, shared by the React hero (story/Opening.tsx) and the
 * static first screen written into index.html at build time (vite.config.ts),
 * so the two can never drift apart.
 */
export const HERO = {
  eyebrow: 'Retrofit decision & financing platform',
  lines: ['Turn fuel', 'savings into', 'financing.'],
  label: 'Turn fuel savings into financing.',
  lede: 'A smarter way to evaluate maritime efficiency retrofits, model their financial value and connect verified savings with financing.',
  explore: 'Explore SHIPLOOP',
  model: 'Explore the financial model',
  plain: 'In plain words: a ship’s green upgrade, paid for by the fuel it saves.',
  baseNote: 'Base case: Panamax bulk carrier, 75,000 DWT, four Flettner rotors · expected scenario',
  ownNote: 'Your scenario from the calculator',
  modelled: 'modelled, not measured',
  cue: 'Scroll to follow the voyage',
  stats: { savings: 'Fuel cost saved per year', capex: 'Retrofit investment', payback: 'Simple payback' },
} as const;

export const fmtSavings = (v: number) => `₹${v.toFixed(2)} Cr`;
export const fmtCapex = (v: number) => `₹${v.toFixed(v % 1 ? 1 : 0)} Cr`;
export const fmtPayback = (v: number) => `${v.toFixed(1)} yrs`;
