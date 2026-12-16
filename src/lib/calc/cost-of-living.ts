/**
 * Cost of living: one household's monthly bill in one Ontario municipality.
 * Pure maths, no browser code. Every line is editable on the page; this file works out the totals.
 */
import { paymentFor } from "./mortgage";

export type HouseholdKind = "single" | "couple" | "family";
export type Tenure = "rent" | "own";
export type GetAround = "car" | "transit";
export type AssessedMode = "typical" | "standard" | "custom";

export interface Household { label: string; adults: number; kids: number; vehicles: number }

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
  // Everyday
  electricity: number; heat: number; water: number; internet: number; food: number;
  // Getting around
  gasPrice: number; litres: number; vehicles: number; autoInsuranceYear: number;
  transitPass: number; adults: number;
  // Childcare
  childcareDay: number; childcareDays: number; childcareKids: number;
}

export type GroupId = "housing" | "utilities" | "food" | "transport" | "childcare";
export interface Line { id: string; label: string; group: GroupId; month: number }
export interface ColResult { lines: Line[]; groups: { id: GroupId; label: string; month: number; share: number }[]; month: number; year: number }

export const GROUP_LABELS: Record<GroupId, string> = {
  housing: "Housing", utilities: "Utilities and phone", food: "Food", transport: "Getting around", childcare: "Childcare",
};

export const propertyTaxYear = (rate: number, assessed: number) => rate * assessed;

export function costOfLiving(i: ColInput): ColResult {
  const lines: Line[] = [];
  const add = (id: string, label: string, group: GroupId, month: number) => lines.push({ id, label, group, month: Math.max(0, month) });

  if (i.tenure === "rent") {
    add("rent", "Rent", "housing", i.rent);
    add("tenantIns", "Tenant insurance", "housing", i.tenantInsuranceMonth);
  } else {
    const principal = Math.max(0, i.homePrice * (1 - i.downPct));
    add("mortgage", "Mortgage payment", "housing", principal > 0 ? paymentFor(principal, i.mortgageRate, i.amortYears, "monthly") : 0);
    add("propertyTax", "Property tax", "housing", propertyTaxYear(i.taxRate, i.assessedValue) / 12);
    add("homeIns", "Home insurance", "housing", i.homeInsuranceYear / 12);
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
  if (i.childcareKids > 0) add("childcare", "Child care", "childcare", i.childcareDay * i.childcareDays * i.childcareKids);

  return summarize(lines);
}

/** Totals and the share of each group for a set of lines (the page uses this after you edit a line). */
export function summarize(lines: Line[]): ColResult {
  const month = lines.reduce((a, l) => a + l.month, 0);
  const groups = (Object.keys(GROUP_LABELS) as GroupId[])
    .map((id) => { const m = lines.filter((l) => l.group === id).reduce((a, l) => a + l.month, 0); return { id, label: GROUP_LABELS[id], month: m, share: month > 0 ? m / month : 0 }; })
    .filter((g) => g.month > 0);
  return { lines, groups, month, year: month * 12 };
}
