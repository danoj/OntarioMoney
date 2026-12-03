import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import { rentVsBuy, mortgagePayment, cmhcRate, type HousingRates, type RentBuyInput } from "../../src/lib/calc/rent-vs-buy";
import { rentalMonth, minDownForUnits, maxPriceForDownUnits, qualifyingRent, type HackRules } from "../../src/lib/calc/house-hack";

const H = rates.housing as unknown as HousingRates;
const R = rates.housing.houseHack as unknown as HackRules;
const D = rates.housing.defaults;

const base: RentBuyInput = {
  price: 800000, downPct: 0.1, rate: 0.0409, amortYears: 25, rent: 3000, homeGrowth: D.homeGrowth, investReturn: D.investReturn,
  rentGrowth: D.rentGrowth, years: 10, propertyTaxRate: 0.009, maintenancePct: D.maintenancePct, homeInsurance: D.homeInsurance,
  condoFees: 0, tenantInsurance: D.tenantInsurance, costGrowth: D.costGrowth, closingCosts: D.closingCosts, sellingPct: D.sellingPct,
  sellingFixed: D.sellingFixed, firstTimeBuyer: false, toronto: false, marginalRate: 0.2965,
};
const hack = (rent: number, vacancy = R.vacancy) => ({ ...base, hack: { units: "duplex" as const, rent, vacancy, share: R.rentalShare.duplex, extraCosts: 0, rules: R } });

describe("plan §11 P8 worked example: $800,000 duplex, 10% down, 4.09%, 25 years", () => {
  it("CMHC 3.10% → mortgage $742,320, payment about $3,940", () => {
    expect(cmhcRate(0.9, 25, H)).toBeCloseTo(0.031, 10);
    const r = rentVsBuy(hack(1800), H);
    expect(r.mortgage).toBeCloseTo(742320, 6);
    expect(r.payment).toBeCloseTo(mortgagePayment(742320, 0.0409, 300), 6);
    expect(Math.abs(r.payment - 3940)).toBeLessThan(15);
  });
  it("$1,800 rent, 5% vacancy → $1,710 collected; out-of-pocket drops by the after-tax net rent", () => {
    const plain = rentVsBuy(base, H).monthOne, h = rentVsBuy(hack(1800), H).monthOne;
    expect(h.hackRent).toBeCloseTo(1710, 6);
    expect(h.own).toBeCloseTo(plain.own, 6);   // same spending; the net rent is invested
    expect(h.own - h.hackNet).toBeLessThan(plain.own);
    expect(h.hackNet).toBeLessThanOrEqual(1710);
    expect(h.hackNet).toBeGreaterThan(1000);
  });
  it("only the rental share of interest, tax, insurance and upkeep is deductible, never principal", () => {
    const m = rentalMonth({ grossRent: 2000, vacancy: 0, share: 0.5, marginalRate: 0.3, interest: 2000, propertyTax: 600, insurance: 150, maintenance: 650 });
    expect(m.deductible).toBeCloseTo(1700, 6);
    expect(m.tax).toBeCloseTo(90, 6);
    expect(m.net).toBeCloseTo(1910, 6);
  });
  it("a rental loss is not used against other income (conservative)", () => {
    const m = rentalMonth({ grossRent: 1000, vacancy: 0, share: 0.5, marginalRate: 0.3, interest: 2000, propertyTax: 600, insurance: 150, maintenance: 650 });
    expect(m.taxable).toBeLessThan(0);
    expect(m.tax).toBe(0);
    expect(m.net).toBe(1000);
  });
  it("the hack's wealth line pulls ahead of plain buying, and catches renting no later", () => {
    const plain = rentVsBuy(base, H), h = rentVsBuy(hack(1800), H);
    expect(h.atHorizon.buy).toBeGreaterThan(plain.atHorizon.buy);
    expect(h.atHorizon.rent).toBeCloseTo(plain.atHorizon.rent, 6);
    if (plain.breakEvenYear) expect(h.breakEvenYear!).toBeLessThanOrEqual(plain.breakEvenYear);
  });
});

describe("house hack edge cases", () => {
  it("rent $0 equals plain buying exactly", () => {
    expect(rentVsBuy(hack(0), H).rows).toEqual(rentVsBuy(base, H).rows);
  });
  it("100% vacancy equals plain buying exactly", () => {
    const a = rentVsBuy(hack(1800, 1), H).rows, b = rentVsBuy(base, H).rows;
    a.forEach((row, i) => expect(row.buy).toBeCloseTo(b[i].buy, 6));
  });
  it("triplex at $900,000 needs $90,000 down, duplex $65,000", () => {
    expect(minDownForUnits(900000, "triplex", H, R)).toBeCloseTo(90000, 6);
    expect(minDownForUnits(900000, "suite", H, R)).toBeCloseTo(65000, 6);
    expect(maxPriceForDownUnits(90000, "triplex", H, R)).toBe(900000);
    expect(minDownForUnits(1600000, "triplex", H, R)).toBeCloseTo(320000, 6);
  });
  it("rent-vs-buy flags too little down on a triplex", () => {
    const r = rentVsBuy({ ...base, price: 900000, downPct: 0.075, hack: { units: "triplex", rent: 2000, vacancy: 0.05, share: 0.667, extraCosts: 0, rules: R } }, H);
    expect(r.downTooLow).toBe(true);
    expect(r.minDown).toBeCloseTo(90000, 6);
  });
  it("lenders: 50% offset headline; add-back up to 100% on 2 units, 50% on 3", () => {
    expect(qualifyingRent(2000, "suite", R)).toMatchObject({ offset: 1000, addBackIncome: 24000 });
    expect(qualifyingRent(2000, "triplex", R)).toMatchObject({ offset: 1000, addBackIncome: 12000 });
  });
});
