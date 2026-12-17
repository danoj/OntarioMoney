import { describe, it, expect } from "vitest";
import { costOfLiving, inputFor, compareCosts, incomeToMatch, estimates, sqftFor, assessedPerDwelling, foodUnits, defaultCars, type Selection, type People } from "../../src/lib/calc/cost-of-living";
import { latestMunis, firYears, rankingYear, ctxFor, compareCities, cityDataFor } from "../../src/lib/cost-of-living";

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
  const P = (adults: number, kids = 0, others = 0, cars?: number, kidsInCare = Math.min(kids, 1)): People => ({ adults, kids, others, cars: cars ?? defaultCars(adults), kidsInCare });
  const sel = (o: Partial<Selection> = {}): Selection => ({ people: P(2), type: "house", sqft: sqftFor("house", "average"), tenure: "rent", getAround: "car", mode: "typical", ...o });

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
    const s = costOfLiving(inputFor(ctx, sel({ people: P(1) })));
    const f = costOfLiving(inputFor(ctx, sel({ people: P(2, 2) })));
    expect(f.lines.find((l) => l.id === "food")!.month).toBeGreaterThan(s.lines.find((l) => l.id === "food")!.month);
    expect(f.lines.find((l) => l.id === "childcare")!.month).toBeCloseTo(22 * 22, 6);
    expect(s.lines.find((l) => l.id === "childcare")).toBeUndefined();
    expect(s.lines.find((l) => l.id === "rent")!.month).toBe(1706);
    expect(costOfLiving(inputFor(ctx, sel())).lines.find((l) => l.id === "rent")!.month).toBe(2065);
    expect(f.lines.find((l) => l.id === "rent")!.month).toBe(2519);
    const t = costOfLiving(inputFor(ctx, sel({ getAround: "transit" })));
    expect(t.lines.find((l) => l.id === "transit")!.month).toBe(208);
    const tk = costOfLiving(inputFor(ctx, sel({ getAround: "transit", people: P(2, 2, 1) })));
    expect(tk.lines.find((l) => l.id === "transit")!.month).toBe(312); // 2 adults + 1 relative, kids ride free
    expect(t.lines.find((l) => l.id === "gas")).toBeUndefined();
  });
});

describe("people: children, relatives and cars", () => {
  const k = by("Kitchener");
  const ctx = ctxFor(k, { marketKey: "kitchener", transitKey: "kitchener" });
  const P = (adults: number, kids = 0, others = 0, cars?: number, kidsInCare = Math.min(kids, 1)): People => ({ adults, kids, others, cars: cars ?? defaultCars(adults), kidsInCare });
  const run = (people: People, o: Partial<Selection> = {}) => costOfLiving(inputFor(ctx, { people, type: "house", sqft: 1900, tenure: "rent", getAround: "car", mode: "typical", ...o }));
  const L = (r: ReturnType<typeof run>, id: string) => r.lines.find((l) => l.id === id)?.month ?? 0;

  it("food uses adult equivalents: single 1, couple 1.5, family of four 2.1, relatives count 0.5", () => {
    expect(foodUnits({ adults: 1, kids: 0, others: 0 })).toBeCloseTo(1, 6);
    expect(foodUnits({ adults: 2, kids: 0, others: 0 })).toBeCloseTo(1.5, 6);
    expect(foodUnits({ adults: 2, kids: 2, others: 0 })).toBeCloseTo(2.1, 6);
    expect(foodUnits({ adults: 2, kids: 2, others: 2 })).toBeCloseTo(3.1, 6);
    expect(L(run(P(2, 2)), "food")).toBe(Math.round(482 * 2.1 * (1167 / 1229)));
  });
  it("each child adds clothing, school/activities and personal care, per child", () => {
    const none = run(P(2)), two = run(P(2, 2)), three = run(P(2, 3));
    expect(L(none, "kidsClothing")).toBe(0);
    expect(L(two, "kidsClothing")).toBe(185); expect(L(two, "kidsSchool")).toBe(220); expect(L(two, "kidsCare")).toBe(108);
    expect(L(three, "kidsClothing")).toBe(278);
  });
  it("children and relatives raise food, electricity, water and phone", () => {
    const base = run(P(2)), more = run(P(2, 1, 1));
    for (const id of ["food", "electricity", "water", "internet"]) expect(L(more, id)).toBeGreaterThan(L(base, id));
  });
  it("cars multiply fuel and insurance: two cars cost double one", () => {
    const one = run(P(2, 0, 0, 1)), two = run(P(2, 0, 0, 2)), zero = run(P(2, 0, 0, 0));
    expect(L(two, "gas")).toBeCloseTo(L(one, "gas") * 2, -1);
    expect(L(two, "autoIns")).toBeCloseTo(L(one, "autoIns") * 2, -1);
    expect(L(zero, "gas")).toBe(0);
  });
  it("cars default to one for one adult and two for two or more", () => {
    expect(defaultCars(1)).toBe(1); expect(defaultCars(2)).toBe(2); expect(defaultCars(3)).toBe(2);
  });
  it("licensed child care: $22 × 22 days per child in care, capped at the number of children", () => {
    expect(L(run(P(2, 2, 0, 2, 2)), "childcare")).toBeCloseTo(2 * 22 * 22, 6);
    expect(L(run(P(2, 1, 0, 2, 5)), "childcare")).toBeCloseTo(22 * 22, 6);
    expect(L(run(P(2, 2, 0, 2, 0)), "childcare")).toBe(0);
  });
});

