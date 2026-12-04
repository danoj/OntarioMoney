/**
 * Rent vs buy, Ontario. Net wealth, not monthly payment.
 *
 * Both households start with the same cash and spend the same each month.
 * - Buyer: pays the down payment and closing costs on day one, then the mortgage,
 *   property tax, maintenance, home insurance and condo fees each month.
 * - Renter: invests the cash the buyer spent on day one, pays rent and tenant insurance,
 *   and invests the difference whenever owning costs more that month.
 *   (When renting costs more, the buyer invests the difference instead.)
 * - House hack (optional): the owner also invests the rent from the rented part, after vacancy,
 *   rental-only costs and tax (see house-hack.ts). The renter's side doesn't change.
 * Wealth in any year = what you'd walk away with if you cashed out that year:
 *   buyer: home value − mortgage left − selling costs + buyer's investments
 *   renter: renter's investments
 * Investment gains are tax-free (TFSA/FHSA) by default, or taxed as capital gains.
 * The principal residence is tax-free on sale.
 * Mortgages are Canadian: interest compounds semi-annually, payments are monthly.
 */

import { rentalMonth, minDownForUnits, type HackRules, type Units } from "./house-hack";

export interface Bracket { upTo: number | null; rate: number }

export interface HousingRates {
  ontarioLtt: Bracket[];
  torontoMltt: Bracket[];
  ontarioFirstTimeRebateMax: number;
  torontoFirstTimeRebateMax: number;
  torontoAdminFee: number;            // incl. HST
  cmhc: { maxLtv: number; rate: number }[];  // ascending maxLtv, premium on the whole loan
  cmhcLongAmortSurcharge: number;     // added to the premium rate when amortization > 25 years
  cmhcPstRate: number;                // Ontario PST on the premium, paid in cash
  insuredPriceCap: number;            // homes at or above this need 20% down
  minDown: { upTo: number | null; rate: number }[];  // marginal: 5% of first $500k, 10% of next part
  capitalGainsInclusion: number;
}

export interface RentBuyInput {
  price: number;
  downPct: number;            // e.g. 0.10
  rate: number;               // mortgage rate, e.g. 0.0409 (posted as annual, compounded semi-annually)
  renewalRate?: number;       // rate after the first 5-year term (defaults to `rate`)
  amortYears: number;         // 25 or 30
  rent: number;               // per month today
  homeGrowth: number;         // per year
  investReturn: number;       // per year
  rentGrowth: number;         // per year
  years: number;              // horizon shown, 1–30
  propertyTaxRate: number;    // share of home value per year
  maintenancePct: number;     // share of home value per year
  homeInsurance: number;      // per month today
  condoFees: number;          // per month today
  tenantInsurance: number;    // per month today
  costGrowth: number;         // yearly growth of insurance and condo fees
  closingCosts: number;       // legal, title insurance, inspection, adjustments
  sellingPct: number;         // realtor commission incl. HST, share of sale price
  sellingFixed: number;       // legal on sale
  firstTimeBuyer: boolean;
  toronto: boolean;
  taxedInvestments?: boolean; // false = in a TFSA/FHSA (tax-free)
  marginalRate?: number;      // used when investments are taxed, and for tax on rent from a house hack
  hack?: HackInput;           // rent out part of the home (suite, duplex, triplex)
}

export interface HackInput {
  units: Units;
  rent: number;               // gross rent per month today, grows with rentGrowth
  vacancy: number;
  share: number;              // rental share of the building by floor area
  extraCosts: number;         // rental-only costs per month today, grow with costGrowth
  rules: HackRules;
}

export interface YearRow {
  year: number;
  homeValue: number; balance: number; sellCost: number; buyerInvest: number;
  buy: number;   // buyer wealth
  rent: number;  // renter wealth
  ownCostYear: number; rentCostYear: number;  // money spent that year (0 in year 0)
}

