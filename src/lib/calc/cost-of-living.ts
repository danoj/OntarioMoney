/**
 * Cost of living: one household's monthly bill in one Ontario municipality.
 * Pure maths, no browser code. Every line is editable on the page; this file works out the totals
 * and the "smart" estimates that scale with the kind of home and its size.
 */
import { paymentFor } from "./mortgage";
import defaults from "../../../data/cost-of-living/defaults.json";

export type HouseholdKind = "single" | "couple" | "family";
export type Tenure = "rent" | "own";
export type GetAround = "car" | "transit";
export type AssessedMode = "typical" | "standard" | "custom";
export type DwellingType = "apartment" | "townhouse" | "house";
export type DwellingSize = "small" | "average" | "large";

export interface Household { label: string; adults: number; kids: number; others: number }
/** Who lives in the home. "others" are parents or other relatives. */
export interface People { adults: number; kids: number; others: number; cars: number; kidsInCare: number }
export const peopleCount = (p: Pick<People, "adults" | "kids" | "others">) => p.adults + p.kids + p.others;
/** Cars when the visitor hasn't said: one for one adult, two for two or more. */
export const defaultCars = (adults: number) => (adults >= 2 ? defaults.carsFor.twoOrMoreAdults : defaults.carsFor.oneAdult);
/** Children in licensed child care when the visitor hasn't said. */
export const defaultInCare = (kids: number) => Math.min(kids, 1);
/** Food: adult equivalents, OECD-modified (first adult 1, each other adult or relative 0.5, each child 0.3). */
export const foodUnits = (p: Pick<People, "adults" | "kids" | "others">) => {
  const w = defaults.food.weights;
  return (p.adults > 0 ? w.firstAdult : 0) + w.otherAdultOrRelative * (Math.max(0, p.adults - 1) + p.others) + w.child * p.kids;
};
const DW = defaults.dwelling;
export const households = defaults.households as Record<HouseholdKind, Household>;
export const dwellingTypes = DW.types;
export const dwellingSizes = DW.sizes as Record<DwellingSize, string>;
/** Default dwelling for a household until the visitor picks one. */
export const defaultType = (hh: HouseholdKind): DwellingType => (hh === "single" ? "apartment" : "house");
export const sqftFor = (type: DwellingType, size: DwellingSize) => DW.types[type].sqft[size];

export interface ColInput {
  tenure: Tenure;
  getAround: GetAround;
  // Property tax
  taxRate: number;               // effective residential rate, all levies (e.g. 0.013567)
  assessedValue: number;         // 2016 MPAC-base assessed value the rate is applied to
  // Housing
  rent: number;                  // monthly
  homePrice: number;
  downPct: number;
  mortgageRate: number;          // annual, semi-annual compounding (Canadian convention)
  amortYears: number;
  homeInsuranceYear: number;
  maintenancePct: number;        // of price, per year
  tenantInsuranceMonth: number;
  condoFee: number;              // monthly, owners of apartments and condos
  // Everyday
  electricity: number; heat: number; water: number; internet: number; food: number;
  // Getting around
  gasPrice: number; litres: number; vehicles: number; autoInsuranceYear: number;
  transitPass: number; adults: number;
  // Childcare
  childcareDay: number; childcareDays: number; childcareKids: number;
  // Children
  kids: number; kidsClothing: number; kidsSchoolActivities: number; kidsCare: number;
}

export type GroupId = "housing" | "utilities" | "food" | "transport" | "children" | "other";
export interface Line { id: string; label: string; group: GroupId; month: number }
export interface ColResult { lines: Line[]; groups: { id: GroupId; label: string; month: number; share: number; pct: number }[]; month: number; year: number }

export const GROUP_LABELS: Record<GroupId, string> = {
  housing: "Housing", utilities: "Utilities and phone", food: "Food", transport: "Getting around", children: "Children", other: "Your additions",
};

export const propertyTaxYear = (rate: number, assessed: number) => rate * assessed;

