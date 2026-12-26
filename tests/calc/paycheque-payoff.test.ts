import { describe, it, expect } from "vitest";
import rates from "../../data/rates-2026.json";
import { payoff } from "../../src/lib/calc/payoff";
import type { RatesYear } from "../../src/lib/calc/salary";
const R = rates as unknown as RatesYear;

describe("Ontario minimum wage (Oct 1, 2026)", () => {
  it("student $16.90, general $17.95", () => {
    const w = (rates as any).minimumWage.ontario;
    expect(w.student).toBe(16.9); expect(w.general).toBe(17.95);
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
});
