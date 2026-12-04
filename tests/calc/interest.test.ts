import { describe, it, expect } from "vitest";
import { interestRace, compoundValue, ruleOf72 } from "../../src/lib/calc/interest";

describe("simple vs compound interest (K5)", () => {
  const r = interestRace({ principal: 1000, rate: 0.06, years: 20, perYear: 1 });

  it("$1,000 at 6% for 20 years: simple $2,200, compound $3,207.14", () => {
    expect(r.simple).toBeCloseTo(2200, 6);
    expect(r.compound).toBeCloseTo(3207.14, 2);
    expect(r.simpleInterest).toBeCloseTo(1200, 6);
    expect(r.compoundInterest).toBeCloseTo(2207.14, 2);
  });

  it("simple interest is the same dollars every year", () => {
    r.rows.forEach((y) => expect(y.simpleThisYear).toBeCloseTo(60, 9));
  });

  it("compound interest grows every year", () => {
    for (let i = 1; i < r.rows.length; i++) expect(r.rows[i].compoundThisYear).toBeGreaterThan(r.rows[i - 1].compoundThisYear);
  });

  it("year 1 is identical with yearly compounding", () => {
    expect(r.rows[0].compound).toBeCloseTo(r.rows[0].simple, 9);
  });

  it("star year: compound ahead by more than a year's interest ($60) first in year 7", () => {
    expect(r.rows[5].gap).toBeLessThan(60);
    expect(r.rows[6].gap).toBeGreaterThan(60);
    expect(r.starYear).toBe(7);
  });

  it("doubling: compound in 12 years, simple in 17 (rule of 72 says 12)", () => {
    expect(r.doubleCompound).toBe(12);
    expect(r.doubleSimple).toBe(17);
    expect(ruleOf72(0.06)).toBe(12);
  });

  it("credit card: $500 at 19.99% compounded monthly, nothing paid for 5 years → $1,347.32", () => {
    const c = interestRace({ principal: 500, rate: 0.1999, years: 5, perYear: 12 });
    expect(c.compound).toBeCloseTo(1347.32, 2);
    expect(c.simple).toBeCloseTo(999.75, 2);
  });

  it("identity: 0% → both equal the starting amount", () => {
    const z = interestRace({ principal: 750, rate: 0, years: 10, perYear: 12 });
    expect(z.simple).toBe(750); expect(z.compound).toBe(750); expect(z.starYear).toBeNull();
  });

  it("monthly compounding beats yearly", () => {
    expect(compoundValue(1000, 0.06, 10, 12)).toBeGreaterThan(compoundValue(1000, 0.06, 10, 1));
  });
});
