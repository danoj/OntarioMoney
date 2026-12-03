import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import {
  rentVsBuy, landTransferTax, minimumDown, cmhcRate, mortgagePayment, bracketTax, sensitivity, flipPoint,
  type HousingRates, type RentBuyInput,
} from "../../src/lib/calc/rent-vs-buy";

const H = rates.housing as unknown as HousingRates;
const D = rates.housing.defaults;
const toronto = rates.housing.cities.find((c) => c.id === "toronto")!;

const base: RentBuyInput = {
  price: toronto.price, downPct: D.downPct, rate: rates.housing.mortgageRate.rate, amortYears: D.amortYears,
  rent: toronto.rent, homeGrowth: D.homeGrowth, investReturn: D.investReturn, rentGrowth: D.rentGrowth, years: D.years,
  propertyTaxRate: toronto.propertyTaxRate!, maintenancePct: D.maintenancePct, homeInsurance: D.homeInsurance,
  condoFees: 0, tenantInsurance: D.tenantInsurance, costGrowth: D.costGrowth, closingCosts: D.closingCosts,
  sellingPct: D.sellingPct, sellingFixed: D.sellingFixed, firstTimeBuyer: false, toronto: true,
};

describe("Ontario land transfer tax — plan §11 P7 vectors (ontario.ca)", () => {
  it.each([[400000, 4475], [500000, 6475], [700000, 10475], [800000, 12475], [1000000, 16475]])("Ontario LTT on $%i = $%i", (p, t) => {
    expect(bracketTax(p, H.ontarioLtt)).toBeCloseTo(t, 2);
  });
  it("matches ontario.ca shortcut formulas above $400k and $2M", () => {
    expect(bracketTax(1500000, H.ontarioLtt)).toBeCloseTo(1500000 * 0.02 - 3525, 2);
    expect(bracketTax(2500000, H.ontarioLtt)).toBeCloseTo(2500000 * 0.025 - 13525, 2);
  });
  it("Toronto $700,000: $10,475 + $10,475 = $20,950; first-time buyer net $12,475", () => {
    const full = landTransferTax(700000, true, false, H);
    expect(full.ontario).toBeCloseTo(10475, 2);
    expect(full.toronto).toBeCloseTo(10475, 2);
    expect(full.net).toBeCloseTo(20950, 2);
    expect(landTransferTax(700000, true, true, H).net).toBeCloseTo(12475, 2);
  });
  it("first-time rebate wipes out tax up to $368,000 (Ontario)", () => {
    expect(landTransferTax(368000, false, true, H).net).toBeCloseTo(0, 2);
  });
  it("Toronto luxury tiers from April 1, 2026 apply above $3M", () => {
    // Same as Ontario to $2M; 2.5% $2M–$3M; 4.40% $3M–$4M.
    const at3 = bracketTax(3000000, H.torontoMltt);
    expect(at3).toBeCloseTo(2000000 * 0.02 - 3525 + 1000000 * 0.025, 2);
    expect(bracketTax(3500000, H.torontoMltt) - at3).toBeCloseTo(500000 * 0.044, 2);
  });
});

describe("Down payment and CMHC — plan §11 P5/P6 vectors", () => {
  it("minimum down: $600,000 → $35,000; $1,600,000 → $320,000", () => {
    expect(minimumDown(600000, H)).toBeCloseTo(35000, 2);
    expect(minimumDown(1600000, H)).toBeCloseTo(320000, 2);
  });
  it("CMHC tiers: 5% down 4.00%, 9% 4.00%, 10% 3.10%, 15% 2.80%, 20% none; +0.20% over 25 years", () => {
    expect(cmhcRate(0.95, 25, H)).toBeCloseTo(0.04, 6);
    expect(cmhcRate(0.91, 25, H)).toBeCloseTo(0.04, 6);
    expect(cmhcRate(0.90, 25, H)).toBeCloseTo(0.031, 6);
    expect(cmhcRate(0.85, 25, H)).toBeCloseTo(0.028, 6);
    expect(cmhcRate(0.80, 25, H)).toBe(0);
    expect(cmhcRate(0.90, 30, H)).toBeCloseTo(0.033, 6);
  });
  it("$650,000, 10% down, 4.04%, 25 years → $603,135 mortgage, $3,185.70/month (semi-annual compounding)", () => {
    const r = rentVsBuy({ ...base, price: 650000, downPct: 0.1, rate: 0.0404, toronto: false }, H);
    expect(r.cmhcPremium).toBeCloseTo(18135, 2);
    expect(r.mortgage).toBeCloseTo(603135, 2);
    expect(r.payment).toBeCloseTo(3185.70, 1);
    // US-style monthly compounding would give a different payment.
    const us = (603135 * (0.0404 / 12)) / (1 - Math.pow(1 + 0.0404 / 12, -300));
    expect(Math.abs(us - r.payment)).toBeGreaterThan(5);
    expect(mortgagePayment(603135, 0.0404, 300)).toBeCloseTo(3185.70, 1);
  });
  it("$500,000, 5% down: premium $19,000, PST in cash $1,520", () => {
    const r = rentVsBuy({ ...base, price: 500000, downPct: 0.05, toronto: false }, H);
    expect(r.cmhcPremium).toBeCloseTo(19000, 2);
    expect(r.mortgage).toBeCloseTo(494000, 2);
    expect(r.cmhcPst).toBeCloseTo(1520, 2);
  });
  it("flags a down payment below the minimum", () => {
    expect(rentVsBuy({ ...base, price: 600000, downPct: 0.05 }, H).downTooLow).toBe(true);
    expect(rentVsBuy({ ...base, price: 1600000, downPct: 0.10 }, H).downTooLow).toBe(true);
    expect(rentVsBuy({ ...base, price: 600000, downPct: 0.06 }, H).downTooLow).toBe(false);
  });
});

