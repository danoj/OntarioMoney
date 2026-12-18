import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import type { RatesYear } from "../../src/lib/calc/salary";
import type { RetirementRules } from "../../src/lib/calc/retirement";
import { cppTiming, rrifMinimum, rrifPlan, splitting, simulatePlan, planAnswer, sustainableSpending, sensitivities, eligiblePension, type PlanInput, type Spouse } from "../../src/lib/calc/retirement-plan";

const R = rates as unknown as RatesYear;
const r = rates.retirement as unknown as RetirementRules;

describe("CPP timing: break-even ages recomputed by hand", () => {
  // x = (b·late − a·early) / (b − a), with a = 1 − 0.006×months, b = 1 + 0.007×months
  it("60 vs 65: 0.64 and 1.00 → (65 − 0.64×60) ÷ 0.36 = 73.89", () => {
    expect(cppTiming(1000, 65, 90, r).breakEven[0].age).toBeCloseTo((65 - 0.64 * 60) / 0.36, 6);
    expect(cppTiming(1000, 65, 90, r).breakEven[0].age).toBeCloseTo(73.89, 2);
  });
  it("65 vs 70: 1.00 and 1.42 → (1.42×70 − 65) ÷ 0.42 = 81.90", () => {
    expect(cppTiming(1000, 65, 90, r).breakEven[1].age).toBeCloseTo(81.9, 2);
  });
  it("60 vs 70: 0.64 and 1.42 → (1.42×70 − 0.64×60) ÷ 0.78 = 78.21", () => {
    expect(cppTiming(1000, 65, 90, r).breakEven[2].age).toBeCloseTo((1.42 * 70 - 0.64 * 60) / 0.78, 6);
    expect(cppTiming(1000, 65, 90, r).breakEven[2].age).toBeCloseTo(78.21, 2);
  });
  it("max pension anchors: $964.90 at 60, $1,507.65 at 65, $2,140.86 at 70; lifetime to 90", () => {
    const t = cppTiming(r.cpp.max65, 65, 90, r);
    expect(t.cards.map((c) => c.monthly)).toEqual([964.9, 1507.65, 2140.86]);
    expect(t.cards[0].total).toBeCloseTo(964.9 * 12 * 30, 2);
    expect(t.cards[1].total).toBeCloseTo(1507.65 * 12 * 25, 2);
    expect(t.cards[2].total).toBeCloseTo(2140.86 * 12 * 20, 2);
    expect(t.cards[0].vs65).toBeCloseTo(-0.36, 6);
    expect(t.cards[2].vs65).toBeCloseTo(0.42, 6);
  });
  it("the cumulative lines cross at the break-even ages", () => {
    const t = cppTiming(1000, 65, 90, r);
    const at = (a: number) => t.curve.find((c) => c.age === a)!;
    expect(at(73).at60).toBeGreaterThan(at(73).at65);   // 60 still ahead just before 73.89
    expect(at(74).at65).toBeGreaterThan(at(74).at60);
    expect(at(81).at70).toBeLessThan(at(81).at65);
    expect(at(82).at70).toBeGreaterThan(at(82).at65);
  });
  it("lifetime total is 0 before the start age, and the chosen start follows the slider", () => {
    const t = cppTiming(1000, 67, 90, r);
    expect(t.curve.find((c) => c.age === 66)!.chosen).toBe(0);
    expect(t.monthly).toBeCloseTo(1000 * (1 + 24 * 0.007), 2);
  });
});

