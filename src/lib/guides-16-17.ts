/**
 * Figures for guide 16 (RESP: how to get the full grant) and guide 17 (spousal RRSP), worked out by the same engine the
 * RESP calculator uses (src/lib/calc/resp.ts) from a frozen copy of the 2026 rules (data/guides-16-17-snapshot.json),
 * never a live rates file, so the January 1 tax-year switch cannot change a guide by accident.
 * tests/guides-16-17-figures.test.ts pins every figure to the approved text.
 */
import snap from "../../data/guides-16-17-snapshot.json";
import { respProject, yearlyForMaxGrant, type RespRules } from "./calc/resp";

export const RESP = snap.resp as unknown as RespRules & { clb: { first: number; yearly: number; lifetime: number; incomeMax1to3Kids: number; lastAge: number }; cesgMatchedPerYear: number };
const GROWTH = 0.05, YEARLY = 2500;
const run = (age: number, yearly = YEARLY, income: "low" | "mid" | "high" = "high") => respProject({ age, yearly, growth: GROWTH, cesg: true, income }, RESP);

// ---- Guide 16 ----
export const respBirth = () => run(0);
export const respAge9 = () => run(9);
/** What waiting costs, split into its three parts so the headline number cannot be misread. */
export function waitCost() {
  const b = respBirth(), l = respAge9();
  return { total: b.total - l.total, ownMoney: b.contributions - l.contributions, grant: b.grant - l.grant, growth: b.growth - l.growth };
}
/** Smallest yearly amount that collects the full $7,200, by starting age (calculator's own search). */
export const leastForFull = (age: number) => yearlyForMaxGrant({ age, growth: GROWTH, cesg: true, income: "high" }, RESP);
/** Years it takes to reach the $7,200 cap at $2,500 a year, by income band, and the yearly grant. */
export function capByIncome(band: "low" | "mid" | "high") {
  const r = run(0, YEARLY, band);
  const grants = r.years.map((y) => y.grant);
  const full = grants.findIndex((_, i) => grants.slice(0, i + 1).reduce((a, b) => a + b, 0) >= RESP.cesgLifetime - 0.005);
  return { perYear: grants[0], yearsToCap: full + 1, total: r.total, grant: r.grant };
}

// ---- Guide 17: 2026 combined marginal rates, ordinary income ----
const F = snap.federal.brackets, O = snap.ontario;
export const ON_LOWEST = O.lowestRate;
const rateAt = (b: { upTo: number | null; rate: number }[], x: number) => b.find((t) => t.upTo === null || x < t.upTo)!.rate;
const onBasic = (x: number) => {
  let t = 0, lo = 0;
  for (const b of O.brackets) { const hi = b.upTo ?? 1e12; if (x > lo) t += (Math.min(x, hi) - lo) * b.rate; lo = hi; }
  return Math.max(0, t - O.basicPersonalAmount * ON_LOWEST);
};
/** Combined rate on the next dollar of taxable income: federal + Ontario with surtax (other credits ignored). */
export function combinedRate(x: number) {
  const b = onBasic(x);
  const sur = O.surtax.filter((s) => b > s.over).reduce((a, s) => a + s.rate, 0);
  return rateAt(F, x) + rateAt(O.brackets, x) * (1 + sur);
}
/** Taxable income where the Ontario surtax starts (first tier). */
export const surtaxStart = () => { let lo = 0, hi = 400000; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (onBasic(m) < O.surtax[0].over) lo = m; else hi = m; } return hi; };
/** Lower edge of the 43.41% band (where the federal 26% rate starts) and its upper edge (where Ontario's 11.16% ends). */
export const BAND_43 = { from: F[1].upTo!, to: O.brackets[2].upTo! };
/** Lower edge of the 29.65% band (where the federal 20.5% rate starts). */
export const BAND_29_FROM = F[0].upTo!;
export const RATE_19 = combinedRate(30000), RATE_29 = combinedRate(70000), RATE_43 = combinedRate(130000);
