import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import type { HousingRates } from "../../src/lib/calc/rent-vs-buy";
import { mortgageCalc, landTransfer, paymentFor, periodRate, bracketRows, type MortgageInput } from "../../src/lib/calc/mortgage";

const H = rates.housing as unknown as HousingRates;

const base: MortgageInput = {
  price: 650000, down: 65000, rate: 0.0404, amortYears: 25, termYears: 5, frequency: "monthly",
  firstTimeBuyer: false, toronto: false, propertyTaxRate: 0.01, legal: 1800, inspection: 500, other: 200,
};

describe("plan §11 P6: payment with CMHC, semi-annual compounding", () => {
  const r = mortgageCalc(base, H);
  it("$650k, 10% down: CMHC 3.10% = $18,135, mortgage $603,135", () => {
    expect(r.loan).toBe(585000);
    expect(r.cmhcRate).toBeCloseTo(0.031, 6);
    expect(r.cmhcPremium).toBeCloseTo(18135, 2);
    expect(r.mortgage).toBeCloseTo(603135, 2);
  });
  it("monthly payment $3,185.70 at 4.04%, 25 years", () => {
    expect(r.payment).toBeCloseTo(3185.70, 1);
  });
  it("fails if the formula used US monthly compounding (r/12)", () => {
    const i = 0.0404 / 12, n = 300;
    const us = (603135 * i) / (1 - Math.pow(1 + i, -n));
    expect(Math.abs(us - r.payment)).toBeGreaterThan(5);
    expect(periodRate(0.0404, 12)).toBeCloseTo(Math.pow(1.0202, 1 / 6) - 1, 12);
  });
  it("$500k, 5% down: premium $19,000 (4.00%), mortgage $494,000, PST $1,520 in cash", () => {
    const s = mortgageCalc({ ...base, price: 500000, down: 25000 }, H);
    expect(s.cmhcPremium).toBeCloseTo(19000, 2);
    expect(s.mortgage).toBeCloseTo(494000, 2);
    expect(s.cmhcPst).toBeCloseTo(1520, 2);
    expect(s.receipt.find((l) => l.key === "pst")!.amount).toBeCloseTo(1520, 2);
  });
  it("20% down: no CMHC, no PST", () => {
    const s = mortgageCalc({ ...base, down: 130000 }, H);
    expect(s.cmhcPremium).toBe(0);
    expect(s.receipt.find((l) => l.key === "pst")).toBeUndefined();
  });
  it("30-year amortization with under 20% down adds 0.20% to the premium", () => {
    const s = mortgageCalc({ ...base, amortYears: 30 }, H);
    expect(s.cmhcRate).toBeCloseTo(0.033, 6);
    expect(s.long30NeedsFirstTime).toBe(true);
  });
});

describe("plan §11 P6: CMHC tier cliff", () => {
  it("$600k: 9% down → 4.00%, 10% down → 3.10%, and the slider shows the saving", () => {
    const a = mortgageCalc({ ...base, price: 600000, down: 54000 }, H);
    const b = mortgageCalc({ ...base, price: 600000, down: 60000 }, H);
    expect(a.cmhcRate).toBeCloseTo(0.04, 6);
    expect(b.cmhcRate).toBeCloseTo(0.031, 6);
    expect(a.nextTier).not.toBeNull();
    expect(a.nextTier!.down).toBeCloseTo(60000, 2);
    expect(a.nextTier!.extra).toBeCloseTo(6000, 2);
    // premium + PST at 9%: 546,000 × 4% × 1.08 = 23,587.20; at 10%: 540,000 × 3.1% × 1.08 = 18,079.20
    expect(a.nextTier!.saving).toBeCloseTo(23587.2 - 18079.2, 1);
  });
  it("minimum down: $600k needs $35,000; homes at $1.5M+ need 20%", () => {
    expect(mortgageCalc({ ...base, price: 600000, down: 30000 }, H).downTooLow).toBe(true);
    expect(mortgageCalc({ ...base, price: 600000, down: 35000 }, H).downTooLow).toBe(false);
    const big = mortgageCalc({ ...base, price: 1500000, down: 150000 }, H);
    expect(big.needs20).toBe(true);
    expect(big.downTooLow).toBe(true);
  });
});

