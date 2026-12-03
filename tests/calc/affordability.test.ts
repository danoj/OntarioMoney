import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import type { HousingRates } from "../../src/lib/calc/rent-vs-buy";
import { minimumDown } from "../../src/lib/calc/rent-vs-buy";
import {
  affordability, checkPrice, maxPriceForDown, qualifyingRate, whatItTakes, sensitivity,
  type AffordInput, type StressTest,
} from "../../src/lib/calc/affordability";

const H = rates.housing as unknown as HousingRates;
const S = rates.housing.stressTest as StressTest;
const toronto = rates.housing.cities.find((c) => c.id === "toronto")!;

const base: AffordInput = {
  income: 140000, down: 100000, debts: 450, propertyTaxRate: toronto.propertyTaxRate!, heat: 100, condoFees: 0,
  rate: 0.0412, amortYears: 25, comfortPct: 0.3, closingCosts: 2500, firstTimeBuyer: false, toronto: true,
};

describe("stress test (OSFI B-20 / CMHC, checked Dec 2026)", () => {
  it("rules are 39% / 44% and rate + 2% or 5.25%", () => {
    expect(S).toMatchObject({ buffer: 0.02, floor: 0.0525, gdsMax: 0.39, tdsMax: 0.44 });
  });
  it("qualifying rate is the greater of contract + 2% or 5.25%", () => {
    expect(qualifyingRate(0.0412, S)).toBeCloseTo(0.0612, 10);
    expect(qualifyingRate(0.03, S)).toBeCloseTo(0.0525, 10);
    expect(qualifyingRate(0.0325, S)).toBeCloseTo(0.0525, 10);
  });
});

describe("plan §11 P5: $140,000 household, $450/mo debts, 4.12%, 25 years", () => {
  const r = affordability(base, H, S);
  it("GDS binds before TDS, and the limit named is GDS", () => {
    expect(r.limit).toBe("gds");
    expect(r.maxByGds).toBeLessThan(r.maxByTds);
    expect(r.maxPrice).toBe(r.maxByGds);
  });
  it("at the maximum, GDS sits right at 39% and one more dollar of price breaks it", () => {
    expect(r.atMax.gds).toBeLessThanOrEqual(0.39 + 1e-9);
    expect(r.atMax.gds).toBeGreaterThan(0.3899);
    expect(checkPrice(r.maxPrice + 1, base, H, S).gdsOk).toBe(false);
    expect(r.atMax.tds).toBeLessThan(0.44);
  });
  it("GDS counts the payment at the qualifying rate, property tax, heat and half the condo fees", () => {
    const c = checkPrice(600000, { ...base, condoFees: 400 }, H, S);
    const i = Math.pow(1 + 0.0612 / 2, 1 / 6) - 1;
    const pmt = (c.mortgage * i) / (1 - Math.pow(1 + i, -300));
    expect(c.qualPayment).toBeCloseTo(pmt, 6);
    expect(c.gdsCosts).toBeCloseTo(pmt + (600000 * toronto.propertyTaxRate!) / 12 + 100 + 200, 6);
    expect(c.tds * (140000 / 12)).toBeCloseTo(c.gdsCosts + 450, 6);
  });
  it("big debts make TDS the limit", () => {
    expect(affordability({ ...base, debts: 1200 }, H, S).limit).toBe("tds");
  });
});

describe("down payment rules (plan §11 P5)", () => {
  it("$600,000 needs $35,000; $1,600,000 needs $320,000", () => {
    expect(minimumDown(600000, H)).toBeCloseTo(35000, 6);
    expect(minimumDown(1600000, H)).toBeCloseTo(320000, 6);
  });
  it("the price a down payment allows is the inverse", () => {
    expect(maxPriceForDown(25000, H)).toBe(500000);
    expect(maxPriceForDown(35000, H)).toBe(600000);
    expect(maxPriceForDown(20000, H)).toBe(400000);
    expect(maxPriceForDown(150000, H)).toBe(1499999);  // insured homes stop below $1.5M
    expect(maxPriceForDown(320000, H)).toBe(1600000);
  });
  it("a small down payment with a big income: the down payment limits you", () => {
    const r = affordability({ ...base, income: 300000, down: 30000 }, H, S);
    expect(r.limit).toBe("down");
    expect(r.maxPrice).toBe(550000);
  });
  it("insured loans include the CMHC premium in the qualifying payment", () => {
    const c = checkPrice(500000, { ...base, down: 25000 }, H, S);
    expect(c.cmhcRate).toBeCloseTo(0.04, 10);
    expect(c.mortgage).toBeCloseTo(494000, 6);
    expect(c.cmhcPst).toBeCloseTo(1520, 6);
  });
});

