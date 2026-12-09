import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import { readvanceRoom, standaloneRoom, interestOnly, interestOnlyCost, payoffIn, payoffWith, primeStress, qualifying, refinance, type HelocRules } from "../../src/lib/calc/heloc";
import { mortgagePayment } from "../../src/lib/calc/rent-vs-buy";

const HR = rates.housing.heloc as unknown as HelocRules;
const rate = HR.prime + HR.defaultMargin; // 5.45%
const home = { value: 800000, mortgage: 400000 };

describe("P12 HELOC — plan §11 vectors (prime 4.95% + 0.50%)", () => {
  it("data: prime 4.95% (Dec 9, 2026) + 0.50% = 5.45%", () => {
    expect(rate).toBeCloseTo(0.0545, 6);
    expect(rates.housing.heloc.primeAsOf).toBe("2026-12-09");
  });

  it("readvanceable room is the lower of the two caps: min($520,000, $240,000) = $240,000; total secured 80%", () => {
    const r = readvanceRoom(home, HR);
    expect(r.limit).toBe(240000);
    expect(r.cap).toBe("80%");
    expect(r.limit).toBeLessThan(0.65 * 800000);
    expect((r.limit + 400000) / 800000).toBeCloseTo(0.8, 6);
  });
  it("standalone behind the same mortgage: 65% × $800,000 − $400,000 = $120,000", () => {
    expect(standaloneRoom(home, HR).limit).toBe(120000);
  });
  it("mortgage-free: both types cap at 65% of value", () => {
    expect(readvanceRoom({ value: 800000, mortgage: 0 }, HR).limit).toBe(520000);
    expect(readvanceRoom({ value: 800000, mortgage: 0 }, HR).cap).toBe("65%");
    expect(standaloneRoom({ value: 800000, mortgage: 0 }, HR).limit).toBe(520000);
  });
  it("equity rules: standalone needs more than 35%, readvanceable at least 20%", () => {
    expect(standaloneRoom({ value: 800000, mortgage: 520000 }, HR).eligible).toBe(false); // exactly 35%
    expect(standaloneRoom({ value: 800000, mortgage: 500000 }, HR).eligible).toBe(true);
    expect(readvanceRoom({ value: 800000, mortgage: 640000 }, HR).eligible).toBe(false); // 20%, no room
    expect(readvanceRoom({ value: 800000, mortgage: 660000 }, HR).limit).toBe(0);
  });
  it("an existing HELOC balance comes off the room", () => {
    expect(readvanceRoom({ ...home, existing: 40000 }, HR).available).toBe(200000);
  });

  it("interest-only on $100,000: $454.17 average, $447.95 (30 days), $462.88 (31 days), $14.93 a day", () => {
    const x = interestOnly(100000, rate);
    expect(x.avg).toBeCloseTo(454.17, 2);
    expect(x.d30).toBeCloseTo(447.95, 2);
    expect(x.d31).toBeCloseTo(462.88, 2);
    expect(x.daily).toBeCloseTo(14.93, 2);
  });
  it("interest-only trap: 60 months costs $27,250.00 and you still owe $100,000", () => {
    const t = interestOnlyCost(100000, rate, 60);
    expect(t.paid).toBeCloseTo(27250, 0);
    expect(t.stillOwe).toBe(100000);
  });
  it("10-year payoff: $1,082.79/mo, total $129,934.43, interest $29,934.43, zero in 120 months", () => {
    const p = payoffIn(100000, rate, 120);
    expect(p.payment).toBeCloseTo(1082.79, 2);
    expect(p.totalPaid).toBeCloseTo(129934.43, 0);
    expect(p.totalInterest).toBeCloseTo(29934.43, 0);
    expect(payoffWith(100000, rate, 1082.79).months).toBe(120);
    expect(p.path[p.path.length - 1]).toBe(0);
  });
  it("5-year payoff: $1,907.81/mo, interest $14,468.55 (less than the 10-year)", () => {
    const p = payoffIn(100000, rate, 60);
    expect(p.payment).toBeCloseTo(1907.81, 2);
    expect(p.totalInterest).toBeCloseTo(14468.55, 0);
    expect(p.totalInterest).toBeGreaterThan(0);
    expect(p.totalInterest).toBeLessThan(payoffIn(100000, rate, 120).totalInterest);
  });
  it("a payment at or below the interest never pays it off", () => {
    expect(payoffWith(100000, rate, 454.17).months).toBeNull();
  });

  it("prime stress: +1% → $537.50 (+$83.33), +2% → $620.83 (+$166.67); 10-yr payoff at 6.45% $1,132.94, interest $35,952.49", () => {
    const [b, p1, p2] = primeStress(100000, rate, 120);
    expect(b.interestOnly).toBeCloseTo(454.17, 2);
    expect(p1.interestOnly).toBeCloseTo(537.5, 2);
    expect(p2.interestOnly).toBeCloseTo(620.83, 2);
    expect(p1.interestOnly - b.interestOnly).toBeCloseTo(83.33, 1);
    expect(p2.interestOnly).toBeGreaterThan(p1.interestOnly);
    expect(p1.payoff).toBeCloseTo(1132.94, 2);
    expect(p1.payoffInterest).toBeCloseTo(35952.49, 0);
  });

  it("qualifying: 7.45% on the full $240,000 limit over 25 years = $1,765.78 (contract 5.45%: $1,466.65)", () => {
    const q = qualifying(240000, rate, HR);
    expect(q.rate).toBeCloseTo(0.0745, 6);
    expect(q.payment).toBeCloseTo(1765.78, 2);
    expect(q.atContract).toBeCloseTo(1466.65, 2);
    // qualifies the limit, not the drawn $100,000, and not the interest-only minimum
    expect(q.payment).toBeGreaterThan(qualifying(100000, rate, HR).payment);
    expect(q.payment).toBeGreaterThan(interestOnly(240000, 0.0745).avg);
  });
  it("qualifying floor: a low contract rate still qualifies at 5.25%", () => {
    expect(qualifying(100000, 0.03, HR).rate).toBe(0.0525);
  });

  it("refinance comparison uses today's P11 rate (4.39%): $547.37/mo, $64,212.27 interest over 25 years", () => {
    expect(rates.housing.mortgageRate.rate).toBe(0.0439);
    const r = refinance(100000, rates.housing.mortgageRate.rate);
    expect(r.payment).toBeCloseTo(547.37, 2);
    expect(r.totalInterest).toBeCloseTo(64212.27, 0);
  });
  it("US-compounding guard: the refinance uses semi-annual compounding, not r/12", () => {
    const monthly = (100000 * (0.0439 / 12)) / (1 - Math.pow(1 + 0.0439 / 12, -300));
    expect(Math.abs(refinance(100000, 0.0439).payment - monthly)).toBeGreaterThan(1);
    expect(refinance(100000, 0.0439).payment).toBeCloseTo(mortgagePayment(100000, 0.0439, 300), 2);
  });

  it("linearity: $50,000 drawn → $227.08, half the $100,000 minimum", () => {
    expect(interestOnly(50000, rate).avg).toBeCloseTo(227.08, 2);
    expect(interestOnly(200000, rate).avg).toBeCloseTo(2 * interestOnly(100000, rate).avg, 1);
  });
});