// ---------- Smart estimates: scale with the kind of home and its size ----------

export interface Estimates {
  sqft: number; persons: number;
  heat: number; electricity: number; water: number; condoFee: number;
  valueFactor: number; sizeFactor: number; maintPct: number;
  work: { heat: string; electricity: string; water: string; condo: string; value: string };
}
const $0 = (n: number) => "$" + Math.round(n).toLocaleString("en-CA");
const sq = (n: number) => Math.round(n).toLocaleString("en-CA");

export function estimates(type: DwellingType, sqft: number, persons: number): Estimates {
  const T = DW.types[type];
  const avg = T.sqft.average;
  const sizeFactor = Math.pow(Math.max(sqft, 1) / avg, DW.valueSizeExponent);
  const heat = sqft * DW.heatPerSqftMonth * T.heatFactor;
  const electricity = DW.elecBaseMonth + DW.elecPerPersonMonth * persons + sqft * DW.elecPerSqftMonth * T.elecFactor;
  const water = DW.waterBaseMonth + DW.waterPerPersonMonth * persons + T.yardWater;
  const condoFee = T.condoFees ? sqft * DW.condoFeePerSqftMonth : 0;
  const ppl = `${persons} ${persons === 1 ? "person" : "people"}`;
  return {
    sqft, persons, heat, electricity, water, condoFee, valueFactor: T.valueFactor, sizeFactor, maintPct: T.maintPct,
    work: {
      heat: `${sq(sqft)} sq ft × $${DW.heatPerSqftMonth} a sq ft a month × ${T.heatFactor} (${T.label.toLowerCase()}: ${T.heatFactor < 1 ? "shared walls lose less heat" : "the most outside wall"}) = ${$0(heat)} a month. Half the floor area means about half the heat.`,
      electricity: `${$0(DW.elecBaseMonth)} base + ${$0(DW.elecPerPersonMonth)} × ${ppl} + ${sq(sqft)} sq ft × $${DW.elecPerSqftMonth} × ${T.elecFactor} = ${$0(electricity)} a month.`,
      water: `${$0(DW.waterBaseMonth)} base + ${$0(DW.waterPerPersonMonth)} × ${ppl}${T.yardWater ? ` + ${$0(T.yardWater)} for the yard` : " (no yard)"} = ${$0(water)} a month.`,
      condo: T.condoFees ? `${sq(sqft)} sq ft × $${DW.condoFeePerSqftMonth} = ${$0(condoFee)} a month. Some condo fees include heat or water.` : "",
      value: `${T.label} factor ${T.valueFactor} × size factor ${sizeFactor.toFixed(2)} (${sq(sqft)} sq ft against ${sq(avg)} typical, to the power ${DW.valueSizeExponent}) = ${(T.valueFactor * sizeFactor).toFixed(2)}× the city's average home`,
    },
  };
}

/** What a city needs to start a page. Built on the server, used in the browser too. */
export interface Ctx {
  taxRate: number;
  /** 2016-base assessed value of an average residential dwelling in the city. */
  assessedPerDwelling: number;
  standardAssessed: number;
  market: { pricesByType: Record<DwellingType, number>; rentByBedrooms: Record<"1" | "2" | "3", number> } | null;
  transitPass: number;
  mortgageRate: number; amortYears: number;
  /** Area food prices against the Ontario average (1 = average), from the Nutritious Food Basket. */
  foodFactor: number;
  /** Regular gasoline, dollars a litre, for the city (or its nearest surveyed area). */
  gasPrice: number;
}
export interface Selection { people: People; type: DwellingType; sqft: number; tenure: Tenure; getAround: GetAround; mode: AssessedMode }

/** Bedrooms to rent: one for one person, two for a couple, three once there are children or relatives. */
export const bedrooms = (p: Pick<People, "adults" | "kids" | "others">): "1" | "2" | "3" => (peopleCount(p) <= 1 ? "1" : peopleCount(p) === 2 ? "2" : "3");

