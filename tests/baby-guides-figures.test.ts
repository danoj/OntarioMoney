import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { costDefault, costShorter, eiExample, ccbRow, ocbEnds } from "../src/lib/baby-guides";

// The baby guides quote figures worked out by the same engine as the calculators (Dec 20, 2026 checks).
// If the rules file changes, this fails on purpose: update the guide text deliberately.
const read = (p: string) => readFileSync(p, "utf8");
const g1 = read("src/pages/baby/how-much-does-a-baby-cost-ontario/index.astro");
const g2 = read("src/pages/baby/ei-parental-standard-vs-extended/index.astro");
const g3 = read("src/pages/baby/canada-child-benefit-explained-ontario/index.astro");

describe("guide 1: first-year cost", () => {
  const d = costDefault(), s = costShorter();
  it("defaults", () => { expect(Math.round(d.babyCosts)).toBe(6817); expect(Math.round(d.payLost)).toBe(28125); expect(Math.round(d.total)).toBe(34942); expect(Math.round(d.care)).toBe(477); });
  it("shorter leave scenario", () => { expect(Math.round(s.payLost)).toBe(14625); expect(Math.round(s.care)).toBe(2864); expect(Math.round(s.total)).toBe(23829); });
  it("text quotes them", () => { for (const t of ["$34,942", "$6,817", "$28,125"]) expect(g1).toContain(t); });
});
describe("guide 2: EI standard vs extended at $65,000", () => {
  const e = eiExample();
  it("figures", () => {
    expect(e.s.total).toBe(34375); expect(e.x.total).toBe(35475); expect(e.diff).toBe(1100);
    expect(e.s.weeksA).toBe(50); expect(e.x.weeksA).toBe(76);
    expect(Math.round(e.s.weeklyA)).toBe(688); expect(Math.round(e.x.weeklyA)).toBe(413);
    expect(Math.round(e.monthlyS)).toBe(2979); expect(Math.round(e.monthlyX)).toBe(1788);
  });
  it("text quotes them", () => { for (const t of ["$34,375", "$35,475", "$1,100", "$688", "$413", "$412.50", "$9,625", "$10,725"]) expect(g2).toContain(t); });
});
describe("guide 3: CCB and OCB", () => {
  it("default $414 at $85,000", () => expect(Math.round(ccbRow(85000).total)).toBe(414));
  it("OCB ends", () => { expect(Math.round(ocbEnds(1))).toBe(48864); expect(Math.round(ocbEnds(2))).toBe(70863); });
  it("text quotes them", () => { for (const t of ["$414", "$8,157", "$679.75", "$6,883", "$573.58", "$38,237", "$82,847", "$146.66", "$26,865", "$48,900", "$70,900", "$3,123", "$4,965", "3.2%", "13.5%", "5.7%"]) expect(g3).toContain(t); });
});
