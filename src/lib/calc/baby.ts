/**
 * New-baby money: EI maternity and parental benefits, the Canada Child Benefit with the Ontario
 * Child Benefit, first-year costs and a month-by-month leave planner.
 * Rules come from data/benefits-2026.json (nothing is hard-coded here).
 */
export interface EiRules {
  maxInsurableEarnings: number; standardRate: number; extendedRate: number;
  maxWeeklyStandard: number; maxWeeklyExtended: number; maternityWeeks: number;
  standardParentalWeeks: number; standardParentalWeeksShared: number;
  extendedParentalWeeks: number; extendedParentalWeeksShared: number;
}
export type LeaveMode = "standard" | "extended";

/** Weekly EI benefit: the rate times insurable earnings spread over 52 weeks, capped at the weekly maximum. */
export function eiWeekly(salary: number, mode: LeaveMode, e: EiRules): number {
  const insurable = Math.min(Math.max(salary, 0), e.maxInsurableEarnings);
  const rate = mode === "standard" ? e.standardRate : e.extendedRate;
  const cap = mode === "standard" ? e.maxWeeklyStandard : e.maxWeeklyExtended;
  return Math.min((insurable * rate) / 52, cap);
}

/** The most parental weeks one parent, and the two parents together, can claim. */
export function parentalLimits(mode: LeaveMode, shared: boolean, e: EiRules) {
  const single = mode === "standard" ? e.standardParentalWeeks : e.extendedParentalWeeks;
  const pair = mode === "standard" ? e.standardParentalWeeksShared : e.extendedParentalWeeksShared;
  return { perParent: single, together: shared ? pair : single };
}

export interface LeavePlan {
  mode: LeaveMode;
  salaryA: number; salaryB: number;       // A carries the baby (maternity); B is the other parent
  maternityWeeks: number;                  // 0 to 15, parent A only
  parentalA: number; parentalB: number;    // weeks each
}
export interface LeaveResult {
  weeklyA: number; weeklyB: number;
  weeksA: number; weeksB: number;         // paid weeks incl. maternity for A
  totalA: number; totalB: number; total: number;
  shared: boolean; parentalTotal: number; parentalMax: number; trimmed: boolean;
  maxMaternity: number;
}

/** Totals for a leave plan, clamping weeks to what the rules allow (and saying so with `trimmed`). */
export function eiLeave(p: LeavePlan, e: EiRules): LeaveResult {
  const mat = Math.min(Math.max(Math.round(p.maternityWeeks), 0), e.maternityWeeks);
  const wantA = Math.max(Math.round(p.parentalA), 0);
  const wantB = Math.max(Math.round(p.parentalB), 0);
  const shared = wantA > 0 && wantB > 0;
  const { perParent, together } = parentalLimits(p.mode, shared, e);
  let a = Math.min(wantA, perParent);
  let b = Math.min(wantB, perParent);
  if (a + b > together) { const over = a + b - together; b = Math.max(b - over, 0); if (a + b > together) a = together - b; }
  const weeklyStd = (s: number) => eiWeekly(s, "standard", e);
  const weeklyA = eiWeekly(p.salaryA, p.mode, e), weeklyB = eiWeekly(p.salaryB, p.mode, e);
  // Maternity is always paid at the standard 55% rate, whichever parental option is chosen.
  const totalA = mat * weeklyStd(p.salaryA) + a * weeklyA;
  const totalB = b * weeklyB;
  return {
    weeklyA, weeklyB, weeksA: mat + a, weeksB: b, totalA, totalB, total: totalA + totalB,
    shared: a > 0 && b > 0, parentalTotal: a + b, parentalMax: together, trimmed: a !== wantA || b !== wantB || mat !== Math.round(p.maternityWeeks),
    maxMaternity: e.maternityWeeks,
  };
}

// ---------- Canada Child Benefit + Ontario Child Benefit ----------
export interface CcbRules {
  maxUnder6: number; max6to17: number; lowThreshold: number; highThreshold: number;
  midRate: number[]; highBase: number[]; highRate: number[];
}
export interface OcbRules { perChildMonthly: number; threshold: number; reductionRate: number }

/** CCB for a year. `under6` and `age6to17` are counts of children; income is adjusted family net income. */
export function ccbYear(afni: number, under6: number, age6to17: number, c: CcbRules) {
  const kids = under6 + age6to17;
  if (kids <= 0) return { max: 0, reduction: 0, payment: 0 };
  const max = under6 * c.maxUnder6 + age6to17 * c.max6to17;
  const i = Math.min(kids, 4) - 1;
  let reduction = 0;
  if (afni > c.highThreshold) reduction = c.highBase[i] + c.highRate[i] * (afni - c.highThreshold);
  else if (afni > c.lowThreshold) reduction = c.midRate[i] * (afni - c.lowThreshold);
  reduction = Math.min(reduction, max);
  return { max, reduction, payment: max - reduction };
}

