import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2027.json";
import { salaryAfterTax, payrollDeductions, type RatesYear } from "../../src/lib/calc/salary";

const R = rates as RatesYear;
const on = (salary: number) => salaryAfterTax({ salary }, R);

// Ontario 2027, single, under 65. Expected numbers worked out by hand from CRA T4127 124th edition
// (effective Jan 1, 2027): federal thresholds 60,044 / 120,088 / 186,157 / 265,203, BPA 16,879 (min 15,214),
// CEA 1,540; Ontario 55,023 / 110,049 / 150,000 / 220,000, BPA 13,261, surtax 5,940 / 7,603, reduction 306;
// CPP YMPE 76,700, base 4.75% + first additional 1%, YAMPE 87,400 at 4%; EI 1.64% to 70,800.
describe("salary after tax — Ontario 2027", () => {
  it("$60,000", () => {
    const r = on(60000);
    expect(r.cpp + r.cpp2).toBeCloseTo(3248.75, 2);
    expect(r.ei).toBeCloseTo(984.0, 2);
    expect(Math.round(r.incomeTax)).toBe(8156);
    expect(Math.round(r.takeHome)).toBe(47611);
  });

  it("$75,000", () => {
    const r = on(75000);
    expect(r.cpp).toBeCloseTo(4111.25, 2);
    expect(r.cpp2).toBeCloseTo(0, 2);
    expect(r.ei).toBeCloseTo(1161.12, 2);
    expect(Math.round(r.incomeTax)).toBe(12500);
    expect(Math.round(r.takeHome)).toBe(57227);
  });

  it("$100,000", () => {
    const r = on(100000);
    expect(r.cpp + r.cpp2).toBeCloseTo(4637.0, 2);
    expect(Math.round(r.incomeTax)).toBe(19765);
    expect(Math.round(r.takeHome)).toBe(74437);
  });

  it("$200,000 — surtax applies", () => {
    const r = on(200000);
    const b = r.provincial.basic;
    expect(r.provincial.surtax).toBeCloseTo(0.2 * (b - 5940) + 0.36 * (b - 7603), 1);
    expect(Math.round(r.incomeTax)).toBe(62205);
    expect(Math.round(r.takeHome)).toBe(131997);
  });

  it("caps CPP, CPP2 and EI at the 2027 maximums", () => {
    const p = payrollDeductions(500000, R);
    expect(p.cpp).toBeCloseTo(4209.0, 2);
    expect(p.cppBase).toBeCloseTo(3477.0, 2);
    expect(p.cppFirstAdditional).toBeCloseTo(732.0, 2);
    expect(p.cpp2).toBeCloseTo(428.0, 2);
    expect(p.ei).toBeCloseTo(1161.12, 2);
  });
});
