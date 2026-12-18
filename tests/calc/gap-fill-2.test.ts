import { describe, it, expect } from "vitest";
import rates from "../../data/rates-2026.json";
import type { RenewalRules } from "../../src/lib/calc/renewal";
import { carLoan, loanPayment } from "../../src/lib/calc/car";
import { penalty, lumpSaving, breakEven, interestActApplies } from "../../src/lib/calc/penalty";

const RR = rates.housing.renewal as unknown as RenewalRules;

describe("car loan (Muse vector)", () => {
  it("$35,000, $5,000 down, 6.99%, 60 months: financed $34,550, $683.97 a month", () => {
    const r = carLoan({ price: 35000, down: 5000, tradeIn: 0, fees: 0, rate: 0.0699, months: 60, sale: "dealer" });
    expect(r.tax).toBe(4550); expect(r.financed).toBe(34550); expect(r.payment).toBe(683.97);
  });
  it("trade-in: HST only on (price - trade-in)", () => {
    const r = carLoan({ price: 35000, down: 0, tradeIn: 8000, fees: 0, rate: 0.0699, months: 60, sale: "dealer" });
    expect(r.taxableAmount).toBe(27000); expect(r.tax).toBe(3510); expect(r.financed).toBe(30510);
  });
  it("private sale: RST on the greater of price and wholesale, trade-in ignored", () => {
    const a = carLoan({ price: 20000, down: 0, tradeIn: 5000, fees: 0, rate: 0.07, months: 48, sale: "private", wholesale: 24000 });
    expect(a.tax).toBe(3120); expect(a.tradeInUsed).toBe(0); expect(a.financed).toBe(23120);
    const b = carLoan({ price: 20000, down: 0, tradeIn: 0, fees: 0, rate: 0.07, months: 48, sale: "private", wholesale: 15000 });
    expect(b.tax).toBe(2600);
  });
  it("0% rate: payment is balance / months; interest 0", () => { const r = carLoan({ price: 30000, down: 0, tradeIn: 0, fees: 0, rate: 0, months: 60, sale: "dealer" }); expect(r.interest).toBe(0); expect(r.payment).toBeCloseTo(33900 / 60, 2); });
  it("longer term = lower payment, more interest", () => { const f = (m: number) => carLoan({ price: 35000, down: 5000, tradeIn: 0, fees: 0, rate: 0.0699, months: m, sale: "dealer" }); expect(f(84).payment).toBeLessThan(f(60).payment); expect(f(84).interest).toBeGreaterThan(f(60).interest); });
  it("loanPayment spot check", () => expect(loanPayment(10000, 0.06, 12)).toBeCloseTo(860.66, 2));
});

describe("mortgage penalty (test cases for Muse)", () => {
  const base = { balance: 400000, rate: 0.0519, fixed: true, monthsLeft: 36, postedAtSigning: 0.0669, postedToday: 0.0625, offeredToday: 0.0439 };
  it("3 months' interest = $5,190.00", () => expect(penalty(base, RR, 0.0439).threeMonths).toBe(5190));
  it("posted-rate IRD: 5.19% - (6.25% - 1.50%) = 0.44% x $400,000 x 3 = $5,280", () => { const p = penalty(base, RR, 0.0439); expect(p.discount).toBeCloseTo(0.015, 6); expect(p.irdPosted).toBe(5280); expect(p.postedPenalty).toBe(5280); });
  it("offered-rate IRD: (5.19% - 4.39%) x $400,000 x 3 = $9,600", () => { const p = penalty(base, RR, 0.0439); expect(p.irdOffered).toBe(9600); expect(p.offeredPenalty).toBe(9600); });
  it("variable rate is 3 months only", () => { const p = penalty({ ...base, fixed: false }, RR, 0.0439); expect(p.postedPenalty).toBe(5190); expect(p.offeredPenalty).toBe(5190); });
  it("when today's rates are higher than yours the IRD is zero and 3 months applies", () => { const p = penalty({ ...base, offeredToday: 0.06, postedToday: 0.075 }, RR, 0.06); expect(p.irdOffered).toBe(0); expect(p.offeredPenalty).toBe(5190); });
  it("prepaying a $60,000 lump sum first cuts the penalty 15%", () => { const full = penalty(base, RR, 0.0439).offeredPenalty; const cut = penalty({ ...base, lump: 60000 }, RR, 0.0439).offeredPenalty; expect(cut).toBeCloseTo(full * 0.85, 1); expect(lumpSaving(full, 400000, 60000)).toBeCloseTo(full * 0.15, 2); });
  it("break-even: bigger rate drop beats a small penalty, small drop doesn't", () => {
    const big = breakEven({ balance: 400000, rate: 0.065, newRate: 0.0439, monthsLeft: 36, amortYearsLeft: 25, penalty: 5190, fees: 1000 });
    const small = breakEven({ balance: 400000, rate: 0.0519, newRate: 0.0499, monthsLeft: 36, amortYearsLeft: 25, penalty: 5190, fees: 1000 });
    expect(big.worthIt).toBe(true); expect(big.net).toBeGreaterThan(0); expect(small.worthIt).toBe(false); expect(small.net).toBeLessThan(0);
  });
  it("Interest Act s.10 only for terms over 5 years, after year 5", () => { expect(interestActApplies(7, 5)).toBe(true); expect(interestActApplies(5, 5)).toBe(false); expect(interestActApplies(10, 3)).toBe(false); });
});