describe("Rent vs buy — plan §11 P4 checks", () => {
  it("free rent: renting must win", () => {
    // (The plan wrote "buying must win" here; with $0 rent the renter invests every dollar the owner spends, so renting wins.)
    const r = rentVsBuy({ ...base, rent: 0 }, H);
    expect(r.winner).toBe("rent");
    expect(r.breakEvenYear).toBeNull();
  });
  it("rent far above the cost of owning: buying must win", () => {
    expect(rentVsBuy({ ...base, rent: 9000 }, H).winner).toBe("buy");
  });
  it("home growth 0% and investment return 7%: renting wins over 10 years", () => {
    const r = rentVsBuy({ ...base, homeGrowth: 0, investReturn: 0.07, years: 10 }, H);
    expect(r.winner).toBe("rent");
    expect(r.atHorizon.rent).toBeGreaterThan(r.atHorizon.buy);
  });
  it("break-even year is null when renting wins every year to 30", () => {
    const r = rentVsBuy({ ...base, homeGrowth: 0, investReturn: 0.07 }, H);
    expect(r.rows.slice(1).every((y) => y.rent > y.buy)).toBe(true);
    expect(r.breakEvenYear).toBeNull();
  });
  it("month one in the Toronto default: owning = mortgage + tax + insurance + maintenance + condo, and is more than rent", () => {
    const r = rentVsBuy({ ...base, condoFees: 400 }, H);
    const m = r.monthOne;
    expect(m.principal + m.interest).toBeCloseTo(r.payment, 6);
    expect(m.propertyTax).toBeCloseTo(base.price * base.propertyTaxRate / 12, 6);
    expect(m.maintenance).toBeCloseTo(base.price * 0.01 / 12, 6);
    expect(m.own).toBeCloseTo(r.payment + m.propertyTax + m.maintenance + D.homeInsurance + 400, 6);
    expect(m.own).toBeGreaterThan(base.rent);
  });
  it("both sides start with the same cash: year 0 renter wealth = cash the buyer spent", () => {
    const r = rentVsBuy(base, H);
    expect(r.rows[0].rent).toBeCloseTo(r.upfront, 6);
    expect(r.rows[0].buy).toBeLessThan(r.rows[0].rent); // closing + selling costs
  });
  it("conservation: with 0% growth everywhere and no costs, buying and renting differ only by transaction costs and interest vs rent", () => {
    const flat = { ...base, homeGrowth: 0, investReturn: 0, rentGrowth: 0, costGrowth: 0, propertyTaxRate: 0, maintenancePct: 0, homeInsurance: 0, tenantInsurance: 0, closingCosts: 0, sellingPct: 0, sellingFixed: 0, toronto: false, downPct: 0.2, rate: 0 };
    // 0% mortgage rate, 0 growth: owner's wealth = price − LTT; renter has paid rent.
    const r = rentVsBuy({ ...flat, rent: 0 }, H);
    expect(r.gap).toBeCloseTo(-r.landTransferTax, 4);
  });
  it("taxed investments shrink the renter's side", () => {
    const a = rentVsBuy(base, H), b = rentVsBuy({ ...base, taxedInvestments: true, marginalRate: 0.3 }, H);
    expect(b.atHorizon.rent).toBeLessThan(a.atHorizon.rent);
  });
  it("sensitivity grid centre equals the main answer; higher home growth favours buying", () => {
    const s = sensitivity(base, H);
    expect(s.gap[1][1]).toBeCloseTo(rentVsBuy(base, H).gap, 6);
    expect(s.gap[2][1]).toBeGreaterThan(s.gap[0][1]);
    expect(s.gap[1][2]).toBeLessThan(s.gap[1][0]);
  });
  it("flip point on rent actually ties the two", () => {
    const f = flipPoint(base, H, "rent")!;
    expect(f).not.toBeNull();
    expect(Math.abs(rentVsBuy({ ...base, rent: f }, H).gap)).toBeLessThan(50);
  });
});
