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
