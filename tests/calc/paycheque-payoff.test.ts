import { describe, it, expect } from "vitest";
import rates from "../../data/rates-2026.json";
import { paycheque } from "../../src/lib/calc/paycheque";
import { payoff } from "../../src/lib/calc/payoff";
import type { RatesYear } from "../../src/lib/calc/salary";
const R = rates as unknown as RatesYear;

describe("Ontario minimum wage (Oct 1, 2026)", () => {
  it("student $16.90, general $17.95", () => {
    const w = (rates as any).minimumWage.ontario;
    expect(w.student).toBe(16.9); expect(w.general).toBe(17.95);
  });
});

describe("first paycheque (K6)", () => {
  const teen = paycheque({ wage: 16.9, hoursPerWeek: 12, age: 16 }, R);
  it("16-year-old, $16.90 × 12 h/wk: $10,545.60 a year, $405.60 every two weeks", () => {
    expect(teen.yearGross).toBeCloseTo(10545.6, 6);
    expect(teen.gross).toBeCloseTo(405.6, 6);
    expect(teen.hoursPerPay).toBe(24);
  });
  it("under 18: no CPP; EI 1.63% = $6.61 a pay; no income tax at this income", () => {
    expect(teen.cpp).toBe(0); expect(teen.cppApplies).toBe(false);
    expect(teen.ei).toBeCloseTo(6.61, 2);
    expect(teen.yearEi).toBeCloseTo(6.61 * 26, 2); // the year is 26 cent-rounded stubs
    expect(teen.ei).toBeCloseTo(6.61, 2);
    expect(teen.tax).toBe(0);
    expect(teen.net).toBeCloseTo(405.6 - 6.61, 2);
  });
  it("same job at 18: CPP 5.95% above the $3,500 exemption → $419.21 a year", () => {
    const a = paycheque({ wage: 16.9, hoursPerWeek: 12, age: 18 }, R);
    expect(a.cpp).toBeCloseTo(Math.round((10545.6 - 3500) * 0.0595 / 26 * 100) / 100, 2);
    expect(a.yearCpp).toBeCloseTo(a.cpp * 26, 2);
    expect(a.net).toBeLessThan(teen.net);
  });
  it("net always = gross − CPP − EI − tax", () => {
    const a = paycheque({ wage: 17.95, hoursPerWeek: 25, age: 19 }, R);
    expect(a.net).toBeCloseTo(a.gross - a.cpp - a.ei - a.tax, 9);
    expect(a.yearTax).toBeGreaterThan(0);
  });
});

describe("credit card payoff (K6)", () => {
  it("pay in full: $0 interest", () => { expect(payoff(500, 0.1999, { kind: "full" })).toMatchObject({ months: 0, interest: 0 }); });
  it("$50 a month: 12 months, $51.49 interest", () => {
    const p = payoff(500, 0.1999, { kind: "fixed", amount: 50 });
    expect(p.months).toBe(12); expect(p.interest).toBeCloseTo(51.49, 2);
    expect(p.paid).toBeCloseTo(551.49, 2);
  });
  it("minimum (3% or $10): 80 months, $365.23 interest", () => {
    const p = payoff(500, 0.1999, { kind: "minimum", pct: 0.03, floor: 10 });
    expect(p.months).toBe(80); expect(p.interest).toBeCloseTo(365.23, 2);
  });
  it("a payment smaller than the interest never pays it off", () => {
    expect(payoff(5000, 0.1999, { kind: "fixed", amount: 50 }).months).toBeNull();
  });
  it("0% → paid = principal", () => {
    const p = payoff(500, 0, { kind: "fixed", amount: 50 });
    expect(p.months).toBe(10); expect(p.interest).toBe(0);
  });
  it("under 18 with more hours: no CPP, so no CPP tax credit or deduction either", () => {
    const at = (age: number) => paycheque({ wage: 20, hoursPerWeek: 40, age }, R);
    const t16 = at(16), t18 = at(18);
    expect(t16.cpp).toBe(0);
    expect(t16.tax).toBeGreaterThan(t18.tax + 10); // about $16.60 a pay more than at 18
    expect(t16.tax).toBeCloseTo(195, -1);
  });
  it("adding up the stubs matches the year", () => {
    const p = paycheque({ wage: 16.9, hoursPerWeek: 12, age: 16 }, R);
    expect(p.yearNet).toBeCloseTo(p.net * 26, 2);
  });
});
