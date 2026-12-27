import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { tfsaRuns, tfsaExample, TFSA_CUM_2026, TFSA_CUM_2027, fhsaRoom2027, fhsaBuild, FED, ON, topCombined, combinedBands, surtaxStarts, surtaxStartsSolved, surtaxOn, dividendRate } from "../src/lib/tax-season-guides";

// The tax-season guides quote figures worked out by the calculators' own engines and the frozen 2027 snapshot (Dec 27, 2026 checks).
// If the snapshot or an engine changes, this fails on purpose: update the guide text deliberately.
describe("guide 13: TFSA limit 2027", () => {
  it("limits by year and totals match the CRA table", () => {
    expect(tfsaRuns().map((r) => [r.from, r.to, r.limit])).toEqual([[2009, 2012, 5000], [2013, 2014, 5500], [2015, 2015, 10000], [2016, 2018, 5500], [2019, 2022, 6000], [2023, 2023, 6500], [2024, 2026, 7000], [2027, 2027, 7500]]);
    expect(TFSA_CUM_2026).toBe(109000);
    expect(TFSA_CUM_2027).toBe(116500);
  });
  it("turned 18 in 2019: $59,000 (the draft said $59,500, which treated 2022 as $6,500; CRA's 2022 limit is $6,000)", () => {
    const e = tfsaExample(2019);
    expect(e.total).toBe(59000);
    expect(e.terms).toEqual([6000, 6000, 6000, 6000, 6500, 7000, 7000, 7000, 7500]);
  });
});
describe("guide 14: FHSA", () => {
  it("2027 room after opening in 2026", () => { expect([0, 3000, 8000].map(fhsaRoom2027)).toEqual([16000, 13000, 8000]); });
  it("running totals", () => {
    expect(fhsaBuild(2026).map((r) => r.total)).toEqual([16000, 24000, 32000, 40000, 40000]);
    expect(fhsaBuild(2027).map((r) => r.total)).toEqual([8000, 16000, 24000, 32000, 40000]);
  });
});
describe("guide 15: brackets", () => {
  it("federal and Ontario thresholds", () => {
    expect(FED.y27.map((b) => b.upTo)).toEqual([60044, 120088, 186157, 265203, null]);
    expect(FED.y26.map((b) => b.upTo)).toEqual([58523, 117045, 181440, 258482, null]);
    expect(ON.y27.map((b) => b.upTo)).toEqual([55023, 110049, 150000, 220000, null]);
    expect(ON.y26.map((b) => b.upTo)).toEqual([53891, 107785, 150000, 220000, null]);
    expect([FED.bpa27, ON.bpa27]).toEqual([16879, 13261]);
    expect(ON.surtax27.map((s) => s.over)).toEqual([5940, 7603]);
  });
  it("indexation and top rate", () => {
    expect(FED.y27[0].upTo! / FED.y26[0].upTo!).toBeCloseTo(1.026, 3);
    expect(ON.y27[0].upTo! / ON.y26[0].upTo!).toBeCloseTo(1.021, 3);
    expect((topCombined() * 100).toFixed(2)).toBe("53.53");
  });
  it("combined table matches the Muse draft (Dec 27); published surtax starts $96,892 and $114,166 (our own solve is $114,163, $3 off)", () => {
    const b = combinedBands();
    expect(b.map((x) => x.combined)).toEqual([0.1905, 0.2315, 0.2965, 0.3148, 0.3389, 0.3791, 0.4341, 0.4497, 0.4826, 0.4982, 0.5353]);
    expect(b.map((x) => x.from)).toEqual([0, 55023, 60044, 96892, 110049, 114166, 120088, 150000, 186157, 220000, 265203]);
    expect(surtaxStarts()).toEqual([96892, 114166]);
    expect(Math.abs(surtaxStartsSolved()[1] - 114166)).toBeLessThanOrEqual(3);
    expect(surtaxOn(8000)).toEqual([412, 142.92]);
  });
  it("dividends: eligible matches the draft; non-eligible matches TaxTips 2027 (9.24% and 48.89%)", () => {
    const f = (x: number) => (x * 100).toFixed(2);
    expect(f(dividendRate(0.14, 0.0505, 1, "eligible"))).toBe("-8.24");
    expect(f(dividendRate(0.33, 0.1316, 1.56, "eligible"))).toBe("39.34");
    expect(f(dividendRate(0.14, 0.0505, 1, "other"))).toBe("9.24");
    expect(f(dividendRate(0.33, 0.1316, 1.56, "other"))).toBe("48.89");
  });
});
