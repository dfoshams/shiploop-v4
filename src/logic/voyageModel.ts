/**
 * Voyage model — per-voyage figures for one route, built on the calculator's
 * own inputs. It sits beside the financial engine and never changes it.
 *
 * Every formula is deliberately simple and printed on screen:
 *
 *   reference daily fuel  = annual fuel ÷ sailing days            (calculator inputs)
 *   daily fuel at speed v = reference × (v ÷ v_ref)³ × (1 + weather allowance)
 *   passage days          = distance (nm) ÷ (v × 24)
 *   baseline fuel         = daily fuel × passage days             (+ ballast leg × ballast share, if included)
 *   fuel cost             = fuel × price                          (the calculator's scenario price)
 *   fuel saved            = baseline fuel × saving %              (a scenario value for this route)
 *   cost saved            = fuel saved × price
 *   CO₂                   = fuel × 3.114 t per t                  (the calculator's IMO factor, EMISSIONS-001)
 *
 * Simplifications, stated where the numbers appear:
 *  · the cube law is an approximation of how fuel use rises with speed;
 *  · one constant speed for the whole passage (no weather routing, currents, canal waits or slow steaming);
 *  · the same saving % applies along the whole route, although wind-assisted savings vary with wind
 *    strength and direction, season and speed — so a ±50 % band is always shown alongside it;
 *  · canal tolls, port costs, charter hire and insurance are not included.
 */

export interface VoyageAssumptions {
  /** Assumed constant service speed, knots. */
  speedKn: number;
  /** Speed at which the calculator's average daily fuel applies, knots (assumption). */
  refSpeedKn: number;
  /** Extra fuel allowance for weather on this route, % (scenario; default 0). */
  weatherPct: number;
  /** Include the ballast (empty) return leg in the voyage figures. */
  roundTrip: boolean;
  /** Ballast-leg consumption as a share of laden consumption at the same speed (assumption). */
  ballastShare: number;
  /** Days in port per round voyage: loading, discharging, waiting (assumption; used for the year view only). */
  portDays: number;
  /** Days a year the ship is not trading: drydock, repairs (assumption; used for the year view only). */
  offHireDays: number;
  /** Fuel saving of the retrofit on this route, % (scenario). */
  savingPct: number;
}

/** What the voyage model takes from the calculator. */
export interface CalculatorBasis {
  annualFuelT: number;
  sailingDays: number;
  /** ₹ per tonne, as the calculator applies it in the selected scenario. */
  priceInrPerT: number;
  /** The calculator's modelled saving, % of fuel. */
  calcSavingPct: number;
  /** t CO₂ per t fuel. */
  co2PerT: number;
}

export interface VoyageFigures {
  nm: number;
  speedKn: number;
  /** One-way laden passage, days. */
  passageDays: number;
  /** Days at sea in the figures shown (passage, plus ballast return if included). */
  seaDays: number;
  /** Laden daily fuel at this speed, t/day. */
  dailyFuelT: number;
  baselineFuelT: number;
  retrofitFuelT: number;
  savedFuelT: number;
  savedFuelLowT: number;
  savedFuelHighT: number;
  /** ₹ (rupees, not crore). */
  fuelCostInr: number;
  retrofitFuelCostInr: number;
  savedCostInr: number;
  savedCostLowInr: number;
  savedCostHighInr: number;
  co2BaselineT: number;
  co2RetrofitT: number;
  co2AvoidedT: number;
}

export interface YearOnTrade {
  /** Round voyage length: laden passage + ballast return + port days. */
  roundVoyageDays: number;
  voyagesPerYear: number;
  seaDaysPerYear: number;
  annualFuelT: number;
  annualSavedFuelT: number;
  annualSavedCostInr: number;
}

export const DEFAULT_ASSUMPTIONS: Omit<VoyageAssumptions, 'savingPct'> = {
  speedKn: 14,
  refSpeedKn: 14,
  weatherPct: 0,
  roundTrip: false,
  ballastShare: 0.85,
  portDays: 8,
  offHireDays: 15,
};

