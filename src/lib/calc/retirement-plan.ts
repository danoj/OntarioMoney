/**
 * Retirement cluster engines: CPP timing, RRIF minimums, pension income splitting and the lite
 * retirement planner. Pure functions, no DOM. Rates come from data/rates-2026.json ("retirement"),
 * tax comes from the same engine as the CPP + OAS page (retirement.ts).
 *
 * Everything is in today's dollars: CPP, OAS, GIS and the tax brackets are indexed to inflation, so
 * we keep spending flat and grow savings at the return after inflation.
 */
import type { RatesYear } from "./salary";
import {
  cppAt, oasAt, breakEvenAge, retireeTax, rrifMinRate, yearAt,
  type RetirementRules, type RetireeIncome, type Household, type Person,
} from "./retirement";

const clamp0 = (n: number) => (n > 0 ? n : 0);
const cents = (n: number) => Math.round(n * 100) / 100;
export const realReturn = (nominal: number, inflation: number) => (1 + nominal) / (1 + inflation) - 1;

// ============================================================ 1. When to take CPP

export interface CppTiming {
  start: number;
  monthly: number;               // a month at the chosen start age
  vs65: number;                  // monthly change against taking it at 65 (percent as a fraction)
  total: number;                 // lifetime CPP from start to life expectancy
  cards: { age: number; monthly: number; vs65: number; total: number }[];  // 60, 65, 70
  breakEven: { early: number; late: number; age: number }[];              // 60 v 65, 65 v 70, 60 v 70
  /** Cumulative CPP received by age (today's dollars, no investment growth) for 60, 65, 70 and the chosen start. */
  curve: { age: number; at60: number; at65: number; at70: number; chosen: number }[];
  leadAtLifeExp: { best: number; bestAge: number };
}

export function cppTiming(at65: number, start: number, lifeExp: number, r: RetirementRules): CppTiming {
  const m = (a: number) => cppAt(at65, a, r);
  /** The pension at `a` as a share of the pension at 65: −0.6% a month early, +0.7% a month late. */
  const factor = (a: number) => { const mo = Math.round((Math.min(r.cpp.latest, Math.max(r.cpp.earliest, a)) - 65) * 12); return 1 + mo * (mo < 0 ? r.cpp.earlyPerMonth : r.cpp.latePerMonth); };
  const total = (a: number, to: number) => m(a) * 12 * clamp0(to - a);
  const cards = [60, 65, 70].map((age) => ({ age, monthly: m(age), vs65: factor(age) - 1, total: total(age, lifeExp) }));
  const be = (early: number, late: number) => ({ early, late, age: breakEvenAge(at65 || 1, early, late, r) });
  const curve: CppTiming["curve"] = [];
  for (let age = 60; age <= 95; age++) curve.push({ age, at60: total(60, age), at65: total(65, age), at70: total(70, age), chosen: total(start, age) });
  const best = cards.reduce((a, c) => (c.total > a.total ? c : a), cards[0]);
  return { start, monthly: m(start), vs65: factor(start) - 1, total: total(start, lifeExp), cards, breakEven: [be(60, 65), be(65, 70), be(60, 70)], curve, leadAtLifeExp: { best: best.total, bestAge: best.age } };
}

// ============================================================ 2. RRIF minimum withdrawals

export interface RrifInput {
  balance: number;
  age: number;            // age on January 1 of this year (the younger spouse's, if elected)
  growth: number;         // yearly growth after inflation
  withdraw?: number;      // chosen withdrawal a year (never below the minimum); default the minimum
  other: number;          // other taxable income a year (CPP, OAS, pensions) for the tax estimate
  oas?: number;           // the OAS part of "other" (for the clawback)
  taxAge: number;         // your own age, for the age and pension credits
  toAge?: number;
}
export interface RrifRow { age: number; start: number; rate: number; minimum: number; taken: number; end: number }
export interface RrifPlan {
  rate: number; minimum: number;
  tax: { onMinimum: number; onChosen: number; withoutRrif: number; clawbackMin: number; clawbackChosen: number };
  rowsMin: RrifRow[]; rowsChosen: RrifRow[];
  lastsToMin: number | null; lastsToChosen: number | null;   // age the balance hits zero, null if past toAge
  table: { age: number; rate: number }[];
}

