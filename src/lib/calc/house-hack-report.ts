/**
 * Page 8, the house hack calculator. Everything here is built from the two shared engines:
 * rentVsBuy (wealth over time, with or without a rented unit) and house-hack.ts (rent, tax,
 * down payment by unit count). No maths is repeated here; this file only puts the pieces together
 * for the page: the month-one cash flow, the yearly rental tax picture, the rent × vacancy grid,
 * "what flips it", and how much less income a lender wants when it counts the rent.
 */
import { rentVsBuy, type HousingRates, type RentBuyInput, type RentBuyResult, type HackInput } from "./rent-vs-buy";
import { minDownForUnits, rentalMonth, type HackRules, type Units } from "./house-hack";
import { whatItTakes, hackCareful, hackAddBack, hackOffset, type AffordInput, type StressTest } from "./affordability";

export interface HackPageInput extends RentBuyInput { hack: HackInput }

export interface CashStep { key: string; amount: number }  // + money out, − money in

export interface HackReport {
  plain: RentBuyResult;          // buying the same home without renting any of it
  hack: RentBuyResult;           // buying it and renting out part of it
  minDown: number; downTooLow: boolean;
  steps: CashStep[];             // month one: costs, less rent, plus tax on the profit
  outBefore: number;             // month one cost of owning, before rent
  outAfter: number;              // month one cost of owning, after the rent (can be negative)
  rentCollected: number;         // after vacancy, month one
  rentCover: number;             // rent collected ÷ mortgage payment
  year: {                        // rental tax picture (Form T776), a year at month-one numbers
    gross: number; vacancyLoss: number; interest: number; propertyTax: number; insurance: number;
    maintenance: number; extra: number; deductible: number; netIncome: number; tax: number; keep: number;
  };
}

export function houseHackReport(inp: HackPageInput, h: HousingRates): HackReport {
  const plain = rentVsBuy({ ...inp, hack: undefined }, h);
  const hack = rentVsBuy(inp, h);
  const minDown = minDownForUnits(inp.price, inp.hack.units, h, inp.hack.rules);
  const m = hack.monthOne, k = inp.hack;
  const rm = rentalMonth({
    grossRent: k.rent, vacancy: k.vacancy, share: k.share, marginalRate: Math.max(0, inp.marginalRate ?? 0),
    interest: m.interest, propertyTax: m.propertyTax, insurance: m.insurance, maintenance: m.maintenance, extraCosts: k.extraCosts,
  });
  const extra = Math.max(0, k.extraCosts);
  const steps: CashStep[] = [
    { key: "payment", amount: m.principal + m.interest },
    { key: "propertyTax", amount: m.propertyTax },
    { key: "insurance", amount: m.insurance },
    { key: "maintenance", amount: m.maintenance },
    ...(m.condo ? [{ key: "condo", amount: m.condo }] : []),
    ...(extra ? [{ key: "extra", amount: extra }] : []),
    { key: "rent", amount: -rm.effective },
    ...(rm.tax ? [{ key: "tax", amount: rm.tax }] : []),
  ];
  const outBefore = m.own;
  const outAfter = m.own - rm.net;
  const share = k.share, Y = 12;
  return {
    plain, hack, minDown, downTooLow: hack.downPayment + 0.5 < minDown,
    steps, outBefore, outAfter, rentCollected: rm.effective,
    rentCover: hack.payment ? rm.effective / hack.payment : 0,
    year: {
      gross: Math.max(0, k.rent) * Y, vacancyLoss: (Math.max(0, k.rent) - rm.effective) * Y,
      interest: share * m.interest * Y, propertyTax: share * m.propertyTax * Y, insurance: share * m.insurance * Y,
      maintenance: share * m.maintenance * Y, extra: extra * Y, deductible: rm.deductible * Y,
      netIncome: rm.taxable * Y, tax: rm.tax * Y, keep: rm.net * Y,
    },
  };
}

/** Smallest down payment for this price as a suite, a duplex and a triplex. */
export function minDownByUnits(price: number, h: HousingRates, r: HackRules): Record<Units, number> {
  return { suite: minDownForUnits(price, "suite", h, r), duplex: minDownForUnits(price, "duplex", h, r), triplex: minDownForUnits(price, "triplex", h, r) };
}

const gapAt = (inp: HackPageInput, h: HousingRates) => { const r = rentVsBuy(inp, h); return r.atHorizon.buy - r.atHorizon.rent; };

/** Buy-with-the-hack minus rent-and-invest at the horizon, for each rent (rows) and vacancy (columns). */
export function hackGrid(inp: HackPageInput, h: HousingRates, rents: number[], vacancies: number[]) {
  return { rents, vacancies, gap: rents.map((rent) => vacancies.map((vacancy) => gapAt({ ...inp, hack: { ...inp.hack, rent, vacancy } }, h))) };
}

/**
 * The rent (or vacancy) at which buying with the hack and renting tie at the horizon,
 * or null when nothing in a sensible range flips it. More rent always helps the owner and
 * more vacancy always hurts, so a simple halving search finds it.
 */
export function hackFlip(inp: HackPageInput, h: HousingRates, key: "rent" | "vacancy"): number | null {
  const at = (v: number) => gapAt({ ...inp, hack: { ...inp.hack, [key]: v } }, h);
  let lo = 0, hi = key === "rent" ? Math.max(15000, inp.hack.rent * 4) : 1;
  let glo = at(lo), ghi = at(hi);
  if (Math.sign(glo) === Math.sign(ghi) || glo === 0 || ghi === 0) return null;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2, gm = at(mid);
    if (Math.sign(gm) === Math.sign(glo)) { lo = mid; glo = gm; } else { hi = mid; ghi = gm; }
  }
  return (lo + hi) / 2;
}

/**
 * Household income a lender wants for this home without the rent, the careful way (half the
 * rent added to income), and the most a lender may allow (the larger of CMHC's add-back cap and a 50% offset).
 * Null when the down payment is below the minimum.
 */
export function incomeNeeded(base: Omit<AffordInput, "income" | "hack">, price: number, rent: number, units: Units, r: HackRules, h: HousingRates, s: StressTest) {
  const inp: AffordInput = { ...base, income: 0 };
  const need = (hack?: AffordInput["hack"]) => whatItTakes(price, { ...inp, hack: hack ? hack : { units, rules: r, offset: 0, addBackIncome: 0 } }, h, s).income;
  const without = need();
  const careful = need(hackCareful(rent, units, r));
  const a = need(hackAddBack(rent, units, r)), b = need(hackOffset(rent, units, r));
  const generous = a == null ? b : b == null ? a : Math.min(a, b);
  return { without, careful: careful == null ? null : Math.max(0, careful), generous: generous == null ? null : Math.max(0, generous) };
}
