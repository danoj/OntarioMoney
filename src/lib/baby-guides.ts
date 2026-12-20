/**
 * Figures for the three baby guides (Dec 20, 2026), all worked out by the same engine and rules file the
 * baby calculators use (src/lib/calc/baby.ts, data/benefits-2026.json), so a guide can never show a number
 * its calculator would not. tests/baby-guides-figures.test.ts pins them to the approved text.
 */
import b from "../../data/benefits-2026.json";
import { eiLeave, ccbYear, ocbYear, childcareCost } from "./calc/baby";

const E = b.ei, C = b.ccb, O = b.ocb, K = b.childcare;

// ---- Guide 1: first-year costs at the calculator's defaults ($65,000 pay, 50 weeks of leave, 1 month of licensed care) ----
export const COST_LINES = { gear: 2500, diapers: 80 * 12, formula: 150 * 12, clothes: 50 * 12, health: 40 * 12 };
const dip = (weeks: number, salary = 65000) => {
  const r = eiLeave({ mode: "standard", salaryA: salary, salaryB: 0, maternityWeeks: Math.min(E.maternityWeeks, weeks), parentalA: Math.max(weeks - E.maternityWeeks, 0), parentalB: 0 }, E);
  return { lost: (salary / 52) * r.weeksA - r.total, ei: r.total, weeks: r.weeksA };
};
export function costScenario(leaveWeeks: number, careMonths: number) {
  const babyCosts = Object.values(COST_LINES).reduce((t, v) => t + v, 0);
  const care = childcareCost(K.cwelccDailyCap, careMonths, K.daysPerMonth);
  const pay = dip(leaveWeeks);
  return { ...COST_LINES, care, payLost: pay.lost, ei: pay.ei, babyCosts: babyCosts + care, total: babyCosts + care + pay.lost, perMonth: (babyCosts + care + pay.lost) / 12 };
}
export const costDefault = () => costScenario(50, 1);
export const costShorter = () => costScenario(26, 6);

// ---- Guide 2: EI standard vs extended, $65,000, one parent takes everything ----
export function eiExample(salary = 65000) {
  const run = (mode: "standard" | "extended") => eiLeave({ mode, salaryA: salary, salaryB: 0, maternityWeeks: 15, parentalA: mode === "standard" ? E.standardParentalWeeks : E.extendedParentalWeeks, parentalB: 0 }, E);
  const s = run("standard"), x = run("extended");
  return { s, x, diff: x.total - s.total, weeksDiff: x.weeksA - s.weeksA, monthlyS: (s.weeklyA * 52) / 12, monthlyX: (x.weeklyA * 52) / 12 };
}

// ---- Guide 3: CCB + OCB a month, one child under 6, by family income ----
export const CCB_INCOMES = [30000, 45000, 60000, 85000, 100000, 125000, 150000];
export function ccbRow(afni: number, kids = 1) {
  const c = ccbYear(afni, kids, 0, C).payment / 12, o = ocbYear(afni, kids, O).payment / 12;
  return { afni, ccb: c, ocb: o, total: c + o };
}
/** Family income where the Ontario Child Benefit reaches zero for a number of children. */
export const ocbEnds = (kids: number) => O.threshold + (kids * O.perChildMonthly * 12) / O.reductionRate;