/** Minimum a RRIF must pay this year: the balance on January 1 × the prescribed factor for your age on January 1. */
export const rrifMinimum = (balance: number, age: number, r: RetirementRules) => Math.max(0, balance) * rrifMinRate(age, r);

function rrifRun(balance: number, age: number, growth: number, to: number, pick: (min: number, bal: number) => number, r: RetirementRules): { rows: RrifRow[]; out: number | null } {
  const rows: RrifRow[] = [];
  let bal = Math.max(0, balance), out: number | null = null;
  for (let a = age; a <= to; a++) {
    const rate = rrifMinRate(a, r), min = Math.min(bal, bal * rate);
    const taken = Math.min(bal, Math.max(min, pick(min, bal)));
    const end = Math.max(0, (bal - taken) * (1 + growth));
    rows.push({ age: a, start: cents(bal), rate, minimum: cents(min), taken: cents(taken), end: cents(end) });
    if (out === null && end <= 0.5) out = a;
    bal = end;
  }
  return { rows, out };
}

export function rrifPlan(i: RrifInput, R: RatesYear, r: RetirementRules): RrifPlan {
  const to = i.toAge ?? 100;
  const rate = rrifMinRate(i.age, r), minimum = cents(rrifMinimum(i.balance, i.age, r));
  const chosen = Math.max(minimum, i.withdraw ?? minimum);
  const minRun = rrifRun(i.balance, i.age, i.growth, to, () => 0, r);
  // Chosen: the same dollar amount every year in today's dollars, but never below that year's minimum.
  // Blank (or at or below the minimum): the plan IS the minimum each year, not a fixed dollar amount.
  const useMin = i.withdraw === undefined || i.withdraw <= minimum + 0.5;
  const chRun = useMin ? minRun : rrifRun(i.balance, i.age, i.growth, to, () => chosen, r);
  const oas = Math.min(i.oas ?? 0, i.other);
  const tx = (rrif: number) => retireeTax({ cpp: i.other - oas, oas, pension: 0, rrif, work: 0, age: i.taxAge }, R, r);
  const base = tx(0), tmin = tx(minimum), tch = tx(chosen);
  const table: RrifPlan["table"] = [];
  for (let a = 65; a <= 95; a++) table.push({ age: a, rate: rrifMinRate(a, r) });
  return {
    rate, minimum,
    tax: { onMinimum: cents(tmin.totalTaken - base.totalTaken), onChosen: cents(tch.totalTaken - base.totalTaken), withoutRrif: base.totalTaken, clawbackMin: tmin.clawback - base.clawback, clawbackChosen: tch.clawback - base.clawback },
    rowsMin: minRun.rows, rowsChosen: chRun.rows, lastsToMin: minRun.out, lastsToChosen: chRun.out, table,
  };
}

// ============================================================ 3. Pension income splitting

export interface Spouse {
  age: number;
  pension: number;   // registered pension plan income: eligible at any age
  rrif: number;      // RRIF / annuity income: eligible at 65+
  cpp: number;
  oas: number;
  other: number;     // work, interest, rent
}
export interface SplitResult {
  eligibleA: number; eligibleB: number;
  maxAtoB: number; maxBtoA: number;
  noSplit: { a: number; b: number; total: number; clawback: number };
  best: { amount: number; a: number; b: number; total: number; clawback: number };
  saved: number;
  at: (amount: number) => { a: number; b: number; total: number; clawback: number };
  curve: { amount: number; total: number }[];
}

const toIncome = (s: Spouse, out: number, inn: number): RetireeIncome => ({ cpp: s.cpp, oas: s.oas, pension: s.pension, rrif: s.rrif, work: 0, other: s.other, age: s.age, splitOut: out, splitIn: inn });
export const eligiblePension = (s: Spouse) => s.pension + (s.age >= 65 ? s.rrif : 0);

