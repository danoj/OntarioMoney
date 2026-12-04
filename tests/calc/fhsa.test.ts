import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import { fhsaTimeline, annuityValue, fhsaVsTfsa, closeByYear, fhsaPlan } from "../../src/lib/calc/fhsa";

const F = rates.registered.fhsa;
const L = { annual: F.annual, lifetime: F.lifetime, carryMax: F.carryMax, maxYears: F.maxYears };

describe("FHSA limits data — checked against CRA (participating page modified 2026-09-17)", () => {
  it("$8,000 a year, $40,000 lifetime, carryforward at most $8,000, 15-year limit; HBP $60,000 over 15 years", () => {
    expect(L).toEqual({ annual: 8000, lifetime: 40000, carryMax: 8000, maxYears: 15 });
    expect(F.hbpLimit).toBe(60000);
    expect(F.hbpRepayYears).toBe(15);
  });
});

describe("FHSA room — plan §11 P9 vectors", () => {
  it("opened 2023, $0 in 2023–2025 → 2026 room $16,000, and the 2023 and 2024 room is lost", () => {
    const rows = fhsaTimeline(2023, {}, 2026, L);
    const y = (n: number) => rows.find((r) => r.year === n)!;
    expect(y(2026).room).toBe(16000);
    expect(y(2026).carryIn).toBe(8000);
    // The timeline shows lost years, not a banked total.
    expect(rows.filter((r) => r.year < 2026).reduce((a, r) => a + r.lost, 0)).toBe(16000);
    expect(y(2024).lost).toBe(8000);
    expect(y(2025).lost).toBe(8000);
  });

  it("opened 2023, $8,000 a year 2023–2025 → 2026 room $8,000, lifetime left $16,000", () => {
    const p = fhsaPlan({ openYear: 2023, year: 2026, past: { 2023: 8000, 2024: 8000, 2025: 8000 }, soFar: 0, perYear: 0, years: 1, rate: 0.05, balance: null }, L);
    expect(p.roomThisYear).toBe(8000);
    expect(p.lifetimeLeft).toBe(16000);
  });

  it("tax saved: $8,000 at a 30% marginal rate → $2,400", () => {
    expect(8000 * 0.3).toBe(2400);
  });

  it("growth: $8,000 a year, end-of-year, 5% for 5 years → $44,205.05", () => {
    expect(annuityValue(8000, 0.05, 5)).toBeCloseTo(44205.05, 2);
    const p = fhsaPlan({ openYear: 2026, year: 2026, past: {}, soFar: 0, perYear: 8000, years: 5, rate: 0.05, balance: null }, L);
    expect(p.atPurchase).toBeCloseTo(44205.05, 2);
    expect(p.totalIn).toBe(40000);
  });

  it("FHSA vs TFSA, same pre-tax $8,000 a year, 30%, 5%, 5 years → FHSA $44,205.05, TFSA $30,943.54, ahead $13,261.51", () => {
    const r = fhsaVsTfsa([8000, 8000, 8000, 8000, 8000], 0.3, 0.05);
    expect(r.fhsa).toBeCloseTo(44205.05, 2);
    expect(r.tfsa).toBeCloseTo(30943.54, 2);
    expect(r.ahead).toBeCloseTo(13261.51, 2);
    // It wins by the tax saved, not a better return: the gap is exactly 30% of the FHSA value.
    expect(r.ahead / r.fhsa).toBeCloseTo(0.3, 10);
  });

  it("identity: at a 0% return the FHSA value equals the contributions exactly", () => {
    const p = fhsaPlan({ openYear: 2026, year: 2026, past: {}, soFar: 0, perYear: 8000, years: 3, rate: 0, balance: null }, L);
    expect(p.atPurchase).toBe(24000);
    expect(p.atPurchase).toBe(p.totalIn);
  });

  it("combined: FHSA max $40,000 + HBP $60,000 = $100,000 for one purchase", () => {
    expect(F.lifetime + F.hbpLimit).toBe(100000);
  });

  it("deadline: opened 2023 → close by Dec 31, 2038, unless turning 71 sooner", () => {
    expect(closeByYear(2023, 1990, L)).toBe(2038);
    expect(closeByYear(2023, 1960, L)).toBe(2031);
    expect(closeByYear(2023, 1990, L, 2027)).toBe(2028);
  });
});

describe("FHSA room — edge cases", () => {
  it("never more than $40,000 in total, even over many years", () => {
    const rows = fhsaTimeline(2026, Object.fromEntries(Array.from({ length: 10 }, (_, i) => [2026 + i, 8000])), 2035, L);
    expect(rows[rows.length - 1].cumulative).toBe(40000);
    expect(rows.filter((r) => r.year >= 2031).every((r) => r.room === 0)).toBe(true);
  });

  it("$16,000 at most in one year, even after years of nothing", () => {
    const rows = fhsaTimeline(2023, { 2026: 50000 }, 2026, L);
    expect(rows[3].contributed).toBe(16000);
  });

  it("a part-used year carries only what's left, up to $8,000", () => {
    const rows = fhsaTimeline(2025, { 2025: 3000 }, 2026, L);
    expect(rows[0].carryOut).toBe(5000);
    expect(rows[1].room).toBe(13000);
  });

  it("room today subtracts what's already in this year; an over-deposit is flagged", () => {
    const p = fhsaPlan({ openYear: 2026, year: 2026, past: {}, soFar: 3000, perYear: 8000, years: 3, rate: 0.05, balance: null }, L);
    expect(p.roomToday).toBe(5000);
    const o = fhsaPlan({ openYear: 2026, year: 2026, past: {}, soFar: 9000, perYear: 8000, years: 3, rate: 0.05, balance: null }, L);
    expect(o.over).toBe(1000);
  });

  it("waiting a year to open costs a year of room by the purchase date", () => {
    const now = fhsaPlan({ openYear: 2026, year: 2026, past: {}, soFar: 0, perYear: 16000, years: 3, rate: 0, balance: null }, L);
    const wait = fhsaPlan({ openYear: 2027, year: 2026, past: {}, soFar: 0, perYear: 16000, years: 3, rate: 0, balance: null }, L);
    expect(now.totalIn).toBe(24000);
    expect(wait.totalIn).toBe(16000);
  });
});