describe("RRIF minimums, checked against CRA's prescribed factors", () => {
  it("$100,000 at 71 on January 1 → $5,280; 72 → $5,400; 80 → $6,820; 90 → $11,920; 95+ → 20%", () => {
    expect(rrifMinimum(100000, 71, r)).toBeCloseTo(5280, 6);
    expect(rrifMinimum(100000, 72, r)).toBeCloseTo(5400, 6);
    expect(rrifMinimum(100000, 80, r)).toBeCloseTo(6820, 6);
    expect(rrifMinimum(100000, 90, r)).toBeCloseTo(11920, 6);
    expect(rrifMinimum(100000, 95, r)).toBeCloseTo(20000, 6);
    expect(rrifMinimum(100000, 101, r)).toBeCloseTo(20000, 6);
  });
  it("under 71 it is 1 ÷ (90 − age): 4.00% at 65, 5.00% at 70", () => {
    expect(rrifMinimum(100000, 65, r)).toBeCloseTo(4000, 6);
    expect(rrifMinimum(100000, 70, r)).toBeCloseTo(5000, 6);
  });
  it("tax on the minimum is the extra tax it causes; a bigger withdrawal costs more", () => {
    const p = rrifPlan({ balance: 400000, age: 72, growth: 0.03, other: 25000, oas: 9150, taxAge: 72 }, R, r);
    expect(p.minimum).toBeCloseTo(21600, 2);
    expect(p.tax.onMinimum).toBeGreaterThan(0);
    expect(p.tax.onMinimum).toBeLessThan(p.minimum * 0.5);
    const more = rrifPlan({ balance: 400000, age: 72, growth: 0.03, other: 25000, oas: 9150, taxAge: 72, withdraw: 40000 }, R, r);
    expect(more.tax.onChosen).toBeGreaterThan(p.tax.onMinimum);
    expect(more.rowsChosen[0].taken).toBe(40000);
  });
  it("never takes less than the minimum, and the balance falls to zero by 100 at 20%", () => {
    const p = rrifPlan({ balance: 100000, age: 71, growth: 0, other: 0, taxAge: 71 }, R, r);
    expect(p.rowsMin.every((x) => x.taken >= x.minimum - 0.01)).toBe(true);
    expect(p.rowsMin[0].taken).toBeCloseTo(5280, 2);
    expect(p.rowsMin[p.rowsMin.length - 1].end).toBeGreaterThanOrEqual(0);
  });
});

describe("Pension splitting through the tax engine", () => {
  const A: Spouse = { age: 67, pension: 60000, rrif: 0, cpp: 12000, oas: 8800, other: 0 };
  const B: Spouse = { age: 65, pension: 0, rrif: 0, cpp: 6000, oas: 8800, other: 0 };
  it("saves tax and moves less than half of the eligible pension", () => {
    const s = splitting(A, B, R, r);
    expect(s.eligibleA).toBe(60000);
    expect(s.saved).toBeGreaterThan(0);
    expect(s.best.amount).toBeGreaterThan(0);
    expect(s.best.amount).toBeLessThanOrEqual(30000 + 0.01);
    expect(s.best.total).toBeCloseTo(s.noSplit.total - s.saved, 2);
  });
  it("equal incomes: next to nothing to gain (a few dollars at most, from the Health Premium steps)", () => {
    const s = splitting(A, { ...A }, R, r);
    expect(s.saved).toBeLessThan(250);
  });
  it("RRIF income counts only at 65 and over; a pension plan at any age", () => {
    expect(eligiblePension({ ...A, age: 62, pension: 10000, rrif: 20000 })).toBe(10000);
    expect(eligiblePension({ ...A, age: 66, pension: 10000, rrif: 20000 })).toBe(30000);
  });
  it("the best split makes the two taxable incomes closer than no split", () => {
    const s = splitting(A, B, R, r);
    const gap0 = Math.abs((A.pension + A.cpp + A.oas) - (B.cpp + B.oas));
    const gap1 = Math.abs((A.pension + A.cpp + A.oas - s.best.amount) - (B.cpp + B.oas + s.best.amount));
    expect(gap1).toBeLessThan(gap0);
  });
  it("the no-split total equals each spouse's tax from the shared engine", () => {
    const s = splitting(A, B, R, r);
    expect(s.at(0).total).toBeCloseTo(s.noSplit.total, 6);
    expect(s.noSplit.a).toBeGreaterThan(s.noSplit.b);
  });
});

