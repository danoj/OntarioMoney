import { salaryAfterTax, type RatesYear } from "./salary";

/**
 * RRSP vs TFSA, compared on the same out-of-pocket cash.
 *
 * You set aside `cash` of after-tax money (each year, or once).
 * - TFSA: the cash goes in. Growth and withdrawals are tax-free.
 * - RRSP, refund invested: you contribute the pre-tax equivalent, cash ÷ (1 − rate now),
 *   i.e. the cash plus the tax refund. Withdrawals are taxed at the rate later.
 * - RRSP, refund spent: you contribute the cash, spend the refund. Withdrawals are taxed.
 * With refund invested, the two tie exactly when rate now = rate later (the identity test).
 */
export interface RrspTfsaInput {
  cash: number;        // after-tax money set aside, per contribution
  years: number;       // years until you withdraw
  growth: number;      // yearly return, e.g. 0.05
  rateNow: number;     // tax saved per RRSP dollar today (refund ÷ contribution)
  rateLater: number;   // tax on each RRSP dollar withdrawn
  yearly: boolean;     // true: contribute at the start of every year; false: once, today
}

export interface YearPoint { year: number; tfsa: number; rrspInvested: number; rrspSpent: number }

export interface RrspTfsaResult {
  growthFactor: number;          // value of $1 of contributions at the end (all contributions summed)
  paidIn: number;                // your own cash in, in total
  tfsa: number;                  // TFSA after tax (= value)
  rrspContribution: number;      // each RRSP contribution when the refund is invested
  refund: number;                // each refund
  rrspValue: number;             // RRSP before tax, refund invested
  rrspTax: number;               // tax on withdrawal, refund invested
  rrspInvested: number;          // RRSP after tax, refund invested
  rrspSpentValue: number;
  rrspSpent: number;             // RRSP after tax, refund spent
  refundsSpent: number;          // total refunds spent (not grown)
  breakEven: number;             // rate later at which RRSP (refund invested) ties the TFSA
  winner: "rrsp" | "tfsa" | "tie";
  gap: number;                   // rrspInvested − tfsa
  series: YearPoint[];
}

const clamp0 = (n: number) => (n > 0 ? n : 0);

/** Value at the end of `years` of $1 per contribution: once, or at the start of every year. */
export function growthFactor(years: number, growth: number, yearly: boolean): number {
  const n = Math.max(0, Math.round(years));
  if (!yearly) return Math.pow(1 + growth, n);
  let f = 0;
  for (let k = 1; k <= n; k++) f += Math.pow(1 + growth, k);
  return f;
}

export function rrspVsTfsa(i: RrspTfsaInput): RrspTfsaResult {
  const cash = clamp0(i.cash);
  const t = Math.min(0.99, clamp0(i.rateNow));
  const w = Math.min(1, clamp0(i.rateLater));
  const n = Math.max(0, Math.round(i.years));
  const F = growthFactor(n, i.growth, i.yearly);

  const gross = cash / (1 - t);
  const tfsa = cash * F;
  const rrspValue = gross * F;
  const rrspTax = rrspValue * w;
  const rrspInvested = rrspValue - rrspTax;
  const rrspSpentValue = cash * F;
  const rrspSpent = rrspSpentValue * (1 - w);
  const gap = rrspInvested - tfsa;

  const series: YearPoint[] = [];
  for (let y = 0; y <= n; y++) {
    // Value at the end of year y (year 0 = today, right after the first contribution).
    const f = y === 0 ? 1 : growthFactor(y, i.growth, i.yearly);
    series.push({ year: y, tfsa: cash * f, rrspInvested: gross * f * (1 - w), rrspSpent: cash * f * (1 - w) });
  }

  return {
    growthFactor: F,
    paidIn: cash * (i.yearly ? n : 1),
    tfsa, rrspContribution: gross, refund: gross - cash,
    rrspValue, rrspTax, rrspInvested, rrspSpentValue, rrspSpent,
    refundsSpent: cash * t * (i.yearly ? n : 1),
    breakEven: t,
    winner: Math.abs(gap) < 0.005 ? "tie" : gap > 0 ? "rrsp" : "tfsa",
    gap,
    series,
  };
}

/** Income tax saved by an RRSP deduction of `amount` on this salary (the refund). */
export function rrspRefund(salary: number, amount: number, r: RatesYear): number {
  if (amount <= 0) return 0;
  return salaryAfterTax({ salary }, r).incomeTax - salaryAfterTax({ salary, rrsp: amount }, r).incomeTax;
}

/**
 * Pre-tax RRSP contribution that costs `cash` out of pocket once the refund comes back,
 * worked out from the real tax on this salary (so bracket changes are included).
 * Returns the contribution and its refund rate (refund ÷ contribution).
 */
export function grossUp(salary: number, cash: number, r: RatesYear): { contribution: number; refund: number; rate: number } {
  if (cash <= 0) return { contribution: 0, refund: 0, rate: 0 };
  let lo = cash, hi = cash * 3;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (mid - rrspRefund(salary, mid, r) < cash) lo = mid; else hi = mid;
  }
  const contribution = (lo + hi) / 2;
  const refund = rrspRefund(salary, contribution, r);
  return { contribution, refund, rate: contribution > 0 ? refund / contribution : 0 };
}

/** Rough new RRSP room for one year from earned income: 18%, capped at the dollar limit. */
export function newRrspRoom(earnedIncome: number, limit: number): number {
  return Math.min(limit, Math.round(clamp0(earnedIncome) * 0.18));
}

/** Combined federal + provincial bracket rate on the next dollar of income (no credits, surtax or premiums). */
export function bracketRateAt(income: number, r: RatesYear, province = "ontario"): number {
  const at = (bs: { upTo: number | null; rate: number }[]) => (bs.find((b) => b.upTo === null || income < b.upTo) ?? bs[bs.length - 1]).rate;
  return at(r.federal.brackets) + at(r.provinces[province].brackets);
}
