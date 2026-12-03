import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import { respProject, yearlyForMaxGrant, bandFor, type RespInput } from "../../src/lib/calc/resp";

const R = rates.resp;
const base: RespInput = { age: 0, yearly: 2500, growth: 0.05, cesg: true, income: "high" };

describe("RESP rules data — checked against ESDC (estimating-amounts page modified 2026-08-10)", () => {
  it("CESG: 20% on $2,500, $500 room a year, $1,000 a year max, $7,200 lifetime", () => {
    expect(R.cesgRate * R.cesgMatchedPerYear).toBe(500);
    expect(R.cesgRoomPerYear).toBe(500);
    expect(R.cesgMaxPerYear).toBe(1000);
    expect(R.cesgLifetime).toBe(7200);
  });
  it("Additional CESG 2026 thresholds match the federal brackets", () => {
    expect(R.additional.lowIncomeMax).toBe(rates.federal.brackets[0].upTo);
    expect(R.additional.midIncomeMax).toBe(rates.federal.brackets[1].upTo);
    expect(bandFor(58523, R)).toBe("low");
    expect(bandFor(58524, R)).toBe("mid");
    expect(bandFor(117046, R)).toBe("high");
  });
});

describe("RESP — plan v1.7 K2 vectors (recomputed)", () => {
  it("$2,500/yr from birth at 5% → about $84,700 by 18; contributions $45,000; grant $7,200 (not $9,000: lifetime cap)", () => {
    const r = respProject(base, R);
    expect(r.contributions).toBe(45000);
    expect(r.grant).toBe(7200);
    expect(r.total).toBeCloseTo(84690.63, 1);
    expect(r.total).toBeGreaterThan(84000);
    expect(r.total).toBeLessThan(86000);
  });
  it("same $2,500/yr starting at age 9 → about $33,970; grant $4,500 (9 × $500, no catch-up at $2,500)", () => {
    const r = respProject({ ...base, age: 9 }, R);
    expect(r.contributions).toBe(22500);
    expect(r.grant).toBe(4500);
    expect(r.total).toBeCloseTo(33968.92, 1);
  });
  it("the lifetime cap is never exceeded", () => {
    for (const age of [0, 3, 9, 14]) for (const yearly of [500, 2500, 5000, 20000]) for (const income of ["low", "mid", "high"] as const) {
      const r = respProject({ ...base, age, yearly, income }, R);
      expect(r.grantLifetime).toBeLessThanOrEqual(7200 + 1e-9);
      for (const y of r.years) expect(y.grant).toBeLessThanOrEqual(1000 + 100 + 1e-9);
    }
  });
});

describe("RESP identities", () => {
  it("CESG off → total = contributions + growth only", () => {
    const r = respProject({ ...base, cesg: false }, R);
    expect(r.grant).toBe(0);
    expect(r.total).toBeCloseTo(r.contributions + r.growth, 6);
  });
  it("0% growth, grant off → total equals contributions exactly", () => {
    const r = respProject({ ...base, growth: 0, cesg: false }, R);
    expect(r.total).toBeCloseTo(45000, 6);
  });
  it("0% growth, grant on → contributions + $7,200", () => {
    expect(respProject({ ...base, growth: 0 }, R).total).toBeCloseTo(52200, 6);
  });
});

describe("Carry-forward, Additional CESG, age 16 rule", () => {
  it("starting at 9 with $5,000/yr catches up at $1,000 a year until the $7,200 cap", () => {
    const r = respProject({ ...base, age: 9, yearly: 5000 }, R);
    expect(r.years.slice(0, 7).map((y) => y.grant)).toEqual([1000, 1000, 1000, 1000, 1000, 1000, 1000]);
    expect(r.years[7].grant).toBe(200);
    expect(r.grant).toBe(7200);
  });
  it("carry-forward never goes past unused room: $5,000 at birth still gets $500 in year 1", () => {
    expect(respProject({ ...base, yearly: 5000 }, R).years[0].grant).toBe(500);
  });
  it("grant already received reduces the room", () => {
    // Age 9: room 9 years × $500 + $500 = $5,000; $3,000 already received → $2,000 left, max $1,000 this year.
    const r = respProject({ ...base, age: 9, yearly: 5000, grantSoFar: 3000, balance: 15000 }, R);
    expect(r.years[0].grant).toBe(1000);
    expect(r.grantLifetime).toBe(7200);
    expect(r.grant).toBe(4200);
  });
  it("lower income adds $100 a year (20% on the first $500); middle adds $50", () => {
    expect(respProject({ ...base, income: "low" }, R).years[0].grant).toBe(600);
    expect(respProject({ ...base, income: "mid" }, R).years[0].grant).toBe(550);
    expect(respProject({ ...base, income: "low", yearly: 400 }, R).years[0].grant).toBe(160); // 80 + 80
  });
  it("starting fresh at 16 gets no grant (needs $2,000 or 4 years of $100 by end of age 15)", () => {
    const r = respProject({ ...base, age: 16 }, R);
    expect(r.grant).toBe(0);
    expect(r.lateGrantBlocked).toBe(true);
  });
  it("starting at 15 with $2,500 keeps the grant at 16 and 17", () => {
    const r = respProject({ ...base, age: 15 }, R);
    expect(r.grant).toBe(1500);
    expect(r.lateGrantBlocked).toBe(false);
  });
  it("$2,000 already in the plan at 16 keeps the grant", () => {
    expect(respProject({ ...base, age: 16, balance: 2000 }, R).grant).toBe(1000);
  });
});

describe("Smallest yearly amount for the full grant", () => {
  it("from birth: $2,000/yr collects all $7,200 (18 × $400)", () => {
    expect(yearlyForMaxGrant({ age: 0, growth: 0.05, cesg: true, income: "high" }, R)).toEqual({ yearly: 2000, grant: 7200 });
  });
  it("from age 9: $4,000/yr (9 years × $800, using carried-forward room)", () => {
    expect(yearlyForMaxGrant({ age: 9, growth: 0.05, cesg: true, income: "high" }, R)).toEqual({ yearly: 4000, grant: 7200 });
  });
  it("lifetime contribution limit $50,000 is flagged", () => {
    expect(respProject({ ...base, yearly: 3000 }, R).overLifetimeLimit).toBe(true);
    expect(respProject(base, R).overLifetimeLimit).toBe(false);
  });
});
