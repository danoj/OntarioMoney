/**
 * House hack: live in one unit, rent out the rest (a secondary suite, a duplex or a triplex).
 * One engine for the rent-vs-buy toggle (P4), the affordability toggle (P5) and the
 * house-hack page (P8). Nothing here imports the other engines' maths.
 *
 * Tax: rental income is taxable; only the rental share (by floor area) of mortgage interest,
 * property tax, insurance and upkeep is deductible, plus costs that are only for the rental
 * (landlord insurance top-up, extra wear). Principal is never deductible. A rental loss
 * is not used against other income (conservative). CCA is deliberately not modelled: claiming it on part of a
 * principal residence can cost part of the principal residence exemption (CRA Folio S1-F3-C2).
 *
 * Qualifying (CMHC, Calculating GDS/TDS): lenders may count up to 100% of gross rent from the
 * secondary unit of an owner-occupied two-unit home, up to 50% on three or four units. Lenders
 * use it either as an offset (subtracted from housing costs) or an add-back (added to income).
 * The two aren't equal: at a 39% GDS cap, a $1 offset is worth $1 ÷ 0.39 = $2.56 of added income,
 * so a 50% offset counts for more than a 100% add-back. The careful headline is therefore a 50%
 * add-back (every insurer accepts it; CMHC's cap on 3–4 units), and "some lenders may allow up
 * to" is the larger of CMHC's add-back cap and a 50% offset.
 */

export type Units = "suite" | "duplex" | "triplex";

export interface HackRules {
  vacancy: number;                          // share of the year the unit sits empty
  defaultRent: number;                      // per month
  rentalShare: Record<Units, number>;       // share of the building rented out, by floor area
  offsetPct: number;                        // offset method: share of gross rent subtracted from housing costs
  carefulAddBack: number;                   // headline: share of gross rent added to income
  addBackMax: { twoUnit: number; multiUnit: number };  // most lenders may count, added to income
  multiUnitMinDown: number;                 // flat minimum down on 3–4 units (below the insured cap)
}

export const unitCount = (u: Units) => (u === "triplex" ? 3 : 2);

interface Band { upTo: number | null; rate: number }
interface DownRules { minDown: Band[]; insuredPriceCap: number }

/** Smallest down payment for an owner-occupied home with this many units. */
export function minDownForUnits(price: number, units: Units | null | undefined, h: DownRules, r: HackRules): number {
  if (price >= h.insuredPriceCap) return price * 0.2;
  if (units && unitCount(units) >= 3) return price * r.multiUnitMinDown;
  let tax = 0, lo = 0;
  for (const b of h.minDown) { const hi = b.upTo ?? Infinity; if (price > lo) tax += (Math.min(price, hi) - lo) * b.rate; lo = hi; }
  return tax;
}

/** Highest price a down payment allows, for this many units. */
export function maxPriceForDownUnits(down: number, units: Units | null | undefined, h: DownRules, r: HackRules): number {
  const D = down > 0 ? down : 0;
  if (D >= h.insuredPriceCap * 0.2) return Math.floor(D / 0.2);
  if (units && unitCount(units) >= 3) return Math.floor(Math.min(D / r.multiUnitMinDown, h.insuredPriceCap - 1));
  const [b1, b2] = h.minDown;
  const first = (b1.upTo as number) * b1.rate;
  const p = D <= first ? D / b1.rate : (b1.upTo as number) + (D - first) / b2.rate;
  return Math.floor(Math.min(p, h.insuredPriceCap - 1));
}

export interface RentalMonthIn {
  grossRent: number; vacancy: number; share: number; marginalRate: number;
  interest: number; propertyTax: number; insurance: number; maintenance: number;
  extraCosts?: number;   // rental-only costs per month (landlord insurance top-up, extra upkeep)
}
export interface RentalMonth {
  effective: number;     // rent actually collected after vacancy
  deductible: number;    // rental share of interest, tax, insurance, upkeep + rental-only costs
  taxable: number;       // effective − deductible (negative = rental loss)
  tax: number;           // tax on it at the marginal rate (0 when there's a loss)
  net: number;           // cash that lowers your cost of owning: effective − rental-only costs − tax
}

export function rentalMonth(x: RentalMonthIn): RentalMonth {
  const effective = Math.max(0, x.grossRent) * (1 - Math.min(1, Math.max(0, x.vacancy)));
  const extra = Math.max(0, x.extraCosts ?? 0);
  const deductible = x.share * (x.interest + x.propertyTax + x.insurance + x.maintenance) + extra;
  const taxable = effective - deductible;
  // Conservative: a rental loss is not used to cut tax on other income (CRA can deny losses on a
  // suite with no reasonable expectation of profit), so empty units never look better than none.
  const tax = Math.max(0, taxable) * Math.max(0, x.marginalRate);
  return { effective, deductible, taxable, tax, net: effective - extra - tax };
}

/** How lenders may count the rent when you qualify. Monthly offset, or yearly income added. */
export function qualifyingRent(grossRent: number, units: Units, r: HackRules) {
  const g = Math.max(0, grossRent);
  const addPct = unitCount(units) >= 3 ? r.addBackMax.multiUnit : r.addBackMax.twoUnit;
  return { offset: g * r.offsetPct, addBackIncome: g * addPct * 12, addPct };
}
