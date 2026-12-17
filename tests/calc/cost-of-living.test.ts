import { describe, it, expect } from "vitest";
import { costOfLiving, inputFor, estimates, sqftFor, assessedPerDwelling, type Selection } from "../../src/lib/calc/cost-of-living";
import { latestMunis, firYears, rankingYear, ctxFor } from "../../src/lib/cost-of-living";

const fir25 = firYears.find((f) => f.year === 2025)!;
const by = (name: string) => fir25.municipalities.find((m) => m.name === name)!;

describe("FIR 2025 data: spot vectors", () => {
  it("Toronto residential rate is 0.754%", () => {
    expect(by("Toronto").rate * 100).toBeCloseTo(0.754, 3);
  });
  it("Kitchener rate is 1.357% and splits into municipal + region + education", () => {
    const k = by("Kitchener");
    expect(k.rate * 100).toBeCloseTo(1.357, 3);
    expect(k.split.municipal + k.split.upper + k.split.education).toBeCloseTo(k.rate, 5);
  });
  it("median residential rate across single and lower tier is 1.414%", () => {
    const r = fir25.municipalities.map((m) => m.rate).sort((a, b) => a - b);
    const mid = r.length % 2 ? r[(r.length - 1) / 2] : (r[r.length / 2 - 1] + r[r.length / 2]) / 2;
    expect(mid * 100).toBeCloseTo(1.414, 3);
  });
  it("every record is complete, sane and has a unique slug", () => {
    const all = latestMunis();
    expect(new Set(all.map((m) => m.slug)).size).toBe(all.length);
    for (const m of all) {
      expect(m.rate).toBeGreaterThan(0.003);
      expect(m.rate).toBeLessThan(0.1);
      expect(m.assessment).toBeGreaterThan(0);
      expect(m.slug).toMatch(/^[a-z0-9-]+$/);
      expect(m.households ?? 1).toBeGreaterThan(0);
    }
  });
  it("2025 returns are still arriving, so rankings fall back to the newest year with 90% filed", () => {
    expect(rankingYear().share).toBeGreaterThanOrEqual(0.9);
    expect(latestMunis().length).toBeGreaterThanOrEqual(fir25.count);
  });
});

describe("dwelling estimates scale with size and type", () => {
  it("half the floor area means half the heat, same kind of home", () => {
    const big = estimates("house", 1900, 2), small = estimates("house", 950, 2);
    expect(small.heat).toBeCloseTo(big.heat / 2, 6);
  });
  it("an apartment heats for less than a house of the same size", () => {
    expect(estimates("apartment", 1000, 2).heat).toBeLessThan(estimates("house", 1000, 2).heat);
  });
  it("water has a yard allowance: house > townhouse > apartment for the same people", () => {
    const w = (t: "house" | "townhouse" | "apartment") => estimates(t, 1000, 2).water;
    expect(w("house")).toBeGreaterThan(w("townhouse"));
    expect(w("townhouse")).toBeGreaterThan(w("apartment"));
  });
  it("water and electricity rise with people; condo fees only for apartments", () => {
    expect(estimates("house", 1900, 4).water).toBeGreaterThan(estimates("house", 1900, 2).water);
    expect(estimates("house", 1900, 4).electricity).toBeGreaterThan(estimates("house", 1900, 2).electricity);
    expect(estimates("house", 1900, 2).condoFee).toBe(0);
    expect(estimates("apartment", 750, 2).condoFee).toBeCloseTo(750 * 0.65, 6);
  });
  it("a house of 1,900 sq ft for two: heat $116, electricity $146, water $90", () => {
    const e = estimates("house", 1900, 2);
    expect(Math.round(e.heat)).toBe(116);
    expect(Math.round(e.electricity)).toBe(147);
    expect(Math.round(e.water)).toBe(90);
  });
});

