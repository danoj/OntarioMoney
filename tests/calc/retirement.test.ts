import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import type { RatesYear } from "../../src/lib/calc/salary";
import { cppAt, oasAt, oasClawback, gisMonthly, gisIncome, yearAt, drawdown, rrifMinRate, retireeTax, breakEvenAge, type RetirementRules, type Person } from "../../src/lib/calc/retirement";

const R = rates as unknown as RatesYear;
const r = rates.retirement as unknown as RetirementRules;
const avg: Person = { cpp65: r.cpp.avgNew65, cppStart: 65, oasStart: 65, yearsInCanada: 40, pension: 0, work: 0 };

describe("P10 data, checked against Service Canada / CRA 2026-12-07", () => {
  it("CPP max $1,507.65 (Jan 2026), average new $858.34 (July 2026); OAS $762.50 / $838.75; GIS $1,138.90 under $23,112; threshold $95,323", () => {
    expect(r.cpp.max65).toBe(1507.65);
    expect(r.cpp.avgNew65).toBe(858.34);
    expect([r.oas.max65to74, r.oas.max75plus]).toEqual([762.5, 838.75]);
    expect([r.gis.single.max, r.gis.single.cutoff]).toEqual([1138.9, 23112]);
    expect(r.oasRecovery.threshold).toBe(95323);
    expect(rates.registered.oasRecovery.threshold).toBe(r.oasRecovery.threshold);
  });
});

