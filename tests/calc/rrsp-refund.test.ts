import { describe, it, expect } from "vitest";
import rates from "../../data/rates-2026.json";
import type { RatesYear } from "../../src/lib/calc/salary";
import { rrspRefundCalc, contributionForRefund, savedBy, sliceDeduction, roomCheck, carryForward } from "../../src/lib/calc/rrsp-refund";

const R = rates as unknown as RatesYear;
const calc = (salary: number, rrsp: number, extra = {}) => rrspRefundCalc({ salary, rrsp, ...extra }, R);

describe("RRSP refund, Muse test vectors", () => {
  it("$80,000 + $5,000 = $1,482.50 (29.65%)", () => { const r = calc(80000, 5000); expect(r.refund).toBe(1482.5); expect(r.refundRate).toBeCloseTo(0.2965, 4); });
  it("$70,000 + $6,000 = $1,779", () => expect(calc(70000, 6000).refund).toBe(1779));
  it("$75,000 + $8,000 = $2,522", () => expect(calc(75000, 8000).refund).toBe(2522));
});

describe("slices", () => {
  it("add up to the refund exactly and cover the contribution", () => {
    for (const [s, c] of [[75000, 8000], [58000, 10000], [100000, 30000], [250000, 33810], [45000, 5000]]) {
      const sl = sliceDeduction({ salary: s, rrsp: c }, R, c);
      const total = Math.round(sl.reduce((a, x) => a + x.saved, 0) * 100) / 100;
      expect(total).toBeCloseTo(savedBy({ salary: s, rrsp: c }, R, c), 2);
      expect(sl[0].from).toBe(0); expect(sl[sl.length - 1].to).toBe(c);
      for (let k = 1; k < sl.length; k++) expect(sl[k].from).toBe(sl[k - 1].to);
    }
  });
  it("crossing a bracket: first slice at the top rate, later slice lower, blended below the top", () => {
    const sl = sliceDeduction({ salary: 58000, rrsp: 10000 }, R, 10000);
    expect(sl.length).toBeGreaterThan(1);
    expect(sl[0].rate).toBeGreaterThan(sl[sl.length - 1].rate);
    const blended = sl.reduce((a, x) => a + x.saved, 0) / 10000;
    expect(blended).toBeLessThan(sl[0].rate);
  });
});

describe("reverse mode", () => {
  it("round trip: contribution gives at least the target, one dollar less does not", () => {
    for (const [s, t] of [[80000, 1500], [75000, 2522], [120000, 5000], [50000, 900]]) {
      const c = contributionForRefund({ salary: s, rrsp: 0 }, R, t)!;
      expect(savedBy({ salary: s, rrsp: 0 }, R, c)).toBeGreaterThanOrEqual(t);
      expect(savedBy({ salary: s, rrsp: 0 }, R, c - 1)).toBeLessThan(t);
    }
  });
  it("returns null when the refund can't be reached", () => expect(contributionForRefund({ salary: 40000, rrsp: 0 }, R, 50000)).toBeNull());
});

describe("extras", () => {
  it("FHSA deduction adds to the refund and RRSP is taken first", () => {
    const a = calc(80000, 5000), b = calc(80000, 5000, { fhsa: 8000 });
    expect(b.refund).toBeGreaterThan(a.refund);
    expect(b.rrspRefund + b.fhsaRefund).toBeCloseTo(b.refund, 2);
    expect(b.rrspRefund).toBeGreaterThanOrEqual(a.rrspRefund - 0.01);
  });
  it("withheld defaults to tax with no deduction; total refund = withheld − tax after", () => {
    const r = calc(80000, 5000); expect(r.totalRefund).toBeCloseTo(r.refund, 2);
    expect(calc(80000, 5000, { withheld: 20000 }).totalRefund).toBeCloseTo(20000 - r.taxAfter, 2);
  });
  it("other income raises the refund when it pushes into a higher bracket", () => {
    expect(calc(50000, 8000, { otherIncome: 40000 }).refund).toBeGreaterThan(calc(50000, 8000).refund);
  });
  it("carry-forward: next bracket up saves more per dollar", () => { const c = carryForward({ salary: 70000, rrsp: 0 }, R, 5000)!; expect(c.saved).toBeGreaterThan(c.now); });
  it("room warning triggers only above room + $2,000", () => {
    expect(roomCheck(10000, 12000)!.level).toBe("ok");
    expect(roomCheck(13500, 12000)!.level).toBe("buffer");
    expect(roomCheck(14001, 12000)!.level).toBe("over");
    expect(roomCheck(5000, null)).toBeNull();
  });
  it("salary engine unchanged when the new fields are absent", () => { expect(calc(75000, 0).refund).toBe(0); });
});