/** Average residential dwelling's 2016 assessed value: residential assessment ÷ (households × share living in the residential class). */
export const assessedPerDwelling = (assessment: number, households: number | null) =>
  households ? Math.round(assessment / (households * DW.dwellingShare)) : 0;

export function inputFor(c: Ctx, s: Selection): ColInput {
  const P = s.people;
  const e = estimates(s.type, s.sqft, peopleCount(P));
  const mul = e.valueFactor * e.sizeFactor;
  return {
    tenure: s.tenure, getAround: s.getAround,
    taxRate: c.taxRate, assessedValue: s.mode === "standard" ? c.standardAssessed : c.assessedPerDwelling * mul,
    rent: c.market ? c.market.rentByBedrooms[bedrooms(P)] : 0,
    homePrice: c.market ? Math.round((c.market.pricesByType[s.type] * e.sizeFactor) / 1000) * 1000 : 0,
    downPct: 0.2, mortgageRate: c.mortgageRate, amortYears: c.amortYears,
    homeInsuranceYear: defaults.homeInsurance.perYear, maintenancePct: e.maintPct, tenantInsuranceMonth: defaults.tenantInsurance.perMonth,
    condoFee: Math.round(e.condoFee),
    electricity: Math.round(e.electricity), heat: Math.round(e.heat), water: Math.round(e.water),
    internet: defaults.internet.homeMonth + defaults.internet.phonePerAdultMonth * (P.adults + P.others),
    food: Math.round(defaults.food.perUnitMonth * foodUnits(P) * c.foodFactor),
    gasPrice: c.gasPrice, litres: defaults.gas.litresPerVehicle, vehicles: P.cars, autoInsuranceYear: defaults.autoInsurance.perYear,
    transitPass: c.transitPass, adults: P.adults + P.others,
    kids: P.kids, kidsClothing: defaults.children.clothingMonth * P.kids, kidsSchoolActivities: defaults.children.schoolActivitiesMonth * P.kids, kidsCare: defaults.children.careHealthMonth * P.kids,
    childcareDay: defaults.childcare.perDay, childcareDays: defaults.childcare.daysPerMonth, childcareKids: Math.min(P.kidsInCare, P.kids),
  };
}

// ---------- Totals ----------

export function costOfLiving(i: ColInput): ColResult {
  const lines: Line[] = [];
  const add = (id: string, label: string, group: GroupId, month: number) => lines.push({ id, label, group, month: Math.round(Math.max(0, month)) });

  if (i.tenure === "rent") {
    add("rent", "Rent", "housing", i.rent);
    add("tenantIns", "Tenant insurance", "housing", i.tenantInsuranceMonth);
  } else {
    const principal = Math.max(0, i.homePrice * (1 - i.downPct));
    add("mortgage", "Mortgage payment", "housing", principal > 0 ? paymentFor(principal, i.mortgageRate, i.amortYears, "monthly") : 0);
    add("propertyTax", "Property tax", "housing", propertyTaxYear(i.taxRate, i.assessedValue) / 12);
    add("homeIns", "Home insurance", "housing", i.homeInsuranceYear / 12);
    if (i.condoFee > 0) add("condo", "Condo fees", "housing", i.condoFee);
    add("maintenance", "Maintenance and repairs", "housing", (i.homePrice * i.maintenancePct) / 12);
  }
  add("electricity", "Electricity", "utilities", i.electricity);
  add("heat", "Natural gas (heating)", "utilities", i.heat);
  add("water", "Water and wastewater", "utilities", i.water);
  add("internet", "Internet and phone", "utilities", i.internet);
  add("food", "Groceries", "food", i.food);
  if (i.getAround === "car") {
    add("gas", "Gasoline", "transport", i.gasPrice * i.litres * i.vehicles);
    add("autoIns", "Car insurance", "transport", (i.autoInsuranceYear * i.vehicles) / 12);
  } else {
    add("transit", "Transit passes", "transport", i.transitPass * i.adults);
  }
  if (i.kids > 0) {
    add("kidsClothing", "Children's clothing", "children", i.kidsClothing);
    add("kidsSchool", "School supplies and activities", "children", i.kidsSchoolActivities);
    add("kidsCare", "Personal care and health", "children", i.kidsCare);
  }
  if (i.childcareKids > 0) add("childcare", "Licensed child care", "children", i.childcareDay * i.childcareDays * i.childcareKids);
  return summarize(lines);
}