describe("comparing two cities", () => {
  const cities = compareCities();
  const get = (slug: string) => cities.find((c) => c.slug === slug)!;
  const run = (slug: string, o: Partial<Selection> = {}) => costOfLiving(inputFor(get(slug).ctx, { people: { adults: 2, kids: 0, others: 0, cars: 2, kidsInCare: 0 }, type: "house", sqft: 1900, tenure: "rent", getAround: "car", mode: "typical", ...o }));
  it("offers Kitchener plus the benchmark markets, with unique slugs", () => {
    expect(cities.length).toBeGreaterThanOrEqual(15);
    expect(new Set(cities.map((c) => c.slug)).size).toBe(cities.length);
    expect(get("kitchener").basis).toBe("detailed");
    expect(get("toronto").basis).toBe("benchmark");
  });
  it("Toronto rent for a couple is its 2-bedroom average, and a renter's total is higher than Kitchener's", () => {
    expect(run("toronto").lines.find((l) => l.id === "rent")!.month).toBe(2965);
    expect(run("toronto").month).toBeGreaterThan(run("kitchener").month);
  });
  it("difference = b minus a, per category and in total, and the categories add up", () => {
    const c = compareCosts(run("kitchener"), run("toronto"));
    expect(c.diff).toBeCloseTo(c.b - c.a, 6);
    expect(c.groups.reduce((t, g) => t + g.a, 0)).toBeCloseTo(c.a, 6);
    expect(c.groups.reduce((t, g) => t + g.b, 0)).toBeCloseTo(c.b, 6);
    for (const g of c.groups) expect(g.lines.reduce((t, l) => t + l.b - l.a, 0)).toBeCloseTo(g.b - g.a, 6);
    expect(c.groups.find((g) => g.id === "housing")!.b - c.groups.find((g) => g.id === "housing")!.a).toBeGreaterThan(0);
    expect(c.groups.find((g) => g.id === "food")!.b / c.groups.find((g) => g.id === "food")!.a).toBeCloseTo(1205 / 1167, 2);
  });
  it("same property value in both cities leaves only the rate to differ", () => {
    const a = run("kitchener", { tenure: "own", mode: "standard" }).lines.find((l) => l.id === "propertyTax")!.month;
    const b = run("toronto", { tenure: "own", mode: "standard" }).lines.find((l) => l.id === "propertyTax")!.month;
    expect(a / b).toBeCloseTo(get("kitchener").rate / get("toronto").rate, 2);
  });
  it("income to match: the same take-home difference, on a simple 30% tax", () => {
    const th = (g: number) => g * 0.7;
    // $500 a month dearer = $6,000 a year more take-home = $8,571 more gross
    const need = incomeToMatch(90000, 4000, 4500, th)!;
    expect(need).toBeGreaterThan(98500); expect(need).toBeLessThan(98700);
    expect(incomeToMatch(90000, 4000, 3500, th)!).toBeLessThan(90000);
    expect(incomeToMatch(10000, 5000, 1000, th)).toBeNull();
  });
});

describe("area food prices", () => {
  const cities = compareCities();
  it("food follows the health unit's Nutritious Food Basket against the Ontario average", () => {
    const food = (slug: string) => costOfLiving(inputFor(cities.find((c) => c.slug === slug)!.ctx, { people: { adults: 2, kids: 0, others: 0, cars: 2, kidsInCare: 0 }, type: "house", sqft: 1900, tenure: "rent", getAround: "car", mode: "typical" })).lines.find((l) => l.id === "food")!.month;
    expect(food("toronto")).toBe(Math.round(482 * 1.5 * (1205 / 1229)));
    expect(food("guelph")).toBeGreaterThan(food("toronto"));
    expect(food("guelph")).toBeGreaterThan(food("hamilton"));
  });
});

describe("gasoline by city", () => {
  const cities = compareCities();
  const price = (slug: string) => cities.find((c) => c.slug === slug)!.ctx.gasPrice;
  it("surveyed cities use their own weekly survey price", () => {
    expect(price("ottawa")).not.toBe(price("london"));
    expect(price("toronto")).toBeGreaterThan(1.2); expect(price("toronto")).toBeLessThan(1.9);
  });
  it("Mississauga uses Toronto's price, Kitchener the southern Ontario average", () => {
    expect(price("mississauga")).toBe(price("toronto"));
    expect(price("kitchener")).not.toBe(price("toronto"));
  });
  it("gas line = price × litres × cars", () => {
    const k = cities.find((c) => c.slug === "kitchener")!;
    const r = costOfLiving(inputFor(k.ctx, { people: { adults: 2, kids: 0, others: 0, cars: 2, kidsInCare: 0 }, type: "house", sqft: 1900, tenure: "rent", getAround: "car", mode: "typical" }));
    expect(r.lines.find((l) => l.id === "gas")!.month).toBeCloseTo(k.ctx.gasPrice * 100 * 2, 0);
  });
});

describe("totals reconcile", () => {
  it("year is exactly 12 months, groups sum to the total and percentages sum to 100", () => {
    const ctx = ctxFor(latestMunis().find((m) => m.slug === "kitchener")!, cityDataFor("kitchener"));
    for (const [type, tenure, cars] of [["house", "rent", 2], ["townhouse", "rent", 2], ["apartment", "own", 3], ["house", "own", 2]] as const) {
      const r = costOfLiving(inputFor(ctx, { people: { adults: 2, kids: 2, others: 0, cars, kidsInCare: 1 }, type, sqft: sqftFor(type, "average"), tenure, getAround: "car", mode: "typical" }));
      expect(r.year).toBe(r.month * 12);
      expect(r.groups.reduce((a, g) => a + g.month, 0)).toBe(r.month);
      expect(r.groups.reduce((a, g) => a + g.pct, 0)).toBe(100);
    }
  });
});
