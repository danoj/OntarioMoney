/**
 * Capital gains tax, Ontario (gap-fill batch, page 6).
 * Gain = proceeds - selling costs - adjusted cost base (ACB). Half of a gain is taxable (inclusion rate 50%;
 * the proposed increase to two-thirds was cancelled by the federal government on March 21, 2025).
 * The taxable part is stacked on top of your other income and taxed by the full federal + Ontario engine
 * (brackets, surtax, Health Premium, credits), so it is NOT a flat rate: the tax on the gain is the tax with the gain
 * minus the tax without it. Net capital losses applied this year reduce the gain at the same inclusion rate.
 */
import { salaryAfterTax, type RatesYear } from "./salary";

const cents = (n: number) => Math.round(n * 100) / 100;
export interface CgInput { proceeds: number; acb: number; costs: number; losses?: number; salary: number; otherIncome?: number; inclusion?: number }
export interface Slice { from: number; to: number; tax: number; rate: number }
export interface CgResult {
  gain: number; netGain: number; taxableGain: number; inclusion: number;
  taxBefore: number; taxAfter: number; taxOnGain: number; afterTaxGain: number;
  effectiveOnGain: number; marginalBefore: number; marginalAfter: number; loss: boolean;
}

function taxWith(i: CgInput, r: RatesYear, extra: number): number {
  return salaryAfterTax({ salary: i.salary, otherIncome: (i.otherIncome ?? 0) + extra }, r).incomeTax;
}
function marginal(i: CgInput, r: RatesYear, extra: number): number {
  return (taxWith(i, r, extra + 100) - taxWith(i, r, extra)) / 100;
}

export function capitalGains(i: CgInput, r: RatesYear, incl = 0.5): CgResult {
  const gain = cents(Math.max(0, i.proceeds) - Math.max(0, i.costs) - Math.max(0, i.acb));
  const net = gain > 0 ? Math.max(0, gain - Math.max(0, i.losses ?? 0)) : gain;
  const taxable = net > 0 ? cents(net * incl) : 0;
  const before = taxWith(i, r, 0), after = taxWith(i, r, taxable);
  const taxOnGain = cents(after - before);
  return {
    gain, netGain: net, taxableGain: taxable, inclusion: incl,
    taxBefore: cents(before), taxAfter: cents(after), taxOnGain,
    afterTaxGain: cents(net - taxOnGain), effectiveOnGain: net > 0 ? taxOnGain / net : 0,
    marginalBefore: marginal(i, r, 0), marginalAfter: marginal(i, r, taxable), loss: gain < 0,
  };
}

/** Where the tax on the taxable gain comes from: slices of the taxable gain by the rate each part is taxed at. */
export function sliceGain(i: CgInput, r: RatesYear, taxable: number): Slice[] {
  const c = Math.round(taxable);
  if (c <= 0) return [];
  const f = (x: number) => taxWith(i, r, x) - taxWith(i, r, 0);
  const N = Math.min(240, Math.max(1, Math.ceil(c / 25)));
  const xs: number[] = [];
  for (let k = 0; k <= N; k++) xs.push(Math.round((c * k) / N));
  const rate = (k: number) => (f(xs[k]) - f(xs[k - 1])) / (xs[k] - xs[k - 1]);
  const cuts: number[] = [];
  for (let k = 2; k <= N; k++) {
    const a = rate(k - 1), b = rate(k);
    if (Math.abs(a - b) > 0.0006) {
      let lo = xs[k - 2], hi = xs[k];
      const mid = (a + b) / 2, rising = b > a;
      for (let t = 0; t < 30 && hi - lo > 1; t++) {
        const m = Math.round((lo + hi) / 2);
        if (m === lo || m === hi) break;
        if ((f(m + 1) - f(m) > mid) === rising) hi = m; else lo = m;
      }
      cuts.push(hi);
    }
  }
  const bounds = [0, ...[...new Set(cuts)].filter((x) => x > 0 && x < c).sort((p, q) => p - q), c];
  const out: Slice[] = [];
  for (let k = 0; k + 1 < bounds.length; k++) {
    const from = bounds[k], to = bounds[k + 1];
    const tax = cents(f(to) - f(from)), rt = tax / (to - from), last = out[out.length - 1];
    if (last && Math.abs(last.rate - rt) < 0.0015 && (to - from < 150 || last.to - last.from < 150)) { last.to = to; last.tax = cents(f(to) - f(last.from)); last.rate = last.tax / (last.to - last.from); }
    else out.push({ from, to, tax, rate: rt });
  }
  for (let k = out.length - 1; k > 0; k--) {
    if (out[k].to - out[k].from < 50) { out[k - 1].to = out[k].to; out[k - 1].tax = cents(out[k - 1].tax + out[k].tax); out[k - 1].rate = out[k - 1].tax / (out[k - 1].to - out[k - 1].from); out.splice(k, 1); }
  }
  // neighbours taxed at the same rate read better as one row
  for (let k = out.length - 1; k > 0; k--) {
    if (Math.abs(out[k].rate - out[k - 1].rate) < 0.0015) { out[k - 1].to = out[k].to; out[k - 1].tax = cents(out[k - 1].tax + out[k].tax); out[k - 1].rate = out[k - 1].tax / (out[k - 1].to - out[k - 1].from); out.splice(k, 1); }
  }
  return out;
}