/** Positive `amount` moves eligible pension income from A to B; negative from B to A. At most 50% of the giver's eligible pension income. */
export function splitting(a: Spouse, b: Spouse, R: RatesYear, r: RetirementRules): SplitResult {
  const eA = eligiblePension(a), eB = eligiblePension(b);
  const maxAB = eA * r.splitShare, maxBA = eB * r.splitShare;
  const at = (amt: number) => {
    const ta = retireeTax(toIncome(a, Math.max(0, amt), Math.max(0, -amt)), R, r);
    const tb = retireeTax(toIncome(b, Math.max(0, -amt), Math.max(0, amt)), R, r);
    return { a: ta.totalTaken, b: tb.totalTaken, total: ta.totalTaken + tb.totalTaken, clawback: ta.clawback + tb.clawback };
  };
  const lo = -maxBA, hi = maxAB;
  // Tax is piecewise linear in the amount, so a coarse sweep then a fine one around the best is exact enough (to the dollar).
  let bestAmt = 0, bestTotal = Infinity;
  const sweep = (from: number, to: number, steps: number) => {
    for (let k = 0; k <= steps; k++) { const amt = from + ((to - from) * k) / steps; const t = at(amt).total; if (t < bestTotal - 0.005) { bestTotal = t; bestAmt = amt; } }
  };
  sweep(lo, hi, 60);
  const w = (hi - lo) / 60;
  sweep(Math.max(lo, bestAmt - w), Math.min(hi, bestAmt + w), 40);
  if (at(0).total <= bestTotal + 0.005) { bestAmt = 0; }
  const none = at(0), best = at(bestAmt);
  const curve: SplitResult["curve"] = [];
  for (let k = 0; k <= 20; k++) { const amt = lo + ((hi - lo) * k) / 20; curve.push({ amount: amt, total: at(amt).total }); }
  return {
    eligibleA: eA, eligibleB: eB, maxAtoB: maxAB, maxBtoA: maxBA,
    noSplit: none, best: { amount: cents(bestAmt), ...best }, saved: cents(none.total - best.total), at, curve,
  };
}

// ============================================================ 4. The lite retirement planner

export type Order = "smooth" | "simple";
export interface PlanInput {
  age: number; retireAge: number; lifeExp: number;
  rrsp: number; tfsa: number; nonreg: number;
  gainShare: number;                       // share of the non-registered balance that is unrealized gain (0 to 1)
  addRrsp: number; addTfsa: number; addNonreg: number;   // contributions a year until you retire
  spending: number;                        // household, a year, after tax, today's dollars
  cpp65: number; cppStart: number; oasStart: number; yearsInCanada: number; pension: number;
  couple: boolean; pCpp65: number; pPension: number; split: boolean;
  growth: number;                          // nominal return a year
  inflation?: number;                      // yearly inflation; default from the data file
  order: Order;
  bands?: boolean;                         // spending steps down with age (go-go, slow-go, no-go)
}
export const BANDS = { slowAge: 75, noAge: 85, slow: 0.9, no: 0.8 };
export const bandFactor = (age: number, on?: boolean) => !on ? 1 : age >= BANDS.noAge ? BANDS.no : age >= BANDS.slowAge ? BANDS.slow : 1;
export interface PlanRow {
  age: number; retired: boolean;
  rrsp: number; tfsa: number; nonreg: number;                  // balances at the END of the year
  cpp: number; oas: number; gis: number; pension: number;      // household, a year
  rrif: number; fromNonreg: number; fromTfsa: number;          // withdrawals, a year
  tax: number; clawback: number;
  cash: number;                                                // spendable after tax
  short: number;
}
export interface PlanResult {
  rows: PlanRow[];
  runOutAge: number | null;                // first age with a shortfall (null = money lasts to life expectancy)
  atRetire: number;                        // total savings at the start of retirement
  leftAtEnd: number;                       // total savings at life expectancy
  depletedAge: number | null;
}
export interface PlanOptions { noTax?: boolean; splitSteps?: number }

/** Total of all accounts, a handy number for charts and the hero. */
export const totalOf = (r: Pick<PlanRow, "rrsp" | "tfsa" | "nonreg">) => r.rrsp + r.tfsa + r.nonreg;

