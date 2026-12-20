/**
 * Compound interest with regular contributions (gap-fill batch, page 1).
 * Interest compounds `perYear` times a year at rate/perYear; money you add each month goes in at
 * the END of the month (so the first deposit earns nothing until the month after). Monthly deposits
 * are carried at the matching monthly growth rate: (1 + rate/perYear)^(perYear/12) - 1.
 * Checked against the standard formula: $10,000 + $500/mo at 6% for 20 years, monthly = $264,122.49.
 */
export interface CompoundInput { principal: number; monthly: number; rate: number; years: number; perYear: number; inflation?: number }
export interface CompoundYear { year: number; balance: number; contributed: number; interest: number; interestThisYear: number; real: number }
export interface CompoundResult { rows: CompoundYear[]; balance: number; contributed: number; interest: number; real: number; doubleYear: number | null }

export const FREQUENCIES: [string, number][] = [["Annually", 1], ["Semi-annually", 2], ["Quarterly", 4], ["Monthly", 12], ["Daily", 365]];

const cents = (n: number) => Math.round(n * 100) / 100;

export function compound(i: CompoundInput): CompoundResult {
  const P = Math.max(0, i.principal), M = Math.max(0, i.monthly), r = Math.max(0, i.rate);
  const n = Math.max(0, Math.min(80, Math.round(i.years)));
  const k = [1, 2, 4, 12, 365].includes(i.perYear) ? i.perYear : 12;
  const infl = Math.max(0, i.inflation ?? 0);
  const g = Math.pow(1 + r / k, k / 12) - 1; // growth per month
  let bal = P, prev = P, doubleYear: number | null = null;
  const rows: CompoundYear[] = [];
  for (let y = 1; y <= n; y++) {
    for (let m = 0; m < 12; m++) bal = bal * (1 + g) + M;
    const contributed = P + M * 12 * y;
    rows.push({ year: y, balance: bal, contributed, interest: bal - contributed, interestThisYear: bal - prev - M * 12, real: bal / Math.pow(1 + infl, y) });
    if (doubleYear == null && P + M * 12 > 0 && bal >= 2 * (P + M * 12 * y)) doubleYear = y;
    prev = bal;
  }
  const last = rows[rows.length - 1];
  return {
    rows, doubleYear,
    balance: last ? cents(last.balance) : P, contributed: last ? last.contributed : P,
    interest: last ? cents(last.interest) : 0, real: last ? cents(last.real) : P,
  };
}

/** Rule of 72: rough years to double at a yearly rate. */
export const yearsToDouble = (rate: number) => (rate > 0 ? 72 / (rate * 100) : Infinity);