/** Totals and the share of each group for a set of lines (the page uses this after you edit a line). */
export function summarize(lines: Line[]): ColResult {
  // Every line is a whole dollar amount, so groups add up to the total and the year is exactly 12 months.
  const month = lines.reduce((a, l) => a + l.month, 0);
  const raw = (Object.keys(GROUP_LABELS) as GroupId[])
    .map((id) => { const m = lines.filter((l) => l.group === id).reduce((a, l) => a + l.month, 0); return { id, label: GROUP_LABELS[id], month: m, share: month > 0 ? m / month : 0, pct: 0 }; })
    .filter((g) => g.month > 0);
  // Whole-number percentages that always add to 100 (largest remainder).
  const floors = raw.map((g) => Math.floor(g.share * 100));
  let left = month > 0 ? 100 - floors.reduce((a, b) => a + b, 0) : 0;
  raw.map((g, i) => ({ i, f: g.share * 100 - floors[i] })).sort((a, b) => b.f - a.f).forEach(({ i }) => { if (left > 0) { floors[i]++; left--; } });
  raw.forEach((g, i) => { g.pct = floors[i]; });
  return { lines, groups: raw, month, year: month * 12 };
}

// ---------- Comparing two cities ----------

export interface CmpLine { id: string; label: string; group: GroupId; a: number; b: number }
export interface CmpGroup { id: GroupId; label: string; a: number; b: number; lines: CmpLine[] }
export interface Comparison { a: number; b: number; diff: number; pct: number | null; groups: CmpGroup[] }

/** Two cities' results, side by side: each category with its lines, and the difference (b minus a). */
export function compareCosts(ra: ColResult, rb: ColResult): Comparison {
  const ids: string[] = [];
  for (const l of [...ra.lines, ...rb.lines]) if (!ids.includes(l.id)) ids.push(l.id);
  const find = (r: ColResult, id: string) => r.lines.find((l) => l.id === id);
  const lines: CmpLine[] = ids.map((id) => {
    const la = find(ra, id), lb = find(rb, id), any = (la ?? lb)!;
    return { id, label: any.label, group: any.group, a: la?.month ?? 0, b: lb?.month ?? 0 };
  });
  const groups = (Object.keys(GROUP_LABELS) as GroupId[])
    .map((id) => { const ls = lines.filter((l) => l.group === id); return { id, label: GROUP_LABELS[id], a: ls.reduce((t, l) => t + l.a, 0), b: ls.reduce((t, l) => t + l.b, 0), lines: ls }; })
    .filter((g) => g.a > 0 || g.b > 0);
  return { a: ra.month, b: rb.month, diff: rb.month - ra.month, pct: ra.month > 0 ? (rb.month - ra.month) / ra.month : null, groups };
}

/**
 * The pre-tax income that leaves the same money after tax and living costs in city b as in city a.
 * takeHomeAt works out take-home pay for a gross income. Returns null if no income can do it.
 */
export function incomeToMatch(gross: number, costA: number, costB: number, takeHomeAt: (gross: number) => number): number | null {
  const target = takeHomeAt(gross) + 12 * (costB - costA);
  if (target <= 0) return null;
  let lo = 0, hi = 3_000_000;
  if (takeHomeAt(hi) < target) return null;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (takeHomeAt(mid) < target) lo = mid; else hi = mid; }
  return Math.round(hi / 100) * 100;
}
