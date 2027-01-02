/**
 * Figures for the three tax-season guides (TFSA limit 2027, FHSA, Ontario brackets 2027), worked out from the same
 * engines the calculators use (src/lib/calc/tfsa.ts, fhsa.ts) and a frozen copy of the 2027 limits and brackets
 * (data/tax-season-guides-snapshot.json), never a live rates file, so the January 1 tax-year switch cannot change a guide
 * by accident. tests/tax-season-guides-figures.test.ts pins every figure to the approved text.
 */
import snap from "../../data/tax-season-guides-snapshot.json";
import { tfsaRoom } from "./calc/tfsa";
import { fhsaTimeline } from "./calc/fhsa";

const Y27 = snap.y2027, Y26 = snap.y2026;

// ---- Guide 13: TFSA limit 2027 ----
export const TFSA_LIMITS: Record<string, number> = Y27.registered.tfsaLimitsByYear;
export const TFSA_2027 = Y27.registered.tfsaAnnualLimit;
export const TFSA_2026 = Y26.registered.tfsaAnnualLimit;
export const TFSA_CUM_2026 = Y26.registered.tfsaCumulativeSince2009;
export const TFSA_CUM_2027 = Y27.registered.tfsaCumulativeSince2009;
/** Annual limits grouped into runs of equal years, for the table. */
export function tfsaRuns() {
  const out: { from: number; to: number; limit: number }[] = [];
  for (const y of Object.keys(TFSA_LIMITS).map(Number).sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last.limit === TFSA_LIMITS[y] && last.to === y - 1) last.to = y; else out.push({ from: y, to: y, limit: TFSA_LIMITS[y] });
  }
  return out;
}
/** Room on January 1, 2027 for someone who turned 18 in `year18` and never contributed. */
export function tfsaExample(year18: number) {
  const r = tfsaRoom({ birthYear: year18 - 18, residentSince: 0, year: 2027, contributedBefore: 0, withdrawnBefore: 0, contributedThisYear: 0, withdrawnThisYear: 0 }, TFSA_LIMITS);
  return { total: r.roomJan1, terms: r.rows.filter((x) => x.earned).map((x) => x.limit) };
}

// ---- Guide 14: FHSA ----
export const FHSA = Y27.registered.fhsa;
const L = { annual: FHSA.annual, lifetime: FHSA.lifetime, carryMax: FHSA.carryMax, maxYears: FHSA.maxYears };
/** Room in 2027 for an FHSA opened in 2026 after contributing `in2026` that year. */
export const fhsaRoom2027 = (in2026: number) => fhsaTimeline(2026, { 2026: in2026 }, 2027, L)[1].room;
/** Most you could have put in by the end of each year 2027..2031 if you contribute the full room every year. */
export function fhsaBuild(openYear: number, toYear = 2031) {
  const contrib: Record<number, number> = {};
  for (let y = openYear; y <= toYear; y++) contrib[y] = 99999;
  return fhsaTimeline(openYear, contrib, toYear, L).filter((r) => r.year >= 2027).map((r) => ({ year: r.year, total: r.cumulative }));
}

// ---- Guide 15: brackets ----
export interface Bracket { upTo: number | null; rate: number }
export const FED = { y26: Y26.federal.brackets as Bracket[], y27: Y27.federal.brackets as Bracket[], bpa26: Y26.federal.basicPersonalAmount.max, bpa27: Y27.federal.basicPersonalAmount.max };
export const ON = { y26: Y26.ontario.brackets as Bracket[], y27: Y27.ontario.brackets as Bracket[], bpa27: Y27.ontario.basicPersonalAmount, surtax27: Y27.ontario.surtax };
/** Top combined marginal rate: top federal rate plus the top Ontario rate with both surtaxes (20% + 36%). */
export const topCombined = () => {
  const fed = FED.y27[FED.y27.length - 1].rate, on = ON.y27[ON.y27.length - 1].rate;
  const s = ON.surtax27.reduce((a, x) => a + x.rate, 0);
  return fed + on * (1 + s);
};

