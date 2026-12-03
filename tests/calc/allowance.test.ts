import { describe, expect, it } from "vitest";
import { allowanceProject, monthlyToAge } from "../../src/lib/calc/allowance";

const base = { weekly: 10, startAge: 8, growth: 0.08, years: 10 };

describe("Allowance compounder — plan v1.7 K1 vectors (recomputed)", () => {
  it("$10/week at 8% for 10 years → $5,200 put in, jar about $7,957 (plan's $6,541 / $9,708 were off)", () => {
    const r = allowanceProject(base);
    expect(r.putIn).toBe(5200);
    expect(r.jar).toBeCloseTo(7957.13, 1);
    expect(r.grew).toBeCloseTo(r.jar - 5200, 6);
    expect(r.endAge).toBe(18);
    expect(r.years).toHaveLength(10);
  });
  it("identity: 0% growth → jar equals what went in exactly", () => {
    const r = allowanceProject({ ...base, growth: 0 });
    expect(r.jar).toBe(5200);
    expect(r.grew).toBe(0);
    expect(r.crossoverYear).toBeNull();
  });
  it("the lesson moment: in the 10th year (age 17 to 18) growth beats the $520 put in", () => {
    const r = allowanceProject(base);
    expect(r.crossoverYear).toBe(9);
    expect(r.years[8].grewThisYear).toBeLessThan(520);
    expect(r.years[9].grewThisYear).toBeGreaterThan(520);
  });
  it("totals add up year by year", () => {
    const r = allowanceProject(base);
    for (const y of r.years) expect(y.putIn + y.grew).toBeCloseTo(y.jar, 6);
  });
  it("$50/month from 15 at 6% → about $189,000 at 65; from 25 → about $100,000", () => {
    const a = monthlyToAge(50, 15, 65, 0.06), b = monthlyToAge(50, 25, 65, 0.06);
    expect(a.total).toBeGreaterThan(188000); expect(a.total).toBeLessThan(190000);
    expect(b.total).toBeGreaterThan(99000); expect(b.total).toBeLessThan(100500);
    expect(a.putIn).toBe(30000); expect(b.putIn).toBe(24000);
  });
});
