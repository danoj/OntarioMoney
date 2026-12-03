import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import { rentVsBuy, type HousingRates, type RentBuyInput } from "../../src/lib/calc/rent-vs-buy";
import type { HackRules } from "../../src/lib/calc/house-hack";
import type { StressTest } from "../../src/lib/calc/affordability";
import { houseHackReport, minDownByUnits, hackGrid, hackFlip, incomeNeeded, type HackPageInput } from "../../src/lib/calc/house-hack-report";

const H = rates.housing as unknown as HousingRates;
const R = rates.housing.houseHack as unknown as HackRules;
const S = rates.housing.stressTest as StressTest;
const D = rates.housing.defaults;

const base: RentBuyInput = {
  price: 800000, downPct: 0.1, rate: 0.0409, amortYears: 25, rent: 3000, homeGrowth: D.homeGrowth, investReturn: D.investReturn,
  rentGrowth: D.rentGrowth, years: 10, propertyTaxRate: 0.009, maintenancePct: D.maintenancePct, homeInsurance: D.homeInsurance,
  condoFees: 0, tenantInsurance: D.tenantInsurance, costGrowth: D.costGrowth, closingCosts: D.closingCosts, sellingPct: D.sellingPct,
  sellingFixed: D.sellingFixed, firstTimeBuyer: false, toronto: false, marginalRate: 0.2965,
};
const page = (rent = 1800, vacancy = R.vacancy, extraCosts = 0, units: "suite" | "duplex" | "triplex" = "duplex"): HackPageInput =>
  ({ ...base, hack: { units, rent, vacancy, share: R.rentalShare[units], extraCosts, rules: R } });

describe("P8 house hack page: plan §11 worked example ($800,000 duplex, 10% down, 4.09%)", () => {
  const r = houseHackReport(page(), H);
  it("payment about $3,940 on $742,320", () => {
    expect(r.hack.mortgage).toBeCloseTo(742320, 6);
    expect(Math.abs(r.hack.payment - 3940)).toBeLessThan(15);
  });
  it("$1,800 rent, 5% vacancy → $1,710 collected", () => expect(r.rentCollected).toBeCloseTo(1710, 6));
  it("out-of-pocket after rent is lower than without the hack, by the net rent after tax", () => {
    expect(r.outBefore).toBeCloseTo(r.plain.monthOne.own, 6);
    expect(r.outAfter).toBeLessThan(r.outBefore);
    expect(r.outBefore - r.outAfter).toBeCloseTo(r.hack.monthOne.hackNet, 6);
    expect(r.outBefore - r.outAfter).toBeGreaterThan(1000);
    expect(r.outBefore - r.outAfter).toBeLessThanOrEqual(1710);
  });
  it("cash-flow steps add up to the out-of-pocket", () => {
    expect(r.steps.reduce((a, s) => a + s.amount, 0)).toBeCloseTo(r.outAfter, 6);
  });
  it("tax picture: half of interest, tax, insurance, upkeep deductible; principal never", () => {
    const m = r.hack.monthOne;
    expect(r.year.deductible).toBeCloseTo(0.5 * (m.interest + m.propertyTax + m.insurance + m.maintenance) * 12, 4);
    expect(r.year.netIncome).toBeCloseTo(1710 * 12 - r.year.deductible, 4);
    expect(r.year.tax).toBeCloseTo(Math.max(0, r.year.netIncome) * 0.2965, 4);
    expect(r.year.keep).toBeCloseTo(r.hack.monthOne.hackNet * 12, 4);
  });
  it("the hack line catches renting no later than plain buying (or neither does)", () => {
    if (r.plain.breakEvenYear) expect(r.hack.breakEvenYear!).toBeLessThanOrEqual(r.plain.breakEvenYear);
    expect(r.hack.atHorizon.buy).toBeGreaterThan(r.plain.atHorizon.buy);
  });
  it("rent covers part of the mortgage payment", () => expect(r.rentCover).toBeCloseTo(1710 / r.hack.payment, 8));
});