export interface MonthOne {
  principal: number; interest: number; propertyTax: number; maintenance: number;
  insurance: number; condo: number; own: number;
  rent: number; tenantInsurance: number; renting: number;
  hackRent: number; hackNet: number;   // rent collected after vacancy, and what it saves you after costs and tax
}

export interface RentBuyResult {
  downPayment: number; minDown: number; downTooLow: boolean;
  loan: number; cmhcRate: number; cmhcPremium: number; cmhcPst: number; mortgage: number;
  payment: number; renewalPayment: number;
  ontarioLtt: number; torontoMltt: number; rebates: number; landTransferTax: number;
  upfront: number;            // cash out on day one
  monthOne: MonthOne;
  priceToRent: number;
  sellCostNow: number;        // selling costs at today's price
  roundTrip: number;          // buy + sell costs if you sold right away
  rows: YearRow[];            // years 0..30
  atHorizon: YearRow;
  gap: number;                // buy − rent at the horizon
  winner: "buy" | "rent" | "tie";
  breakEvenYear: number | null;  // first year buying is ahead (searched to 30)
}

const pos = (n: number) => (n > 0 ? n : 0);

/** Tax on a value using marginal brackets. */
export function bracketTax(value: number, brackets: Bracket[]): number {
  let tax = 0, lo = 0;
  for (const b of brackets) {
    const hi = b.upTo ?? Infinity;
    if (value > lo) tax += (Math.min(value, hi) - lo) * b.rate;
    lo = hi;
  }
  return tax;
}

export function landTransferTax(price: number, toronto: boolean, firstTime: boolean, h: HousingRates) {
  const ontario = bracketTax(price, h.ontarioLtt);
  const city = toronto ? bracketTax(price, h.torontoMltt) : 0;
  const rebOn = firstTime ? Math.min(ontario, h.ontarioFirstTimeRebateMax) : 0;
  const rebTo = firstTime && toronto ? Math.min(city, h.torontoFirstTimeRebateMax) : 0;
  return { ontario, toronto: city, rebates: rebOn + rebTo, net: ontario + city - rebOn - rebTo };
}

/** Smallest down payment allowed (insured below the cap, 20% at or above it). */
export function minimumDown(price: number, h: HousingRates): number {
  if (price >= h.insuredPriceCap) return price * 0.2;
  return bracketTax(price, h.minDown);
}

/** CMHC premium rate for this loan-to-value (0 when 20%+ down). */
export function cmhcRate(ltv: number, amortYears: number, h: HousingRates): number {
  if (ltv <= 0.8 + 1e-9) return 0;
  const band = h.cmhc.find((b) => ltv <= b.maxLtv + 1e-9);
  if (!band) return h.cmhc[h.cmhc.length - 1].rate + (amortYears > 25 ? h.cmhcLongAmortSurcharge : 0);
  return band.rate + (amortYears > 25 ? h.cmhcLongAmortSurcharge : 0);
}

/** Canadian monthly rate: semi-annual compounding. */
export const monthlyRate = (annual: number) => Math.pow(1 + annual / 2, 1 / 6) - 1;

export function mortgagePayment(principal: number, annual: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const i = monthlyRate(annual);
  return i === 0 ? principal / months : (principal * i) / (1 - Math.pow(1 + i, -months));
}