describe("P10 CPP + OAS — plan §11 vectors", () => {
  it("max CPP $1,507.65 at 65, $964.90 at 60, $2,140.86 at 70", () => {
    expect(cppAt(1507.65, 65, r)).toBe(1507.65);
    expect(cppAt(1507.65, 60, r)).toBe(964.9);
    expect(cppAt(1507.65, 70, r)).toBe(2140.86);
  });
  it("the adjustment is 0.6%/month early and 0.7%/month late, not a flat rate", () => {
    expect(cppAt(1000, 64, r)).toBe(928);    // 12 × 0.6% = 7.2% less
    expect(cppAt(1000, 66, r)).toBe(1084);   // 12 × 0.7% = 8.4% more
    expect(cppAt(1000, 62.5, r)).toBe(820);  // 30 months × 0.6%
  });
  it("max government income at 65: $2,270.15 a month, $27,241.80 a year; the average is far below", () => {
    const m = cppAt(r.cpp.max65, 65, r) + oasAt(65, 40, r);
    expect(m).toBeCloseTo(2270.15, 2);
    expect(m * 12).toBeCloseTo(27241.8, 2);
    expect(r.cpp.avgNew65).toBeLessThan(r.cpp.max65 * 0.6);
  });
  it("OAS deferred to 70: $762.50 × 1.36 = $1,037.00; 0.6%/month, capped at +36%", () => {
    expect(oasAt(70, 40, r)).toBe(1037);
    expect(oasAt(66, 40, r)).toBeCloseTo(762.5 * 1.072, 2);
    expect(oasAt(72, 40, r)).toBe(1037);
    expect(oasAt(65, 40, r, true)).toBe(838.75);
  });
  it("OAS pro-rated by years in Canada after 18 (years/40), nothing under 10", () => {
    expect(oasAt(65, 20, r)).toBe(381.25);
    expect(oasAt(65, 9, r)).toBe(0);
  });
  it("clawback: $120,000 net income → $3,701.55 a year ($308.46 a month)", () => {
    const c = oasClawback(120000, 762.5 * 12, r);
    expect(c).toBeCloseTo(3701.55, 2);
    expect(c / 12).toBeCloseTo(308.46, 2);
    expect(oasClawback(95323, 9150, r)).toBe(0);
    expect(oasClawback(200000, 9150, r)).toBe(9150); // can't take more than the OAS
  });
  it("fully clawed back near Service Canada's ~$155,320 (65–74): at the current quarter's OAS, by about $156,323", () => {
    expect(oasClawback(155320, 762.5 * 12, r)).toBeGreaterThan(762.5 * 12 * 0.98);
    expect(oasClawback(95323 + (762.5 * 12) / 0.15, 762.5 * 12, r)).toBeCloseTo(762.5 * 12, 6);
  });
  it("GIS: single, $0 other income → OAS $762.50 + GIS $1,138.90 = $1,901.40 a month, $22,816.80 a year, no tax", () => {
    const y = yearAt({ you: { ...avg, cpp65: 0 }, couple: false, split: false }, 65, 0, R, r);
    expect(y.gis / 12).toBeCloseTo(1138.9, 2);
    expect(y.gross / 12).toBeCloseTo(1901.4, 2);
    expect(y.gross).toBeCloseTo(22816.8, 1);
    expect(y.tax).toBe(0);
    expect(y.afterTax).toBeCloseTo(22816.8, 1);
  });
  it("GIS is not taxed and not clawed back: adding GIS income changes neither", () => {
    const t = retireeTax({ cpp: 10000, oas: 9150, pension: 0, rrif: 0, work: 0, age: 66 }, R, r);
    const y = yearAt({ you: { ...avg, cpp65: 10000 / 12 }, couple: false, split: false }, 66, 0, R, r);
    expect(y.gis).toBeGreaterThan(0);
    expect(y.tax).toBeCloseTo(t.incomeTax, 2);
    expect(y.clawback).toBe(0);
  });
  it("GIS ends at the cut-off, and the first $5,000 of pay doesn't count", () => {
    expect(gisMonthly(r.gis.single.cutoff, false, r)).toBe(0);
    expect(gisMonthly(r.gis.single.cutoff - 200, false, r)).toBeGreaterThan(0);
    expect(gisIncome(0, 5000, r)).toBe(0);
    expect(gisIncome(0, 15000, r)).toBe(5000);
  });
  it("drawdown: $0 balance and spending below government income → money never runs out", () => {
    const d = drawdown({ household: { you: avg, couple: false, split: false }, balance: 0, startAge: 65, spending: 15000, growth: 0.03 }, R, r);
    expect(d.neverRunsOut).toBe(true);
  });
  it("drawdown: the run-out age moves earlier as spending rises (monotone)", () => {
    const ages = [35000, 40000, 45000, 50000, 55000, 60000].map((s) => drawdown({ household: { you: avg, couple: false, split: false }, balance: 300000, startAge: 65, spending: s, growth: 0.03 }, R, r).runOutAge ?? 101);
    for (let k = 1; k < ages.length; k++) expect(ages[k]).toBeLessThanOrEqual(ages[k - 1]);
    expect(ages[ages.length - 1]).toBeLessThan(ages[0]);
  });
  it("pension splitting: $30,000 pension vs $0 → splitting $15,000 lowers the couple's tax", () => {
    const you = { ...avg, pension: 30000 }, them = { ...avg, cpp65: 0 };
    const no = yearAt({ you, partner: them, couple: true, split: false }, 66, 0, R, r);
    const yes = yearAt({ you, partner: them, couple: true, split: true }, 66, 0, R, r);
    expect(yes.splitAmount).toBeCloseTo(15000, 0);
    expect(yes.tax + yes.clawback).toBeLessThan(no.tax + no.clawback);
    expect(yes.afterTax).toBeGreaterThan(no.afterTax);
  });
  it("pension splitting lowers the clawback for a high-pension couple", () => {
    const you = { ...avg, cpp65: r.cpp.max65, pension: 110000 }, them = { ...avg, cpp65: 0 };
    const no = yearAt({ you, partner: them, couple: true, split: false }, 66, 0, R, r);
    const yes = yearAt({ you, partner: them, couple: true, split: true }, 66, 0, R, r);
    expect(no.clawback).toBeGreaterThan(0);
    expect(yes.clawback).toBeLessThan(no.clawback);
  });
  it("RRIF minimums follow CRA's table: 5.28% at 71, 20% at 95+, 1/(90−age) before 71", () => {
    expect(rrifMinRate(71, r)).toBe(0.0528);
    expect(rrifMinRate(80, r)).toBe(0.0682);
    expect(rrifMinRate(99, r)).toBe(0.2);
    expect(rrifMinRate(65, r)).toBeCloseTo(0.04, 6);
  });
  it("age 65+: the age amount and pension credit lower the tax vs the same income under 65", () => {
    const i = { cpp: 10000, oas: 0, pension: 30000, rrif: 0, work: 0 };
    expect(retireeTax({ ...i, age: 66 }, R, r).incomeTax).toBeLessThan(retireeTax({ ...i, age: 64 }, R, r).incomeTax);
  });
  it("break-even: CPP at 70 overtakes 65 at about 81.9", () => {
    expect(breakEvenAge(1000, 65, 70, r)).toBeCloseTo(81.9, 1);
  });
});
