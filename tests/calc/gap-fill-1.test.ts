import { describe, it, expect } from "vitest";
import rates from "../../data/rates-2026.json";
import { compound } from "../../src/lib/calc/compound";
import { cardFixed, cardMinimum, multiPayoff, paymentFor } from "../../src/lib/calc/debt";
import { fromHourly, fromAnnual } from "../../src/lib/calc/hourly";

describe("compound interest (Muse vector)", () => {
  it("$10,000 + $500/mo, 6%, 20 yrs, monthly = $264,122.49", () => {
    const r = compound({ principal: 10000, monthly: 500, rate: 0.06, years: 20, perYear: 12 });
    expect(r.balance).toBe(264122.49);
    expect(r.contributed).toBe(130000);
    expect(r.interest).toBeCloseTo(134122.49, 2);
  });
  it("more frequent compounding never lowers the result", () => {
    const f = (k: number) => compound({ principal: 5000, monthly: 100, rate: 0.05, years: 10, perYear: k }).balance;
    expect(f(1)).toBeLessThan(f(12)); expect(f(12)).toBeLessThanOrEqual(f(365));
  });
  it("no contributions, annual: P(1+r)^n", () => expect(compound({ principal: 1000, monthly: 0, rate: 0.1, years: 2, perYear: 1 }).balance).toBe(1210));
  it("zero rate just adds up", () => expect(compound({ principal: 1000, monthly: 100, rate: 0, years: 1, perYear: 12 }).balance).toBe(2200));
  it("today's-dollars value is smaller", () => { const r = compound({ principal: 1000, monthly: 0, rate: 0.05, years: 10, perYear: 12, inflation: 0.02 }); expect(r.real).toBeLessThan(r.balance); });
});

describe("single card (Muse vectors)", () => {
  it("$5,000 at 19.99%, $150/mo = 50 months, $2,357.06 interest", () => { const r = cardFixed(5000, 0.1999, 150); expect(r.months).toBe(50); expect(r.interest).toBe(2357.06); });
  it("minimum only (greater of $10 or 3%) = 244 months, $5,773.30", () => { const r = cardMinimum(5000, 0.1999); expect(r.months).toBe(244); expect(r.interest).toBe(5773.3); });
  it("a payment that doesn't beat the interest never pays off", () => expect(cardFixed(5000, 0.2, 50).months).toBeNull());
  it("paymentFor then cardFixed lands on the month", () => { const p = paymentFor(5000, 0.1999, 24); expect(cardFixed(5000, 0.1999, p).months).toBeLessThanOrEqual(25); expect(cardFixed(5000, 0.1999, p).months).toBeGreaterThanOrEqual(24); });
});

describe("multi-debt", () => {
  const debts = [
    { name: "Visa", balance: 6000, apr: 0.2199, min: 180 },
    { name: "Store card", balance: 1200, apr: 0.2899, min: 36 },
    { name: "Line of credit", balance: 9000, apr: 0.0899, min: 150 },
  ];
  it("avalanche pays no more interest than snowball; both clear every debt", () => {
    const s = multiPayoff(debts, 200, "snowball"), a = multiPayoff(debts, 200, "avalanche");
    expect(s.months).not.toBeNull(); expect(a.months).not.toBeNull();
    expect(a.interest).toBeLessThanOrEqual(s.interest + 0.01);
    expect(s.order).toHaveLength(3); expect(a.order).toHaveLength(3);
  });
  it("snowball clears the smallest balance first", () => expect(multiPayoff(debts, 200, "snowball").order[0].name).toBe("Store card"));
  it("total paid = balances + interest", () => { const r = multiPayoff(debts, 200, "avalanche"); expect(r.paid).toBeCloseTo(16200 + r.interest, 1); });
  it("one debt matches the single-card engine", () => { const one = multiPayoff([{ name: "x", balance: 5000, apr: 0.1999, min: 100 }], 50, "avalanche"); const c = cardFixed(5000, 0.1999, 150); expect(one.months).toBe(c.months); expect(one.interest).toBeCloseTo(c.interest, 1); });
  it("budget below the interest is flagged as never paid off", () => expect(multiPayoff([{ name: "x", balance: 10000, apr: 0.24, min: 50 }], 0, "snowball").months).toBeNull());
});

describe("hourly <-> salary (Muse vector)", () => {
  it("$25 × 37.5 × 52 = $48,750", () => { const p = fromHourly({ hourly: 25, hours: 37.5, weeks: 52 }); expect(p.annual).toBe(48750); expect(p.monthly).toBe(4062.5); expect(p.biWeekly).toBe(1875); expect(p.weekly).toBe(937.5); expect(p.daily).toBe(187.5); });
  it("reverse: $48,750 at 37.5 h = $25/h", () => expect(fromAnnual(48750, 37.5, 52).hourly).toBe(25));
  it("Ontario minimum wage on file is $17.95 (Oct 1 2026)", () => { expect(rates.minimumWage.ontario.general).toBe(17.95); expect(rates.minimumWage.ontario.effective).toBe("2026-10-01"); });
});
