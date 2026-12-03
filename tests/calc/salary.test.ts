import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import { salaryAfterTax, marginalTaxRate, nextBracket, payrollDeductions, healthPremium, type RatesYear } from "../../src/lib/calc/salary";

const R = rates as RatesYear;
const on = (salary: number, extra = {}) => salaryAfterTax({ salary, ...extra }, R);

// Build plan §11, P1 vectors — Ontario 2026, single, under 65, no RRSP, no bonus.
// Rates re-checked 2026-12-03 against CRA T4032-ON (Jan 1, 2026). Dollar figures are rounded to the dollar in the plan.
describe("salary after tax — plan §11 vectors (Ontario 2026)", () => {
  it("$60,000", () => {
    const r = on(60000);
    expect(Math.round(r.takeHome)).toBe(47340);
    expect(Math.round(r.incomeTax)).toBe(8321); // plan says $8,320; exact is $8,320.50, which rounds to $8,321
    expect(r.cpp + r.cpp2).toBeCloseTo(3361.75, 2);
    expect(r.ei).toBeCloseTo(978.0, 2);
  });

  it("$75,000 (CPP corrected for the YMPE cap)", () => {
    const r = on(75000);
    expect(Math.round(r.takeHome)).toBe(56926);
    expect(Math.round(r.incomeTax)).toBe(12705);
    expect(r.cpp).toBeCloseTo(4230.45, 2);
    expect(r.cpp2).toBeCloseTo(16.0, 2);
    expect(r.cpp + r.cpp2).toBeCloseTo(4246.45, 2);
    expect(r.ei).toBeCloseTo(1123.07, 2);
    expect(Math.round(r.takeHome / 12)).toBe(4744);
  });

  it("$100,000", () => {
    const r = on(100000);
    expect(Math.round(r.takeHome)).toBe(74206);
    expect(Math.round(r.incomeTax)).toBe(20024);
    expect(r.cpp + r.cpp2).toBeCloseTo(4646.45, 2);
    expect(Math.round(r.cpp + r.cpp2 + r.ei)).toBe(5770);
  });

  it("$200,000 — Ontario surtax and Health Premium apply", () => {
    const r = on(200000);
    expect(r.provincial.surtax).toBeGreaterThan(0);
    expect(r.provincial.healthPremium).toBeGreaterThan(0);
    // Surtax is a share of basic Ontario TAX, not of income
    const b = r.provincial.basic;
    expect(r.provincial.surtax).toBeCloseTo(0.2 * (b - 5818) + 0.36 * (b - 7446), 1);
  });

  it("top combined marginal rate is about 53.53%", () => {
    expect(marginalTaxRate({ salary: 400000 }, R)).toBeCloseTo(0.5353, 4);
  });
});

describe("payroll deductions (CRA T4032-ON 2026 maximums)", () => {
  it("caps CPP, CPP2 and EI at the yearly maximums", () => {
    const p = payrollDeductions(500000, R);
    expect(p.cpp).toBeCloseTo(4230.45, 2);
    expect(p.cppBase).toBeCloseTo(3519.45, 2);
    expect(p.cppFirstAdditional).toBeCloseTo(711.0, 2);
    expect(p.cpp2).toBeCloseTo(416.0, 2);
    expect(p.ei).toBeCloseTo(1123.07, 2);
  });
  it("charges nothing below the CPP basic exemption", () => {
    expect(payrollDeductions(3000, R).cpp).toBe(0);
  });
});

describe("Ontario Health Premium bands", () => {
  const hp = (x: number) => healthPremium(x, R.provinces.ontario.healthPremium);
  it.each([[20000, 0], [25000, 300], [40000, 450], [50000, 600], [73000, 750], [210000, 900]])("taxable %i → $%i", (x, want) => {
    expect(hp(x)).toBeCloseTo(want, 2);
  });
});

describe("RRSP and behaviour", () => {
  it("an RRSP contribution lowers tax by about the marginal rate", () => {
    const a = on(75000), b = on(75000, { rrsp: 5000 });
    const saved = a.incomeTax - b.incomeTax;
    // 29.65% bracket rate on $5,000, plus $150 less Health Premium (taxable income drops below $72,000)
    expect(saved).toBeCloseTo(5000 * (0.205 + 0.0915) + 150, 0);
  });
  it("a raise never lowers take-home pay", () => {
    let prev = -Infinity;
    for (let s = 0; s <= 300000; s += 500) { const t = on(s).takeHome; expect(t).toBeGreaterThanOrEqual(prev); prev = t; }
  });
  it("finds the next bracket", () => {
    expect(nextBracket(74273, R)).toBe(107785);
    expect(nextBracket(300000, R)).toBeNull();
  });
  it("rejects an unknown province instead of guessing", () => {
    expect(() => salaryAfterTax({ salary: 50000, province: "quebec" }, R)).toThrow();
  });
});
