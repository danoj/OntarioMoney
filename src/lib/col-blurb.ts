/**
 * The short "about this place" paragraph on each cost of living city page.
 * Built only from numbers already on the site (Ontario FIR, gas survey, food basket, rents and prices where we hold them).
 * Every sentence is skipped if its number is missing, so nothing is ever made up.
 */
import { latestMunis, isLive, gasFor, foodFactorFor, pctText, type MuniYear } from "./cost-of-living";
import type { Ctx } from "./calc/cost-of-living";

const liveRates = () => latestMunis().filter((m) => isLive(m.slug)).map((m) => m.rate).sort((a, b) => a - b);
export const medianRate = () => { const r = liveRates(); const n = r.length; return n % 2 ? r[(n - 1) / 2] : (r[n / 2 - 1] + r[n / 2]) / 2; };

const ordinal = (n: number) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const $ = (n: number) => "$" + Math.round(n).toLocaleString("en-CA");
const roundPop = (n: number) => (n >= 100000 ? Math.round(n / 10000) * 10000 : n >= 10000 ? Math.round(n / 1000) * 1000 : n >= 1000 ? Math.round(n / 100) * 100 : n);
const the = (kind: string) => (kind === "City" || kind === "Town" || kind === "Village" || kind === "Township" ? kind.toLowerCase() : "municipality");

export function cityBlurb(m: MuniYear, ctx: Ctx, houseAssessed: number): string[] {
  const out: string[] = [];
  const all = liveRates(), n = all.length, med = medianRate();
  const region = `${m.region} Ontario`;
  // 1. Who and where
  let s1 = `${m.name} is a ${the(m.kind)} in ${region}${m.upperTier ? `, in ${m.upperTier}` : ""}`;
  if (m.population) s1 += `, with about ${roundPop(m.population).toLocaleString("en-CA")} people${m.households ? ` in ${Math.round(m.households / 100) * 100 >= 1000 ? (Math.round(m.households / 100) * 100).toLocaleString("en-CA") : m.households.toLocaleString("en-CA")} households` : ""}`;
  out.push(s1 + ".");
  // 2. Property tax against the rest of Ontario
  const rank = all.filter((r) => r < m.rate).length + 1; // 1 = lowest rate
  const diff = (m.rate - med) / med;
  const where = Math.abs(diff) < 0.03 ? "close to the middle of" : diff < 0 ? `${Math.round(-diff * 100)}% below the middle of` : `${Math.round(diff * 100)}% above the middle of`;
  out.push(`Its ${m.year} residential property tax rate is ${pctText(m.rate, 2)}, ${where} the ${n} Ontario places we cover (${pctText(med, 2)}). That is the ${rank <= n / 2 ? ordinal(rank) + " lowest" : ordinal(n - rank + 1) + " highest"} of the ${n}.`);
  // 3. What that means in dollars, and who gets it
  const pieces = [`$${Math.round(m.split.municipal / m.rate * 100)} to the ${m.upperTier ? "town or city" : "municipality"}`];
  if (m.split.upper > 0) pieces.push(`$${Math.round(m.split.upper / m.rate * 100)} to ${m.upperTier ?? "the county or region"}`);
  pieces.push(`$${Math.round(m.split.education / m.rate * 100)} to schools`);
  out.push(`On a house assessed at about ${$(houseAssessed)}, that rate comes to roughly ${$(m.rate * houseAssessed)} a year in property tax. Of every $100 of that tax, ${pieces.join(", ")}.`);
  // 4. Rent and mortgage (only where we hold prices and rents)
  if (ctx.market) {
    const rent = ctx.market.rentByBedrooms["2"], house = ctx.market.pricesByType.house;
    out.push(`Rent for a two-bedroom starts around ${$(rent)} a month, and a typical house sells for about ${$(house)} (asking rents, Nov 2026).`);
  } else {
    out.push(`We do not yet hold local rents or home prices for ${m.name}, so the page leaves rent and mortgage for you to fill in.`);
  }
  // 5. Getting around and groceries
  const g = gasFor(m), f = foodFactorFor(m.slug, m.upperTier);
  let s5 = `Regular gasoline is about $${(g.cents / 100).toFixed(2)} a litre (${g.label})`;
  if (f.unit) s5 += `, and groceries run about ${Math.round(f.factor * 100)}% of the Ontario average in the ${f.unit} public health unit`;
  out.push(s5 + ".");
  return out;
}
