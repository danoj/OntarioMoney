import { describe, it, expect } from "vitest";
import { goalPlan, weeklyNeeded, HST_ON } from "../../src/lib/calc/goal";

const base = {
  price: 1200, hst: true, saved: 100, rate: 0,
  income: [{ label: "Allowance", amount: 15 }, { label: "Chores and babysitting", amount: 10 }],
  spending: [{ label: "Snacks and treats", amount: 6 }, { label: "Games and apps", amount: 4 }],
};

describe("savings goal planner (K5)", () => {
  it("Ontario HST is 13%: $1,200 laptop costs $1,356", () => {
    expect(HST_ON).toBe(0.13);
    const g = goalPlan(base);
    expect(g.tax).toBeCloseTo(156, 9);
    expect(g.cost).toBeCloseTo(1356, 9);
  });

  it("budget: $25 in − $10 out = $15 a week saved", () => {
    const g = goalPlan(base);
    expect(g.incomeWeekly).toBe(25); expect(g.spendWeekly).toBe(10); expect(g.saveWeekly).toBe(15);
  });

  it("piggy bank: $1,256 still needed at $15/week → 84 weeks (≈19.4 months)", () => {
    const g = goalPlan(base);
    expect(g.need).toBeCloseTo(1256, 9);
    expect(g.weeks).toBe(84);
    expect(g.months!).toBeCloseTo(19.38, 2);
    expect(g.interest).toBe(0);
    expect(g.path.at(-1)!.balance).toBeCloseTo(100 + 84 * 15, 9);
  });

  it("without HST it's sooner: $1,100 needed → 74 weeks", () => {
    expect(goalPlan({ ...base, hst: false }).weeks).toBe(74);
  });

  it("savings account interest never makes it slower, and the interest is counted", () => {
    const g = goalPlan({ ...base, rate: 0.025 });
    expect(g.weeks!).toBeLessThanOrEqual(84);
    expect(g.interest).toBeGreaterThan(0);
    const last = g.path.at(-1)!;
    expect(last.balance).toBeCloseTo(last.putIn + last.interest, 6);
  });

  it("already there → 0 weeks", () => {
    expect(goalPlan({ ...base, saved: 2000 }).weeks).toBe(0);
  });

  it("spending more than you earn → never", () => {
    const g = goalPlan({ ...base, spending: [{ label: "Everything", amount: 30 }] });
    expect(g.saveWeekly).toBe(-5); expect(g.weeks).toBeNull();
  });

  it("weekly needed to hit a date: $1,256 in 52 weeks at 0% → $24.15", () => {
    expect(weeklyNeeded(1356, 100, 52, 0)).toBeCloseTo(1256 / 52, 9);
    const w = weeklyNeeded(1356, 100, 52, 0.025);
    expect(w).toBeLessThan(1256 / 52);
    // check: saving w for 52 weeks lands exactly on the goal
    let b = 100; for (let i = 0; i < 52; i++) b = b * (1 + 0.025 / 52) + w;
    expect(b).toBeCloseTo(1356, 6);
  });
});
