import { describe, expect, it } from "vitest";
import b from "../../data/benefits-2026.json";
import { eiWeekly, eiLeave, ccbYear, ocbYear, parentalLimits, leavePlanner, childcareCost } from "../../src/lib/calc/baby";

const E = b.ei, C = b.ccb, O = b.ocb;

describe("EI rules data (Service Canada, checked 2026-12-18)", () => {
  it("the published weekly maximums match 55% and 33% of max insurable earnings over 52 weeks", () => {
    expect(Math.round((E.maxInsurableEarnings * E.standardRate) / 52)).toBe(E.maxWeeklyStandard); // 728.75 → 729
    expect(Math.round((E.maxInsurableEarnings * E.extendedRate) / 52)).toBe(E.maxWeeklyExtended); // 437.3 → 437
  });
  it("weekly benefit: $52,000 earner gets $550 standard, $330 extended; $100,000 earner is capped at the max", () => {
    expect(eiWeekly(52000, "standard", E)).toBeCloseTo(550, 6);
    expect(eiWeekly(52000, "extended", E)).toBeCloseTo(330, 6);
    expect(eiWeekly(100000, "standard", E)).toBeCloseTo(728.75, 2);
    expect(eiWeekly(100000, "extended", E)).toBe(437);
  });
});

describe("EI leave weeks", () => {
  it("limits: one parent 35 / 61; two parents together 40 / 69", () => {
    expect(parentalLimits("standard", false, E)).toEqual({ perParent: 35, together: 35 });
    expect(parentalLimits("standard", true, E)).toEqual({ perParent: 35, together: 40 });
    expect(parentalLimits("extended", true, E)).toEqual({ perParent: 61, together: 69 });
  });
  it("$52,000 parent: 15 maternity + 35 standard weeks = 15×550 + 35×550 = $27,500", () => {
    const r = eiLeave({ mode: "standard", salaryA: 52000, salaryB: 0, maternityWeeks: 15, parentalA: 35, parentalB: 0 }, E);
    expect(r.total).toBeCloseTo(27500, 6);
    expect(r.weeksA).toBe(50);
  });
  it("sharing: A takes 20 and B takes 20 standard weeks = 40 shared weeks, both fully paid", () => {
    const r = eiLeave({ mode: "standard", salaryA: 52000, salaryB: 78000, maternityWeeks: 15, parentalA: 20, parentalB: 20 }, E);
    expect(r.shared).toBe(true);
    expect(r.parentalTotal).toBe(40);
    // B: 55% of 68,900 /52 = 728.75 × 20 = 14,575; A: 35 × 550 = 19,250
    expect(r.totalB).toBeCloseTo(14575, 2);
    expect(r.totalA).toBeCloseTo(19250, 2);
  });
  it("trims weeks past the limit (B gives way) and says so", () => {
    const r = eiLeave({ mode: "standard", salaryA: 52000, salaryB: 52000, maternityWeeks: 15, parentalA: 35, parentalB: 35 }, E);
    expect(r.parentalTotal).toBe(40);
    expect(r.trimmed).toBe(true);
  });
  it("extended leave: maternity stays at 55%, parental at 33%", () => {
    const r = eiLeave({ mode: "extended", salaryA: 52000, salaryB: 0, maternityWeeks: 15, parentalA: 61, parentalB: 0 }, E);
    expect(r.total).toBeCloseTo(15 * 550 + 61 * 330, 6);
  });
});

describe("CCB July 2026 to June 2027 (CRA how-much page)", () => {
  it("CRA worked example: one child under 6, income $45,000 → $7,683.59", () => {
    expect(ccbYear(45000, 1, 0, C).payment).toBeCloseTo(7683.59, 2);
  });
  it("full amount at or below the first threshold", () => {
    expect(ccbYear(38237, 1, 0, C).payment).toBe(8157);
    expect(ccbYear(30000, 1, 1, C).payment).toBe(8157 + 6883);
  });
  it("the two formulas meet at $82,847 (7% × 44,610 = 3,122.70 ≈ 3,123)", () => {
    const below = ccbYear(82847, 1, 0, C).reduction;
    expect(below).toBeCloseTo(3122.7, 1);
    expect(Math.abs(below - C.highBase[0])).toBeLessThan(1);
    expect(Math.abs(ccbYear(82847, 3, 0, C).reduction - 0.19 * (82847 - 38237))).toBeLessThan(1);
  });
  it("above $82,847: two children, income $100,000 → reduction 6,022 + 5.7% × 17,153", () => {
    const r = ccbYear(100000, 1, 1, C);
    expect(r.reduction).toBeCloseTo(6022 + 0.057 * (100000 - 82847), 6);
    expect(r.payment).toBeCloseTo(8157 + 6883 - r.reduction, 6);
  });
  it("never goes below zero, and the reduction never exceeds the maximum (Muse review 2026-12-18)", () => {
    const r = ccbYear(400000, 1, 0, C);
    expect(r.payment).toBe(0);
    expect(r.reduction).toBe(r.max);
    const d = ccbYear(85000, 1, 0, C), oc = ocbYear(85000, 1, O);
    expect(d.reduction + oc.reduction).toBeCloseTo(9917 - 4965, -1); // combined max 8,157 + 1,760 less the 4,965 paid
    expect(oc.reduction).toBeCloseTo(oc.max, 6);
  });
});

describe("Ontario Child Benefit", () => {
  it("$146.66 a month per child, 8% of income over $26,865 off the family total", () => {
    expect(ocbYear(20000, 1, O).payment).toBeCloseTo(146.66 * 12, 6);
    expect(ocbYear(40000, 2, O).payment).toBeCloseTo(2 * 146.66 * 12 - 0.08 * (40000 - 26865), 4);
    expect(ocbYear(200000, 2, O).payment).toBe(0);
  });
});

describe("planner and costs", () => {
  it("A is on leave first, then B, then both back; income dips then recovers", () => {
    const p = leavePlanner({ mode: "standard", salaryA: 60000, salaryB: 80000, maternityWeeks: 15, parentalA: 20, parentalB: 20, afni: 140000, under6: 1, age6to17: 0, months: 18, topUpA: 0, topUpAWeeks: 0, extraMonthly: 0 }, E, C, O);
    expect(p.rows).toHaveLength(18);
    expect(p.normal).toBeCloseTo(140000 / 12, 6);
    expect(p.lowest.total).toBeLessThan(p.normal);
    expect(p.rows[17].incomeA).toBeCloseTo(60000 / 12, 6);
    expect(p.rows[17].incomeB).toBeCloseTo(80000 / 12, 6);
  });
  it("an employer top-up is capped at the gap to full pay", () => {
    const base = { mode: "standard" as const, salaryA: 52000, salaryB: 0, maternityWeeks: 15, parentalA: 20, parentalB: 0, afni: 52000, under6: 1, age6to17: 0, months: 12, topUpA: 2000, topUpAWeeks: 15, extraMonthly: 0 };
    const p = leavePlanner(base, E, C, O);
    // full pay 1,000 a week, EI 550: gap 450 a week, so 2,000 is capped to 450
    expect(p.topMat).toBeCloseTo(450, 6);
    expect(p.topUpCapped).toBe(true);
    expect(p.rows[0].incomeA).toBeCloseTo(1000 * (52 / 12), 0); // topped up to full pay
    expect(p.gapVsNormal).toBeGreaterThan(0);
  });
  it("licensed child care: $22 a day × 21.7 days × 12 months = $5,728.80", () => {
    expect(childcareCost(b.childcare.cwelccDailyCap, 12, b.childcare.daysPerMonth)).toBeCloseTo(5728.8, 2);
  });
});
