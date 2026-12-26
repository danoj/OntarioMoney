import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { cppMax, cppAvg, rrifRate, rrifMin, splitDefault } from "../src/lib/retirement-guides";

// The retirement guides quote figures worked out by the same engine as the calculators (Dec 20, 2026 checks).
// If the snapshot or engine changes, this fails on purpose: update the guide text deliberately.
const read = (p: string) => readFileSync(p, "utf8");
const g10 = read("src/pages/retirement/when-to-take-cpp/index.astro");
const g11 = read("src/pages/retirement/rrif-minimums-explained/index.astro");
const g12 = read("src/pages/retirement/pension-income-splitting/index.astro");
const r2 = (n: number) => Math.round(n * 100) / 100;

describe("guide 10: CPP at 60, 65, 70", () => {
  const m = cppMax(), a = cppAvg();
  it("maximum monthly amounts and totals to 90 match the handoff", () => {
    expect(m.cards.map((c) => r2(c.monthly))).toEqual([964.9, 1507.65, 2140.86]);
    expect(m.cards.map((c) => Math.round(c.total))).toEqual([347364, 452295, 513806]);
  });
  it("breakevens", () => { expect(m.be6065.toFixed(1)).toBe("73.9"); expect(m.be6570.toFixed(1)).toBe("81.9"); expect(m.be6070.toFixed(1)).toBe("78.2"); });
  it("arithmetic behind the claims", () => {
    expect(r2(m.cards[1].monthly * 0.64)).toBe(964.9);            // 36% less at 60
    expect(r2(m.cards[1].monthly * 1.42)).toBe(2140.86);          // 42% more at 70
    expect(Math.round((m.cards[2].total - m.cards[0].total) / 1000)).toBe(166);
    expect(r2(m.cards[0].monthly * 12 * 30)).toBe(347364);        // 60 to 90 is 30 years
    expect(r2(m.cards[2].monthly * 12 * 20)).toBe(513806.4);      // 70 to 90 is 20 years
  });
  it("average pension", () => { expect(a.cards.map((c) => r2(c.monthly))).toEqual([549.34, 858.34, 1218.84]); expect(a.cards.map((c) => Math.round(c.total))).toEqual([197762, 257502, 292522]); });
  it("text keeps the maximum caveat and the figures", () => { for (const t of ["maximum", "most people receive less", "36%", "42%"]) expect(g10).toContain(t); expect(g10).toContain("These are maximum amounts"); });
});
describe("guide 11: RRIF minimums on $100,000", () => {
  it("matches the handoff", () => { expect(rrifMin(100000, 71)).toBe(5280); expect(rrifMin(100000, 80)).toBe(6820); expect(rrifMin(100000, 90)).toBe(11920); expect(rrifMin(500000, 80)).toBe(34100); });
  it("rates by age", () => { expect(rrifRate(71)).toBe(0.0528); expect(rrifRate(95)).toBe(0.2); expect(rrifRate(65)).toBeCloseTo(0.04, 10); });
  it("first-withdrawal wording follows the calculator (first minimum the year after opening)", () => { expect(g11).toContain("There is no minimum in the year you open the RRIF"); expect(g11).toContain("the year you turn 72"); });
  it("convert-at-65 wording: minimums start the year after, partial conversion", () => { expect(g11).toContain("the minimums start the year after you convert"); expect(g11).toContain("convert only the part you need"); expect(g11).not.toContain("let the forced minimums wait"); expect(rrifMin(50000, 65)).toBe(2000); });
  it("voluntary withdrawal in the conversion year, and one withholding rate on the whole excess", () => { expect(g11).toContain("also take a voluntary withdrawal from the RRIF that year"); expect(g11).toContain("30% withheld on all $16,000, which is $4,800"); expect(g11).toContain("It is not sliced into tiers"); expect(16000 * 0.3).toBe(4800); });
  it("polish items", () => { for (const x of ["about $2,000 the next year, if the January 1 balance is still $50,000", "paid out by December 31", "Your carrier must pay at least the minimum every year after the year you set up the RRIF — you can withdraw more, but not less.", "before the first payment is made", "does not restore contribution room", "maximum withdrawal that varies by province", "you generally need cash in the plan"]) expect(g11.replace("{money(Math.round(50000 * rrifRate(65)))}", "$2,000")).toContain(x.replace("about $2,000 the next year", "about $2,000 the next year")); });
});
describe("guide 12: pension income splitting default couple", () => {
  const s = splitDefault();
  it("saving, with its incomes", () => {
    expect(Math.round(s.saved)).toBe(4502);
    expect(Math.round(s.noSplit.total)).toBe(13219); expect(Math.round(s.best.total)).toBe(8717);
    expect(Math.round(s.noSplit.total) - Math.round(s.best.total)).toBe(4502);
    expect(Math.round(s.best.amount)).toBe(27500);
  });
  it("the page always derives the saving next to the incomes", () => { expect(g12).toContain("const example ="); expect(g12).toContain("$76,150 and $15,650) $4,502"); });
});

import rates from "../data/retirement-guides-2026-snapshot.json";
import { rrifPlan } from "../src/lib/calc/retirement-plan";
describe("RRIF calculator: blank 'You'd rather take out' means the minimum each year", () => {
  const R = rates as never, r = (rates as never as { retirement: never }).retirement;
  const base = { balance: 250000, age: 72, growth: 0.03, other: 30000, taxAge: 72 };
  it("blank plots only the minimum (no fixed-dollar second line)", () => {
    const p = rrifPlan(base, R, r);
    expect(p.rowsChosen).toEqual(p.rowsMin); expect(p.lastsToChosen).toBe(p.lastsToMin);
  });
  it("below the minimum also means the minimum; an amount above it is a fixed amount", () => {
    const low = rrifPlan({ ...base, withdraw: 1000 }, R, r); expect(low.rowsChosen).toEqual(low.rowsMin);
    const hi = rrifPlan({ ...base, withdraw: 30000 }, R, r); expect(hi.rowsChosen).not.toEqual(hi.rowsMin); expect(hi.rowsChosen[1].taken).toBe(30000);
  });
});
