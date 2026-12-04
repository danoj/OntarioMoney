/**
 * Simple vs compound interest (Kids K5, Grades 7–8).
 * Simple: interest is paid on the starting amount only, the same dollars every year.
 * Compound: interest is added `perYear` times a year and then earns interest too.
 * The same maths works for a saver (money grows) and a borrower (a debt grows when nothing is paid).
 */
export interface InterestInput { principal: number; rate: number; years: number; perYear: 1 | 12 }
export interface InterestYear {
  year: number;
  simple: number;
  compound: number;
  /** Compound minus simple at the end of this year. */
  gap: number;
  simpleThisYear: number;
  compoundThisYear: number;
}
export interface InterestResult {
  rows: InterestYear[];
  simple: number;
  compound: number;
  simpleInterest: number;
  compoundInterest: number;
  /** One year of simple interest (principal × rate). */
  yearly: number;
  /** First year where compound is ahead by more than one whole year of simple interest; null if never. */
  starYear: number | null;
  /** First whole year each method reaches double the starting amount; null if not within `years`. */
  doubleSimple: number | null;
  doubleCompound: number | null;
}

export function compoundValue(principal: number, rate: number, years: number, perYear: number) {
  return principal * Math.pow(1 + rate / perYear, perYear * years);
}

export function interestRace(i: InterestInput): InterestResult {
  const P = Math.max(0, i.principal), r = Math.max(0, i.rate), n = Math.max(0, Math.round(i.years)), k = i.perYear === 12 ? 12 : 1;
  const rows: InterestYear[] = [];
  const yearly = P * r;
  let starYear: number | null = null, doubleSimple: number | null = null, doubleCompound: number | null = null;
  let prevS = P, prevC = P;
  for (let y = 1; y <= n; y++) {
    const simple = P * (1 + r * y), compound = compoundValue(P, r, y, k), gap = compound - simple;
    rows.push({ year: y, simple, compound, gap, simpleThisYear: simple - prevS, compoundThisYear: compound - prevC });
    if (starYear == null && yearly > 0 && gap > yearly) starYear = y;
    if (doubleSimple == null && P > 0 && simple >= 2 * P - 1e-9) doubleSimple = y;
    if (doubleCompound == null && P > 0 && compound >= 2 * P - 1e-9) doubleCompound = y;
    prevS = simple; prevC = compound;
  }
  const simple = n ? rows[n - 1].simple : P, compound = n ? rows[n - 1].compound : P;
  return { rows, simple, compound, simpleInterest: simple - P, compoundInterest: compound - P, yearly, starYear, doubleSimple, doubleCompound };
}

/** Rule of 72: rough years to double at a yearly rate. */
export const ruleOf72 = (rate: number) => (rate > 0 ? 72 / (rate * 100) : Infinity);