describe("cost of living maths (Kitchener)", () => {
  const k = by("Kitchener");
  const ctx = ctxFor(k, { marketKey: "kitchener", transitKey: "kitchener" });
  const sel = (o: Partial<Selection> = {}): Selection => ({ hh: "couple", type: "house", sqft: sqftFor("house", "average"), tenure: "rent", getAround: "car", mode: "typical", ...o });

  it("average home's 2016 assessed value is assessment ÷ (households × 75%)", () => {
    expect(ctx.assessedPerDwelling).toBe(assessedPerDwelling(27949399087, 112670));
    expect(ctx.assessedPerDwelling).toBe(Math.round(27949399087 / (112670 * 0.75)));
  });
  it("owner of an average house: tax = rate × 2016 value × 1.15 ÷ 12", () => {
    const i = inputFor(ctx, sel({ tenure: "own" }));
    const p = costOfLiving(i).lines.find((l) => l.id === "propertyTax")!;
    expect(p.month).toBeCloseTo((0.013567 * ctx.assessedPerDwelling * 1.12) / 12, 0);
  });
  it("the standard assessed value is the same for every home", () => {
    const a = inputFor(ctx, sel({ tenure: "own", mode: "standard" }));
    const b = inputFor(ctx, sel({ tenure: "own", mode: "standard", type: "apartment", sqft: 750 }));
    expect(a.assessedValue).toBe(400000);
    expect(b.assessedValue).toBe(400000);
  });
  it("an apartment owner pays condo fees, less property tax and a smaller mortgage than a house owner", () => {
    const h = costOfLiving(inputFor(ctx, sel({ tenure: "own" })));
    const a = costOfLiving(inputFor(ctx, sel({ tenure: "own", type: "apartment", sqft: 750 })));
    const L = (r: typeof h, id: string) => r.lines.find((l) => l.id === id)?.month ?? 0;
    expect(L(a, "condo")).toBeGreaterThan(0);
    expect(L(h, "condo")).toBe(0);
    expect(L(a, "propertyTax")).toBeLessThan(L(h, "propertyTax"));
    expect(L(a, "mortgage")).toBeLessThan(L(h, "mortgage"));
  });
  it("owner mortgage: price × 80%, 4.39%, 25 years", () => {
    const i = inputFor(ctx, sel({ tenure: "own", type: "house", sqft: 1900 }));
    // Kitchener house average sold price $723,200 (Nov 2026), average size
    expect(i.homePrice).toBe(723000);
    const m = costOfLiving(i).lines.find((l) => l.id === "mortgage")!;
    expect(m.month).toBeGreaterThan(3130); expect(m.month).toBeLessThan(3170);
  });
  it("renter total adds up line by line and the groups sum to the total", () => {
    const r = costOfLiving(inputFor(ctx, sel()));
    expect(r.month).toBeCloseTo(r.lines.reduce((a, l) => a + l.month, 0), 6);
    expect(r.groups.reduce((a, g) => a + g.month, 0)).toBeCloseTo(r.month, 6);
    expect(r.groups.reduce((a, g) => a + g.share, 0)).toBeCloseTo(1, 6);
    expect(r.year).toBeCloseTo(r.month * 12, 6);
  });
  it("household size scales food, childcare, passes and the bedrooms you rent", () => {
    const s = costOfLiving(inputFor(ctx, sel({ hh: "single" })));
    const f = costOfLiving(inputFor(ctx, sel({ hh: "family" })));
    expect(f.lines.find((l) => l.id === "food")!.month).toBeGreaterThan(s.lines.find((l) => l.id === "food")!.month);
    expect(f.lines.find((l) => l.id === "childcare")!.month).toBeCloseTo(22 * 22, 6);
    expect(s.lines.find((l) => l.id === "childcare")).toBeUndefined();
    expect(s.lines.find((l) => l.id === "rent")!.month).toBe(1706);
    expect(costOfLiving(inputFor(ctx, sel())).lines.find((l) => l.id === "rent")!.month).toBe(2065);
    expect(f.lines.find((l) => l.id === "rent")!.month).toBe(2526);
    const t = costOfLiving(inputFor(ctx, sel({ getAround: "transit" })));
    expect(t.lines.find((l) => l.id === "transit")!.month).toBe(208);
    expect(t.lines.find((l) => l.id === "gas")).toBeUndefined();
  });
});
