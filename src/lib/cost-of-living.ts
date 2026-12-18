/**
 * Cost of living: the municipality data (Ontario FIR) and the page defaults, in one place.
 * Used at build time by the pages. The browser gets only a small slice of it (see `ctxFor`).
 */
import fir2025 from "../../data/cost-of-living/fir-2025.json";
import fir2024 from "../../data/cost-of-living/fir-2024.json";
import defaults from "../../data/cost-of-living/defaults.json";
import gas from "../../data/cost-of-living/gas.json";
import rates from "../../data/rates-2027.json";
import { assessedPerDwelling, type Ctx } from "./calc/cost-of-living";

export interface Muni {
  id: string; name: string; kind: string; slug: string; tier: "LT" | "ST";
  region: string; upperTier: string | null; population: number | null; households: number | null;
  assessment: number; taxes: number; rate: number;
  split: { municipal: number; upper: number; education: number };
  updated: string;
}
export interface MuniYear extends Muni { year: number }
interface Fir { year: number; count: number; municipalities: Muni[] }

/** FIR years we hold, newest first. */
export const firYears: Fir[] = ([fir2025, fir2024] as unknown as Fir[]).sort((a, b) => b.year - a.year);

/** Each municipality, using its newest filed year (2025 returns arrive through the year, so some are still on 2024). */
export function latestMunis(): MuniYear[] {
  const seen = new Map<string, MuniYear>();
  for (const f of firYears) for (const m of f.municipalities) if (!seen.has(m.id)) seen.set(m.id, { ...m, year: f.year });
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Rankings use the newest year with at least 90% of municipalities filed (spec rule). */
export function rankingYear(): { year: number; share: number } {
  const max = Math.max(...firYears.map((f) => f.count));
  const full = firYears.find((f) => f.count / max >= 0.9) ?? firYears[firYears.length - 1];
  return { year: full.year, share: full.count / max };
}

export const standardAssessed = defaults.standardAssessedValue;
export const dwellingShare = defaults.dwelling.dwellingShare;

export type MarketKey = keyof typeof defaults.market;
export interface CityDefaults { marketKey: MarketKey | null; transitKey: keyof typeof defaults.transit | null }

/** Everything the page needs to start, for one municipality. */
export function ctxFor(m: Muni, c: CityDefaults): Ctx {
  const mk = c.marketKey ? defaults.market[c.marketKey] : null;
  const tr = c.transitKey ? defaults.transit[c.transitKey] : null;
  return {
    taxRate: m.rate,
    assessedPerDwelling: assessedPerDwelling(m.assessment, m.households),
    standardAssessed,
    market: mk ? { pricesByType: mk.pricesByType, rentByBedrooms: mk.rentByBedrooms } : null,
    transitPass: tr ? tr.pass : 0,
    mortgageRate: rates.housing.mortgageRate.rate, amortYears: rates.housing.defaults.amortYears,
    foodFactor: foodFactorFor(m.slug, m.upperTier).factor,
    gasPrice: gasFor(m).cents / 100,
  };
}

/** Counties that sit (almost) wholly inside one public health unit, so their towns take that unit's food basket cost. */
const UPPER_UNIT: Record<string, string> = {
  Waterloo: "Region of Waterloo", Middlesex: "Middlesex-London", Simcoe: "Simcoe Muskoka", Muskoka: "Simcoe Muskoka", Durham: "Durham",
  York: "York", Peel: "Peel", Halton: "Halton", Essex: "Windsor-Essex", Dufferin: "Wellington-Dufferin-Guelph", Wellington: "Wellington-Dufferin-Guelph",
  Peterborough: "Peterborough", Frontenac: "Kingston, Frontenac, Lennox and Addington", "Lennox and Addington": "Kingston, Frontenac, Lennox and Addington",
  "Prescott and Russell": "Eastern Ontario", "Stormont, Dundas and Glengarry": "Eastern Ontario",
};

/** Food price index for a municipality: its public health unit's Nutritious Food Basket against the Ontario average. 1 where we have no unit. */
export function foodFactorFor(slug: string, upperTier: string | null = null): { factor: number; unit: string | null } {
  const unit = (defaults.nfb.unitFor as Record<string, string>)[slug] ?? (upperTier ? UPPER_UNIT[upperTier] ?? null : null);
  const cost = unit ? (defaults.nfb.byUnit as Record<string, number>)[unit] : undefined;
  return cost ? { factor: cost / defaults.nfb.provincial, unit } : { factor: 1, unit: null };
}

/**
 * Which city pages are built: every municipality with usable data (a filed return, at least 200 households,
 * a sensible rate). Smaller ones are left out because a handful of homes makes the averages meaningless.
 */
export const LAUNCH: string[] | "all" = "all";
const validSlugs = new Set(latestMunis().filter((m) => m.households !== null && m.households >= 200 && m.rate > 0 && m.rate < 0.1 && m.assessment > 0).map((m) => m.slug));
export const isLive = (slug: string) => (LAUNCH === "all" ? validSlugs.has(slug) : LAUNCH.includes(slug));

/** Which cities have the hand-collected market and transit data (the CMHC and NRCan feeds come later). */
export const cityData: Record<string, CityDefaults> = {
  kitchener: { marketKey: "kitchener", transitKey: "kitchener" },
};
export const cityDataFor = (slug: string): CityDefaults => cityData[slug] ?? { marketKey: null, transitKey: null };

export const pctText = (r: number, d = 3) => (r * 100).toFixed(d) + "%";

export interface LineMeta { kind: "published" | "data" | "estimate"; source: string; asOf: string }
/** Source, date and kind for every line, shown in small print beside the amount. */
export function lineMeta(m: MuniYear, c: CityDefaults): Record<string, LineMeta> {
  const d = defaults, mk = c.marketKey ? d.market[c.marketKey] : null, tr = c.transitKey ? d.transit[c.transitKey] : null;
  const mr = rates.housing.mortgageRate;
  const est = (source: string, asOf = d.dwelling.asOf): LineMeta => ({ kind: "estimate", source, asOf });
  return {
    rent3: mk ? { kind: "estimate", source: "Three-bedroom rent is our estimate: the 2-bedroom asking rent × 1.22 (the Ontario ratio). Asking rent, not rent paid.", asOf: mk.rentAsOf } : { kind: "estimate", source: "No rent data for this city yet. Type your own.", asOf: "" },
    rent: mk ? { kind: "published", source: mk.rentSource + " Asking rents, not rents paid.", asOf: mk.rentAsOf } : { kind: "estimate", source: "No rent data for this city yet. Type your own.", asOf: "" },
    tenantIns: est(d.tenantInsurance.source, d.tenantInsurance.asOf),
    mortgage: { kind: "data", source: `Price × 80% (20% down), 25 years, at ${(mr.rate * 100).toFixed(2)}%, the lowest advertised 5-year fixed rate (an insured-mortgage rate; with 20% down, lenders may quote a different one)`, asOf: mr.asOf },
    propertyTax: { kind: "data", source: `Ontario FIR ${m.year}: ${pctText(m.rate)} × assessed value (2016 base)`, asOf: `FIR ${m.year}` },
    homeIns: { kind: "published", source: `${d.homeInsurance.source}, $${d.homeInsurance.perYear.toLocaleString("en-CA")} a year`, asOf: d.homeInsurance.asOf },
    condo: est("Floor area × typical fee per square foot"),
    maintenance: est("A share of the home's price a year: 1% house, 0.8% townhouse, 0.3% condo"),
    electricity: est(`Scales with people and floor area. OEB tiered price 11.2 c/kWh (Nov 1, 2026) behind it. Delivery varies by distributor.`),
    heat: est(`Scales with floor area and the kind of home.`),
    water: est(`Scales with people, plus a yard allowance for houses and townhouses. Set by each municipality.`),
    internet: est(d.internet.source, d.internet.asOf),
    food: foodMeta(m.slug, m.upperTier),
    kidsClothing: { kind: "published", source: d.children.source, asOf: d.children.asOf },
    kidsSchool: { kind: "published", source: "Recreation and school supplies combined: $1,320 a year per child (MoneySense 2023). See Methodology.", asOf: d.children.asOf },
    kidsCare: { kind: "published", source: "Personal care $330 and health care $320 a year per child (MoneySense 2023).", asOf: d.children.asOf },
    gas: gasMeta(m),
    autoIns: { kind: "published", source: `${d.autoInsurance.source}, $${d.autoInsurance.perYear.toLocaleString("en-CA")} a year per vehicle. Range $${d.autoInsurance.range[0].toLocaleString("en-CA")} to $${d.autoInsurance.range[1].toLocaleString("en-CA")}.`, asOf: d.autoInsurance.asOf },
    transit: tr ? { kind: "published", source: `${tr.name} monthly pass, one per adult`, asOf: tr.asOf } : { kind: "estimate", source: "No transit fare on file for this city. Type your own pass price.", asOf: "" },
    childcare: { kind: "published", source: d.childcare.source, asOf: d.childcare.asOf },
  };
}


/** The context a city page starts with: its own data, plus the benchmark market prices for the larger cities that have no detailed data. */
export function cityCtxFor(m: Muni): Ctx {
  const base = ctxFor(m, cityDataFor(m.slug));
  if (base.market) return base;
  const bench = compareCities().find((c) => c.slug === m.slug && c.basis === "benchmark");
  return bench ? { ...base, market: bench.ctx.market } : base;
}

// ---------- Cities that can be compared ----------

/** Rates and prices the site already tracks for 19 Ontario markets (data/rates-2027.json), matched to FIR municipalities. */
const MARKET_TO_FIR: Record<string, string> = {
  toronto: "toronto", ottawa: "ottawa", hamilton: "hamilton", london: "london", barrie: "barrie", brampton: "brampton", brantford: "brantford",
  burlington: "burlington", guelph: "guelph", kingston: "kingston", mississauga: "mississauga", oakville: "oakville", oshawa: "oshawa",
  stcatharines: "st-catharines", sudbury: "greater-sudbury", vaughan: "vaughan", waterloo: "waterloo", windsor: "windsor",
};
// Waterloo Region ratios, used to turn one benchmark price and a 2-bedroom rent into prices by home type and rent by bedrooms.
const kw = defaults.market.kitchener;
const PRICE_RATIO = { apartment: kw.pricesByType.apartment / 607100, townhouse: kw.pricesByType.townhouse / 607100, house: kw.pricesByType.house / 607100 };
const RENT_1BED = kw.rentByBedrooms["1"] / kw.rentByBedrooms["2"];

export interface CompareCity { slug: string; name: string; ctx: Ctx; hasTransit: boolean; live: boolean; basis: "detailed" | "benchmark"; year: number; rate: number; marketNote: string }

/** Every city the compare page offers: Kitchener (full data) plus the benchmark markets. Grows as the data feeds do. */
export function compareCities(): CompareCity[] {
  const munis = latestMunis();
  const out: CompareCity[] = [];
  const k = munis.find((m) => m.slug === "kitchener")!;
  out.push({ slug: "kitchener", name: "Kitchener", ctx: ctxFor(k, cityDataFor("kitchener")), hasTransit: true, live: isLive("kitchener"), basis: "detailed", year: k.year, rate: k.rate,
    marketNote: "Kitchener: home prices by type and rents by bedrooms from Nov 2026 data, Grand River Transit pass." });
  for (const c of rates.housing.cities) {
    const slug = MARKET_TO_FIR[c.id]; if (!slug) continue;
    const m = munis.find((x) => x.slug === slug); if (!m) continue;
    const ctx: Ctx = {
      ...ctxFor(m, { marketKey: null, transitKey: null }),
      market: {
        pricesByType: { apartment: Math.round(c.price * PRICE_RATIO.apartment), townhouse: Math.round(c.price * PRICE_RATIO.townhouse), house: Math.round(c.price * PRICE_RATIO.house) },
        rentByBedrooms: { "1": Math.round((c.rent2 ?? c.rent) * RENT_1BED), "2": c.rent2 ?? c.rent, "3": c.rent },
      },
      transitPass: 0,
    };
    out.push({ slug, name: m.name, ctx, hasTransit: false, live: isLive(slug), basis: "benchmark", year: m.year, rate: m.rate,
      marketNote: `${m.name}: ${c.priceAsOf} benchmark home price and ${c.rentAsOf} rent, split by home type and bedrooms with Waterloo Region ratios. No transit pass price on file yet.` });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function foodMeta(slug: string, upperTier: string | null): LineMeta {
  const f = foodFactorFor(slug, upperTier);
  return f.unit
    ? { kind: "data", source: `Statistics Canada average household food spending, scaled to household size and to ${f.unit} public health unit food prices (${Math.round(f.factor * 100)}% of the Ontario average, Public Health Ontario Nutritious Food Basket 2024). Restaurants not included.`, asOf: "2023 and 2024" }
    : { kind: "estimate", source: defaults.food.source + " No area price data for this municipality yet.", asOf: defaults.food.asOf };
}


// ---------- Gasoline by city ----------

type GasKey = keyof typeof gas.cents;
/** Ontario's fuel survey covers 13 cities. A city in the list gets its own price. */
const GAS_DIRECT: Record<string, GasKey> = {
  ottawa: "ottawa", toronto: "toronto", windsor: "windsor", london: "london", peterborough: "peterborough", "st-catharines": "stcatharines",
  "greater-sudbury": "sudbury", "sault-ste-marie": "sault", "thunder-bay": "thunderbay", "north-bay": "northbay", timmins: "timmins", kenora: "kenora", "parry-sound": "parrysound",
};
/** Cities in the Toronto or Niagara commuter area, close enough to use that city's price (labelled as such). */
const GAS_NEAREST: Record<string, GasKey> = {
  mississauga: "toronto", brampton: "toronto", vaughan: "toronto", markham: "toronto", "richmond-hill": "toronto", oakville: "toronto", burlington: "toronto", oshawa: "toronto", pickering: "toronto", ajax: "toronto", whitby: "toronto",
  hamilton: "stcatharines", "niagara-falls": "stcatharines", welland: "stcatharines",
};
const GAS_NAMES: Record<GasKey, string> = { ottawa: "Ottawa", toronto: "Toronto", windsor: "Windsor", london: "London", peterborough: "Peterborough", stcatharines: "St. Catharines", sudbury: "Sudbury", sault: "Sault Ste. Marie",
  thunderbay: "Thunder Bay", northbay: "North Bay", timmins: "Timmins", kenora: "Kenora", parrysound: "Parry Sound", southern: "Southern Ontario", northern: "Northern Ontario", ontario: "Ontario" };

export interface GasPrice { cents: number; label: string; kind: "direct" | "nearest" | "average" }
/** Gasoline price for a municipality: its own survey price, the nearest surveyed city's, or the southern or northern Ontario average. */
export function gasFor(m: { slug: string; region: string }): GasPrice {
  const c = gas.cents as Record<string, number>;
  const direct = GAS_DIRECT[m.slug], near = GAS_NEAREST[m.slug];
  if (direct && c[direct]) return { cents: c[direct], label: `${GAS_NAMES[direct]} price`, kind: "direct" };
  if (near && c[near]) return { cents: c[near], label: `nearest surveyed city, ${GAS_NAMES[near]}`, kind: "nearest" };
  const north = m.region === "Northeastern" || m.region === "Northwestern";
  const key: GasKey = north ? "northern" : "southern";
  return { cents: c[key], label: `${GAS_NAMES[key]} average, no survey in this city`, kind: "average" };
}

function gasMeta(m: MuniYear): LineMeta {
  const g = gasFor(m);
  return { kind: "data", source: `Price: regular gasoline $${(g.cents / 100).toFixed(3)} a litre (${g.label}), average of the last four weekly surveys, Government of Ontario Fuels Price Survey. Litres: our assumption of 100 a car a month.`, asOf: `week of ${gas.asOf}` };
}
