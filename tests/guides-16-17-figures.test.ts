import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { respBirth, respAge9, waitCost, leastForFull, capByIncome, RATE_19, RATE_29, RATE_43, BAND_43, BAND_29_FROM, surtaxStart } from "../src/lib/guides-16-17";

// Guides 16 (RESP) and 17 (spousal RRSP) quote figures worked out by the same engine as the calculators (Dec 27, 2026 checks).
const read = (p: string) => readFileSync(p, "utf8");
const g16 = read("src/pages/resp/how-to-get-the-full-resp-grant/index.astro");
const g17 = read("src/pages/rrsp/spousal-rrsp/index.astro");
const r0 = (n: number) => Math.round(n);
const pct = (n: number) => (Math.round(n * 10000) / 100).toFixed(2);

describe("guide 16: RESP", () => {
  it("birth at $2,500 a year, 5%: $84,691 = $45,000 + $7,200 + $32,491", () => {
    const b = respBirth();
    expect([r0(b.total), b.contributions, b.grant, r0(b.growth)]).toEqual([84691, 45000, 7200, 32491]);
  });
  it("start at 9: $33,969; waiting costs $50,722 = $22,500 + $2,700 + $25,522", () => {
    expect(r0(respAge9().total)).toBe(33969);
    const w = waitCost();
    expect([r0(w.total), w.ownMoney, w.grant, r0(w.growth)]).toEqual([50722, 22500, 2700, 25522]);
    expect(r0(w.ownMoney + w.grant + w.growth)).toBe(r0(w.total));
  });
  it("least yearly amount for the full grant", () => {
    expect([0, 5, 9].map((a) => leastForFull(a).yearly)).toEqual([2000, 2770, 4000]);
    expect(leastForFull(0).grant).toBe(7200);
  });
  it("lower incomes reach the same $7,200 cap sooner, not a bigger total", () => {
    expect([capByIncome("high"), capByIncome("mid"), capByIncome("low")].map((c) => [c.perYear, c.yearsToCap, c.grant])).toEqual([[500, 15, 7200], [550, 14, 7200], [600, 12, 7200]]);
  });
  it("text keeps the key caveats and no empty headings", () => {
    for (const t of ["$50,722", "not a bigger total", "is not tax-deductible", "no provincial"]) expect(g16.toLowerCase()).toContain(t.toLowerCase());
    expect(g16).not.toMatch(/<h2>\s*<\/h2>/);
  });
});

describe("guide 17: spousal RRSP (2026 rates)", () => {
  it("combined rates", () => { expect([pct(RATE_19), pct(RATE_29), pct(RATE_43)]).toEqual(["19.05", "29.65", "43.41"]); });
  it("band edges", () => { expect(BAND_43).toEqual({ from: 117045, to: 150000 }); expect(BAND_29_FROM).toBe(58523); expect(Math.round(surtaxStart())).toBe(94901); });
  it("worked difference per $10,000", () => {
    expect([r0(10000 * RATE_43), r0(10000 * RATE_29), r0(10000 * RATE_19)]).toEqual([4341, 2965, 1905]);
    expect(r0(10000 * (RATE_43 - RATE_29))).toBe(1376);
    expect(r0(10000 * (RATE_43 - RATE_19))).toBe(2436);
  });
  it("text keeps the key caveats", () => {
    for (const t of ["same rate", "2029", "minimum", "T2205"]) expect(g17).toContain(t);
    expect(g17).not.toMatch(/<h2>\s*<\/h2>/);
  });
});
