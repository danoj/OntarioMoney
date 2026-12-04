/**
 * Savings goal planner (Kids K5, Grades 7–8).
 * A weekly budget (money in − money out) is saved toward a goal. Ontario HST (13%) can be added to the price.
 * Savings can sit in a piggy bank (0%) or a savings account (interest added weekly at rate ÷ 52).
 * Money saved each week lands at the end of the week.
 */
export const HST_ON = 0.13;
export const WEEKS_PER_MONTH = 52 / 12;

export interface BudgetLine { label: string; amount: number }
export interface GoalInput {
  price: number;
  hst: boolean;
  saved: number;
  income: BudgetLine[];
  spending: BudgetLine[];
  rate: number;
}
export interface GoalWeek { week: number; balance: number; putIn: number; interest: number }
export interface GoalResult {
  cost: number;
  tax: number;
  incomeWeekly: number;
  spendWeekly: number;
  saveWeekly: number;
  /** Still needed after what's already saved. */
  need: number;
  /** Weeks to reach the goal; 0 if already there; null if never (saving $0 or less and no interest to close it within 20 years). */
  weeks: number | null;
  months: number | null;
  /** Week-by-week balance up to the goal (or 104 weeks if never reached). */
  path: GoalWeek[];
  interest: number;
}

const MAX_WEEKS = 52 * 20;
const sum = (l: BudgetLine[]) => l.reduce((s, x) => s + Math.max(0, x.amount || 0), 0);

export function goalPlan(i: GoalInput): GoalResult {
  const price = Math.max(0, i.price), tax = i.hst ? price * HST_ON : 0, cost = price + tax;
  const incomeWeekly = sum(i.income), spendWeekly = sum(i.spending), saveWeekly = incomeWeekly - spendWeekly;
  const r = Math.max(0, i.rate) / 52, start = Math.max(0, i.saved), need = Math.max(0, cost - start);
  const path: GoalWeek[] = [{ week: 0, balance: start, putIn: start, interest: 0 }];
  let bal = start, putIn = start, interest = 0, weeks: number | null = need <= 0 ? 0 : null;
  for (let w = 1; weeks == null && w <= MAX_WEEKS; w++) {
    const gain = bal * r;
    interest += gain; bal += gain + Math.max(0, saveWeekly); putIn += Math.max(0, saveWeekly);
    path.push({ week: w, balance: bal, putIn, interest });
    if (bal >= cost - 1e-9) weeks = w;
    if (weeks == null && w >= 104 && saveWeekly <= 0 && r === 0) break;
  }
  return { cost, tax, incomeWeekly, spendWeekly, saveWeekly, need, weeks, months: weeks == null ? null : weeks / WEEKS_PER_MONTH, path, interest };
}

/** Weekly saving needed to reach the goal in `weeks` weeks (end-of-week deposits, weekly interest). */
export function weeklyNeeded(cost: number, saved: number, weeks: number, rate: number) {
  const n = Math.max(1, Math.round(weeks)), r = Math.max(0, rate) / 52;
  const fvStart = saved * Math.pow(1 + r, n);
  const left = cost - fvStart;
  if (left <= 0) return 0;
  return r === 0 ? left / n : left * r / (Math.pow(1 + r, n) - 1);
}
