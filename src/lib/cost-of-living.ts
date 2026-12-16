/**
 * Cost of living: the municipality data (Ontario FIR) and the page defaults, in one place.
 * Used at build time by the pages and in the browser by the page script.
 */
import fir2025 from "../../data/cost-of-living/fir-2025.json";
import fir2024 from "../../data/cost-of-living/fir-2024.json";
import defaults from "../../data/cost-of-living/defaults.json";
import rates from "../../data/rates-2026.json";
import type { ColInput, HouseholdKind, Tenure, AssessedMode } from "./calc/cost-of-living";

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

/** "Average per household, 2016 MPAC base": residential assessment ÷ households. Rough by construction (apartment buildings count). */
export const typicalAssessed = (m: Muni) => (m.households ? Math.round(m.assessment / m.households) : standardAssessed);

export type MarketKey = keyof typeof defaults.market;
export interface CityDefaults { marketKey: MarketKey | null; transitKey: keyof typeof defaults.transit | null }

/** Starting inputs for one municipality and household. Anything we have no data for stays an editable estimate. */
export function startInput(m: Muni, hh: HouseholdKind, tenure: Tenure, mode: AssessedMode, c: CityDefaults): ColInput {
  const H = defaults.households[hh];
  const mk = c.marketKey ? defaults.market[c.marketKey] : null;
  const tr = c.transitKey ? defaults.transit[c.transitKey] : null;
  const price = mk ? mk.price : 0;
  return {
    tenure, getAround: "car",
    taxRate: m.rate,
    assessedValue: mode === "standard" ? standardAssessed : typicalAssessed(m),
    rent: mk ? (hh === "family" ? mk.rent3 : mk.rent2) : 0,
    homePrice: price, downPct: 0.2, mortgageRate: rates.housing.mortgageRate.rate, amortYears: rates.housing.defaults.amortYears,
    homeInsuranceYear: defaults.homeInsurance.perYear, maintenancePct: defaults.maintenancePct, tenantInsuranceMonth: defaults.tenantInsurance.perMonth,
    electricity: defaults.electricity.perMonth[hh], heat: defaults.heat.perMonth[hh], water: defaults.water.perMonth[hh],
    internet: defaults.internet.perMonth[hh], food: defaults.food.perMonth[hh],
    gasPrice: defaults.gas.pricePerLitre, litres: defaults.gas.litresPerVehicle, vehicles: H.vehicles, autoInsuranceYear: defaults.autoInsurance.perYear,
    transitPass: tr ? tr.pass : 0, adults: H.adults,
    childcareDay: defaults.childcare.perDay, childcareDays: defaults.childcare.daysPerMonth, childcareKids: hh === "family" ? defaults.childcare.kids : 0,
  };
}

/**
 * Which city pages are built. The reference build is Kitchener only; "all" turns on every municipality
 * (build order step 3, after Daniel approves the reference page).
 */
export const LAUNCH: string[] | "all" = ["kitchener"];
export const isLive = (slug: string) => LAUNCH === "all" || LAUNCH.includes(slug);

/** Which cities have the hand-collected market and transit data (Tier 2 and 3 style data; the CMHC and NRCan feeds come later). */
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
  return {
    rent: mk ? { kind: "published", source: mk.rentSource, asOf: "Oct 2026" } : { kind: "estimate", source: "No rent data for this city yet. Type your own.", asOf: "" },
    tenantIns: { kind: d.tenantInsurance.kind as "estimate", source: d.tenantInsurance.source, asOf: d.tenantInsurance.asOf },
    mortgage: { kind: "data", source: `Price × 80%, ${(mr.rate * 100).toFixed(2)}% (${mr.label}), 25 years`, asOf: mr.asOf },
    propertyTax: { kind: "data", source: `Ontario FIR ${m.year}: ${pctText(m.rate)} × assessed value (2016 MPAC base)`, asOf: `FIR ${m.year}` },
    homeIns: { kind: "published", source: `${d.homeInsurance.source}, $${d.homeInsurance.perYear.toLocaleString("en-CA")} a year`, asOf: d.homeInsurance.asOf },
    maintenance: { kind: "estimate", source: "1% of the home's price a year", asOf: "" },
    electricity: { kind: "estimate", source: d.electricity.source, asOf: d.electricity.asOf },
    heat: { kind: "estimate", source: `${d.heat.source} Range $${d.heat.range[0]} to $${d.heat.range[1]}.`, asOf: d.heat.asOf },
    water: { kind: "estimate", source: `${d.water.source} Range $${d.water.range[0]} to $${d.water.range[1]}.`, asOf: d.water.asOf },
    internet: { kind: "estimate", source: d.internet.source, asOf: d.internet.asOf },
    food: { kind: "estimate", source: d.food.source, asOf: d.food.asOf },
    gas: { kind: "estimate", source: d.gas.source, asOf: d.gas.asOf },
    autoIns: { kind: "published", source: `${d.autoInsurance.source}, $${d.autoInsurance.perYear.toLocaleString("en-CA")} a year per vehicle. Range $${d.autoInsurance.range[0].toLocaleString("en-CA")} to $${d.autoInsurance.range[1].toLocaleString("en-CA")}.`, asOf: d.autoInsurance.asOf },
    transit: tr ? { kind: "published", source: `${tr.name} monthly pass, one per adult`, asOf: tr.asOf } : { kind: "estimate", source: "No transit fare on file for this city. Type your own pass price.", asOf: "" },
    childcare: { kind: "published", source: d.childcare.source, asOf: d.childcare.asOf },
  };
}
