import { describe, it, expect } from "vitest";
import rates from "../../data/rates-2026.json";
import { rental, rentalProjection, defaultUpkeep, upkeepPct, type RentalInput } from "../../src/lib/calc/rental";
import { mortgagePayment, type HousingRates } from "../../src/lib/calc/rent-vs-buy";

const H = rates.housing as unknown as HousingRates;
const BASE: RentalInput = { price: 600000, downPct: 0.2, rate: 0.05, amortYears: 25, rent: 3200, vacancyPct: 0.04, propertyTax: 6000, insurance: 1500, upkeep: 6000, utilities: 0, condoFee: 0, mgmtPct: 0, closing: 2500, toronto: false };

describe("rental cash flow", () => {
  it("a paid-off, cost-free property returns its rent as NOI and cash flow", () => {
    const r = rental({ ...BASE, price: 100000, downPct: 1, rent: 1000, vacancyPct: 0, propertyTax: 0, insurance: 0, upkeep: 0, closing: 0 }, H);
    expect(r.noi).toBe(12000); expect(r.capRate).toBeCloseTo(0.12, 6);
    expect(r.cashFlow).toBe(12000); expect(r.payment).toBe(0);
    expect(r.grm).toBeCloseTo(100000 / 12000, 6);
  });
  it("uses the shared mortgage payment and adds up", () => {
    const r = rental(BASE, H);
    expect(r.loan).toBe(480000);
    expect(r.payment).toBeCloseTo(mortgagePayment(480000, 0.05, 300), 1);
    expect(r.grossRent).toBe(38400); expect(r.vacancyLoss).toBeCloseTo(1536, 2); expect(r.effectiveRent).toBeCloseTo(36864, 2);
    expect(r.opex).toBeCloseTo(13500, 2); expect(r.noi).toBeCloseTo(23364, 2);
    expect(r.cashFlow).toBeCloseTo(r.noi - r.debtService, 1);
    expect(r.cashFlowMonthly).toBeCloseTo(r.cashFlow / 12, 1);
    expect(r.capRate).toBeCloseTo(23364 / 600000, 6);
  });
  it("cash in is the down payment plus land transfer tax (no first-time rebate) plus closing", () => {
    const r = rental(BASE, H);
    expect(r.down).toBe(120000);
    expect(r.ltt).toBeGreaterThan(8000); // Ontario LTT on $600,000 is $8,475
    expect(r.cashIn).toBeCloseTo(120000 + r.ltt + 2500, 2);
    expect(r.cashOnCash).toBeCloseTo(r.cashFlow / r.cashIn, 6);
    const t = rental({ ...BASE, toronto: true }, H);
    expect(t.ltt).toBeGreaterThan(r.ltt + 5000); // Toronto adds its own tax and fee
  });
  it("break-even rent gives zero cash flow", () => {
    const r = rental({ ...BASE, mgmtPct: 0.08 }, H);
    const z = rental({ ...BASE, mgmtPct: 0.08, rent: r.breakEvenRent }, H);
    expect(Math.abs(z.cashFlow)).toBeLessThan(2);
  });
  it("year one principal is the loan paid down in 12 payments", () => {
    const r = rental(BASE, H);
    expect(r.principalYear1 + r.interestYear1).toBeCloseTo(r.debtService, 0);
    expect(r.principalYear1).toBeGreaterThan(8000); expect(r.principalYear1).toBeLessThan(11000);
    expect(r.returnNoGrowth).toBeGreaterThan(r.cashOnCash);
    expect(r.totalReturn).toBeCloseTo(r.returnNoGrowth, 6); // no growth entered
  });
  it("price growth adds to the total return only", () => {
    const g = rental({ ...BASE, growth: 0.03 }, H), n = rental(BASE, H);
    expect(g.appreciationYear1).toBe(18000);
    expect(g.cashFlow).toBe(n.cashFlow); expect(g.cashOnCash).toBe(n.cashOnCash);
    expect(g.totalReturn).toBeCloseTo((g.cashFlow + g.principalYear1 + 18000) / g.cashIn, 6);
    expect(g.returnNoGrowth).toBeCloseTo(n.totalReturn, 6);
  });
  it("more vacancy, management, or rate lowers cash flow", () => {
    const a = rental(BASE, H).cashFlow;
    expect(rental({ ...BASE, vacancyPct: 0.1 }, H).cashFlow).toBeLessThan(a);
    expect(rental({ ...BASE, mgmtPct: 0.1 }, H).cashFlow).toBeLessThan(a);
    expect(rental({ ...BASE, rate: 0.06 }, H).cashFlow).toBeLessThan(a);
  });
  it("age bands raise the upkeep reserve, condos use a quarter", () => {
    expect(upkeepPct("new", "house")).toBe(0.005); expect(upkeepPct("mid", "house")).toBe(0.01);
    expect(upkeepPct("older", "house")).toBe(0.015); expect(upkeepPct("old", "house")).toBe(0.02);
    expect(defaultUpkeep(600000, "mid", "house")).toBe(6000);
    expect(defaultUpkeep(600000, "old", "house")).toBe(12000);
    expect(defaultUpkeep(600000, "old", "condo")).toBe(3000);
  });
  it("handles empty input without NaN", () => {
    const r = rental({ ...BASE, price: 0, rent: 0 }, H);
    for (const v of Object.values(r)) expect(Number.isFinite(v)).toBe(true);
  });

  const O = { rentGrowth: 0.019, costGrowth: 0.02, priceGrowth: 0.03, marketReturn: 0.05, sellPct: 0.0565, sellFixed: 1500 };
  it("projection: the mortgage is paid off at the end, value grows, year one matches the one-year numbers", () => {
    const p = rentalProjection(BASE, O, H), r = rental(BASE, H);
    expect(p.rows).toHaveLength(26);
    expect(p.rows[1].cashFlow).toBeCloseTo(r.cashFlow, 0);
    expect(p.final.balance).toBeLessThan(5);
    expect(p.final.value).toBeCloseTo(600000 * Math.pow(1.03, 25), 0);
    expect(p.rows[1].balance).toBeCloseTo(480000 - r.principalYear1, 0);
  });
  it("projection: rent rises faster than the fixed mortgage, so cash flow improves and turns positive", () => {
    const p = rentalProjection(BASE, O, H);
    expect(p.rows[10].monthlyCashFlow).toBeGreaterThan(p.rows[1].monthlyCashFlow);
    expect(p.positiveCashFlowYear).not.toBeNull();
    expect(p.final.monthlyCashFlow).toBeGreaterThan(0); // no mortgage left in year 25
  });
  it("projection: zero growth everywhere and the market at zero means both sides just return what went in", () => {
    const z = { rentGrowth: 0, costGrowth: 0, priceGrowth: 0, marketReturn: 0, sellPct: 0, sellFixed: 0 };
    const p = rentalProjection({ ...BASE, downPct: 1, rent: 2000 }, z, H);
    expect(p.rows[0].marketNet).toBe(0);
    expect(p.final.marketNet).toBeCloseTo(0, 6);
    expect(p.final.propertyNet).toBeGreaterThan(0); // collects rent on a paid-off home
  });
  it("projection: market net equals the compounded contributions minus what was put in", () => {
    const p = rentalProjection(BASE, { ...O, marketReturn: 0.05 }, H);
    expect(p.final.marketWealth).toBeGreaterThan(p.final.contributed);
    expect(p.final.marketNet).toBeCloseTo(p.final.marketWealth - p.final.contributed, 4);
  });

  it("projection: capital gains tax comes off the property side only", () => {
    const tax = (g: number) => g * 0.25;
    const a = rentalProjection(BASE, { ...O, taxOnGain: tax }, H), b = rentalProjection(BASE, O, H);
    const f = a.final;
    expect(f.capitalGain).toBeGreaterThan(300000);
    expect(f.taxOnSale).toBeCloseTo(f.capitalGain * 0.25, 4);
    expect(f.propertyNetAfterTax).toBeCloseTo(f.propertyNet - f.taxOnSale, 4);
    expect(f.propertyNet).toBeCloseTo(b.final.propertyNet, 4); // pre-tax numbers unchanged
    expect(f.marketNet).toBeCloseTo(b.final.marketNet, 4);
    expect(b.final.taxOnSale).toBe(0); // no function given, no tax
    // cost base includes land transfer tax and closing costs
    expect(f.capitalGain).toBeCloseTo(f.value - (f.value * 0.0565 + 1500) - (600000 + rental(BASE, H).ltt + 2500), 2);
  });
});
