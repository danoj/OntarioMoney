/**
 * Mortgage payment + closing costs (P6) and Ontario land transfer tax (P7). One engine.
 *
 * Reuses the shared housing helpers in rent-vs-buy.ts (CMHC tiers, minimum down, land transfer
 * tax brackets, semi-annual compounding), so every page gets the same numbers.
 *
 * Canadian fixed-rate mortgages compound interest twice a year (Interest Act), whatever the
 * payment frequency. The rate per payment is (1 + rate/2)^(2/n) − 1 for n payments a year.
 * "Accelerated" bi-weekly / weekly pay half / a quarter of the monthly payment every 2 weeks / week,
 * which adds about one extra monthly payment a year and shortens the amortization.
 */

import { bracketTax, cmhcRate, minimumDown, mortgagePayment, type Bracket, type HousingRates } from "./rent-vs-buy";

export type Frequency = "monthly" | "semimonthly" | "biweekly" | "accbiweekly" | "weekly" | "accweekly";

export const FREQ: Record<Frequency, { perYear: number; label: string; per: string }> = {
  monthly: { perYear: 12, label: "Monthly", per: "a month" },
  semimonthly: { perYear: 24, label: "Twice a month", per: "twice a month" },
  biweekly: { perYear: 26, label: "Every 2 weeks", per: "every 2 weeks" },
  accbiweekly: { perYear: 26, label: "Every 2 weeks, accelerated", per: "every 2 weeks" },
  weekly: { perYear: 52, label: "Weekly", per: "a week" },
  accweekly: { perYear: 52, label: "Weekly, accelerated", per: "a week" },
};

/** Rate per payment, semi-annual compounding. */
export const periodRate = (annual: number, perYear: number) => Math.pow(1 + annual / 2, 2 / perYear) - 1;

/** Regular payment for this frequency. Accelerated = monthly payment ÷ 2 (or ÷ 4). */
export function paymentFor(principal: number, annual: number, amortYears: number, f: Frequency): number {
  if (principal <= 0) return 0;
  const monthly = mortgagePayment(principal, annual, Math.round(amortYears * 12));
  if (f === "monthly") return monthly;
  if (f === "accbiweekly") return monthly / 2;
  if (f === "accweekly") return monthly / 4;
  const n = FREQ[f].perYear, i = periodRate(annual, n), N = Math.round(amortYears * n);
  return i === 0 ? principal / N : (principal * i) / (1 - Math.pow(1 + i, -N));
}

export interface BracketRow { from: number; to: number | null; rate: number; taxed: number; tax: number }

/** Bracket-by-bracket breakdown of a land transfer tax. */
export function bracketRows(value: number, brackets: Bracket[]): BracketRow[] {
  const rows: BracketRow[] = [];
  let lo = 0;
  for (const b of brackets) {
    const hi = b.upTo ?? Infinity;
    const taxed = value > lo ? Math.min(value, hi) - lo : 0;
    rows.push({ from: lo, to: b.upTo, rate: b.rate, taxed, tax: taxed * b.rate });
    lo = hi;
  }
  return rows;
}

// ---------------------------------------------------------------- land transfer tax (P7)

export interface LttInput { price: number; toronto: boolean; firstTimeBuyer: boolean; nonResident?: boolean }
export interface LttResult {
  ontario: number; toronto: number; gross: number;
  ontarioRebate: number; torontoRebate: number; rebates: number;
  adminFee: number;          // Toronto's MLTT processing fee (incl. HST); not a tax
  net: number;               // taxes after rebates (no admin fee)
  ontarioRows: BracketRow[]; torontoRows: BracketRow[];
  rebateEligible: boolean;   // false for non-residents (citizens / permanent residents only)
  fullyCoveredUpTo: { ontario: number; toronto: number };  // price at which the rebate covers all the tax
}

/** Price at which a bracket tax equals `amount`. */
function priceForTax(amount: number, brackets: Bracket[]): number {
  let lo = 0, acc = 0;
  for (const b of brackets) {
    const hi = b.upTo ?? Infinity, band = (hi - lo) * b.rate;
    if (acc + band >= amount) return lo + (amount - acc) / b.rate;
    acc += band; lo = hi;
  }
  return lo;
}

export function landTransfer(inp: LttInput, h: HousingRates): LttResult {
  const price = Math.max(0, inp.price);
  const ontario = bracketTax(price, h.ontarioLtt);
  const city = inp.toronto ? bracketTax(price, h.torontoMltt) : 0;
  const eligible = !inp.nonResident;
  const onReb = inp.firstTimeBuyer && eligible ? Math.min(ontario, h.ontarioFirstTimeRebateMax) : 0;
  const toReb = inp.firstTimeBuyer && eligible && inp.toronto ? Math.min(city, h.torontoFirstTimeRebateMax) : 0;
  return {
    ontario, toronto: city, gross: ontario + city,
    ontarioRebate: onReb, torontoRebate: toReb, rebates: onReb + toReb,
    adminFee: inp.toronto && price > 0 ? h.torontoAdminFee : 0,
    net: ontario + city - onReb - toReb,
    ontarioRows: bracketRows(price, h.ontarioLtt),
    torontoRows: inp.toronto ? bracketRows(price, h.torontoMltt) : [],
    rebateEligible: eligible,
    fullyCoveredUpTo: { ontario: priceForTax(h.ontarioFirstTimeRebateMax, h.ontarioLtt), toronto: priceForTax(h.torontoFirstTimeRebateMax, h.torontoMltt) },
  };
}

