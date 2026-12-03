import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import type { RatesYear } from "../../src/lib/calc/salary";
import { rrspVsTfsa, grossUp, rrspRefund, newRrspRoom, bracketRateAt, growthFactor } from "../../src/lib/calc/rrsp-vs-tfsa";

const R = rates as RatesYear & { registered: any };

// Build plan §11, P2 vectors. $10,000 pre-tax at 30% = $7,000 of your own cash.
const base = { cash: 7000, years: 25, growth: 0.05, rateNow: 0.3, rateLater: 0.25, yearly: false };

describe("RRSP vs TFSA — plan §11 vectors", () => {
  it("refund invested: RRSP $25,398 vs TFSA $23,704, RRSP ahead $1,693", () => {
    const r = rrspVsTfsa(base);
    expect(r.rrspContribution).toBeCloseTo(10000, 6);
    expect(Math.round(r.rrspValue)).toBe(33864);
    expect(Math.round(r.rrspTax)).toBe(8466);
    expect(Math.round(r.rrspInvested)).toBe(25398);
    expect(Math.round(r.tfsa)).toBe(23704);
    expect(Math.round(r.gap)).toBe(1693);
    expect(r.winner).toBe("rrsp");
  });

  it("refund spent: RRSP falls below the TFSA, so the toggle flips the winner", () => {
    const r = rrspVsTfsa(base);
    expect(r.rrspSpent).toBeLessThan(r.tfsa);
    expect(r.rrspInvested).toBeGreaterThan(r.tfsa);
  });

  it("identity: same rate now and later, refund invested → exactly equal", () => {
    for (const t of [0.2, 0.3, 0.4365]) for (const yearly of [false, true]) {
      const r = rrspVsTfsa({ ...base, rateNow: t, rateLater: t, yearly });
      expect(r.rrspInvested).toBeCloseTo(r.tfsa, 6);
      expect(r.winner).toBe("tie");
    }
  });

  it("break-even rate later equals the refund rate now", () => {
    const r = rrspVsTfsa({ ...base, rateNow: 0.2965 });
    expect(r.breakEven).toBeCloseTo(0.2965, 10);
    expect(rrspVsTfsa({ ...base, rateNow: 0.2965, rateLater: 0.30 }).winner).toBe("tfsa");
    expect(rrspVsTfsa({ ...base, rateNow: 0.2965, rateLater: 0.29 }).winner).toBe("rrsp");
  });

  it("yearly saving: $7,000 at the start of each year for 25 years at 5%", () => {
    expect(growthFactor(25, 0.05, true)).toBeCloseTo(50.1135, 3);
    const r = rrspVsTfsa({ ...base, yearly: true });
    expect(Math.round(r.tfsa)).toBe(350794);
    expect(r.paidIn).toBe(175000);
    expect(r.series).toHaveLength(26);
    expect(r.series[25].tfsa).toBeCloseTo(r.tfsa, 6);
  });
});

describe("refund from the real Ontario 2026 tax", () => {
  it("$75,000 salary: refund on $10,000 includes the Health Premium drop", () => {
    // Taxable $75,000 → $65,000 stays in the 20.5% + 9.15% band (29.65%), plus $150 less Health Premium.
    expect(rrspRefund(75000, 10000, R)).toBeCloseTo(3115, 0);
  });

  it("gross-up: the contribution costs exactly the cash once the refund comes back", () => {
    for (const salary of [50000, 75000, 120000, 200000]) {
      const g = grossUp(salary, 7000, R);
      expect(g.contribution - g.refund).toBeCloseTo(7000, 2);
      expect(g.rate).toBeGreaterThan(0.15);
      expect(g.rate).toBeLessThan(0.55);
    }
  });
});

describe("2026 limits (CRA, checked 2026-12-03)", () => {
  const L = R.registered;
  it("RRSP $33,810, TFSA $7,000, cumulative TFSA $109,000 (not $32,490 / $102,000)", () => {
    expect(L.rrspDollarLimit).toBe(33810);
    expect(L.tfsaAnnualLimit).toBe(7000);
    const sum = (to: number) => Object.entries(L.tfsaLimitsByYear as Record<string, number>).filter(([y]) => +y <= to).reduce((s, [, v]) => s + v, 0);
    expect(sum(2026)).toBe(L.tfsaCumulativeSince2009);
    expect(sum(2026)).toBe(109000);
    expect(sum(2027)).toBe(L.next.tfsaCumulativeSince2009);
    expect(L.next.tfsaAnnualLimit).toBe(7500);
  });

  it("new RRSP room is 18% of earned income, capped", () => {
    expect(newRrspRoom(75000, L.rrspDollarLimit)).toBe(13500);
    expect(newRrspRoom(250000, L.rrspDollarLimit)).toBe(33810);
  });

  it("bracket rates in retirement", () => {
    expect(bracketRateAt(40000, R)).toBeCloseTo(0.1905, 6);
    expect(bracketRateAt(55000, R)).toBeCloseTo(0.2315, 6);
    expect(bracketRateAt(80000, R)).toBeCloseTo(0.2965, 6);
  });
});