export function simulatePlan(i: PlanInput, R: RatesYear, r: RetirementRules, o: PlanOptions = {}): PlanResult {
  const g = realReturn(i.growth, i.inflation ?? r.inflation);
  const incl = (r as RetirementRules & { planner?: { capGainsInclusion: number } }).planner?.capGainsInclusion ?? 0.5;
  let rrsp = Math.max(0, i.rrsp), tfsa = Math.max(0, i.tfsa), nr = Math.max(0, i.nonreg), cost = nr * (1 - Math.min(1, Math.max(0, i.gainShare)));
  const rows: PlanRow[] = [];
  let atRetire = 0, runOut: number | null = null, depleted: number | null = null;
  const end = Math.max(i.lifeExp, i.retireAge);

  for (let age = i.age; age <= end; age++) {
    const retired = age >= i.retireAge;
    if (!retired) {
      rrsp += i.addRrsp; tfsa += i.addTfsa; nr += i.addNonreg; cost += i.addNonreg;
      rrsp *= 1 + g; tfsa *= 1 + g; nr *= 1 + g;
      rows.push({ age, retired, rrsp, tfsa, nonreg: nr, cpp: 0, oas: 0, gis: 0, pension: 0, rrif: 0, fromNonreg: 0, fromTfsa: 0, tax: 0, clawback: 0, cash: 0, short: 0 });
      continue;
    }
    if (age === i.retireAge || rows.length === 0) atRetire = rrsp + tfsa + nr;

    const you: Person = { cpp65: i.cpp65, cppStart: i.cppStart, oasStart: i.oasStart, yearsInCanada: i.yearsInCanada, pension: i.pension, work: 0 };
    const partner: Person = { cpp65: i.pCpp65, cppStart: i.cppStart, oasStart: i.oasStart, yearsInCanada: 40, pension: i.pPension, work: 0 };
    const hh = (gain: number): Household => ({ you: { ...you, other: gain }, couple: i.couple, partner, split: i.split });
    const picAt = (rrif: number, gain: number) => yearAt(hh(gain), age, rrif, R, r, o.splitSteps ?? 12);
    const gainFrac = nr > 0 ? Math.max(0, 1 - cost / nr) : 0;
    const need = i.spending * bandFactor(age, i.bands);

    // cash = after-tax income (which already counts the taxable part of the non-registered gain) plus the
    // non-registered and TFSA money actually taken out, less the taxable gain counted twice.
    const cash = (w: number[]) => {
      const gainTaxable = w[1] * gainFrac * incl;
      const pic = picAt(w[0], gainTaxable);
      const after = o.noTax ? pic.gross : pic.afterTax;
      return after - gainTaxable + w[1] + w[2];
    };

    const min = age >= 72 ? rrsp * rrifMinRate(age - 1, r) : 0;
    const w = [0, 0, 0];   // rrif, nonreg, tfsa
    const room = [rrsp, nr, tfsa];
    // Raise one source just enough to reach the need (bisection), or to its limit.
    const fill = (k: number) => {
      if (cash(w) >= need - 0.005) return;
      const cap = room[k];
      if (cap - w[k] <= 0) return;
      const save = w[k];
      w[k] = cap;
      if (cash(w) < need) return;     // not enough even with everything from this source
      let lo = save, hi = cap;
      for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2; w[k] = m; if (cash(w) < need) lo = m; else hi = m; }
      w[k] = hi;
    };
    if (i.order === "smooth") {
      // Take the RRSP/RRIF down evenly to life expectancy (never below the minimum): level taxable income, lower tax.
      const years = Math.max(1, i.lifeExp - age + 1);
      w[0] = Math.min(rrsp, Math.max(min, rrsp / years));
      fill(1); fill(2); fill(0);
    } else {
      w[0] = Math.min(rrsp, min);
      fill(1); fill(0); fill(2);
    }
    const c = cash(w);
    let surplus = 0;
    if (c > need + 0.005) surplus = c - need;
    const pic = picAt(w[0], w[1] * gainFrac * incl);
    const short = clamp0(need - c);

    // Update balances.
    const basisOut = w[1] * (1 - gainFrac);
    rrsp -= w[0]; nr -= w[1]; tfsa -= w[2]; cost = Math.max(0, cost - basisOut);
    tfsa += surplus;    // spare after-tax cash goes into the TFSA
    rrsp = Math.max(0, rrsp); nr = Math.max(0, nr); tfsa = Math.max(0, tfsa);
    rrsp *= 1 + g; tfsa *= 1 + g; nr *= 1 + g;
    rows.push({
      age, retired, rrsp, tfsa, nonreg: nr,
      cpp: pic.cpp + pic.partnerCpp, oas: pic.oas + pic.partnerOas, gis: pic.gis + pic.partnerGis,
      pension: i.pension + (i.couple ? i.pPension : 0),
      rrif: w[0], fromNonreg: w[1], fromTfsa: w[2],
      tax: o.noTax ? 0 : pic.tax, clawback: o.noTax ? 0 : pic.clawback, cash: c, short,
    });
    if (runOut === null && short > 0.5 && age <= i.lifeExp) runOut = age;
    if (depleted === null && rrsp + tfsa + nr < 1 && age >= i.retireAge) depleted = age;
  }
  const last = rows[rows.length - 1];
  return { rows, runOutAge: runOut, atRetire, leftAtEnd: last ? totalOf(last) : 0, depletedAge: depleted };
}

