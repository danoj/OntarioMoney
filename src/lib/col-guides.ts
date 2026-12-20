/**
 * Figures for the cost-of-living guides. Everything is worked out at build time from the same engine and
 * data the city pages use (couple, house of about 1,900 sq ft, two cars, renting or owning with 20% down),
 * so a guide's tables and charts can never disagree with the city pages. tests/col-guides-figures.test.ts
 * checks them against the figures in the approved drafts: if the data refreshes, that test fails and the
 * guide text is updated on purpose, not by accident.
 */
import { latestMunis, compareCities, cityCtxFor, standardAssessed } from "./cost-of-living";
import { costOfLiving, inputFor, defaultCars, sqftFor, households } from "./calc/cost-of-living";

export interface CityRow {
  slug: string; name: string; rate: number;
  rentTotal: number; rent2bed: number;
  ownTotal: number; price: number; mortgage: number; tax: number;
}
export interface TaxRow { slug: string; name: string; rate: number; tax400: number; price: number | null; illustrative: number | null; assessed: number; actual: number }

const sum = (l: { month: number }[]) => l.reduce((a, x) => a + x.month, 0);

/** The 19 cities with local rent and home-price data, at the default household. */
export function pricedCities(): CityRow[] {
  const munis = latestMunis();
  const h = households.couple;
  const people = { adults: h.adults, kids: h.kids, others: h.others, cars: defaultCars(h.adults), kidsInCare: 0 };
  return compareCities().map((c) => {
    const m = munis.find((x) => x.slug === c.slug)!;
    const ctx = cityCtxFor(m);
    const sel = { people, type: "house" as const, sqft: sqftFor("house", "average"), getAround: "car" as const, mode: "typical" as const };
    const rentIn = inputFor(ctx, { ...sel, tenure: "rent" });
    const ownIn = inputFor(ctx, { ...sel, tenure: "own" });
    const rent = costOfLiving(rentIn), own = costOfLiving(ownIn);
    const line = (r: typeof own, id: string) => r.lines.find((l) => l.id === id)?.month ?? 0;
    return { slug: c.slug, name: m.name, rate: m.rate, rentTotal: sum(rent.lines), rent2bed: rentIn.rent,
      ownTotal: sum(own.lines), price: ownIn.homePrice, mortgage: line(own, "mortgage"), tax: line(own, "propertyTax") };
  });
}

export const cheapestToRent = () => [...pricedCities()].sort((a, b) => a.rentTotal - b.rentTotal || a.name.localeCompare(b.name)).slice(0, 10);
export const cheapestToOwn = () => [...pricedCities()].sort((a, b) => a.ownTotal - b.ownTotal).slice(0, 10);
export const dearestToRent = () => [...pricedCities()].sort((a, b) => b.rentTotal - a.rentTotal).slice(0, 10);
export const dearestToOwn = () => [...pricedCities()].sort((a, b) => b.ownTotal - a.ownTotal).slice(0, 10);

/** Big cities for the property-tax guide: the 19 priced cities minus St Catharines and Brantford, plus Markham and Thunder Bay (rate only). */
export function bigCityTax(): TaxRow[] {
  const priced = pricedCities();
  const munis = latestMunis();
  const h = households.couple;
  const people = { adults: h.adults, kids: h.kids, others: h.others, cars: defaultCars(h.adults), kidsInCare: 0 };
  const slugs = ["markham", "vaughan", "toronto", "oakville", "burlington", "mississauga", "ottawa", "brampton", "kitchener", "hamilton", "waterloo", "guelph", "barrie", "kingston", "oshawa", "london", "greater-sudbury", "thunder-bay", "windsor"];
  return slugs.map((slug) => {
    const m = munis.find((x) => x.slug === slug)!;
    const p = priced.find((x) => x.slug === slug);
    // Average-sized house (couple, about 1,900 sq ft): the city's 2016 assessed value per dwelling times the house-type and size factors, as on the city pages.
    const inp = inputFor(cityCtxFor(m), { people, type: "house", sqft: sqftFor("house", "average"), tenure: "own", getAround: "car", mode: "typical" });
    return { assessed: Math.round(inp.assessedValue), actual: Math.round(inp.assessedValue * m.rate), slug, name: m.name, rate: m.rate, tax400: Math.round(m.rate * standardAssessed), price: p ? p.price : null, illustrative: p ? Math.round(Math.round(m.rate * 100000) / 100000 * p.price) : null };
  }).sort((a, b) => a.rate - b.rate);
}
