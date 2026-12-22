/**
 * Figures for the three retirement guides (Dec 20, 2026), worked out by the same engine and rules file the
 * retirement calculators use (src/lib/calc/retirement-plan.ts, data/rates-2026.json), so a guide can never show
 * a number its calculator would not. tests/retirement-guides-figures.test.ts pins them to the approved text.
 * These are 2026-season guides, so they read a frozen snapshot of the 2026 rates (data/retirement-guides-2026-snapshot.json,
 * a copy of rates-2026.json taken 2026-12-20), not the live rates file. The January 1 tax-year switch then cannot change a guide's
 * numbers by accident; a seasonal update replaces the snapshot and the guide text together (same rule as src/lib/guides.ts SEASON).
 */
import rates from "../../data/retirement-guides-2026-snapshot.json";
import { cppTiming, rrifMinimum, splitting, type Spouse } from "./calc/retirement-plan";
import { rrifMinRate, type RetirementRules } from "./calc/retirement";
import type { RatesYear } from "./calc/salary";

const R = rates as unknown as RatesYear;
const RT = rates.retirement as unknown as RetirementRules;
const T = rates.retirement;

// ---- Guide 10: CPP at 60 / 65 / 70, maximum and average pension, to age 90 ----
export const CPP_LIFE = T.planner.lifeExpectancy;
const be = (t: ReturnType<typeof cppTiming>, a: number, b: number) => t.breakEven.find((x) => x.early === a && x.late === b)!.age;
export function cppGuide(at65: number) {
  const t = cppTiming(at65, 65, CPP_LIFE, RT);
  return { cards: t.cards, be6065: be(t, 60, 65), be6570: be(t, 65, 70), be6070: be(t, 60, 70), max65: T.cpp.max65, avg65: T.cpp.avgNew65, avgAsOf: T.cpp.avgAsOf };
}
export const cppMax = () => cppGuide(T.cpp.max65);
export const cppAvg = () => cppGuide(T.cpp.avgNew65);
/** Total CPP collected from a start age up to an age, today's dollars. */
export const cppCollected = (at65: number, start: number, to: number) => {
  const m = cppTiming(at65, 65, to, RT).cards.find((c) => c.age === start)!.monthly;
  return m * 12 * Math.max(0, to - start);
};

// ---- Guide 11: RRIF minimums ----
export const rrifRate = (age: number) => rrifMinRate(age, RT);
export const rrifMin = (balance: number, age: number) => Math.round(rrifMinimum(balance, age, RT));

// ---- Guide 12: pension income splitting, the calculator's default couple ----
export const SPLIT_A: Spouse = { age: 67, pension: 55000, rrif: 0, cpp: 12000, oas: Math.round(T.oas.max65to74 * 12), other: 0 };
export const SPLIT_B: Spouse = { age: 65, pension: 0, rrif: 0, cpp: 6500, oas: Math.round(T.oas.max65to74 * 12), other: 0 };
export const splitDefault = () => splitting(SPLIT_A, SPLIT_B, R, RT);