describe("P8 edge cases", () => {
  it("rent $0 → hack equals plain buy exactly", () => {
    const r = houseHackReport(page(0), H);
    expect(r.hack.rows).toEqual(r.plain.rows);
    expect(r.outAfter).toBeCloseTo(r.outBefore, 8);
  });
  it("100% vacancy → hack equals plain buy", () => {
    const r = houseHackReport(page(1800, 1), H);
    r.hack.rows.forEach((row, i) => expect(row.buy).toBeCloseTo(r.plain.rows[i].buy, 6));
    expect(r.outAfter).toBeCloseTo(r.outBefore, 8);
  });
  it("triplex at $900,000 → minimum down $90,000 (flat 10%), duplex and suite $65,000", () => {
    const m = minDownByUnits(900000, H, R);
    expect(m.triplex).toBeCloseTo(90000, 6);
    expect(m.duplex).toBeCloseTo(65000, 6);
    expect(m.suite).toBeCloseTo(65000, 6);
  });
  it("down payment below the unit minimum is flagged", () => {
    const r = houseHackReport({ ...page(2000, 0.05, 0, "triplex"), price: 900000, downPct: 0.08 }, H);
    expect(r.minDown).toBeCloseTo(90000, 6);
    expect(r.downTooLow).toBe(true);
  });
  it("rental-only costs lower what the rent saves, and are deductible", () => {
    const a = houseHackReport(page(1800, 0.05, 0), H), b = houseHackReport(page(1800, 0.05, 100), H);
    expect(b.outAfter).toBeGreaterThan(a.outAfter);
    expect(b.year.deductible - a.year.deductible).toBeCloseTo(1200, 6);
  });
});

describe("one engine: P4's third line equals P8's", () => {
  it("rentVsBuy with the same hack gives the same rows", () => {
    const p = page();
    expect(houseHackReport(p, H).hack.rows).toEqual(rentVsBuy(p, H).rows);
  });
});

describe("rent × vacancy grid and what flips it", () => {
  it("more rent helps, more vacancy hurts", () => {
    const g = hackGrid(page(), H, [1200, 1800, 2400], [0, 0.05, 0.2]).gap;
    expect(g[2][0]).toBeGreaterThan(g[1][0]);
    expect(g[1][0]).toBeGreaterThan(g[0][0]);
    expect(g[1][0]).toBeGreaterThan(g[1][2]);
  });
  it("at the flip rent, buying with the hack and renting tie", () => {
    const p = page(), v = hackFlip(p, H, "rent");
    if (v != null) {
      const r = rentVsBuy({ ...p, hack: { ...p.hack, rent: v } }, H);
      expect(Math.abs(r.atHorizon.buy - r.atHorizon.rent)).toBeLessThan(5);
    }
  });
});

describe("qualifying: a lender counting the rent wants less income", () => {
  const afford = { down: 80000, debts: 0, propertyTaxRate: 0.009, heat: D.heat ?? 100, condoFees: 0, rate: 0.0409, amortYears: 25, comfortPct: 0.3,
    closingCosts: D.closingCosts, firstTimeBuyer: false, toronto: false };
  it("careful and generous both need less income than without the rent", () => {
    const n = incomeNeeded(afford, 800000, 1800, "duplex", R, H, S);
    expect(n.careful!).toBeLessThan(n.without!);
    expect(n.generous!).toBeLessThanOrEqual(n.careful!);
    expect(n.without! - n.careful!).toBeCloseTo(1800 * 0.5 * 12, 0);
  });
  it("triplex uses the 50% CMHC cap, not 100%", () => {
    const two = incomeNeeded({ ...afford, down: 90000 }, 900000, 2000, "duplex", R, H, S);
    const three = incomeNeeded({ ...afford, down: 90000 }, 900000, 2000, "triplex", R, H, S);
    expect(three.generous!).toBeGreaterThanOrEqual(two.generous!);
  });
});