export function rentVsBuy(inp: RentBuyInput, h: HousingRates): RentBuyResult {
  const price = pos(inp.price);
  const down = Math.min(price, pos(inp.downPct) * price);
  const hk = inp.hack && inp.hack.rent > 0 ? inp.hack : null;
  const minDown = hk ? minDownForUnits(price, hk.units, h, hk.rules) : minimumDown(price, h);
  const loan = price - down;
  const ltv = price ? loan / price : 0;
  const cRate = price >= h.insuredPriceCap ? 0 : cmhcRate(ltv, inp.amortYears, h);
  const premium = loan * cRate;
  const pst = premium * h.cmhcPstRate;
  const mortgage = loan + premium;
  const months = Math.round(inp.amortYears * 12);
  const pay1 = mortgagePayment(mortgage, inp.rate, months);
  const ltt = landTransferTax(price, inp.toronto, inp.firstTimeBuyer, h);
  const adminFee = inp.toronto ? h.torontoAdminFee : 0;
  const upfront = down + ltt.net + adminFee + pst + pos(inp.closingCosts);
  const sell = (v: number) => (v > 0 ? v * inp.sellingPct + inp.sellingFixed : 0);

  const iMort1 = monthlyRate(inp.rate);
  const renewal = inp.renewalRate ?? inp.rate;
  const iInv = Math.pow(1 + inp.investReturn, 1 / 12) - 1;
  const gHome = Math.pow(1 + inp.homeGrowth, 1 / 12) - 1;
  const taxed = !!inp.taxedInvestments;
  const gainTax = taxed ? h.capitalGainsInclusion * pos(inp.marginalRate ?? 0) : 0;

  let balance = mortgage, iMort = iMort1, pay = pay1, pay2 = pay1;
  let home = price;
  let renter = upfront, renterIn = upfront;   // value, money put in
  let buyer = 0, buyerIn = 0;
  const after = (v: number, put: number) => v - pos(v - put) * gainTax;
  const rows: YearRow[] = [{
    year: 0, homeValue: price, balance, sellCost: sell(price), buyerInvest: 0,
    buy: price - balance - sell(price), rent: renter, ownCostYear: 0, rentCostYear: 0,
  }];
  let monthOne: MonthOne | null = null;
  const H = 30;
  for (let y = 0; y < H; y++) {
    if (y === 5 && renewal !== inp.rate && balance > 0) {
      iMort = monthlyRate(renewal);
      pay = mortgagePayment(balance, renewal, months - 60);
      pay2 = pay;
    }
    const homeStart = home;
    const rentM = pos(inp.rent) * Math.pow(1 + inp.rentGrowth, y);
    const tenantM = pos(inp.tenantInsurance) * Math.pow(1 + inp.costGrowth, y);
    const taxM = (homeStart * inp.propertyTaxRate) / 12;
    const maintM = (homeStart * inp.maintenancePct) / 12;
    const insM = pos(inp.homeInsurance) * Math.pow(1 + inp.costGrowth, y);
    const condoM = pos(inp.condoFees) * Math.pow(1 + inp.costGrowth, y);
    const hackRentM = hk ? hk.rent * Math.pow(1 + inp.rentGrowth, y) : 0;
    const hackExtraM = hk ? hk.extraCosts * Math.pow(1 + inp.costGrowth, y) : 0;
    let ownYear = 0, rentYear = 0;
    for (let m = 0; m < 12; m++) {
      const interest = balance * iMort;
      const p = balance > 0 ? Math.min(pay, balance + interest) : 0;
      const principal = p - interest;
      balance = pos(balance - principal);
      const rm = hk ? rentalMonth({ grossRent: hackRentM, vacancy: hk.vacancy, share: hk.share, marginalRate: pos(inp.marginalRate ?? 0),
        interest, propertyTax: taxM, insurance: insM, maintenance: maintM, extraCosts: hackExtraM }) : null;
      const own = p + taxM + maintM + insM + condoM;
      const renting = rentM + tenantM;
      if (!monthOne) monthOne = { principal, interest, propertyTax: taxM, maintenance: maintM, insurance: insM, condo: condoM, own, rent: rentM, tenantInsurance: tenantM, renting, hackRent: rm ? rm.effective : 0, hackNet: rm ? rm.net : 0 };
      // Grow last month's savings, then add this month's difference.
      renter *= 1 + iInv; buyer *= 1 + iInv;
      const diff = own - renting;
      if (diff > 0) { renter += diff; renterIn += diff; } else { buyer -= diff; buyerIn -= diff; }
      // House hack: the owner spends the same as without it and invests the rent that's left after costs and tax.
      if (rm) { buyer += rm.net; buyerIn += rm.net; }
      home *= 1 + gHome;
      ownYear += own; rentYear += renting;
    }
    const sc = sell(home);
    rows.push({
      year: y + 1, homeValue: home, balance, sellCost: sc, buyerInvest: after(buyer, buyerIn),
      buy: home - balance - sc + after(buyer, buyerIn), rent: after(renter, renterIn),
      ownCostYear: ownYear, rentCostYear: rentYear,
    });
  }
  const n = Math.max(1, Math.min(H, Math.round(inp.years)));
  const atHorizon = rows[n];
  const gap = atHorizon.buy - atHorizon.rent;
  const be = rows.find((r) => r.year >= 1 && r.buy >= r.rent);
  return {
    downPayment: down, minDown, downTooLow: down + 0.5 < minDown,
    loan, cmhcRate: cRate, cmhcPremium: premium, cmhcPst: pst, mortgage,
    payment: pay1, renewalPayment: pay2,
    ontarioLtt: ltt.ontario, torontoMltt: ltt.toronto, rebates: ltt.rebates, landTransferTax: ltt.net + adminFee,
    upfront, monthOne: monthOne!,
    priceToRent: inp.rent > 0 ? price / (inp.rent * 12) : Infinity,
    sellCostNow: sell(price),
    roundTrip: upfront - down + sell(price),
    rows, atHorizon, gap,
    winner: Math.abs(gap) < 1 ? "tie" : gap > 0 ? "buy" : "rent",
    breakEvenYear: be ? be.year : null,
  };
}

