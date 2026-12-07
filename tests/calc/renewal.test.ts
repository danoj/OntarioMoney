import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import { mortgagePayment } from "../../src/lib/calc/rent-vs-buy";
import { renewal, balanceAfter, qualifyingRate, breakPenalty, breakVerdict, paymentGrid, type RenewalRules } from "../../src/lib/calc/renewal";

const RR = rates.housing.renewal as unknown as RenewalRules;

describe("P11 mortgage renewal — plan §11 vectors", () => {
  const pay0 = mortgagePayment(500000, 0.0189, 300);
  const bal = balanceAfter(500000, 0.0189, pay0, 60);
  const base = { balance: bal, currentRate: 0.0189, remainingYears: 20, offeredRate: 0.0434, shoppedRate: 0.0409, newAmortYears: 20, termYears: 5 };

  it("$500,000 at 1.89%, 25 years → $2,090.81 a month; balance after 5 years $417,876.19", () => {
    expect(pay0).toBeCloseTo(2090.81, 2);
    expect(bal).toBeCloseTo(417876.19, 1);
  });
  it("renew at 4.34%, 20 years left → $2,599.08; shock +$508.26 (+24.3%), from the real balance", () => {
    const x = renewal(base);
    expect(x.currentPayment).toBeCloseTo(2090.81, 1);
    expect(x.newPayment).toBeCloseTo(2599.08, 2);
    expect(x.shock).toBeCloseTo(508.26, 1);
    expect(x.shockPct * 100).toBeCloseTo(24.3, 1);
    expect(mortgagePayment(500000, 0.0434, 240)).not.toBeCloseTo(x.newPayment, 0);
  });
  it("shopped 4.09% → $2,544.50; saves $54.57 a month, $3,274.39 over 5 years (60 × monthly)", () => {
    const x = renewal(base);
    expect(x.shoppedPayment).toBeCloseTo(2544.5, 2);
    expect(x.shopSaves).toBeCloseTo(54.57, 1);
    expect(x.shopSavesTerm).toBeCloseTo(3274.39, 0);
    expect(x.shopSavesTerm).toBeCloseTo(x.shopSaves * 60, 0);
    expect(x.shopSaves).toBeGreaterThan(0);
  });
  it("straight switch: no stress test (contract rate); refinance: max(contract + 2%, 5.25%); staying: no requalifying", () => {
    expect(qualifyingRate("switch", 0.0434, RR)).toBe(0.0434);
    expect(qualifyingRate("refinance", 0.0434, RR)).toBeCloseTo(0.0634, 10);
    expect(qualifyingRate("refinance", 0.03, RR)).toBe(0.0525);
    expect(qualifyingRate("stay", 0.0434, RR)).toBeNull();
  });
  it("US-compounding guard: r/12 monthly compounding gives a different (wrong) payment", () => {
    const i = 0.0434 / 12, n = 240;
    const us = (bal * i) / (1 - Math.pow(1 + i, -n));
    expect(Math.abs(us - renewal(base).newPayment)).toBeGreaterThan(5);
  });
  it("extending to 30 years lowers the payment and costs more interest", () => {
    const x = renewal({ ...base, newAmortYears: 30 });
    expect(x.newPayment).toBeLessThan(2599.08);
    expect(x.extendCost).toBeGreaterThan(50000);
  });
  it("sensitivity grid rows follow the rate", () => {
    const g = paymentGrid(bal, [0.04, 0.0434, 0.05], [20, 25]);
    expect(g[1][0]).toBeCloseTo(2599.08, 2);
    expect(g[0][0]).toBeLessThan(g[2][0]);
    expect(g[1][1]).toBeLessThan(g[1][0]);
  });
});

describe("P11 break-early penalty and verdict", () => {
  it("variable: 3 months' interest", () => {
    const p = breakPenalty({ balance: 400000, contractRate: 0.05, fixed: false, monthsLeft: 24 }, RR);
    expect(p.high).toBe(5000);
    expect(p.method).toBe("3 months");
  });
  it("fixed: greater of 3 months' interest or IRD; the big-bank discounted method is higher", () => {
    const p = breakPenalty({ balance: 400000, contractRate: 0.05, fixed: true, monthsLeft: 36, postedAtSigning: 0.065, comparisonRate: 0.0625 }, RR);
    // published IRD: 0; discounted: 5% − (6.25% − 1.5%) = 0.25% × 3 years × $400,000 = $3,000 < 3 months ($5,000)
    expect(p.irdPublished).toBe(0);
    expect(p.irdDiscounted).toBeCloseTo(3000, 2);
    expect(p.high).toBe(5000);
    const q = breakPenalty({ balance: 400000, contractRate: 0.05, fixed: true, monthsLeft: 36, postedAtSigning: 0.0699, comparisonRate: 0.0574 }, RR);
    // 5% − (5.74% − 1.99%) = 1.25% × 3 × 400,000 = $15,000
    expect(q.irdDiscounted).toBeCloseTo(15000, 2);
    expect(q.method).toBe("IRD");
  });
  it("don't break when today's rate is higher than yours", () => {
    const v = breakVerdict(417876, 0.0189, 0.0434, 6, 1974, 20);
    expect(v.worthIt).toBe(false);
    expect(v.savedOverTerm).toBeLessThan(0);
  });
  it("breaking pays back when the new rate is far lower and the penalty small", () => {
    const v = breakVerdict(400000, 0.06, 0.04, 36, 6000, 20);
    expect(v.worthIt).toBe(true);
    expect(v.paybackMonths).toBeLessThan(12);
  });
});
