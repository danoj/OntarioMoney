/**
 * Rental property cash flow (gap-fill tool 7). Pure maths, no tax on the rent (v1).
 *
 * Money in: rent, less vacancy. Money out: property tax, insurance, upkeep, utilities, condo fees and management
 * (operating costs), then the mortgage. Operating income (NOI) = effective rent − operating costs.
 * Cap rate = NOI ÷ price. Cash flow = NOI − mortgage payments. Cash-on-cash = yearly cash flow ÷ cash you put in
 * (down payment + land transfer tax + closing costs). Mortgage uses the shared Canadian semi-annual compounding.
 * Not modelled: income tax on the rent, depreciation (CCA) and recapture, rent increases, repairs that come in lumps.
 */
import { monthlyRate, mortgagePayment, type HousingRates } from "./rent-vs-buy";
import { landTransfer } from "./mortgage";

export type PropType = "house" | "condo";
export type AgeBand = "new" | "mid" | "older" | "old";

/**
 * Yearly upkeep and repair reserve as a share of the price, by the age of the building.
 * Shape from US Census (American Housing Survey) spending by year built, reported by the National Association of Home Builders
 * (routine maintenance plus major repairs per $100,000 of value: about 0.4% for homes built after 2010 up to about 2.2% before 1960),
 * and the common 1% to 4% guide. No Canadian table exists, so these are planning estimates, not measured costs.
 */
export const AGE_BANDS: { id: AgeBand; label: string; pct: number }[] = [
  { id: "new", label: "Under 10 years old", pct: 0.005 },
  { id: "mid", label: "10 to 24 years old", pct: 0.01 },
  { id: "older", label: "25 to 49 years old", pct: 0.015 },
  { id: "old", label: "50 years or older", pct: 0.02 },
];
/** In a condo the building's roof, elevators and halls are paid through the condo fee, so only the unit itself is left. */
export const CONDO_SHARE = 0.25;

export const upkeepPct = (age: AgeBand, type: PropType) => (AGE_BANDS.find((b) => b.id === age)?.pct ?? 0.01) * (type === "condo" ? CONDO_SHARE : 1);
export const defaultUpkeep = (price: number, age: AgeBand, type: PropType) => Math.round((Math.max(0, price) * upkeepPct(age, type)) / 10) * 10;

export interface RentalInput {
  price: number; downPct: number; rate: number; amortYears: number;
  rent: number;            // monthly rent, all units
  vacancyPct: number;      // share of the year with no rent, 0.04 = 4%
  propertyTax: number;     // per year
  insurance: number;       // per year
  upkeep: number;          // per year
  utilities: number;       // per month you pay as the owner
  condoFee: number;        // per month
  mgmtPct: number;         // share of collected rent, 0.08 = 8%
  closing: number;         // legal, inspection, other (excl. land transfer tax)
  toronto: boolean;
  growth?: number;         // expected price growth per year, 0.03 = 3% (only used for the total return)
}
export interface RentalResult {
  loan: number; down: number; payment: number; debtService: number;
  grossRent: number; vacancyLoss: number; effectiveRent: number;
  mgmt: number; opex: number; noi: number; capRate: number;
  cashFlow: number; cashFlowMonthly: number;
  ltt: number; cashIn: number; cashOnCash: number;
  principalYear1: number; interestYear1: number; appreciationYear1: number; totalReturn: number; returnNoGrowth: number;
  grm: number; dscr: number; breakEvenRent: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

export function rental(i: RentalInput, h: HousingRates): RentalResult {
  const price = Math.max(0, i.price);
  const down = price * Math.min(1, Math.max(0, i.downPct));
  const loan = price - down;
  const months = Math.max(1, Math.round(i.amortYears * 12));
  const payment = loan > 0 ? mortgagePayment(loan, Math.max(0, i.rate), months) : 0;
  const debtService = payment * 12;
  const grossRent = Math.max(0, i.rent) * 12;
  const vac = Math.min(1, Math.max(0, i.vacancyPct));
  const vacancyLoss = grossRent * vac;
  const effectiveRent = grossRent - vacancyLoss;
  const mgmt = effectiveRent * Math.min(1, Math.max(0, i.mgmtPct));
  const fixed = Math.max(0, i.propertyTax) + Math.max(0, i.insurance) + Math.max(0, i.upkeep) + Math.max(0, i.utilities) * 12 + Math.max(0, i.condoFee) * 12;
  const opex = fixed + mgmt;
  const noi = effectiveRent - opex;
  const cashFlow = noi - debtService;
  const t = landTransfer({ price, toronto: i.toronto, firstTimeBuyer: false }, h);
  const ltt = t.net + t.adminFee;
  const cashIn = down + ltt + Math.max(0, i.closing);
  // first year of the mortgage: how much of the payments are principal
  const m = monthlyRate(Math.max(0, i.rate));
  const g = Math.pow(1 + m, 12);
  const balance12 = loan > 0 ? (m === 0 ? loan - payment * 12 : loan * g - payment * ((g - 1) / m)) : 0;
  const principalYear1 = Math.max(0, loan - balance12);
  const interestYear1 = Math.max(0, debtService - principalYear1);
  const appreciation = price * Math.max(-0.5, Math.min(0.5, i.growth ?? 0));
  const mgmtPct = Math.min(1, Math.max(0, i.mgmtPct));
  const keep = 12 * (1 - vac) * (1 - mgmtPct);
  return {
    loan: cents(loan), down: cents(down), payment: cents(payment), debtService: cents(debtService),
    grossRent: cents(grossRent), vacancyLoss: cents(vacancyLoss), effectiveRent: cents(effectiveRent),
    mgmt: cents(mgmt), opex: cents(opex), noi: cents(noi), capRate: price > 0 ? noi / price : 0,
    cashFlow: cents(cashFlow), cashFlowMonthly: cents(cashFlow / 12),
    ltt: cents(ltt), cashIn: cents(cashIn), cashOnCash: cashIn > 0 ? cashFlow / cashIn : 0,
    principalYear1: cents(principalYear1), interestYear1: cents(interestYear1),
    appreciationYear1: cents(appreciation),
    returnNoGrowth: cashIn > 0 ? (cashFlow + principalYear1) / cashIn : 0,
    totalReturn: cashIn > 0 ? (cashFlow + principalYear1 + appreciation) / cashIn : 0,
    grm: grossRent > 0 ? price / grossRent : 0,
    dscr: debtService > 0 ? noi / debtService : 0,
    breakEvenRent: keep > 0 ? cents((fixed + debtService) / keep) : 0,
  };
}