// ---------------------------------------------------------------- mortgage + closing costs (P6)

export interface MortgageInput {
  price: number;
  down: number;               // dollars
  rate: number;               // annual, e.g. 0.0434
  amortYears: number;         // 25 or 30 (or other whole years)
  termYears: number;          // usually 5
  frequency: Frequency;
  firstTimeBuyer: boolean;
  toronto: boolean;
  propertyTaxRate: number;    // share of price a year
  legal: number;              // legal fees, title insurance, registration
  inspection: number;         // home inspection, appraisal
  other: number;              // anything else at closing (adjustments, moving)
  lumpSum?: number;           // extra paid once a year, on each anniversary
  extraPerPayment?: number;   // added to every regular payment
}

export interface YearPoint { year: number; principal: number; interest: number; balance: number; prepaid: number }

export interface ReceiptLine { key: string; label: string; amount: number; note?: string }

export interface TierStep {
  downPct: number;            // down payment share that starts this tier (5/10/15/20%)
  down: number;               // dollars needed at this price
  premiumRate: number;
  premium: number;
  extra: number;              // more cash needed vs your down payment (0 if you're there)
  saving: number;             // premium + PST saved vs your current premium (0 or more)
}

export interface MortgageResult {
  downPayment: number; downPct: number; minDown: number; downTooLow: boolean; needs20: boolean;
  loan: number; cmhcRate: number; cmhcPremium: number; cmhcPst: number; mortgage: number;
  payment: number; perYear: number; monthlyEquivalent: number; monthlyPropertyTax: number;
  firstPayment: { principal: number; interest: number };
  ltt: LttResult;
  receipt: ReceiptLine[]; cashToClose: number;
  term: { months: number; interest: number; principal: number; balance: number; paid: number };
  life: { interest: number; payments: number; years: number; paid: number };
  base: { interest: number; years: number };   // without prepayments or acceleration (monthly, same rate)
  interestSaved: number; yearsSaved: number;
  schedule: YearPoint[];      // year 0..payoff
  renewal: { rate: number; payment: number; change: number }[];  // at end of term: same, +1%, +2%
  tiers: TierStep[];
  nextTier: TierStep | null;  // the next cheaper tier above your down payment, if any
  long30NeedsFirstTime: boolean;
}

const pos = (n: number) => (n > 0 ? n : 0);

interface Sim { interest: number; principal: number; prepaid: number; periods: number; schedule: YearPoint[]; atTerm: { interest: number; principal: number; balance: number; paid: number } }

function simulate(mortgage: number, rate: number, perYear: number, payment: number, termPeriods: number, lump: number, extra: number): Sim {
  const i = periodRate(rate, perYear);
  let bal = mortgage, k = 0, totI = 0, totP = 0, totPre = 0;
  let yI = 0, yP = 0, yPre = 0;
  const schedule: YearPoint[] = [{ year: 0, principal: 0, interest: 0, balance: bal, prepaid: 0 }];
  let atTerm = { interest: 0, principal: 0, balance: bal, paid: 0 };
  const cap = perYear * 60;
  while (bal > 0.005 && k < cap) {
    const interest = bal * i;
    const pay = Math.min(payment + extra, bal + interest);
    const princ = pay - interest;
    bal -= princ; k++;
    totI += interest; totP += princ; yI += interest; yP += princ;
    if (k % perYear === 0 && lump > 0 && bal > 0) {
      const l = Math.min(lump, bal); bal -= l; totP += l; totPre += l; yPre += l;
    }
    if (k === termPeriods) atTerm = { interest: totI, principal: totP, balance: pos(bal), paid: totI + totP };
    if (k % perYear === 0 || bal <= 0.005) {
      schedule.push({ year: Math.ceil(k / perYear), principal: yP + yPre, interest: yI, balance: pos(bal), prepaid: yPre });
      yI = 0; yP = 0; yPre = 0;
    }
  }
  if (k < termPeriods) atTerm = { interest: totI, principal: totP, balance: 0, paid: totI + totP };
  return { interest: totI, principal: totP, prepaid: totPre, periods: k, schedule, atTerm };
}

