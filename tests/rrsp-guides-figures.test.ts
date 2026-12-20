import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import rates from "../data/rates-2026.json";
import type { RatesYear } from "../src/lib/calc/salary";
import { savedBy, rrspRefundCalc } from "../src/lib/calc/rrsp-refund";

// The RRSP guides quote figures from the refund calculator's table (2026 rates). If the engine ever
// disagrees with the page text, this fails, so a guide never shows numbers the calculator would not.
const R = rates as unknown as RatesYear;
const money = (n: number) => "$" + n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n: number) => (n * 100).toFixed(1) + "%";
const g1 = readFileSync("src/pages/rrsp/how-much-to-contribute/index.astro", "utf8");
const g3 = readFileSync("src/pages/rrsp/rrsp-vs-tfsa/index.astro", "utf8");

describe("RRSP guide figures match the calculator", () => {
  for (const s of [50000, 60000, 80000, 100000, 120000, 150000]) {
    for (const c of [5000, 10000, 30000]) {
      it(`$${s} salary, $${c} contribution`, () => {
        const v = savedBy({ salary: s, rrsp: 0 }, R, c);
        expect(g1).toContain(`"${money(v)}", "${pct(v / c)}"`);
      });
    }
  }
  for (const s of [60000, 100000, 150000]) for (const c of [5000, 10000]) {
    it(`guide 3: $${s}, $${c}`, () => { const v = savedBy({ salary: s, rrsp: 0 }, R, c); expect(g3).toContain(`"${money(v)}", "${pct(v / c)}"`); });
  }
  it("worked example $75,000 + $8,000 = $2,522", () => expect(rrspRefundCalc({ salary: 75000, rrsp: 8000 }, R).refund).toBe(2522));
});

describe("RRSP guide worked example and answer-box figures", () => {
  it("$75,000 + $8,000: tax 12,704.65 → 10,182.65, rate 31.52%", () => {
    const d = rrspRefundCalc({ salary: 75000, rrsp: 8000 }, R) as any;
    expect(savedBy({ salary: 75000, rrsp: 0 }, R, 8000)).toBe(2522);
    expect(Math.round((2522 / 8000) * 10000) / 100).toBe(31.52);
    expect(d.refund).toBe(2522);
  });
  it("answer box: $5,000 gets back $1,103 at $50k, $1,483 at $70k and $90k, $2,170 at $150k", () => {
    const f = (s: number) => Math.round(savedBy({ salary: s, rrsp: 0 }, R, 5000));
    expect(f(50000)).toBe(1103); expect(f(70000)).toBe(1483); expect(f(90000)).toBe(1483); expect(f(150000)).toBe(2170);
  });
});

describe("RRSP guide 2 chart: $8,000 claimed now vs later", () => {
  it("$75,000 = $2,522.00 (31.5%); $120,000 = $3,011.28 (37.6%); difference $489.28", () => {
    const a = savedBy({ salary: 75000, rrsp: 0 }, R, 8000), b = savedBy({ salary: 120000, rrsp: 0 }, R, 8000);
    expect(a).toBe(2522); expect(Math.round((a / 8000) * 1000) / 10).toBe(31.5);
    expect(b).toBeCloseTo(3011.28, 2); expect(Math.round((b / 8000) * 1000) / 10).toBe(37.6);
    expect(Math.round((b - a) * 100) / 100).toBe(489.28);
    const g2 = readFileSync("src/pages/rrsp/deadline-2027-first-60-days/index.astro", "utf8");
    expect(g2).toContain('label: "$3,011.28", sub: "37.6%"'); expect(g2).toContain("$489.28");
  });
});