// ---- Guide 15: combined marginal rates (federal + Ontario with surtax), ordinary income, 2027 ----
const OCR = 0.0505; // Ontario non-refundable credit rate (the lowest Ontario rate)
const bt = (x: number, br: Bracket[]) => {
  let t = 0, lo = 0;
  for (const b of br) { const hi = b.upTo ?? 1e12; if (x > lo) t += (Math.min(x, hi) - lo) * b.rate; lo = hi; }
  return t;
};
const fedBpa = (x: number) => {
  const m = Y27.federal.basicPersonalAmount;
  if (x <= m.phaseOutFrom) return m.max; if (x >= m.phaseOutTo) return m.min;
  return m.max - ((m.max - m.min) * (x - m.phaseOutFrom)) / (m.phaseOutTo - m.phaseOutFrom);
};
const fedTax = (x: number) => Math.max(0, bt(x, FED.y27) - fedBpa(x) * Y27.federal.creditRate);
const onBasic = (x: number) => Math.max(0, bt(x, ON.y27) - ON.bpa27 * OCR);
const onTax = (x: number) => { const b = onBasic(x); return b + ON.surtax27.reduce((a, t) => a + Math.max(0, b - t.over) * t.rate, 0); };
const solve = (f: (x: number) => number, target: number) => { let lo = 0, hi = 400000; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(m) < target) lo = m; else hi = m; } return hi; };
const rate = (x: number) => fedTax(x + 1) - fedTax(x) + onTax(x + 1) - onTax(x);

export interface Band { exact: number; from: number; to: number | null; combined: number; fedRate: number; onBasicRate: number; surtaxTiers: 0 | 1 | 2; onPart: number }
/** Income where the Ontario surtax starts (first tier, second tier), assuming only the basic personal amounts. */
// Published start points (TaxTips 2027 combined table, matches the CRA payroll thresholds): $96,892 and $114,166.
// Our own solve gives $96,892 and $114,163 (a $3 difference from rounding in the credit); the page shows the published figures.
export const surtaxStarts = () => [96892, 114166];
export const surtaxStartsSolved = () => ON.surtax27.map((t) => Math.round(solve(onBasic, t.over)));
export function combinedBands(): Band[] {
  const cuts = [...new Set([...FED.y27, ...ON.y27].map((b) => b.upTo).filter((v): v is number => v !== null).concat(surtaxStarts()))].sort((a, b) => a - b);
  const solved = surtaxStartsSolved();
  const starts = [0, ...cuts];
  return starts.map((from, i) => {
    const to = cuts[i] ?? null;
    const mid = to === null ? from + 1000 : from + (to - from) / 2;
    const f = FED.y27.find((b) => b.upTo === null || mid < b.upTo)!.rate;
    const o = ON.y27.find((b) => b.upTo === null || mid < b.upTo)!.rate;
    const basic = onBasic(mid), tiers = ON.surtax27.filter((t) => basic > t.over).length as 0 | 1 | 2;
    const sur = ON.surtax27.slice(0, tiers).reduce((a, t) => a + t.rate, 0);
    return { exact: rate(mid), from, to, combined: Math.round(rate(mid) * 1e4) / 1e4, fedRate: f, onBasicRate: o, surtaxTiers: tiers, onPart: o * (1 + sur) };
  });
}
/** Surtax on an example amount of basic Ontario tax. */
export const surtaxOn = (basicTax: number) => ON.surtax27.map((t) => Math.max(0, basicTax - t.over) * t.rate);
/** Combined marginal rates on Canadian dividends for a given ordinary-income combined rate parts (grossed up; Ontario surtax before dividend credits). */
export function dividendRate(fedOrd: number, onOrd: number, surtaxMult: number, kind: "eligible" | "other") {
  const g = kind === "eligible" ? 1.38 : 1.15;
  // 2027 credit rates. Eligible: federal 15.0198%, Ontario 10% of the grossed-up amount (reproduces TaxTips' -8.24% and 39.34%).
  // Non-eligible: federal 9.0301%; Ontario 1.9863% from 2027 (was 2.9863%), per the 2026 Ontario Budget annex and Ontario's dividend tax credit page. Reproduces TaxTips' 2027 table (9.24% and 48.89%).
  const fedCredit = kind === "eligible" ? 0.150198 : 0.090301, onCredit = kind === "eligible" ? 0.1 : 0.019863;
  return g * fedOrd - g * fedCredit + g * onOrd * surtaxMult - g * onCredit;
}