/** OCB for a year: full below the threshold, then 8% of the income above it comes off the family total. */
export function ocbYear(afni: number, kids: number, o: OcbRules) {
  if (kids <= 0) return { max: 0, reduction: 0, payment: 0 };
  const max = kids * o.perChildMonthly * 12;
  const reduction = Math.min(afni > o.threshold ? o.reductionRate * (afni - o.threshold) : 0, max);
  return { max, reduction, payment: max - reduction };
}

// ---------- first-year costs ----------
export interface CostRow { id: string; label: string; amount: number; kind: "once" | "month" | "year"; note: string; estimate: boolean }
/** A row's cost in the baby's first 12 months (monthly rows are times 12). */
export const rowYear = (r: CostRow) => (r.kind === "month" ? r.amount * 12 : r.amount);

/** Licensed child care at the daily fee, for a number of months. */
export const childcareCost = (daily: number, months: number, daysPerMonth: number) => daily * daysPerMonth * months;

// ---------- leave planner ----------
export interface PlannerInput extends LeavePlan {
  afni: number; under6: number; age6to17: number; months: number;
  topUpA: number; topUpAWeeks: number; // employer top-up, weekly $ on top of EI, for A's first weeks
  extraMonthly: number;                // extra baby costs a month, from the costs page
}
export interface PlannerMonth { month: number; incomeA: number; incomeB: number; benefits: number; total: number; onLeaveA: boolean; onLeaveB: boolean }

/**
 * Month by month, before tax: parent A is off first (maternity then parental), then B takes their weeks,
 * then both are back at work. Salary is shown before tax; EI and top-ups are also before tax; CCB and OCB are tax-free.
 */
export function leavePlanner(p: PlannerInput, e: EiRules, c: CcbRules, o: OcbRules) {
  const r = eiLeave(p, e);
  const kids = p.under6 + p.age6to17;
  const ccb = ccbYear(p.afni, p.under6, p.age6to17, c).payment, ocb = ocbYear(p.afni, kids, o).payment;
  const kidBenefit = (ccb + ocb) / 12;
  const mat = Math.min(Math.max(Math.round(p.maternityWeeks), 0), e.maternityWeeks);
  const matWeekly = eiWeekly(p.salaryA, "standard", e);
  const fullWeekly = p.salaryA / 52;
  // An employer tops up toward full pay, never past it: cap the weekly top-up at the gap.
  const gapMat = Math.max(fullWeekly - matWeekly, 0), gapPar = Math.max(fullWeekly - r.weeklyA, 0);
  const topMat = Math.min(Math.max(p.topUpA, 0), gapMat), topPar = Math.min(Math.max(p.topUpA, 0), gapPar);
  const topUpCapped = p.topUpA > 0 && p.topUpAWeeks > 0 && (p.topUpA > topMat + 0.005 || p.topUpA > topPar + 0.005) && (mat > 0 || r.weeksA > 0);
  const topWeeks = Math.min(Math.max(p.topUpAWeeks, 0), r.weeksA);
  const topWeeksMat = Math.min(mat, topWeeks), topWeeksPar = Math.max(topWeeks - mat, 0);
  const rows: PlannerMonth[] = [];
  const wk = 52 / 12;
  for (let m = 0; m < p.months; m++) {
    const from = m * wk, to = (m + 1) * wk;
    const overlap = (s: number, f: number) => Math.max(0, Math.min(to, f) - Math.max(from, s));
    const aEnd = r.weeksA, bEnd = r.weeksA + r.weeksB;
    const aLeave = overlap(0, aEnd), bLeave = overlap(aEnd, bEnd);
    const aMat = overlap(0, mat);
    const incomeA = (p.salaryA / 52) * (wk - aLeave) + matWeekly * aMat + r.weeklyA * (aLeave - aMat)
      + topMat * overlap(0, topWeeksMat) + topPar * overlap(mat, mat + topWeeksPar);
    const incomeB = (p.salaryB / 52) * (wk - bLeave) + r.weeklyB * bLeave;
    rows.push({ month: m + 1, incomeA, incomeB, benefits: kidBenefit, total: incomeA + incomeB + kidBenefit, onLeaveA: aLeave > wk / 2, onLeaveB: bLeave > wk / 2 });
  }
  const normal = (p.salaryA + p.salaryB) / 12;
  const lowest = rows.reduce((m, x) => (x.total < m.total ? x : m), rows[0]);
  const pay = rows.reduce((t, x) => t + x.incomeA + x.incomeB, 0);
  const sum = pay + kidBenefit * p.months;
  const topUpTotal = topMat * topWeeksMat + topPar * topWeeksPar;
  return {
    rows, normal, kidBenefit, lowest, sum, pay, leave: r, topUpCapped, topUpTotal,
    gapVsNormal: normal * p.months - pay,      // positive: you earn less than working all through
    topMat, topPar, matWeekly, mat, ccb, ocb,
  };
}
