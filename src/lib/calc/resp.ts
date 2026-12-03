/**
 * RESP growth with the Canada Education Savings Grant (CESG), to age 18.
 *
 * Model (stated on the page):
 * - Each year of the child's age is one grant year (ages stand in for calendar years).
 * - The yearly contribution goes in as 12 equal monthly deposits; the grant for that year is
 *   paid in alongside, also spread over the 12 months. Growth compounds monthly at the
 *   equivalent of the yearly rate. The total is read on the child's 18th birthday.
 * - Basic CESG: 20% of contributions, limited by unused grant room ($500 a year from birth,
 *   carried forward), at most $1,000 a year.
 * - Additional CESG: 20% or 10% of the first $500 a year, by family income. Not carried forward.
 * - Lifetime limit $7,200 of CESG per child (basic + additional).
 * - Ages 16 and 17 only get the grant if, by the end of age 15, at least $2,000 was contributed
 *   or at least $100 went in during any 4 years.
 */
export interface RespRules {
  cesgRate: number;
  cesgRoomPerYear: number;
  cesgMaxPerYear: number;
  cesgLifetime: number;
  additional: { firstDollars: number; lowRate: number; midRate: number; lowIncomeMax: number; midIncomeMax: number };
  lastGrantAge: number;
  age16Rule: { minTotal: number; minYearly: number; years: number; byAge: number };
  contributionLifetime: number;
}

export type IncomeBand = "low" | "mid" | "high";

export interface RespInput {
  age: number;          // child's age today, whole years (0–17)
  yearly: number;       // contribution per year
  growth: number;       // yearly return, e.g. 0.05
  cesg: boolean;        // claim the grant
  income: IncomeBand;   // family income band for the Additional CESG
  balance?: number;     // already in the RESP today
  grantSoFar?: number;  // CESG already received
}

export interface RespYear {
  age: number;          // age during this grant year
  contributed: number;
  grant: number;
  endTotal: number;     // value at the end of this year (next birthday)
  ownSum: number;       // balance today + contributions so far
  grantSum: number;     // grant paid in by this calculator so far
}

export interface RespResult {
  total: number;          // at age 18
  contributions: number;  // new contributions from today
  grant: number;          // new CESG from today
  growth: number;         // total − balance − contributions − grant
  balance: number;
  grantLifetime: number;  // grantSoFar + grant
  grantLeft: number;      // lifetime room left unclaimed at 18
  years: RespYear[];
  lateGrantBlocked: boolean; // ages 16–17 lost the grant under the age-16 rule
  overLifetimeLimit: boolean;
}

const pos = (n: number | undefined) => (n && n > 0 ? n : 0);

export function additionalRate(band: IncomeBand, R: RespRules): number {
  return band === "low" ? R.additional.lowRate : band === "mid" ? R.additional.midRate : 0;
}

export function bandFor(income: number, R: RespRules): IncomeBand {
  return income <= R.additional.lowIncomeMax ? "low" : income <= R.additional.midIncomeMax ? "mid" : "high";
}

export function respProject(i: RespInput, R: RespRules): RespResult {
  const age = Math.max(0, Math.min(17, Math.floor(i.age)));
  const yearly = pos(i.yearly);
  const balance = pos(i.balance);
  const grantSoFar = Math.min(R.cesgLifetime, pos(i.grantSoFar));
  const m = Math.pow(1 + Math.max(-0.99, i.growth), 1 / 12);
  const addRate = additionalRate(i.income, R);

  // The age-16 test counts money already in the plan as contributed before 16.
  const rule = R.age16Rule;
  let contribBy15 = balance, yearsWith100 = balance >= rule.minYearly ? 1 : 0;

  let value = balance, ownSum = balance, grantSum = 0, contributions = 0, basicUsed = grantSoFar, lifetime = grantSoFar;
  let lateGrantBlocked = false;
  const years: RespYear[] = [];

  for (let a = age; a <= 17; a++) {
    const c = a <= R.lastGrantAge ? yearly : 0;
    let grant = 0;
    if (i.cesg && c > 0 && a <= R.lastGrantAge) {
      const ok = a < 16 || contribBy15 >= rule.minTotal || yearsWith100 >= rule.years;
      if (!ok) lateGrantBlocked = true;
      else {
        const room = R.cesgRoomPerYear * (a + 1) - basicUsed;
        const basic = Math.max(0, Math.min(R.cesgRate * c, R.cesgMaxPerYear, room, R.cesgLifetime - lifetime));
        basicUsed += basic; lifetime += basic;
        const extra = Math.max(0, Math.min(addRate * Math.min(c, R.additional.firstDollars), R.cesgLifetime - lifetime));
        lifetime += extra;
        grant = basic + extra;
      }
    }
    if (a <= rule.byAge) { contribBy15 += c; if (c >= rule.minYearly) yearsWith100++; }
    for (let k = 0; k < 12; k++) value = (value + c / 12 + grant / 12) * m;
    contributions += c; ownSum += c; grantSum += grant;
    years.push({ age: a, contributed: c, grant, endTotal: value, ownSum, grantSum });
  }

  return {
    total: value, contributions, grant: grantSum, growth: value - balance - contributions - grantSum, balance,
    grantLifetime: lifetime, grantLeft: R.cesgLifetime - lifetime, years, lateGrantBlocked,
    overLifetimeLimit: balance + contributions > R.contributionLifetime,
  };
}

/**
 * Smallest yearly contribution (whole dollars) that collects as much grant as is still possible,
 * starting at this age. Uses the carry-forward: up to $1,000 of basic CESG a year on $5,000.
 */
export function yearlyForMaxGrant(i: Omit<RespInput, "yearly">, R: RespRules): { yearly: number; grant: number } {
  const best = respProject({ ...i, yearly: 1e6, cesg: true }, R).grant;
  if (best <= 0) return { yearly: 0, grant: 0 };
  let lo = 0, hi = 10000;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (respProject({ ...i, yearly: mid, cesg: true }, R).grant >= best - 0.005) hi = mid; else lo = mid;
  }
  return { yearly: hi, grant: best };
}