/** Buy − rent at the horizon for a grid of home growth × investment return (offsets from your numbers). */
export function sensitivity(inp: RentBuyInput, h: HousingRates, offsets: number[] = [-0.01, 0, 0.01]) {
  const gs = offsets.map((o) => inp.homeGrowth + o);
  const rs = offsets.map((o) => inp.investReturn + o);
  return { homeGrowth: gs, investReturn: rs, gap: gs.map((g) => rs.map((r) => rentVsBuy({ ...inp, homeGrowth: g, investReturn: r }, h).gap)) };
}

export type FlipKey = "rent" | "homeGrowth" | "investReturn" | "rate" | "price" | "years";

/**
 * The value of one input at which buying and renting tie at the horizon, or null if
 * no value in a sensible range flips the verdict. For years, the first whole year
 * the verdict changes.
 */
export function flipPoint(inp: RentBuyInput, h: HousingRates, key: FlipKey): number | null {
  const gapAt = (v: number) => rentVsBuy({ ...inp, [key]: v }, h).gap;
  if (key === "years") {
    const rows = rentVsBuy(inp, h).rows;
    const now = Math.sign(rows[Math.round(inp.years)].buy - rows[Math.round(inp.years)].rent);
    for (let y = 1; y <= 30; y++) if (Math.sign(rows[y].buy - rows[y].rent) !== now && now !== 0) {
      // nearest year on the other side
      let best: number | null = null;
      for (let k = 1; k <= 30; k++) if (Math.sign(rows[k].buy - rows[k].rent) !== now && (best === null || Math.abs(k - inp.years) < Math.abs(best - inp.years))) best = k;
      return best;
    }
    return null;
  }
  const ranges: Record<Exclude<FlipKey, "years">, [number, number]> = {
    rent: [0, Math.max(20000, inp.rent * 4)],
    homeGrowth: [-0.05, 0.12],
    investReturn: [-0.02, 0.15],
    rate: [0, 0.12],
    price: [Math.max(10000, inp.price * 0.25), inp.price * 3],
  };
  let [lo, hi] = ranges[key];
  let glo = gapAt(lo), ghi = gapAt(hi);
  if (Math.sign(glo) === Math.sign(ghi)) return null;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2, gm = gapAt(mid);
    if (Math.sign(gm) === Math.sign(glo)) { lo = mid; glo = gm; } else { hi = mid; ghi = gm; }
  }
  return (lo + hi) / 2;
}
