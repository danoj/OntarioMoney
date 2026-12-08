/**
 * Mortgage renewal / payment shock (P11). Reuses the P6 engine's semi-annual compounding
 * (mortgagePayment in rent-vs-buy.ts): Canadian fixed-rate mortgages compound twice a year.
 */
import { mortgagePayment, monthlyRate } from "./rent-vs-buy";

export interface RenewalRules {
  stressFloor: number;        // 5.25%
  stressBuffer: number;       // contract + 2%
  rateHoldDays: number;       // 120, lender practice
  shopDiscount: number;       // default shopped rate = offered − 0.25%
  postedRates: { byTerm: Record<string, number> };
  defaultSigningDiscount: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** Balance after `months` payments of `payment` on `principal` at `annual` (semi-annual compounding). */
export function balanceAfter(principal: number, annual: number, payment: number, months: number): number {
  const i = monthlyRate(annual);
  let b = principal;
  for (let m = 0; m < months && b > 0; m++) b = b * (1 + i) - payment;
  return Math.max(0, b);
}

/** Yearly balances over a term (index 0 = start). */
export function balancePath(principal: number, annual: number, payment: number, years: number): number[] {
  const out = [principal];
  for (let y = 1; y <= years; y++) out.push(balanceAfter(principal, annual, payment, y * 12));
  return out;
}

/** Total interest paid over the full amortization at a fixed rate. */
export function lifetimeInterest(principal: number, annual: number, amortYears: number): number {
  return mortgagePayment(principal, annual, Math.round(amortYears * 12)) * Math.round(amortYears * 12) - principal;
}

/** Interest paid over the first `months` payments. */
export function interestOver(principal: number, annual: number, payment: number, months: number): number {
  return payment * months - (principal - balanceAfter(principal, annual, payment, months));
}

export interface RenewalInput {
  balance: number;            // at renewal
  currentRate: number;        // today's contract rate
  currentPayment?: number;    // monthly; if not given, the payment that amortizes the balance over remainingYears at currentRate
  remainingYears: number;     // amortization left at renewal
  offeredRate: number;        // rate offered at renewal
  shoppedRate: number;        // what another lender / broker offers
  newAmortYears: number;      // usually = remainingYears
  termYears: number;          // new term, usually 5
}

export interface RenewalResult {
  currentPayment: number;
  newPayment: number;
  shock: number;              // $ a month
  shockPct: number;
  shoppedPayment: number;
  shopSaves: number;          // $ a month
  shopSavesTerm: number;      // over the term
  interestOverTerm: { offered: number; shopped: number };
  balanceEndOfTerm: { offered: number; shopped: number };
  extendCost: number;         // extra lifetime interest vs keeping the remaining amortization (offered rate)
  pathOffered: number[];
  pathShopped: number[];
}

export function renewal(i: RenewalInput): RenewalResult {
  const n = Math.round(i.newAmortYears * 12), term = Math.round(i.termYears * 12);
  const current = i.currentPayment && i.currentPayment > 0 ? i.currentPayment : mortgagePayment(i.balance, i.currentRate, Math.round(i.remainingYears * 12));
  const pay = mortgagePayment(i.balance, i.offeredRate, n);
  const shopPay = mortgagePayment(i.balance, i.shoppedRate, n);
  const save = pay - shopPay;
  const keep = lifetimeInterest(i.balance, i.offeredRate, i.remainingYears);
  const chosen = lifetimeInterest(i.balance, i.offeredRate, i.newAmortYears);
  return {
    currentPayment: cents(current),
    newPayment: cents(pay),
    shock: cents(pay - current),
    shockPct: current > 0 ? (pay - current) / current : 0,
    shoppedPayment: cents(shopPay),
    shopSaves: cents(save),
    shopSavesTerm: cents(save * term), // unrounded monthly × months
    interestOverTerm: { offered: cents(interestOver(i.balance, i.offeredRate, pay, term)), shopped: cents(interestOver(i.balance, i.shoppedRate, shopPay, term)) },
    balanceEndOfTerm: { offered: cents(balanceAfter(i.balance, i.offeredRate, pay, term)), shopped: cents(balanceAfter(i.balance, i.shoppedRate, shopPay, term)) },
    extendCost: cents(chosen - keep),
    pathOffered: balancePath(i.balance, i.offeredRate, pay, i.termYears),
    pathShopped: balancePath(i.balance, i.shoppedRate, shopPay, i.termYears),
  };
}

/** Sensitivity grid: monthly payment for each rate × amortization. */
export function paymentGrid(balance: number, rates: number[], amorts: number[]): number[][] {
  return rates.map((r) => amorts.map((a) => cents(mortgagePayment(balance, r, Math.round(a * 12)))));
}

// ---------------------------------------------------------------- stress test

export type RenewalPath = "stay" | "switch" | "refinance";

/**
 * Qualifying rate. Renewing with your lender: no new qualification. Straight switch of an uninsured
 * mortgage to another federally regulated lender (same balance, no longer amortization): since
 * Nov 21, 2024 OSFI no longer prescribes the minimum qualifying rate, so the contract rate is used here.
 * Refinance (more money, or a longer amortization when switching): max(contract + 2%, 5.25%).
 */
export function qualifyingRate(path: RenewalPath, contract: number, r: RenewalRules): number | null {
  if (path === "stay") return null;
  if (path === "switch") return contract;
  return Math.max(contract + r.stressBuffer, r.stressFloor);
}

// ---------------------------------------------------------------- break early

export interface PenaltyInput {
  balance: number;
  contractRate: number;
  fixed: boolean;
  monthsLeft: number;           // left in the current term
  postedAtSigning?: number;     // the lender's posted rate for your term when you signed (big-bank method)
  comparisonRate?: number;      // the lender's rate today for a term close to the time left
}

export interface PenaltyResult {
  threeMonths: number;
  irdPublished: number;         // IRD using today's rate for the time left, no discount
  irdDiscounted: number;        // big-bank method: today's posted for the time left, minus your original discount
  low: number; high: number;
  method: "3 months" | "IRD";
}

/** Posted rate for the term closest below the months left (banks usually round down). */
export function postedForMonths(monthsLeft: number, r: RenewalRules): number {
  const terms = Object.keys(r.postedRates.byTerm).map(Number).sort((a, b) => a - b);
  const want = Math.max(terms[0], Math.min(terms[terms.length - 1], Math.floor(monthsLeft / 12) || 1));
  const t = terms.filter((x) => x <= want).pop() ?? terms[0];
  return r.postedRates.byTerm[String(t)];
}

export function breakPenalty(i: PenaltyInput, r: RenewalRules): PenaltyResult {
  const b = Math.max(0, i.balance), yrs = Math.max(0, i.monthsLeft) / 12;
  const three = b * i.contractRate * 0.25;
  if (!i.fixed) return { threeMonths: cents(three), irdPublished: 0, irdDiscounted: 0, low: cents(three), high: cents(three), method: "3 months" };
  const posted = i.comparisonRate ?? postedForMonths(i.monthsLeft, r);
  const discount = Math.max(0, (i.postedAtSigning ?? i.contractRate + r.defaultSigningDiscount) - i.contractRate);
  // Published-rate IRD: compares your rate with today's rate for the time left (no discount).
  const irdPublished = b * Math.max(0, i.contractRate - posted) * yrs;
  // Big-bank (discounted posted) IRD: today's posted rate for the time left, minus the discount you got.
  const irdDiscounted = b * Math.max(0, i.contractRate - (posted - discount)) * yrs;
  const low = Math.max(three, irdPublished), high = Math.max(three, irdDiscounted);
  return { threeMonths: cents(three), irdPublished: cents(irdPublished), irdDiscounted: cents(irdDiscounted), low: cents(low), high: cents(high), method: high > three ? "IRD" : "3 months" };
}

export interface BreakVerdict {
  worthIt: boolean;
  savedPerMonth: number;        // interest a month saved by switching to the new rate now (first month)
  savedOverTerm: number;        // interest saved over the months left
  paybackMonths: number | null;
}

/** Break now and take `newRate` for the rest of the current term, vs keep your rate until renewal. */
export function breakVerdict(balance: number, contract: number, newRate: number, monthsLeft: number, penalty: number, remainingYears: number): BreakVerdict {
  const m = Math.max(0, Math.round(monthsLeft));
  const n = Math.round(remainingYears * 12) + m; // amortization left today
  const payOld = mortgagePayment(balance, contract, n), payNew = mortgagePayment(balance, newRate, n);
  const intOld = interestOver(balance, contract, payOld, m), intNew = interestOver(balance, newRate, payNew, m);
  const saved = intOld - intNew;
  const perMonth = m ? saved / m : 0;
  const worth = saved > penalty && perMonth > 0;
  return { worthIt: worth, savedPerMonth: cents(perMonth), savedOverTerm: cents(saved), paybackMonths: perMonth > 0 ? Math.ceil(penalty / perMonth) : null };
}

/** Date to start shopping: `days` before renewal. */
export function shopBy(renewal: Date, days: number): Date {
  return new Date(renewal.getTime() - days * 86400000);
}