export const SPEED_RANGE = { min: 10, max: 15.5, step: 0.5 } as const;
/** The sensitivity band shown next to every saving: half and one-and-a-half times the scenario value. */
export const SAVING_BAND = { low: 0.5, high: 1.5 } as const;

/** Reference daily fuel from the calculator's year: annual fuel ÷ sailing days. */
export function referenceDailyFuel(basis: CalculatorBasis): number {
  return basis.sailingDays > 0 ? basis.annualFuelT / basis.sailingDays : 0;
}

/** Laden daily fuel at a given speed (cube law), including the weather allowance. */
export function dailyFuelAt(basis: CalculatorBasis, a: Pick<VoyageAssumptions, 'speedKn' | 'refSpeedKn' | 'weatherPct'>): number {
  const ref = referenceDailyFuel(basis);
  const ratio = a.refSpeedKn > 0 ? a.speedKn / a.refSpeedKn : 1;
  return ref * ratio ** 3 * (1 + a.weatherPct / 100);
}

export function passageDays(nm: number, speedKn: number): number {
  return speedKn > 0 ? nm / (speedKn * 24) : 0;
}

export function voyageFigures(nm: number, a: VoyageAssumptions, basis: CalculatorBasis): VoyageFigures {
  const days = passageDays(nm, a.speedKn);
  const daily = dailyFuelAt(basis, a);
  const seaDays = a.roundTrip ? days * 2 : days;
  const baseline = daily * days + (a.roundTrip ? daily * a.ballastShare * days : 0);
  const share = Math.max(0, a.savingPct) / 100;
  const saved = baseline * share;
  const price = basis.priceInrPerT;
  return {
    nm,
    speedKn: a.speedKn,
    passageDays: days,
    seaDays,
    dailyFuelT: daily,
    baselineFuelT: baseline,
    retrofitFuelT: baseline - saved,
    savedFuelT: saved,
    savedFuelLowT: saved * SAVING_BAND.low,
    savedFuelHighT: Math.min(baseline, saved * SAVING_BAND.high),
    fuelCostInr: baseline * price,
    retrofitFuelCostInr: (baseline - saved) * price,
    savedCostInr: saved * price,
    savedCostLowInr: saved * SAVING_BAND.low * price,
    savedCostHighInr: Math.min(baseline, saved * SAVING_BAND.high) * price,
    co2BaselineT: baseline * basis.co2PerT,
    co2RetrofitT: (baseline - saved) * basis.co2PerT,
    co2AvoidedT: saved * basis.co2PerT,
  };
}

/** The same ship on this trade for a whole year: round voyages (laden out, ballast back) plus port time. */
export function yearOnTrade(nm: number, a: VoyageAssumptions, basis: CalculatorBasis): YearOnTrade {
  const days = passageDays(nm, a.speedKn);
  const daily = dailyFuelAt(basis, a);
  const roundVoyageDays = days * 2 + a.portDays;
  const available = Math.max(0, 365 - a.offHireDays);
  const voyages = roundVoyageDays > 0 ? available / roundVoyageDays : 0;
  const fuelPerRound = daily * days * (1 + a.ballastShare);
  const annualFuel = voyages * fuelPerRound;
  const saved = annualFuel * (Math.max(0, a.savingPct) / 100);
  return {
    roundVoyageDays,
    voyagesPerYear: voyages,
    seaDaysPerYear: voyages * days * 2,
    annualFuelT: annualFuel,
    annualSavedFuelT: saved,
    annualSavedCostInr: saved * basis.priceInrPerT,
  };
}

/** Differences of one route against another (b − a), for the comparison table. */
export function difference(a: VoyageFigures, b: VoyageFigures) {
  return {
    nm: b.nm - a.nm,
    days: b.seaDays - a.seaDays,
    fuelT: b.baselineFuelT - a.baselineFuelT,
    fuelCostInr: b.fuelCostInr - a.fuelCostInr,
    savedCostInr: b.savedCostInr - a.savedCostInr,
    co2T: b.co2BaselineT - a.co2BaselineT,
  };
}
