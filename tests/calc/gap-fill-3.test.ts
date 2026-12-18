import { describe, it, expect } from "vitest";
import rates from "../../data/rates-2026.json";
import type { RatesYear } from "../../src/lib/calc/salary";
import { capitalGains, sliceGain } from "../../src/lib/calc/capital-gains";

const R = rates as unknown as RatesYear;
describe("capital gains (test cases for Muse)", () => {
  it("inclusion rate on file is 50%", () => expect(rates.housing.capitalGainsInclusion).toBe(0.5));
  it("$75,000 salary, $300,000 proceeds, $200,000 ACB, $5,000 costs: gain $95,000, taxable $47,500, tax $15,441.93 (crosses brackets)", () => {
    const r = capitalGains({ proceeds: 300000, acb: 200000, costs: 5000, salary: 75000 }, R);
    expect(r.gain).toBe(95000); expect(r.taxableGain).toBe(47500); expect(r.taxOnGain).toBe(15441.93);
    expect(r.marginalBefore).toBeCloseTo(0.2965, 4); expect(r.marginalAfter).toBeGreaterThan(0.43);
    expect(r.effectiveOnGain).toBeGreaterThan(0.1625); expect(r.effectiveOnGain).toBeLessThan(0.1626);
  });
  it("$75,000 salary, $100,000 gain: tax $16,527.17; a flat 29.65% on the taxable half would say $14,825", () => {
    const r = capitalGains({ proceeds: 200000, acb: 100000, costs: 0, salary: 75000 }, R);
    expect(r.taxOnGain).toBe(16527.17); expect(r.taxOnGain).toBeGreaterThan(0.2965 * 50000);
  });
  it("$200,000 salary, $390,000 gain: tax $101,994.58 (26.2% effective)", () => expect(capitalGains({ proceeds: 500000, acb: 100000, costs: 10000, salary: 200000 }, R).taxOnGain).toBe(101994.58));
  it("tax on the gain = tax with minus tax without; after-tax = gain - tax", () => { const r = capitalGains({ proceeds: 120000, acb: 50000, costs: 0, salary: 90000 }, R); expect(r.taxAfter - r.taxBefore).toBeCloseTo(r.taxOnGain, 2); expect(r.afterTaxGain).toBeCloseTo(r.gain - r.taxOnGain, 2); });
  it("a loss pays no tax and is flagged", () => { const r = capitalGains({ proceeds: 40000, acb: 50000, costs: 0, salary: 75000 }, R); expect(r.loss).toBe(true); expect(r.taxOnGain).toBe(0); expect(r.gain).toBe(-10000); });
  it("losses applied reduce the gain", () => expect(capitalGains({ proceeds: 100000, acb: 50000, costs: 0, losses: 20000, salary: 75000 }, R).netGain).toBe(30000));
  it("slices add up to the tax on the gain and cover the taxable gain", () => {
    const i = { proceeds: 300000, acb: 200000, costs: 5000, salary: 75000 }, r = capitalGains(i, R), sl = sliceGain(i, R, r.taxableGain);
    expect(sl[0].from).toBe(0); expect(sl[sl.length - 1].to).toBe(47500);
    expect(sl.reduce((a, x) => a + x.tax, 0)).toBeCloseTo(r.taxOnGain, 1);
    expect(sl[0].rate).toBeLessThan(sl[sl.length - 1].rate);
  });
});