describe("the 20% cliff", () => {
  it("with $150,000 down the maximum stops at $750,000, where CMHC insurance would start", () => {
    const r = affordability({ ...base, down: 150000 }, H, S);
    expect(r.maxPrice).toBe(750000);
    expect(r.atMax.cmhcRate).toBe(0);
    expect(checkPrice(750001, { ...base, down: 150000 }, H, S).cmhcRate).toBeGreaterThan(0);
    expect(r.limit).toBe("gds");
  });
});

describe("comfortable price", () => {
  it("is never above the lender maximum, and housing costs at your rate stay under 30%", () => {
    const r = affordability(base, H, S);
    expect(r.comfortPrice).toBeLessThanOrEqual(r.maxPrice);
    expect(r.atComfort.housingActual).toBeLessThanOrEqual(0.3 * 140000 / 12 + 1e-6);
  });
  it("a 39% comfort line is capped by what lenders allow", () => {
    const r = affordability({ ...base, comfortPct: 0.39 }, H, S);
    expect(r.comfortPrice).toBe(r.maxPrice);
  });
});

describe("what would it take", () => {
  const target = 900000;
  const w = whatItTakes(target, base, H, S);
  const ok = (p: Partial<AffordInput>) => checkPrice(target, { ...base, ...p }, H, S).ok;
  it("the target fails today", () => expect(ok({})).toBe(false));
  it("the income it names is just enough", () => {
    expect(ok({ income: w.income! })).toBe(true);
    expect(ok({ income: w.income! - 100 })).toBe(false);
  });
  it("the down payment it names is just enough", () => {
    expect(ok({ down: w.down! })).toBe(true);
    expect(ok({ down: w.down! - 10 })).toBe(false);
  });
  it("clearing debts can't fix a GDS problem", () => expect(w.debts).toBeNull());
  it("no rate helps when the 5.25% floor already binds", () => expect(w.rate).toBeNull());
  it("a lower rate helps when it can", () => {
    const w2 = whatItTakes(640000, base, H, S);
    expect(w2.rate).not.toBeNull();
    expect(ok.call(null, {})).toBe(false);
    expect(checkPrice(640000, { ...base, rate: w2.rate! }, H, S).ok).toBe(true);
  });
  it("when only TDS fails, it names the debt level that fixes it", () => {
    const inp = { ...base, debts: 1500 };
    const r = affordability(inp, H, S);
    const t = Math.round((r.maxPrice + r.maxByGds) / 2);
    const w3 = whatItTakes(t, inp, H, S);
    expect(w3.debts).not.toBeNull();
    expect(checkPrice(t, { ...inp, debts: w3.debts! }, H, S).ok).toBe(true);
  });
});

describe("sensitivity grid", () => {
  it("more income buys more; higher rates buy less", () => {
    const g = sensitivity(base, H, S, [-20000, 0, 20000], [-0.01, 0, 0.01]);
    expect(g.price[1][1]).toBe(affordability(base, H, S).maxPrice);
    expect(g.price[2][1]).toBeGreaterThan(g.price[1][1]);
    expect(g.price[1][2]).toBeLessThan(g.price[1][1]);
    // A 1% cut from 4.12% hits the 5.25% floor at 3.12%: same qualifying rate as 3.25%.
    expect(g.price[1][0]).toBeGreaterThan(g.price[1][1]);
  });
});
