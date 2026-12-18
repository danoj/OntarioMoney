import { salaryAfterTax, type RatesYear } from "./salary";

/**
 * RRSP tax refund (what a deduction saves), using the full Ontario tax engine:
 * federal + Ontario brackets, credits, Ontario surtax, tax reduction and Health Premium.
 *
 * The refund is the income tax on your return without the deduction, minus the tax with it.
 * Tax is computed twice; the deduction is taken off the top bracket first.
 */
export interface RefundInput {
  salary: number;        // employment income
  otherIncome?: number;  // interest, rent, side work
  rrsp: number;          // RRSP deduction claimed
  fhsa?: number;         // FHSA deduction claimed
  withheld?: number;     // income tax already withheld; default = tax with no deduction
}

export interface Slice { from: number; to: number; saved: number; rate: number }

export interface RefundResult {
  taxBefore: number;       // income tax with no deduction
  taxAfter: number;        // income tax with the deductions
  refund: number;          // tax saved by RRSP + FHSA deductions
  rrspRefund: number;      // share from the RRSP (RRSP deducted after FHSA: top bracket first)
  fhsaRefund: number;
  deduction: number;       // RRSP + FHSA actually usable (can't take taxable income below zero)
  realCost: number;        // rrsp − rrspRefund
  refundRate: number;      // refund ÷ deduction
  marginalBefore: number;  // tax on the next dollar of income before the deduction
  marginalAfter: number;   // …after the deduction
  withheld: number;
  totalRefund: number;     // withheld − taxAfter (negative = owing)
  taxableBefore: number;
  taxableAfter: number;
  slices: Slice[];         // bracket slices of the RRSP deduction, in order
}

const cents = (n: number) => Math.round(n * 100) / 100;
const clamp0 = (n: number) => (n > 0 ? n : 0);

export function taxFor(i: RefundInput, r: RatesYear, rrsp: number, fhsa = i.fhsa ?? 0): { tax: number; taxable: number } {
  const t = salaryAfterTax({ salary: i.salary, otherIncome: i.otherIncome, rrsp, fhsa }, r);
  return { tax: t.incomeTax, taxable: t.taxableIncome };
}

/** Tax saved by deducting `amount` of RRSP on top of the FHSA deduction (RRSP is taken first, so it gets the top bracket). */
export function savedBy(i: RefundInput, r: RatesYear, amount: number): number {
  const base = taxFor(i, r, 0, 0).tax;
  return cents(base - taxFor(i, r, amount, 0).tax);
}

/** Largest deduction that still leaves taxable income at zero or more. */
export function maxDeduction(i: RefundInput, r: RatesYear): number {
  return Math.floor(taxFor(i, r, 0, 0).taxable);
}

/** Break the deduction into slices, each at one tax rate (found from the real engine, boundaries to the dollar). */
export function sliceDeduction(i: RefundInput, r: RatesYear, amount: number): Slice[] {
  const c = Math.round(amount);
  if (c <= 0) return [];
  const f = (x: number) => taxFor(i, r, 0, 0).tax - taxFor(i, r, x, 0).tax; // exact (cent-rounded) saving at x
  const N = Math.min(240, Math.max(1, Math.ceil(c / 25)));
  const xs: number[] = [];
  for (let k = 0; k <= N; k++) xs.push(Math.round((c * k) / N));
  const slope = (a: number, b: number) => (f(b) - f(a)) / (b - a);
  const rate = (k: number) => slope(xs[k - 1], xs[k]);
  const TOL = 0.0006;
  const cuts: number[] = [];
  for (let k = 2; k <= N; k++) {
    const a = rate(k - 1), b = rate(k);
    if (Math.abs(a - b) > TOL) {
      // the switch is inside step k-1 or k: bisect with $1 slopes against the middle of the two rates
      let lo = xs[k - 2], hi = xs[k];
      const mid = (a + b) / 2, rising = b > a;
      for (let t = 0; t < 30 && hi - lo > 1; t++) {
        const m = Math.round((lo + hi) / 2);
        if (m === lo || m === hi) break;
        const s = f(m + 1) - f(m);
        if ((s > mid) === rising) hi = m; else lo = m;
      }
      cuts.push(hi);
    }
  }
  const bounds = [0, ...[...new Set(cuts)].filter((x) => x > 0 && x < c).sort((p, q) => p - q), c];
  const out: Slice[] = [];
  for (let k = 0; k + 1 < bounds.length; k++) {
    const from = bounds[k], to = bounds[k + 1];
    const saved = cents(f(to) - f(from));
    const rt = saved / (to - from);
    const last = out[out.length - 1];
    // merge neighbours whose rates match to the cent-rounding noise
    if (last && Math.abs(last.rate - rt) < 0.0015 && (to - from < 150 || last.to - last.from < 150)) {
      last.to = to; last.saved = cents(f(to) - f(last.from)); last.rate = last.saved / (last.to - last.from);
    } else out.push({ from, to, saved, rate: rt });
  }
  // fold slivers (under $50, usually a rounding step) into the slice before them
  for (let k = out.length - 1; k > 0; k--) {
    if (out[k].to - out[k].from < 50) { out[k - 1].to = out[k].to; out[k - 1].saved = cents(out[k - 1].saved + out[k].saved); out[k - 1].rate = out[k - 1].saved / (out[k - 1].to - out[k - 1].from); out.splice(k, 1); }
  }
  return out;
}

