import { describe, it, expect } from "vitest";
import { fewest, fmt, sum, sameWay, question, rng, DENOMS } from "../../src/lib/calc/coins";
import { weeksToGoal, afterWeeks } from "../../src/lib/calc/jars";

describe("Canadian money (K3)", () => {
  it("no penny: smallest coin is 5¢", () => { expect(DENOMS[0].cents).toBe(5); });
  it("formats cents and dollars", () => { expect(fmt(85)).toBe("85¢"); expect(fmt(135)).toBe("$1.35"); expect(fmt(500)).toBe("$5"); });
  it("fewest coins: 85¢ = 25 + 25 + 25 + 10 (no 50¢ coin)", () => { expect(fewest(85)).toEqual([25, 25, 25, 10]); });
  it("change from a toonie for a $1.35 juice box is 65¢ = 25 + 25 + 10 + 5", () => { expect(fewest(200 - 135)).toEqual([25, 25, 10, 5]); });
  it("different ways", () => {
    expect(sameWay([25, 25, 25, 10], [10, 25, 25, 25])).toBe(true);
    expect(sameWay([50, 25, 10], [25, 25, 25, 10])).toBe(false);
    expect(sum([25, 25, 25, 10])).toBe(85);
  });
  it("questions are valid for every level", () => {
    const r = rng(7);
    for (let i = 0; i < 200; i++) {
      const a = question(1, r); if (a.level === 1) { expect(a.a).not.toBe(a.b); expect(a.ask === "name" ? [a.a, a.b].includes(a.answer) : a.answer === Math.max(a.a, a.b)).toBe(true); }
      const b = question(2, r); if (b.level === 2) { expect(b.target % 5).toBe(0); expect(b.target).toBeLessThanOrEqual(20000); expect(fewest(b.target, b.allowed).length).toBeGreaterThan(0); }
      const c = question(3, r); if (c.level === 3) { expect(c.change).toBeGreaterThan(0); expect(c.change).toBe(c.paid - c.price); expect(c.change % 5).toBe(0); }
    }
  });
  it("same seed, same questions", () => { expect(question(2, rng(3))).toEqual(question(2, rng(3))); });
});

describe("spend, save, give jars (K3)", () => {
  it("$10 a week, save $4: a $30 toy takes 8 weeks", () => { expect(weeksToGoal(30, 4)).toBe(8); });
  it("save $5: 6 weeks; save $0: never", () => { expect(weeksToGoal(30, 5)).toBe(6); expect(weeksToGoal(30, 0)).toBeNull(); });
  it("after 3 weeks of 5/4/1", () => { expect(afterWeeks({ spend: 5, save: 4, give: 1 }, 3)).toEqual({ spend: 15, save: 12, give: 3 }); });
});
