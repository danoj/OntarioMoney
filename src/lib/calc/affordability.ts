/**
 * How much home can I afford? Ontario, insured or conventional mortgage.
 *
 * Lenders check three things, and the lowest one sets your maximum price:
 * - GDS (gross debt service): mortgage payment at the qualifying rate + property tax + heat
 *   + 50% of condo fees, as a share of gross monthly income. Cap 39%.
 * - TDS (total debt service): GDS costs + other debt payments. Cap 44%.
 * - Down payment rules: 5% of the first $500k, 10% of the rest, 20% at $1.5M or more.
 * The qualifying rate (stress test) is the greater of your rate + 2% or 5.25% (CMHC for insured,
 * OSFI B-20 for uninsured). The payment is on the whole loan including the CMHC premium.
 * Mortgages are Canadian: interest compounds semi-annually, payments are monthly.
 *
 * "Comfortable" is the price where housing costs at your actual rate (full condo fees)
 * stay under a share of gross income (30% by default, CMHC's affordability line),
 * never above what lenders allow.
 */
import { cmhcRate, minimumDown, mortgagePayment, landTransferTax, type HousingRates } from "./rent-vs-buy";

export interface StressTest { buffer: number; floor: number; gdsMax: number; tdsMax: number }

export interface AffordInput {
  income: number;          // household gross income per year (you + co-applicant)
  down: number;            // down payment in dollars
  debts: number;           // other debt payments per month (car, cards, loans)
  propertyTaxRate: number; // share of home value per year
  heat: number;            // per month
  condoFees: number;       // per month
  rate: number;            // contract rate, e.g. 0.0434
  amortYears: number;      // 25 or 30
  comfortPct: number;      // e.g. 0.30
  closingCosts: number;    // legal, inspection, title insurance, adjustments
  firstTimeBuyer: boolean;
  toronto: boolean;
}

export type Limit = "gds" | "tds" | "down";

export interface PriceCheck {
  price: number; loan: number; cmhcRate: number; cmhcPremium: number; cmhcPst: number; mortgage: number;
  qualPayment: number;     // monthly payment at the qualifying rate
  payment: number;         // monthly payment at your rate
  propertyTax: number;     // per month
  gdsCosts: number;        // qualifying payment + tax + heat + 50% condo, per month
  gds: number; tds: number;
  minDown: number; downOk: boolean; gdsOk: boolean; tdsOk: boolean; ok: boolean;
  landTransferTax: number; cashToClose: number;
  housingActual: number;   // payment at your rate + tax + heat + full condo, per month
}

export interface AffordResult {
  qualRate: number;
  maxByGds: number; maxByTds: number; maxByDown: number;
  maxPrice: number; limit: Limit;
  comfortPrice: number; comfortByIncome: number;
  atMax: PriceCheck; atComfort: PriceCheck;
}

const pos = (n: number) => (isFinite(n) && n > 0 ? n : 0);
export const qualifyingRate = (rate: number, s: StressTest) => Math.max(rate + s.buffer, s.floor);

export function checkPrice(price: number, inp: AffordInput, h: HousingRates, s: StressTest): PriceCheck {
  const P = pos(price), D = Math.min(P, pos(inp.down)), inc = pos(inp.income) / 12;
  const loan = P - D;
  const ltv = P ? loan / P : 0;
  const cr = cmhcRate(ltv, inp.amortYears, h);
  const cmhcPremium = loan * cr;
  const mortgage = loan + cmhcPremium;
  const n = inp.amortYears * 12;
  const qualPayment = mortgagePayment(mortgage, qualifyingRate(inp.rate, s), n);
  const payment = mortgagePayment(mortgage, inp.rate, n);
  const propertyTax = (P * pos(inp.propertyTaxRate)) / 12;
  const gdsCosts = qualPayment + propertyTax + pos(inp.heat) + 0.5 * pos(inp.condoFees);
  const gds = inc ? gdsCosts / inc : Infinity;
  const tds = inc ? (gdsCosts + pos(inp.debts)) / inc : Infinity;
  const minDown = minimumDown(P, h);
  const downOk = D + 0.5 >= minDown;
  const gdsOk = gds <= s.gdsMax + 1e-9, tdsOk = tds <= s.tdsMax + 1e-9;
  const ltt = landTransferTax(P, inp.toronto, inp.firstTimeBuyer, h);
  const lttAll = ltt.net + (inp.toronto ? h.torontoAdminFee : 0);
  const cmhcPst = cmhcPremium * h.cmhcPstRate;
  return {
    price: P, loan, cmhcRate: cr, cmhcPremium, cmhcPst, mortgage, qualPayment, payment, propertyTax, gdsCosts, gds, tds,
    minDown, downOk, gdsOk, tdsOk, ok: downOk && gdsOk && tdsOk,
    landTransferTax: lttAll, cashToClose: D + lttAll + cmhcPst + pos(inp.closingCosts),
    housingActual: payment + propertyTax + pos(inp.heat) + pos(inp.condoFees),
  };
}