describe("plan §11 P7: Ontario + Toronto land transfer tax", () => {
  const on = (p: number) => landTransfer({ price: p, toronto: false, firstTimeBuyer: false }, H).ontario;
  it.each([[400000, 4475], [500000, 6475], [700000, 10475], [800000, 12475], [1000000, 16475]])("Ontario LTT on $%i = $%i", (p, t) => {
    expect(on(p)).toBeCloseTo(t, 2);
  });
  it("Toronto $700k: $10,475 + $10,475 = $20,950; first-time buyer net $12,475", () => {
    const g = landTransfer({ price: 700000, toronto: true, firstTimeBuyer: false }, H);
    expect(g.gross).toBeCloseTo(20950, 2);
    const f = landTransfer({ price: 700000, toronto: true, firstTimeBuyer: true }, H);
    expect(f.rebates).toBeCloseTo(8475, 2);
    expect(f.net).toBeCloseTo(12475, 2);
  });
  it("Toronto luxury tiers from Apr 1, 2026: $3.5M → MLTT $83,475", () => {
    const g = landTransfer({ price: 3500000, toronto: true, firstTimeBuyer: false }, H);
    expect(g.toronto).toBeCloseTo(61475 + 22000, 2);
  });
  it("rebate covers all the Ontario tax up to $368,333 and all the Toronto tax up to $400,000", () => {
    const f = landTransfer({ price: 300000, toronto: true, firstTimeBuyer: true }, H);
    expect(f.net).toBeCloseTo(0, 6);
    expect(f.fullyCoveredUpTo.ontario).toBeCloseTo(368333.33, 1);
    expect(f.fullyCoveredUpTo.toronto).toBeCloseTo(400000, 1);
  });
  it("non-residents get no first-time rebate", () => {
    expect(landTransfer({ price: 700000, toronto: true, firstTimeBuyer: true, nonResident: true }, H).rebates).toBe(0);
  });
  it("bracket rows add up to the tax", () => {
    const rows = bracketRows(1234567, H.ontarioLtt);
    expect(rows.reduce((a, r) => a + r.tax, 0)).toBeCloseTo(on(1234567), 6);
  });
  it("cash to close adds down + LTT + MLTT − rebates + PST + fees", () => {
    const r = mortgageCalc({ ...base, price: 700000, down: 70000, toronto: true, firstTimeBuyer: true }, H);
    const expected = 70000 + 20950 + H.torontoAdminFee - 8475 + 630000 * 0.031 * 0.08 + 1800 + 500 + 200;
    expect(r.cashToClose).toBeCloseTo(expected, 2);
  });
});

describe("frequency, prepayment, renewal", () => {
  it("accelerated bi-weekly = half the monthly and pays off years sooner, with less interest", () => {
    const m = mortgageCalc(base, H), a = mortgageCalc({ ...base, frequency: "accbiweekly" }, H);
    expect(a.payment).toBeCloseTo(m.payment / 2, 6);
    expect(a.life.years).toBeLessThan(23);
    expect(a.life.interest).toBeLessThan(m.life.interest);
    expect(a.yearsSaved).toBeGreaterThan(2);
  });
  it("plain bi-weekly pays about the same per year as monthly and takes 25 years", () => {
    const b = paymentFor(603135, 0.0404, 25, "biweekly");
    const m = paymentFor(603135, 0.0404, 25, "monthly");
    expect(Math.abs(b * 26 - m * 12)).toBeLessThan(m * 12 * 0.002);
    const r = mortgageCalc({ ...base, frequency: "biweekly" }, H);
    expect(r.life.years).toBeCloseTo(25, 1);
  });
  it("monthly with no extras: 25 years, balance reaches zero, schedule sums to the mortgage", () => {
    const r = mortgageCalc(base, H);
    expect(r.life.years).toBeCloseTo(25, 6);
    expect(r.schedule[r.schedule.length - 1].balance).toBeLessThan(0.01);
    expect(r.schedule.reduce((a, y) => a + y.principal, 0)).toBeCloseTo(r.mortgage, 2);
    expect(r.interestSaved).toBeCloseTo(0, 2);
  });
  it("a yearly lump sum saves interest and years", () => {
    const r = mortgageCalc({ ...base, lumpSum: 10000 }, H);
    expect(r.interestSaved).toBeGreaterThan(50000);
    expect(r.life.years).toBeLessThan(20);
  });
  it("balance at renewal and the renewal shock table", () => {
    const r = mortgageCalc(base, H);
    expect(r.term.balance).toBeGreaterThan(500000);
    expect(r.term.balance).toBeLessThan(r.mortgage);
    expect(r.term.interest + r.term.principal).toBeCloseTo(r.payment * 60, 2);
    expect(r.renewal[0].payment).toBeCloseTo(r.payment, 2);   // same rate → same payment
    expect(r.renewal[1].change).toBeGreaterThan(200);
    expect(r.renewal[2].change).toBeGreaterThan(r.renewal[1].change);
  });
});