export interface PlanAnswer {
  onTrack: boolean;
  runOutAge: number | null;
  /** Monthly spending (today's dollars) the money can carry to life expectancy, from a search. */
  sustainableMonthly: number;
  /** On track: monthly to spare. Short: monthly shortfall. */
  gapMonthly: number;
  /** Short only: extra saving a year, until you retire, that would close the gap (null if no years left to save). */
  extraSaving: number | null;
}

/** Highest yearly spending that still lasts to life expectancy (bisection, search cap = 3× spending or $400,000). */
export function sustainableSpending(i: PlanInput, R: RatesYear, r: RetirementRules, o: PlanOptions = {}): number {
  const lasts = (s: number) => simulatePlan({ ...i, spending: s }, R, r, o).runOutAge === null;
  let lo = 0, hi = Math.max(i.spending * 3, 60000);
  if (lasts(hi)) return hi;
  for (let n = 0; n < 15; n++) { const m = (lo + hi) / 2; if (lasts(m)) lo = m; else hi = m; }
  return lo;
}

export function planAnswer(i: PlanInput, R: RatesYear, r: RetirementRules, base: PlanResult, o: PlanOptions = {}): PlanAnswer {
  const onTrack = base.runOutAge === null;
  const sus = sustainableSpending(i, R, r, o);
  let extra: number | null = null;
  if (!onTrack && i.retireAge > i.age) {
    const lasts = (x: number) => simulatePlan({ ...i, addTfsa: i.addTfsa + x }, R, r, o).runOutAge === null;
    let lo = 0, hi = 200000;
    if (lasts(hi)) { for (let n = 0; n < 14; n++) { const m = (lo + hi) / 2; if (lasts(m)) hi = m; else lo = m; } extra = hi; }
  }
  return { onTrack, runOutAge: base.runOutAge, sustainableMonthly: sus / 12, gapMonthly: Math.abs(Math.round(i.spending / 12) - Math.round(sus / 12))  /* whole dollars, so the gap equals the two figures shown */, extraSaving: extra };
}

export interface Sensitivity { label: string; runOutAge: number | null; leftAtEnd: number; deltaLeft: number; fixesIt: boolean }
export function sensitivities(i: PlanInput, base: PlanResult, R: RatesYear, r: RetirementRules, o: PlanOptions = {}): Sensitivity[] {
  const v = (label: string, x: PlanInput): Sensitivity => {
    const s = simulatePlan(x, R, r, o);
    return { label, runOutAge: s.runOutAge, leftAtEnd: s.leftAtEnd, deltaLeft: s.leftAtEnd - base.leftAtEnd, fixesIt: base.runOutAge !== null && s.runOutAge === null };
  };
  return [
    v("Retire 2 years later", { ...i, retireAge: i.retireAge + 2 }),
    v("Spend 10% less", { ...i, spending: i.spending * 0.9 }),
    v("Return 1 point lower", { ...i, growth: Math.max(0, i.growth - 0.01) }),
  ];
}

export { cppAt, oasAt };
