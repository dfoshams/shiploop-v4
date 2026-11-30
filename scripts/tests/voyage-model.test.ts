/**
 * Checks for src/logic/voyageModel.ts — run with: npm run test:voyage   (or: npx tsx scripts/tests/voyage-model.test.ts)
 * Every expected value is worked out by hand from the published formula.
 */
import { voyageFigures, yearOnTrade, dailyFuelAt, passageDays, referenceDailyFuel, DEFAULT_ASSUMPTIONS, difference } from '../../src/logic/voyageModel';

let fails = 0;
const near = (name: string, got: number, want: number, tol = 1e-6) => {
  const ok = Math.abs(got - want) <= tol * Math.max(1, Math.abs(want));
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got} (expected ${want})`);
};

const basis = { annualFuelT: 10000, sailingDays: 300, priceInrPerT: 67500, calcSavingPct: 7.5, co2PerT: 3.114 };
const a = { ...DEFAULT_ASSUMPTIONS, savingPct: 7.5 };

near('reference daily fuel = 10,000 / 300', referenceDailyFuel(basis), 10000 / 300);
near('daily fuel at the reference speed', dailyFuelAt(basis, a), 10000 / 300);
near('daily fuel at 12 kn follows the cube law', dailyFuelAt(basis, { ...a, speedKn: 12 }), (10000 / 300) * (12 / 14) ** 3);
near('weather allowance 10% adds 10%', dailyFuelAt(basis, { ...a, weatherPct: 10 }), (10000 / 300) * 1.1);
near('passage days = 9,688 nm / (14 kn × 24)', passageDays(9688, 14), 9688 / 336);

const v = voyageFigures(9688, a, basis);
const days = 9688 / 336, daily = 10000 / 300, fuel = days * daily;
near('baseline fuel = daily × days', v.baselineFuelT, fuel);
near('fuel cost = fuel × price', v.fuelCostInr, fuel * 67500);
near('fuel saved = baseline × 7.5%', v.savedFuelT, fuel * 0.075);
near('cost saved = saved × price', v.savedCostInr, fuel * 0.075 * 67500);
near('CO₂ baseline = fuel × 3.114', v.co2BaselineT, fuel * 3.114);
near('CO₂ avoided = saved × 3.114', v.co2AvoidedT, fuel * 0.075 * 3.114);
near('retrofit fuel = baseline − saved', v.retrofitFuelT, fuel * 0.925);
near('band low = half the saving', v.savedFuelLowT, fuel * 0.0375);
near('band high = 1.5 × the saving', v.savedFuelHighT, fuel * 0.1125);

const rt = voyageFigures(9688, { ...a, roundTrip: true }, basis);
near('round trip adds the ballast leg at 85%', rt.baselineFuelT, fuel * 1.85);
near('round trip doubles the sea days', rt.seaDays, days * 2);

const slow = voyageFigures(9688, { ...a, speedKn: 12 }, basis);
near('slower: more days', slow.passageDays, 9688 / 288);
near('slower: less fuel (cube law)', slow.baselineFuelT, (9688 / 288) * daily * (12 / 14) ** 3);

const y = yearOnTrade(9688, a, basis);
near('round voyage days = 2 × passage + 8 port days', y.roundVoyageDays, days * 2 + 8);
near('voyages a year = 350 / round voyage days', y.voyagesPerYear, 350 / (days * 2 + 8));
near('annual fuel = voyages × (laden + 85% ballast)', y.annualFuelT, (350 / (days * 2 + 8)) * daily * days * 1.85);

const d = difference(voyageFigures(9688, a, basis), voyageFigures(12008, a, basis));
near('Cape − Suez distance', d.nm, 12008 - 9688);
near('Cape − Suez fuel', d.fuelT, ((12008 - 9688) / 336) * daily);

const zero = voyageFigures(1000, { ...a, savingPct: 0 }, basis);
near('0% saving saves nothing', zero.savedCostInr, 0);
const noDays = voyageFigures(1000, a, { ...basis, sailingDays: 0 });
near('no sailing days → no fuel (no division by zero)', noDays.baselineFuelT, 0);

console.log(fails ? `\n${fails} FAILED` : '\nall voyage model checks passed');
process.exit(fails ? 1 : 0);