/** Largest price (to the dollar) for which `ok` holds; `ok` must turn false once and stay false. */
function largest(ok: (p: number) => boolean, lo: number, hi = 20_000_000): number {
  if (!ok(lo)) return lo;
  if (ok(hi)) return hi;
  while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (ok(m)) lo = m; else hi = m; }
  return lo;
}

/** Highest price the down payment rules allow for this down payment. */
export function maxPriceForDown(down: number, h: HousingRates): number {
  const D = pos(down);
  if (D >= h.insuredPriceCap * 0.2) return Math.floor(D / 0.2);
  // Below the insured cap: 5% of the first band, 10% above it.
  const [b1, b2] = h.minDown;
  const first = (b1.upTo ?? Infinity) * b1.rate;
  const p = D <= first ? D / b1.rate : (b1.upTo as number) + (D - first) / b2.rate;
  return Math.floor(Math.min(p, h.insuredPriceCap - 1));
}

export function affordability(inp: AffordInput, h: HousingRates, s: StressTest): AffordResult {
  const D = pos(inp.down);
  const maxByGds = largest((p) => checkPrice(p, inp, h, s).gdsOk, D);
  const maxByTds = largest((p) => checkPrice(p, inp, h, s).tdsOk, D);
  const maxByDown = maxPriceForDown(D, h);
  const maxPrice = Math.min(maxByGds, maxByTds, maxByDown);
  // GDS is named first on a tie: it is the rule people can act on (price, tax, heat).
  const limit: Limit = maxPrice === maxByGds ? "gds" : maxPrice === maxByTds ? "tds" : "down";
  const comfortByIncome = largest((p) => checkPrice(p, inp, h, s).housingActual <= (pos(inp.comfortPct) * pos(inp.income)) / 12 + 1e-6, D);
  const comfortPrice = Math.min(comfortByIncome, maxPrice);
  return {
    qualRate: qualifyingRate(inp.rate, s), maxByGds, maxByTds, maxByDown, maxPrice, limit, comfortPrice, comfortByIncome,
    atMax: checkPrice(maxPrice, inp, h, s), atComfort: checkPrice(comfortPrice, inp, h, s),
  };
}

export interface WhatItTakes {
  income: number | null;   // household income needed (null if income alone can't do it)
  down: number | null;     // down payment needed
  debts: number | null;    // monthly debts must fall to this (null if clearing debts isn't enough)
  rate: number | null;     // contract rate needed (null if even 0% isn't enough, because of the 5.25% floor)
}

/** What would it take to buy `target`? Each lever alone, others unchanged. */
export function whatItTakes(target: number, inp: AffordInput, h: HousingRates, s: StressTest): WhatItTakes {
  const c = checkPrice(target, inp, h, s);
  // Income: both ratios scale with income, so solve directly (only if the down payment is enough).
  const income = c.downOk ? Math.ceil(Math.max(c.gdsCosts / s.gdsMax, (c.gdsCosts + pos(inp.debts)) / s.tdsMax) * 12) : null;
  // Down payment: more down never hurts; search for the smallest that passes everything.
  const passD = (d: number) => checkPrice(target, { ...inp, down: d }, h, s).ok;
  let down: number | null = null;
  if (passD(target)) { let lo = pos(inp.down), hi = target; if (passD(lo)) down = lo; else { while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (passD(m)) hi = m; else lo = m; } down = hi; } }
  // Debts: only helps when GDS and the down payment already pass.
  const inc = pos(inp.income) / 12;
  const debts = c.downOk && c.gdsOk ? Math.max(0, Math.floor(s.tdsMax * inc - c.gdsCosts)) : null;
  // Rate: lower rates help until the 5.25% floor takes over.
  const passR = (r: number) => checkPrice(target, { ...inp, rate: r }, h, s).ok;
  let rate: number | null = null;
  if (passR(0)) { let lo = 0, hi = pos(inp.rate); if (passR(hi)) rate = hi; else { while (hi - lo > 0.00001) { const m = (lo + hi) / 2; if (passR(m)) lo = m; else hi = m; } rate = Math.floor(lo * 10000) / 10000; } }
  return { income, down, debts, rate };
}

/** Lender maximum price for income and rate offsets around the input. */
export function sensitivity(inp: AffordInput, h: HousingRates, s: StressTest, incomeOff: number[], rateOff: number[]) {
  const incomes = incomeOff.map((o) => Math.max(0, inp.income + o));
  const rates = rateOff.map((o) => Math.max(0, inp.rate + o));
  const price = incomes.map((income) => rates.map((rate) => affordability({ ...inp, income, rate }, h, s).maxPrice));
  return { incomes, rates, price };
}
