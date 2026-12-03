import { describe, expect, it } from "vitest";
import rates from "../../data/rates-2026.json";
import { tfsaRoom, checkDeposit, firstEligibleYear, trackerYear } from "../../src/lib/calc/tfsa";

const LIM = rates.registered.tfsaLimitsByYear as Record<string, number>;
const none = { contributedBefore: 0, withdrawnBefore: 0, contributedThisYear: 0, withdrawnThisYear: 0 };

describe("TFSA limits data — checked against CRA (limits page modified 2026-12-01)", () => {
  it("every annual limit 2009–2027 matches CRA", () => {
    expect(LIM).toEqual({
      2009: 5000, 2010: 5000, 2011: 5000, 2012: 5000, 2013: 5500, 2014: 5500, 2015: 10000,
      2016: 5500, 2017: 5500, 2018: 5500, 2019: 6000, 2020: 6000, 2021: 6000, 2022: 6000,
      2023: 6500, 2024: 7000, 2025: 7000, 2026: 7000, 2027: 7500,
    });
  });
  it("cumulative $109,000 through 2026 and $116,500 through 2027, matching the shared 'registered' block", () => {
    const sum = (to: number) => Object.entries(LIM).filter(([y]) => +y <= to).reduce((a, [, v]) => a + v, 0);
    expect(sum(2026)).toBe(109000);
    expect(sum(2027)).toBe(116500);
    expect(rates.registered.tfsaCumulativeSince2009).toBe(sum(2026));
    expect(rates.registered.next.tfsaCumulativeSince2009).toBe(sum(2027));
    expect(rates.registered.tfsaAnnualLimit).toBe(LIM[2026]);
    expect(rates.registered.next.tfsaAnnualLimit).toBe(LIM[2027]);
  });
});

describe("TFSA room — plan §11 P3 vectors", () => {
  it("born 1985, resident since 2009, $40k in / $5k out to 2025, $7k in 2026 → room today $67,000", () => {
    const r = tfsaRoom({ birthYear: 1985, residentSince: 0, year: 2026, contributedBefore: 40000, withdrawnBefore: 5000, contributedThisYear: 7000, withdrawnThisYear: 0 }, LIM);
    expect(r.limitsEarned).toBe(109000);
    expect(r.roomJan1).toBe(74000);
    expect(r.roomToday).toBe(67000);
    expect(r.roomNextJan1).toBe(74500);
  });

  it("never contributed, eligible since 2009 → Jan 1 2026 $109,000, Jan 1 2027 $116,500", () => {
    const r = tfsaRoom({ birthYear: 1980, residentSince: 2009, year: 2026, ...none }, LIM);
    expect(r.roomJan1).toBe(109000);
    expect(r.roomToday).toBe(109000);
    expect(r.roomNextJan1).toBe(116500);
  });

  it("same-year re-contribution: a 2026 withdrawal does not free room until Jan 1, so putting it back is an excess", () => {
    // Room fully used, then $5,000 out and $5,000 back in, both in 2026.
    const r = tfsaRoom({ birthYear: 1985, residentSince: 0, year: 2026, contributedBefore: 102000, withdrawnBefore: 0, contributedThisYear: 7000, withdrawnThisYear: 5000 }, LIM);
    expect(r.roomToday).toBe(0);
    const c = checkDeposit(r, 5000, 6); // June
    expect(c.fits).toBe(false);
    expect(c.excess).toBe(5000);
    expect(c.months).toBe(7); // June to December
    expect(c.taxIfLeft).toBe(350);
    expect(c.taxIfFixedNow).toBe(50);
    expect(c.excessAfterJan1).toBe(0); // $5,000 back + $7,500 new room on Jan 1 absorbs it
    expect(r.roomNextJan1).toBe(12500);
  });
});

describe("TFSA room — eligibility rules", () => {
  it("room starts the year you turn 18", () => {
    expect(firstEligibleYear(2005, 0)).toBe(2023);
    const r = tfsaRoom({ birthYear: 2005, residentSince: 0, year: 2026, ...none }, LIM);
    expect(r.limitsEarned).toBe(6500 + 7000 + 7000 + 7000);
  });
  it("turning 18 next year: no room today, the 2027 limit on Jan 1", () => {
    const r = tfsaRoom({ birthYear: 2009, residentSince: 0, year: 2026, ...none }, LIM);
    expect(r.roomToday).toBe(0);
    expect(r.roomNextJan1).toBe(7500);
  });
  it("moved to Canada in 2020 at 30: room from 2020 only (full limit in the year you arrive)", () => {
    const r = tfsaRoom({ birthYear: 1990, residentSince: 2020, year: 2026, ...none }, LIM);
    expect(r.limitsEarned).toBe(6000 * 3 + 6500 + 7000 * 3);
  });
  it("a whole year abroad earns nothing", () => {
    const r = tfsaRoom({ birthYear: 1980, residentSince: 0, yearsAway: 2, year: 2026, ...none }, LIM);
    expect(r.limitsEarned).toBe(109000 - 7000 - 7000); // 2024 and 2025 left out
  });
  it("CRA's number replaces the history when given", () => {
    const r = tfsaRoom({ birthYear: 1985, residentSince: 0, year: 2026, ...none, contributedThisYear: 2000, craRoom: 30000 }, LIM);
    expect(r.roomJan1).toBe(30000);
    expect(r.roomToday).toBe(28000);
    expect(r.roomJan1FromHistory).toBe(109000);
  });
});

describe("TFSA excess tax — CRA examples", () => {
  it("Rosanna (CRA, 2026): $2,100 excess from October → $63", () => {
    const r = tfsaRoom({ birthYear: 1980, residentSince: 0, year: 2026, ...none, craRoom: 0 }, LIM);
    const c = checkDeposit(r, 2100, 10);
    expect(c.taxIfLeft).toBe(63);
  });
  it("a deposit that fits costs nothing", () => {
    const r = tfsaRoom({ birthYear: 1980, residentSince: 0, year: 2026, ...none, craRoom: 7000 }, LIM);
    const c = checkDeposit(r, 7000, 3);
    expect(c.fits).toBe(true);
    expect(c.leftAfter).toBe(0);
    expect(c.taxIfLeft).toBe(0);
  });
  it("already over before the deposit: the whole deposit is excess", () => {
    const r = tfsaRoom({ birthYear: 1980, residentSince: 0, year: 2026, ...none, craRoom: 0, contributedThisYear: 1000 }, LIM);
    expect(r.excess).toBe(1000);
    expect(checkDeposit(r, 500, 12).excess).toBe(1500);
  });
});

describe("tracker year", () => {
  it("uses today's year, kept inside the years we have limits for", () => {
    expect(trackerYear(new Date(2026, 11, 3), LIM)).toBe(2026);
    expect(trackerYear(new Date(2027, 0, 2), LIM)).toBe(2027);
    expect(trackerYear(new Date(2030, 0, 2), LIM)).toBe(2027);
    const r = tfsaRoom({ birthYear: 1980, residentSince: 0, year: 2027, ...none }, LIM);
    expect(r.roomToday).toBe(116500);
    expect(r.nextLimit).toBeNull();
    expect(r.roomNextJan1).toBeNull();
  });
});