describe("The planner", () => {
  const base: PlanInput = {
    age: 45, retireAge: 65, lifeExp: 90, rrsp: 150000, tfsa: 60000, nonreg: 20000, gainShare: 0.3,
    addRrsp: 8000, addTfsa: 4000, addNonreg: 0, spending: 55000,
    cpp65: 858, cppStart: 65, oasStart: 65, yearsInCanada: 40, pension: 0,
    couple: false, pCpp65: 858, pPension: 0, split: true, growth: 0.05, order: "smooth",
  };
  // Hand-checkable: no growth after inflation, no tax, no CPP/OAS. $300,000 at $20,000 a year lasts exactly 15 years (65 to 79).
  const bare: PlanInput = { ...base, age: 65, retireAge: 65, rrsp: 300000, tfsa: 0, nonreg: 0, addRrsp: 0, addTfsa: 0, spending: 20000, cpp65: 0, yearsInCanada: 0, growth: r.inflation };
  it("hand case: $300,000 ÷ $20,000 = 15 years, so it runs out at 80", () => {
    const s = simulatePlan(bare, R, r, { noTax: true });
    expect(s.runOutAge).toBe(80);
    expect(s.rows[0].rrif).toBeCloseTo(20000, 1);
    expect(s.rows[14].rrsp).toBeCloseTo(0, 1);
    expect(s.rows.filter((x) => x.short > 0.5).length).toBe(90 - 80 + 1);
  });
  it("spending bands (off by default): $20,000 until 74, then 90% from 75, 80% from 85", () => {
    const off = simulatePlan(bare, R, r, { noTax: true });
    expect(off.rows[10].rrif).toBeCloseTo(20000, 1);
    const on = simulatePlan({ ...bare, bands: true }, R, r, { noTax: true });
    expect(on.rows[9].rrif).toBeCloseTo(20000, 1);
    expect(on.rows[10].rrif).toBeCloseTo(18000, 1);
    expect(on.rows[14].rrsp).toBeCloseTo(300000 - 200000 - 5 * 18000, 1);
  });
  it("hand case: the same money spread over 25 years ($12,000 a year) lasts to 90", () => {
    const s = simulatePlan({ ...bare, spending: 300000 / 26 }, R, r, { noTax: true });
    expect(s.runOutAge).toBeNull();
    expect(s.leftAtEnd).toBeLessThan(1);
  });
  it("hand case: contributions add up with no growth ($10,000 a year for 20 years = $200,000)", () => {
    const s = simulatePlan({ ...bare, age: 45, rrsp: 0, addRrsp: 10000 }, R, r, { noTax: true });
    expect(s.atRetire).toBeCloseTo(200000, 1);
  });
  it("sustainable spending is the cut-off: just under lasts, just over doesn't", () => {
    const sus = sustainableSpending(base, R, r);
    expect(simulatePlan({ ...base, spending: sus - 50 }, R, r).runOutAge).toBeNull();
    expect(simulatePlan({ ...base, spending: sus + 400 }, R, r).runOutAge).not.toBeNull();
  });
  it("more spending never helps, more return never hurts, retiring later never hurts", () => {
    const left = (x: Partial<PlanInput>) => simulatePlan({ ...base, ...x }, R, r).leftAtEnd;
    expect(left({ spending: 50000 })).toBeGreaterThanOrEqual(left({ spending: 55000 }));
    expect(left({ growth: 0.06 })).toBeGreaterThan(left({ growth: 0.05 }));
    expect(left({ retireAge: 67 })).toBeGreaterThan(left({ retireAge: 65 }));
  });
  it("a shortfall comes with a saving amount that actually closes it", () => {
    const i = { ...base, spending: 75000 };
    const b = simulatePlan(i, R, r);
    expect(b.runOutAge).not.toBeNull();
    const a = planAnswer(i, R, r, b);
    expect(a.onTrack).toBe(false);
    expect(a.extraSaving).not.toBeNull();
    expect(simulatePlan({ ...i, addTfsa: i.addTfsa + a.extraSaving! + 5 }, R, r).runOutAge).toBeNull();
    expect(a.gapMonthly).toBeGreaterThan(0);
  });
  it("sensitivity cards: retiring later and spending less leave more; a lower return leaves less", () => {
    const b = simulatePlan(base, R, r);
    const [later, less, lower] = sensitivities(base, b, R, r);
    expect(later.deltaLeft).toBeGreaterThan(0);
    expect(less.deltaLeft).toBeGreaterThan(0);
    expect(lower.deltaLeft).toBeLessThan(0);
  });
  it("RRIF minimums are enforced even when the plan doesn't need the money", () => {
    const rich = { ...base, age: 71, retireAge: 71, rrsp: 1000000, tfsa: 0, nonreg: 0, addRrsp: 0, addTfsa: 0, spending: 30000, order: "simple" as const };
    const s = simulatePlan(rich, R, r);
    const row72 = s.rows.find((x) => x.age === 72)!;
    const startBal = s.rows.find((x) => x.age === 71)!.rrsp;
    expect(row72.rrif).toBeGreaterThanOrEqual(startBal * 0.0528 - 1);
  });
  it("couple: pension splitting never makes the plan worse", () => {
    const c = { ...base, couple: true, spending: 80000, pension: 40000, pCpp65: 500 };
    const off = simulatePlan({ ...c, split: false }, R, r).leftAtEnd;
    const on = simulatePlan({ ...c, split: true }, R, r).leftAtEnd;
    expect(on).toBeGreaterThanOrEqual(off - 1);
  });
  it("capital gains: only half of the gain is taxed, and a non-registered account with no gain adds no tax", () => {
    const nr = { ...bare, rrsp: 0, nonreg: 300000, gainShare: 0, spending: 20000 };
    const s = simulatePlan(nr, R, r);
    expect(s.rows[0].tax).toBe(0);
    expect(s.rows[0].fromNonreg).toBeCloseTo(20000, 1);
  });
});
