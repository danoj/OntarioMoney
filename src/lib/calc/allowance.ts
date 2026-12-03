/**
 * Allowance compounder (Kids K1).
 * A set amount goes in every week. Growth is added every week at (yearly rate ÷ 52),
 * so the jar grows a little on everything already in it. Deposits land at the end of each week.
 * 0% growth → jar equals what went in, exactly.
 */
export interface AllowanceInput { weekly: number; startAge: number; growth: number; years: number }
export interface AllowanceYear {
  /** Age at the start of this year of saving. */
  age: number;
  putInThisYear: number;
  grewThisYear: number;
  /** Totals at the end of the year (the next birthday). */
  putIn: number;
  grew: number;
  jar: number;
}
export interface AllowanceResult {
  years: AllowanceYear[];
  putIn: number;
  grew: number;
  jar: number;
  endAge: number;
  /** First year (index) where growth that year beat what was put in that year; null if never. */
  crossoverYear: number | null;
  /** First year where total growth passes total put in; null if never. */
  overtakeYear: number | null;
}

const WEEKS = 52;

export function allowanceProject(i: AllowanceInput): AllowanceResult {
  const weekly = Math.max(0, i.weekly), rate = Math.max(0, i.growth) / WEEKS;
  const n = Math.max(0, Math.round(i.years));
  const years: AllowanceYear[] = [];
  let jar = 0, putIn = 0, crossoverYear: number | null = null, overtakeYear: number | null = null;
  for (let y = 0; y < n; y++) {
    const start = jar;
    for (let w = 0; w < WEEKS; w++) jar = jar * (1 + rate) + weekly;
    const putInThisYear = weekly * WEEKS;
    putIn += putInThisYear;
    const grewThisYear = jar - start - putInThisYear;
    const grew = jar - putIn;
    if (crossoverYear == null && putInThisYear > 0 && grewThisYear > putInThisYear) crossoverYear = y;
    if (overtakeYear == null && putIn > 0 && grew > putIn) overtakeYear = y;
    years.push({ age: i.startAge + y, putInThisYear, grewThisYear, putIn, grew, jar });
  }
  return { years, putIn, grew: jar - putIn, jar, endAge: i.startAge + n, crossoverYear, overtakeYear };
}

/** Grown-up version of the lesson: a monthly amount from `fromAge` to `toAge`, growth compounded monthly. */
export function monthlyToAge(monthly: number, fromAge: number, toAge: number, growth: number) {
  const n = Math.max(0, Math.round((toAge - fromAge) * 12)), r = growth / 12;
  let v = 0;
  for (let m = 0; m < n; m++) v = v * (1 + r) + monthly;
  return { total: v, putIn: monthly * n, grew: v - monthly * n };
}