export function mortgageCalc(inp: MortgageInput, h: HousingRates): MortgageResult {
  const price = pos(inp.price);
  const down = Math.min(price, pos(inp.down));
  const loan = price - down;
  const ltv = price ? loan / price : 0;
  const minDown = minimumDown(price, h);
  const needs20 = price >= h.insuredPriceCap;
  // Homes at the cap or above can't be insured at all: never add CMHC, the 20% warning covers the shortfall.
  const cRate = needs20 ? 0 : cmhcRate(ltv, inp.amortYears, h);
  const premium = loan * cRate;
  const pst = premium * h.cmhcPstRate;
  const mortgage = loan + premium;
  const f = FREQ[inp.frequency];
  const payment = paymentFor(mortgage, inp.rate, inp.amortYears, inp.frequency);
  const i = periodRate(inp.rate, f.perYear);
  const ltt = landTransfer({ price, toronto: inp.toronto, firstTimeBuyer: inp.firstTimeBuyer }, h);

  const receipt: ReceiptLine[] = [
    { key: "down", label: "Down payment", amount: down },
    { key: "ltt", label: "Ontario land transfer tax", amount: ltt.ontario },
  ];
  if (inp.toronto) receipt.push({ key: "mltt", label: "Toronto land transfer tax", amount: ltt.toronto + ltt.adminFee, note: "includes the city's processing fee" });
  if (ltt.rebates > 0) receipt.push({ key: "rebate", label: "First-time buyer rebates", amount: -ltt.rebates });
  if (pst > 0) receipt.push({ key: "pst", label: "Sales tax on CMHC insurance", amount: pst, note: "8%, paid in cash, can't go on the mortgage" });
  receipt.push({ key: "legal", label: "Lawyer, title insurance, registration", amount: pos(inp.legal) });
  if (inp.inspection > 0) receipt.push({ key: "inspect", label: "Home inspection and appraisal", amount: pos(inp.inspection) });
  if (inp.other > 0) receipt.push({ key: "other", label: "Other (adjustments, moving)", amount: pos(inp.other) });
  const cashToClose = receipt.reduce((a, l) => a + l.amount, 0);

  const termPeriods = Math.round(inp.termYears * f.perYear);
  const sim = simulate(mortgage, inp.rate, f.perYear, payment, termPeriods, pos(inp.lumpSum ?? 0), pos(inp.extraPerPayment ?? 0));
  const baseMonthly = mortgagePayment(mortgage, inp.rate, Math.round(inp.amortYears * 12));
  const base = simulate(mortgage, inp.rate, 12, baseMonthly, 60, 0, 0);

  // Renewal: balance at end of term, paid off over what's left of the original amortization.
  const leftMonths = Math.max(1, Math.round(inp.amortYears * 12) - Math.round(inp.termYears * 12));
  const balT = sim.atTerm.balance;
  const pay0 = mortgagePayment(balT, inp.rate, leftMonths);
  const renewal = [0, 0.01, 0.02].map((d) => {
    const p = mortgagePayment(balT, inp.rate + d, leftMonths);
    return { rate: inp.rate + d, payment: p, change: p - pay0 };
  });

  // CMHC tiers at this price: 5% (or the minimum), 10%, 15%, 20%.
  const premAt = (d: number) => { const l = price - d; const r = cmhcRate(price ? l / price : 0, inp.amortYears, h); return { r, p: l * r }; };
  const curCost = premium + pst;
  const tiers: TierStep[] = needs20 ? [] : [0.05, 0.10, 0.15, 0.20].map((pct) => {
    const d = Math.max(price * pct, pct === 0.05 ? minDown : 0);
    const { r, p } = premAt(d);
    return { downPct: pct, down: d, premiumRate: r, premium: p, extra: pos(d - down), saving: pos(curCost - p * (1 + h.cmhcPstRate)) };
  });
  const nextTier = tiers.find((t) => t.down > down + 0.5 && t.premiumRate < cRate - 1e-9 && t.down >= minDown) ?? null;

  const lifeYears = sim.periods / f.perYear;
  return {
    downPayment: down, downPct: price ? down / price : 0, minDown, downTooLow: down + 0.5 < minDown, needs20,
    loan, cmhcRate: cRate, cmhcPremium: premium, cmhcPst: pst, mortgage,
    payment, perYear: f.perYear, monthlyEquivalent: (payment * f.perYear) / 12,
    monthlyPropertyTax: (price * pos(inp.propertyTaxRate)) / 12,
    firstPayment: { interest: mortgage * i, principal: payment - mortgage * i },
    ltt, receipt, cashToClose,
    term: { months: Math.round(inp.termYears * 12), ...sim.atTerm },
    life: { interest: sim.interest, payments: sim.periods, years: lifeYears, paid: sim.interest + sim.principal },
    base: { interest: base.interest, years: base.periods / 12 },
    interestSaved: pos(base.interest - sim.interest), yearsSaved: pos(base.periods / 12 - lifeYears),
    schedule: sim.schedule,
    renewal, tiers, nextTier,
    long30NeedsFirstTime: inp.amortYears > 25 && cRate > 0,
  };
}