export function rrspRefundCalc(i: RefundInput, r: RatesYear): RefundResult {
  const rrsp = clamp0(i.rrsp), fhsa = clamp0(i.fhsa ?? 0);
  const cap = maxDeduction(i, r);
  const rr = Math.min(rrsp, cap), ff = Math.min(fhsa, clamp0(cap - rr));
  const before = taxFor(i, r, 0, 0);
  const after = taxFor(i, r, rr, ff);
  const afterFhsaOnly = taxFor(i, r, 0, ff);
  const refund = cents(before.tax - after.tax);
  const rrspPart = cents(afterFhsaOnly.tax - after.tax);
  const deduction = rr + ff;
  const m = (taxable: number, step = 100) => {
    const a = salaryAfterTax({ salary: i.salary, otherIncome: i.otherIncome, rrsp: rr, fhsa: ff }, r).incomeTax;
    // marginal rate on the next dollars of income: extra income of the same kind as the salary, ignoring CPP/EI on it
    const b = salaryAfterTax({ salary: i.salary, otherIncome: (i.otherIncome ?? 0) + step, rrsp: rr, fhsa: ff }, r).incomeTax;
    void taxable;
    return (b - a) / step;
  };
  const mAfter = m(after.taxable);
  const mBefore = (() => {
    const a = before.tax;
    const b = salaryAfterTax({ salary: i.salary, otherIncome: (i.otherIncome ?? 0) + 100 }, r).incomeTax;
    return (b - a) / 100;
  })();
  const withheld = i.withheld != null && i.withheld > 0 ? i.withheld : before.tax;
  return {
    taxBefore: before.tax, taxAfter: after.tax, refund,
    rrspRefund: rrspPart, fhsaRefund: cents(refund - rrspPart),
    deduction, realCost: cents(rr - rrspPart),
    refundRate: rr > 0 ? rrspPart / rr : 0,
    marginalBefore: mBefore, marginalAfter: mAfter,
    withheld, totalRefund: cents(withheld - after.tax),
    taxableBefore: before.taxable, taxableAfter: after.taxable,
    slices: sliceDeduction({ ...i, fhsa: 0 }, r, rr),
  };
}

/** Smallest whole-dollar RRSP contribution whose refund is at least `target`; null if it can't be reached. */
export function contributionForRefund(i: RefundInput, r: RatesYear, target: number): number | null {
  if (target <= 0) return 0;
  const cap = maxDeduction({ ...i, fhsa: 0 }, r);
  if (savedBy(i, r, cap) < target) return null;
  let lo = 0, hi = cap;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (savedBy(i, r, mid) >= target) hi = mid; else lo = mid;
  }
  return hi;
}

/** Unused-room check: warn when the contribution is above NOA room + the $2,000 lifetime buffer. */
export function roomCheck(contribution: number, noaRoom: number | null, buffer = 2000): { over: number; penaltyPerMonth: number; level: "ok" | "buffer" | "over" } | null {
  if (noaRoom == null || noaRoom < 0) return null;
  const excess = contribution - noaRoom;
  if (excess <= 0) return { over: 0, penaltyPerMonth: 0, level: "ok" };
  if (excess <= buffer) return { over: excess, penaltyPerMonth: 0, level: "buffer" };
  return { over: excess - buffer, penaltyPerMonth: Math.round((excess - buffer)) * 0.01, level: "over" };
}

/** Reinvest the refund once: contribute your amount plus the refund it earned (needs the room). */
export function reinvestOnce(i: RefundInput, r: RatesYear, amount: number): { contribution: number; firstRefund: number; extraRefund: number } {
  const first = savedBy(i, r, amount);
  const c1 = Math.min(maxDeduction(i, r), Math.round(amount + first));
  return { contribution: c1, firstRefund: first, extraRefund: cents(savedBy(i, r, c1) - first) };
}

/**
 * Borrow (or reinvest every refund) so the refund covers the extra: the largest whole-dollar contribution C
 * with C − refund(C) ≤ your own cash. The extra C − cash is the loan; the refund on C pays it off.
 */
export function coverContribution(i: RefundInput, r: RatesYear, cash: number): { contribution: number; loan: number; refund: number; capped: boolean } {
  const cap = maxDeduction(i, r);
  const own = Math.max(0, Math.round(cash));
  if (own <= 0) return { contribution: 0, loan: 0, refund: 0, capped: false };
  const f = (c: number) => c - savedBy(i, r, c);
  if (own >= cap) return { contribution: cap, loan: 0, refund: savedBy(i, r, cap), capped: true };
  if (f(cap) <= own) return { contribution: cap, loan: cap - own, refund: savedBy(i, r, cap), capped: true };
  let lo = own, hi = cap;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (f(mid) <= own) lo = mid; else hi = mid; }
  return { contribution: lo, loan: lo - own, refund: savedBy(i, r, lo), capped: false };
}

export interface CarryOption { salary: number; rate: number; saved: number; extra: number }

/** Higher-bracket years: the salaries where the tax rate on your next dollar steps up and stays up, and what the same deduction would save there. */
export function carryOptions(i: RefundInput, r: RatesYear, amount: number): { now: number; nowRate: number; options: CarryOption[] } {
  const now = savedBy(i, r, amount);
  const nowRate = amount > 0 ? now / amount : 0;
  const options: CarryOption[] = [];
  if (amount <= 0) return { now, nowRate, options };
  // walk up the salaries; keep the first one that beats the last kept refund rate by 3 points and sits at least $15,000 higher
  let bar = nowRate + 0.03, minSalary = 0;
  for (let s = Math.ceil((i.salary + 1) / 500) * 500; s <= 700000 && options.length < 4; s += 500) {
    const saved = savedBy({ ...i, salary: s }, r, amount), rate = saved / amount;
    if (rate >= bar && s >= minSalary) { options.push({ salary: s, rate, saved, extra: cents(saved - now) }); bar = rate + 0.03; minSalary = s + 15000; }
  }
  return { now, nowRate, options };
}
