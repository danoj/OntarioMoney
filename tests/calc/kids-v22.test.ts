import { describe, it, expect } from "vitest";
import { METHODS, PAY_QUIZ, SHOP, receipt, cashRound, billFor, countUp, CHOICE_CARDS, spendSave } from "../../src/lib/calc/kids-g46";
import { FX, toForeign, payAbroad, loanPayment, balanceAfter, buyVsLease, budgetCheck, valueAt, fvAnnuity, pvAnnuity, pmtForFv, pmtForPv, fvTerms, carCost } from "../../src/lib/calc/teen";

describe("ways to pay", () => {
  it("every quiz answer is a real method", () => {
    for (const q of PAY_QUIZ) expect(METHODS.some((m) => m.id === q.answer)).toBe(true);
  });
});

describe("shopping and change", () => {
  it("grade 4 is whole dollars with no tax", () => {
    const r = receipt(["notebook", "ball"], 4);
    expect(r).toEqual({ subtotal: 1500, tax: 0, total: 1500, cash: 1500 });
  });
  it("grade 5 adds 13% HST to the cent and rounds cash to 5¢", () => {
    const r = receipt(["notebook", "markers"], 5); // 3.49 + 5.79 = 9.28, tax 1.2064 → 1.21, total 10.49
    expect(r.subtotal).toBe(928); expect(r.tax).toBe(121); expect(r.total).toBe(1049); expect(r.cash).toBe(1050);
  });
  it("cash rounding goes to the nearest nickel", () => {
    expect(cashRound(1041)).toBe(1040); expect(cashRound(1043)).toBe(1045); expect(cashRound(1048)).toBe(1050);
  });
  it("picks the smallest bill and counts up to it", () => {
    expect(billFor(1050)).toBe(2000); expect(billFor(6000)).toBeNull();
    const c = countUp(1130, 2000);
    expect(c.give.reduce((a, b) => a + b, 0)).toBe(870);
    expect(c.steps.at(-1)).toBe(2000);
    expect(c.steps).toEqual([1130, 1140, 1150, 1175, 1200, 1300, 1500, 2000]);
  });
  it("every shop price is a whole dollar in grade 4", () => {
    for (const i of SHOP) expect(Number.isInteger(i.g4)).toBe(true);
  });
});

describe("money choices", () => {
  it("has two cards of each kind", () => {
    const c: Record<string, number> = {};
    for (const k of CHOICE_CARDS) c[k.kind] = (c[k.kind] ?? 0) + 1;
    expect(c).toEqual({ spend: 2, save: 2, earn: 2, invest: 2, donate: 2 });
  });
  it("saving more each week reaches the goal sooner", () => {
    expect(spendSave(10, 5, 60)).toEqual({ spendEach: 5, weeks: 12 });
    expect(spendSave(10, 0, 60).weeks).toBeNull();
  });
});

describe("currency", () => {
  it("converts both ways and ranks the ways to pay", () => {
    // Fixed example rate so the test doesn't change when the daily rates in FX are refreshed.
    expect(FX.find((f) => f.code === "USD")!.cad).toBeGreaterThan(0);
    const rate = 1.4266;
    expect(toForeign(100, rate)).toBeCloseTo(70.10, 2);
    const p = payAbroad(100, rate);
    expect(p[0].cad).toBeCloseTo(142.66, 2);
    expect(p[1].cad).toBeCloseTo(146.23, 2);
    expect(p.at(-1)!.cad).toBeGreaterThan(p[0].cad);
  });
});

describe("loans and leases", () => {
  it("loan payment matches the textbook formula", () => {
    expect(loanPayment(10000, 0.06, 60)).toBeCloseTo(193.33, 2);
    expect(balanceAfter(10000, 0.06, 60, 60)).toBeCloseTo(0, 4);
    expect(loanPayment(1200, 0, 12)).toBe(100);
  });
  it("buy vs lease: leasing costs less over the term, buying leaves you a car", () => {
    const r = buyVsLease({ price: 30000, down: 3000, rate: 0.0699, loanMonths: 60, leaseMonths: 36, residual: 0.55 });
    expect(r.buy.value).toBe(16500);
    expect(r.lease.payment).toBeGreaterThan(0);
    expect(r.buy.paidByEnd).toBeGreaterThan(r.lease.paidByEnd);
    expect(r.buy.equity).toBeCloseTo(r.buy.value - r.buy.owedAtEnd, 6);
    expect(r.lease.payment).toBeCloseTo(r.lease.base * 1.13, 6);
  });
});

describe("budget, value and annuities", () => {
  it("flags shelter over 30%", () => {
    const b = budgetCheck(2000, [{ id: "rent", label: "Rent", amount: 700, shelter: true }, { id: "food", label: "Food", amount: 400 }]);
    expect(b.left).toBe(900); expect(b.shelterShare).toBeCloseTo(0.35); expect(b.overShelter).toBe(true);
  });
  it("value over time uses (1 + r)^t", () => {
    expect(valueAt(30000, -0.15, 1)).toBeCloseTo(25500); expect(valueAt(100, 0.1, 2)).toBeCloseTo(121);
  });
  it("annuity formulas agree with each other and with the series", () => {
    const i = 0.06 / 12, n = 120;
    const fv = fvAnnuity(100, i, n);
    expect(fv).toBeCloseTo(16387.93, 2);
    expect(fvTerms(100, i, n).reduce((a, b) => a + b, 0)).toBeCloseTo(fv, 6);
    expect(pmtForFv(fv, i, n)).toBeCloseTo(100, 6);
    const pv = pvAnnuity(100, i, n);
    expect(pv).toBeCloseTo(9007.35, 2);
    expect(pmtForPv(pv, i, n)).toBeCloseTo(100, 6);
  });
  it("car cost adds up its parts", () => {
    const c = carCost({ price: 25000, years: 5, dep1: 0.2, depAfter: 0.15, insurance: 3000, km: 15000, fuel: "gas", lPer100: 8, gasPrice: 1.4, kwhPer100: 18, kwhPrice: 0.13, maintenance: 900, rate: 0.07, down: 5000, loanMonths: 60 });
    expect(c.energyYear).toBeCloseTo(1680);
    expect(c.total).toBeCloseTo(Object.values(c.parts).reduce((a, b) => a + b, 0));
    expect(c.value).toBeCloseTo(25000 * 0.8 * Math.pow(0.85, 4));
  });
});
