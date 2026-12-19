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

// ---------------------------------------------------------------- the long view

export interface ProjectionOpts {
  rentGrowth: number;     // yearly rent increase, 0.019 = 1.9%
  costGrowth: number;     // yearly increase in property tax, insurance, upkeep, utilities, condo fee
  priceGrowth: number;    // yearly price growth
  marketReturn: number;   // yearly return if the same cash were invested instead
  sellPct: number;        // selling costs as a share of the price (agent fees + HST)
  sellFixed: number;      // legal and other fixed selling costs
  years?: number;         // default: the amortization
  /** Capital gains tax on a gain (proceeds − selling costs − cost base). Leave out to ignore tax on the sale. */
  taxOnGain?: (gain: number) => number;
}
export interface ProjectionYear {
  year: number; value: number; balance: number; equity: number;
  rent: number;           // monthly rent in this year (0 for year 0)
  monthlyCashFlow: number;
  cashFlow: number;       // for the year
  contributed: number;    // everything you've put in: cash to start plus top-ups
  propertyNet: number;    // equity − selling costs + surplus savings − contributed
  marketNet: number;      // the same contributions invested at the market return − contributed
  propertyWealth: number; marketWealth: number;
  capitalGain: number;    // if sold at the end of this year: value − selling costs − cost base
  taxOnSale: number;      // capital gains tax on that gain
  propertyNetAfterTax: number; // propertyNet − taxOnSale
}
export interface Projection {
  rows: ProjectionYear[];
  positiveCashFlowYear: number | null;   // first year the rental pays for itself
  breakEvenYear: number | null;          // first year the property net gain (after capital gains tax, if given) is above zero
  aheadOfMarketYear: number | null;      // first year that net gain beats the market
  final: ProjectionYear;
}

/**
 * Year by year. Rent rises each year (the cap, say) and costs rise at their own rate; the mortgage payment stays the same.
 * Each year's cash flow is a top-up you pay (if negative) or a surplus you save (if positive, invested at the market return).
 * Market option: the same starting cash and the same top-ups go into an investment instead (end-of-year, no tax).
 * Selling costs come off the property side every year, as if you sold at the end of that year. No income tax or capital gains tax.
 */
export function rentalProjection(i: RentalInput, o: ProjectionOpts, h: HousingRates): Projection {
  const base = rental(i, h);
  const n = Math.max(1, Math.round(o.years ?? i.amortYears));
  const price = Math.max(0, i.price);
  const loan = Math.max(0, price - price * Math.min(1, Math.max(0, i.downPct)));
  const pay = loan > 0 ? mortgagePayment(loan, Math.max(0, i.rate), Math.max(1, Math.round(i.amortYears * 12))) : 0; // unrounded, so the loan ends at exactly zero
  const m = monthlyRate(Math.max(0, i.rate));
  const vac = Math.min(1, Math.max(0, i.vacancyPct)), mg = Math.min(1, Math.max(0, i.mgmtPct));
  const sellCost = (v: number) => v * Math.max(0, o.sellPct) + Math.max(0, o.sellFixed);
  const rows: ProjectionYear[] = [];
  const costBase = price + base.ltt + Math.max(0, i.closing);
  const taxOf = (value: number) => { const g = value - sellCost(value) - costBase; return { g, t: g > 0 && o.taxOnGain ? Math.max(0, o.taxOnGain(g)) : 0 }; };
  let contributed = base.cashIn, portfolio = base.cashIn, surplus = 0, balance = loan;
  const r0 = o.marketReturn;
  { const t0 = taxOf(price); const pn = price - loan - sellCost(price) - contributed; rows.push({ year: 0, value: price, balance: loan, equity: price - loan, rent: 0, monthlyCashFlow: 0, cashFlow: 0, contributed, propertyNet: pn, marketNet: 0, propertyWealth: price - loan - sellCost(price), marketWealth: portfolio, capitalGain: t0.g, taxOnSale: t0.t, propertyNetAfterTax: pn - t0.t }); }
  let posYear: number | null = null, beYear: number | null = null, aheadYear: number | null = null;
  for (let y = 1; y <= n; y++) {
    const rentM = Math.max(0, i.rent) * Math.pow(1 + o.rentGrowth, y - 1);
    const cg = Math.pow(1 + o.costGrowth, y - 1);
    const eff = rentM * 12 * (1 - vac);
    const fixed = (Math.max(0, i.propertyTax) + Math.max(0, i.insurance) + Math.max(0, i.upkeep) + (Math.max(0, i.utilities) + Math.max(0, i.condoFee)) * 12) * cg;
    const noi = eff - fixed - eff * mg;
    const inTerm = y * 12 <= Math.round(i.amortYears * 12);
    const ds = inTerm ? pay * 12 : 0;
    const cf = noi - ds;
    // balance after this year's payments
    for (let k = 0; k < 12; k++) balance = inTerm ? Math.max(0, balance * (1 + m) - pay) : balance;
    if (balance < 0.5) balance = 0;
    const value = price * Math.pow(1 + o.priceGrowth, y);
    if (cf < 0) { contributed += -cf; portfolio = portfolio * (1 + r0) - cf; surplus = surplus * (1 + r0); }
    else { portfolio = portfolio * (1 + r0); surplus = surplus * (1 + r0) + cf; }
    const equity = value - balance;
    const propertyWealth = equity - sellCost(value) + surplus;
    const tx = taxOf(value);
    const pNet = propertyWealth - contributed;
    const row: ProjectionYear = { year: y, value, balance, equity, rent: rentM, monthlyCashFlow: cf / 12, cashFlow: cf, contributed, propertyNet: pNet, marketNet: portfolio - contributed, propertyWealth, marketWealth: portfolio, capitalGain: tx.g, taxOnSale: tx.t, propertyNetAfterTax: pNet - tx.t };
    rows.push(row);
    if (posYear === null && cf >= 0) posYear = y;
    if (beYear === null && row.propertyNetAfterTax >= 0) beYear = y;
    if (aheadYear === null && row.propertyNetAfterTax > row.marketNet) aheadYear = y;
  }
  return { rows, positiveCashFlowYear: posYear, breakEvenYear: beYear, aheadOfMarketYear: aheadYear, final: rows[rows.length - 1] };
}
