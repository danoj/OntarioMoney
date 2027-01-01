import { describe, it, expect } from "vitest";
import rates from "../../data/rates-2026.json";
import type { RatesYear } from "../../src/lib/calc/salary";
import { rrspRefundCalc, contributionForRefund, savedBy, sliceDeduction, roomCheck } from "../../src/lib/calc/rrsp-refund";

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
  it("room warning triggers only above room + $2,000", () => {
    expect(roomCheck(10000, 12000)!.level).toBe("ok");
    expect(roomCheck(13500, 12000)!.level).toBe("buffer");
    expect(roomCheck(14001, 12000)!.level).toBe("over");
    expect(roomCheck(5000, null)).toBeNull();
  });
  it("salary engine unchanged when the new fields are absent", () => { expect(calc(75000, 0).refund).toBe(0); });
});

import { coverContribution, reinvestOnce, carryOptions } from "../../src/lib/calc/rrsp-refund";
describe("reinvest and borrow", () => {
  it("reinvesting once adds the refund to the contribution", () => {
    const x = reinvestOnce({ salary: 75000, rrsp: 0 }, R, 8000);
    expect(x.firstRefund).toBe(2522); expect(x.contribution).toBe(10522); expect(x.extraRefund).toBeGreaterThan(0);
  });
  it("covered contribution: refund pays off the loan, and one more dollar would not", () => {
    for (const [s, cash] of [[75000, 8000], [58000, 5000], [200000, 20000]]) {
      const c = coverContribution({ salary: s, rrsp: 0 }, R, cash);
      expect(c.refund).toBeGreaterThanOrEqual(c.loan);
      expect(savedBy({ salary: s, rrsp: 0 }, R, c.contribution + 1) < c.contribution + 1 - cash).toBe(true);
      expect(c.contribution).toBeGreaterThan(cash);
    }
  });
});
describe("carry-forward options", () => {
  it("every option is a higher rate than now, and saves more", () => {
    const c = carryOptions({ salary: 75000, rrsp: 0 }, R, 8000);
    expect(c.options.length).toBeGreaterThan(0);
    let last = c.nowRate;
    for (const o of c.options) { expect(o.salary).toBeGreaterThan(75000); expect(o.saved).toBeGreaterThan(c.now); expect(o.extra).toBeGreaterThan(0); expect(o.rate).toBeGreaterThan(last); last = o.rate; }
    void last;
  });
  it("top bracket has none", () => expect(carryOptions({ salary: 400000, rrsp: 0 }, R, 8000).options).toHaveLength(0));
});

import { timeLeft } from "../../src/scripts/refund-page";
describe("countdown wording", () => {
  const d = (s: string) => new Date(s + "T00:00:00Z");
  it("never overstates", () => {
    expect(timeLeft(d("2026-12-18"), d("2027-03-01"))).toBe("2 months and 1 week");
    expect(timeLeft(d("2027-02-10"), d("2027-03-01"))).toBe("2 weeks and 5 days");
    expect(timeLeft(d("2027-02-26"), d("2027-03-01"))).toBe("3 days");
    expect(timeLeft(d("2027-02-28"), d("2027-03-01"))).toBe("1 day");
    expect(timeLeft(d("2026-01-15"), d("2027-03-01"))).toBe("1 year and 1 month");
  });
});

import r27 from "../../data/rates-2027.json";
import { REFUND_YEARS, defaultRefundYear } from "../../src/lib/refund-years";
describe("tax years", () => {
  it("each year's deadline is the 60th day of the following year", () => {
    for (const y of [2026, 2027] as const) {
      const d = new Date(Date.UTC(y + 1, 0, 1 + 59)).toISOString().slice(0, 10);
      expect(REFUND_YEARS[y].reg.rrspDeadline).toBe(d);
    }
  });
  it("2026 stays the default through the deadline, 2027 after", () => {
    expect(defaultRefundYear(new Date(2026, 11, 18))).toBe(2026);
    expect(defaultRefundYear(new Date(2027, 0, 15))).toBe(2026);
    expect(defaultRefundYear(new Date(2027, 2, 1))).toBe(2026);
    expect(defaultRefundYear(new Date(2027, 2, 2))).toBe(2027);
  });
  it("the same contribution works out on the 2027 rates, slices add up", () => {
    const R27 = r27 as unknown as RatesYear;
    const a = rrspRefundCalc({ salary: 80000, rrsp: 5000 }, R27);
    expect(a.refund).toBeGreaterThan(1300); expect(a.refund).toBeLessThan(1700);
    expect(Math.round(a.slices.reduce((s, x) => s + x.saved, 0) * 100) / 100).toBeCloseTo(a.rrspRefund, 2);
  });
});

describe("2026 vs 2027 rates", () => {
  it("give different refunds where brackets moved", () => {
    const a = rrspRefundCalc({ salary: 120000, rrsp: 10000 }, R), b = rrspRefundCalc({ salary: 120000, rrsp: 10000 }, r27 as unknown as RatesYear);
    expect(a.refund).not.toBe(b.refund);
  });
});
