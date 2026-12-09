/**
 * HELOC calculator (P12, plan v2.10/v2.11).
 * A HELOC is variable-rate revolving credit: interest accrues daily on the drawn balance
 * (balance × rate ÷ 365) and is charged monthly, so payoff schedules use r = rate ÷ 12.
 * The refinance comparison uses the P6 fixed-mortgage engine (semi-annual compounding).
 */
import { mortgagePayment } from "./rent-vs-buy";

export interface HelocRules {
  prime: number;
  defaultMargin: number;
  revolvingMaxLtv: number;     // 65%: revolving (non-amortizing) part, OSFI B-20
  totalMaxLtv: number;         // 80%: everything secured by the home
  standaloneMinEquity: number; // more than 35%
  readvanceMinEquity: number;  // at least 20%
  stressFloor: number;         // 5.25%
  stressBuffer: number;        // contract + 2%
  qualifyAmortYears: number;   // 25
}

export type HelocType = "readvanceable" | "standalone";

const cents = (n: number) => Math.round(n * 100) / 100;

export interface RoomInput { value: number; mortgage: number; existing?: number }
export interface Room {
  /** Credit limit the rules allow, before any existing HELOC balance. */
  limit: number;
  /** What's left to draw: limit − existing HELOC balance. */
  available: number;
  equityPct: number;
  eligible: boolean;           // enough equity for this type
  /** Which cap binds for a readvanceable plan. */
  cap: "65%" | "80%" | "none";
}

/** Readvanceable (combined with the mortgage): lower of 65% of value and 80% of value − mortgage. */
export function readvanceRoom(i: RoomInput, r: HelocRules): Room {
  const v = Math.max(0, i.value), m = Math.max(0, i.mortgage), ex = Math.max(0, i.existing ?? 0);
  const a = r.revolvingMaxLtv * v, b = r.totalMaxLtv * v - m;
  const limit = Math.max(0, Math.min(a, b));
  const equityPct = v > 0 ? (v - m) / v : 0;
  const eligible = v > 0 && equityPct >= r.readvanceMinEquity - 1e-9 && limit > 0;
  return { limit: cents(limit), available: cents(Math.max(0, limit - ex)), equityPct, eligible, cap: limit <= 0 ? "none" : a <= b ? "65%" : "80%" };
}

/** Standalone HELOC behind (or without) a mortgage: 65% of value − mortgage; needs more than 35% equity. */
export function standaloneRoom(i: RoomInput, r: HelocRules): Room {
  const v = Math.max(0, i.value), m = Math.max(0, i.mortgage), ex = Math.max(0, i.existing ?? 0);
  const limit = Math.max(0, r.revolvingMaxLtv * v - m);
  const equityPct = v > 0 ? (v - m) / v : 0;
  const eligible = v > 0 && equityPct > r.standaloneMinEquity + 1e-9 && limit > 0;
  return { limit: cents(limit), available: cents(Math.max(0, limit - ex)), equityPct, eligible, cap: limit > 0 ? "65%" : "none" };
}

export function room(type: HelocType, i: RoomInput, r: HelocRules): Room {
  return type === "readvanceable" ? readvanceRoom(i, r) : standaloneRoom(i, r);
}

/** Interest-only minimum: average month (÷12), and the actual 30- and 31-day months (daily ÷365). */
export function interestOnly(balance: number, rate: number) {
  const daily = (Math.max(0, balance) * rate) / 365;
  return { daily: cents(daily), avg: cents((Math.max(0, balance) * rate) / 12), d30: cents(daily * 30), d31: cents(daily * 31) };
}

/** Monthly payment that clears `balance` in `months` at `rate` (r = rate ÷ 12). */
export function payoffPayment(balance: number, rate: number, months: number): number {
  if (balance <= 0 || months <= 0) return 0;
  const r = rate / 12;
  return r === 0 ? balance / months : (balance * r) / (1 - Math.pow(1 + r, -months));
}

export interface Payoff {
  payment: number;
  months: number | null;       // null = never (payment doesn't cover the interest)
  totalPaid: number;
  totalInterest: number;
  /** Balance at the start of each year (index 0 = now), until it reaches zero. */
  path: number[];
}

/** Pay a fixed amount every month until the balance is zero. */
export function payoffWith(balance: number, rate: number, payment: number, maxMonths = 600): Payoff {
  const r = rate / 12;
  if (balance <= 0) return { payment, months: 0, totalPaid: 0, totalInterest: 0, path: [0] };
  if (payment <= balance * r + 1e-9) return { payment, months: null, totalPaid: Infinity, totalInterest: Infinity, path: [balance] };
  let b = balance, paid = 0, m = 0;
  const path = [balance];
  while (b > 0.005 && m < maxMonths) {
    const int = b * r;
    const p = Math.min(payment, b + int);
    paid += p; b = b + int - p; m++;
    if (m % 12 === 0) path.push(Math.max(0, b));
  }
  if (b > 0.005) return { payment, months: null, totalPaid: Infinity, totalInterest: Infinity, path: [balance] }; // longer than 50 years
  if (path[path.length - 1] > 0.005) path.push(0);
  return { payment, months: m, totalPaid: cents(paid), totalInterest: cents(paid - balance), path };
}

/** Clear it in `months`: the level payment and the schedule it gives. */
export function payoffIn(balance: number, rate: number, months: number): Payoff {
  const pay = payoffPayment(balance, rate, months);
  const total = pay * months;
  const x = payoffWith(balance, rate, pay + 1e-9);
  return { payment: cents(pay), months, totalPaid: cents(total), totalInterest: cents(total - balance), path: x.path };
}

/** Interest-only for `months`: what it costs, and the balance you still owe. */
export function interestOnlyCost(balance: number, rate: number, months: number) {
  const avg = (balance * rate) / 12;
  return { paid: cents(avg * months), stillOwe: cents(balance) };
}

/** OSFI minimum qualifying rate, applied to the full approved limit over 25 years. */
export function qualifying(limit: number, contract: number, r: HelocRules) {
  const mqr = Math.max(contract + r.stressBuffer, r.stressFloor);
  const n = Math.round(r.qualifyAmortYears * 12);
  return { rate: mqr, payment: cents(payoffPayment(limit, mqr, n)), atContract: cents(payoffPayment(limit, contract, n)) };
}

/** Payment when prime rises by each step (interest-only, and the level payoff over `months`). */
export function primeStress(balance: number, rate: number, months: number, steps = [0, 0.01, 0.02]) {
  return steps.map((d) => ({ rise: d, rate: rate + d, interestOnly: cents((balance * (rate + d)) / 12), payoff: cents(payoffPayment(balance, rate + d, months)),
    payoffInterest: cents(payoffPayment(balance, rate + d, months) * months - balance) }));
}

/** The same amount as a fixed-rate refinance (semi-annual compounding, like P6). */
export function refinance(amount: number, fixedRate: number, amortYears = 25) {
  const n = Math.round(amortYears * 12);
  const pay = mortgagePayment(amount, fixedRate, n);
  return { payment: cents(pay), totalInterest: cents(pay * n - amount) };
}
