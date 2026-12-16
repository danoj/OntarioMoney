import { describe, it, expect } from "vitest";
import { costOfLiving } from "../../src/lib/calc/cost-of-living";
import { latestMunis, firYears, rankingYear, startInput, typicalAssessed } from "../../src/lib/cost-of-living";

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

describe("cost of living maths", () => {
  const k = by("Kitchener");
  const kw = { marketKey: "kitchener" as const, transitKey: "kitchener" as const };
  it("typical assessed value is residential assessment ÷ households", () => {
    expect(typicalAssessed(k)).toBe(Math.round(27949399087 / 112670));
  });
  it("owner: property tax line = rate × assessed value ÷ 12", () => {
    const i = startInput(k, "single", "own", "standard", kw);
    const p = costOfLiving(i).lines.find((l) => l.id === "propertyTax")!;
    expect(p.month).toBeCloseTo((0.013567 * 750000) / 12, 1);
  });
  it("owner mortgage: $607,100, 20% down, 4.39%, 25 years is about $2,655 a month", () => {
    const i = startInput(k, "single", "own", "typical", kw);
    const m = costOfLiving(i).lines.find((l) => l.id === "mortgage")!;
    expect(m.month).toBeGreaterThan(2640); expect(m.month).toBeLessThan(2670);
  });
  it("renter total adds up line by line and the groups sum to the total", () => {
    const r = costOfLiving(startInput(k, "couple", "rent", "typical", kw));
    expect(r.month).toBeCloseTo(r.lines.reduce((a, l) => a + l.month, 0), 6);
    expect(r.groups.reduce((a, g) => a + g.month, 0)).toBeCloseTo(r.month, 6);
    expect(r.groups.reduce((a, g) => a + g.share, 0)).toBeCloseTo(1, 6);
    expect(r.year).toBeCloseTo(r.month * 12, 6);
  });
  it("household size scales food, childcare and passes but not housing", () => {
    const s = costOfLiving(startInput(k, "single", "rent", "typical", kw));
    const f = costOfLiving(startInput(k, "family", "rent", "typical", kw));
    expect(f.lines.find((l) => l.id === "food")!.month).toBeGreaterThan(s.lines.find((l) => l.id === "food")!.month);
    expect(f.lines.find((l) => l.id === "childcare")!.month).toBeCloseTo(22 * 22, 6);
    expect(s.lines.find((l) => l.id === "childcare")).toBeUndefined();
    const t = costOfLiving({ ...startInput(k, "couple", "rent", "typical", kw), getAround: "transit" });
    expect(t.lines.find((l) => l.id === "transit")!.month).toBe(208);
    expect(t.lines.find((l) => l.id === "gas")).toBeUndefined();
  });
});
