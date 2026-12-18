/**
 * CPP + OAS estimator (P10). Pure functions, no DOM, every rate from data/rates-2026.json.
 *
 * All money is in today's dollars: CPP, OAS, GIS and the tax brackets are indexed to inflation,
 * so the drawdown uses a growth rate after inflation and keeps spending flat.
 *
 * Tax on retirement income reuses the P1 brackets, surtax, tax reduction and Health Premium, with
 * the credits a retiree gets instead of a worker's: age amount (65+), pension income amount
 * (workplace pension, and RRIF withdrawals at 65+), and the Canada employment amount only on
 * part-time pay. CPP/EI on part-time pay are left out.
 */
import { federalBasicPersonalAmount, healthPremium, taxOnBrackets, type RatesYear } from "./salary";

export interface RetirementRules {
  cpp: { max65: number; avgNew65: number; earlyPerMonth: number; latePerMonth: number; earliest: number; latest: number };
  oas: { max65to74: number; max75plus: number; deferPerMonth: number; latest: number; fullYears: number; minYears: number };
  oasRecovery: { threshold: number; rate: number };
  gis: {
    single: { max: number; cutoff: number; topUpFrom: number; topUpCutoff: number };
    couple: { max: number; cutoff: number; topUpFrom: number; topUpCutoff: number };
    workExemptFull: number; workExemptHalf: number;
  };
  credits: {
    federal: { ageAmount: number; ageThreshold: number; ageRate: number; pensionAmount: number };
    ontario: { ageAmount: number; ageThreshold: number; ageRate: number; pensionAmount: number };
  };
  rrifFactors: Record<string, number>;
  splitShare: number;
  inflation: number;
  planner?: { capGainsInclusion: number; defaultReturn: number; lifeExpectancy: number };
}

const clamp0 = (n: number) => (n > 0 ? n : 0);
const cents = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------- CPP and OAS amounts

/** CPP a month at a start age, from the pension at 65: −0.6%/month before 65, +0.7%/month after. */
export function cppAt(at65: number, startAge: number, r: RetirementRules): number {
  const months = Math.round((Math.min(r.cpp.latest, Math.max(r.cpp.earliest, startAge)) - 65) * 12);
  const f = months < 0 ? 1 + months * r.cpp.earlyPerMonth : 1 + months * r.cpp.latePerMonth;
  return cents(at65 * f);
}

/** OAS a month at a start age (65–70, +0.6%/month deferred), pro-rated by years in Canada after 18. */
export function oasAt(startAge: number, yearsInCanada: number, r: RetirementRules, age75plus = false): number {
  const yrs = Math.min(r.oas.fullYears, Math.floor(yearsInCanada));
  if (yrs < r.oas.minYears) return 0;
  const months = Math.round((Math.min(r.oas.latest, Math.max(65, startAge)) - 65) * 12);
  const base = age75plus ? r.oas.max75plus : r.oas.max65to74;
  return cents(base * (yrs / r.oas.fullYears) * (1 + months * r.oas.deferPerMonth));
}

/** OAS recovery tax ("clawback") for a year: 15% of net income over the threshold, at most the OAS. */
export function oasClawback(netIncome: number, oasYear: number, r: RetirementRules): number {
  return Math.min(oasYear, clamp0(netIncome - r.oasRecovery.threshold) * r.oasRecovery.rate);
}

/** Income that counts for GIS: everything but OAS (and GIS); the first $5,000 of pay is exempt, and half of the next $10,000. */
export function gisIncome(otherIncome: number, work: number, r: RetirementRules): number {
  const w = clamp0(work);
  const exempt = Math.min(w, r.gis.workExemptFull) + Math.min(clamp0(w - r.gis.workExemptFull), r.gis.workExemptHalf) / 2;
  return clamp0(otherIncome + w - exempt);
}

/**
 * GIS a month. Single: the base part falls $1 for each $2 of income, and the top-up part also falls
 * $1 for each $4 above $2,000, so it is gone at the top-up cut-off. Couple (both on OAS): income is
 * the couple's combined, each gets $1 less for each $4 of it, and the top-up falls $1 per $8 above $4,000.
 * Service Canada works in $24 steps of income, so results can differ from its table by a few dollars.
 */
export function gisMonthly(income: number, couple: boolean, r: RetirementRules): number {
  const g = couple ? r.gis.couple : r.gis.single;
  const inc = clamp0(income);
  if (inc >= g.cutoff) return 0;
  const baseRate = couple ? 0.25 : 0.5, topRate = couple ? 0.125 : 0.25;
  const topUpYear = (g.topUpCutoff - g.topUpFrom) * topRate;
  const topUpLoss = Math.min(topUpYear, clamp0(inc - g.topUpFrom) * topRate);
  return cents(clamp0((g.max * 12 - inc * baseRate - topUpLoss) / 12));
}

// ---------------------------------------------------------------- tax on retirement income

export interface RetireeIncome {
  cpp: number;        // a year
  oas: number;        // a year, before the clawback
  pension: number;    // workplace pension, a year (pension-credit eligible)
  rrif: number;       // RRIF / RRSP withdrawals, a year (pension-credit eligible at 65+)
  work: number;       // part-time pay, a year
  other?: number;     // other taxable income with no special credit (interest, rent, taxable capital gains), a year
  age: number;
  splitIn?: number;   // eligible pension income received from a spouse by splitting
  splitOut?: number;  // eligible pension income given to a spouse
}

export interface RetireeTax {
  netIncome: number;      // before the clawback deduction
  clawback: number;
  taxable: number;
  federal: number; ontario: number; healthPremium: number;
  incomeTax: number;      // federal + Ontario incl. Health Premium
  totalTaken: number;     // tax + clawback
  afterTax: number;       // cash left of the taxable income (GIS not included)
  marginal: number;       // tax + clawback on the next $100
}

export function retireeTax(i: RetireeIncome, R: RatesYear, r: RetirementRules): RetireeTax {
  const t = calc(i, R, r);
  const t2 = calc({ ...i, pension: i.pension + 100 }, R, r);
  return { ...t, marginal: (t2.totalTaken - t.totalTaken) / 100 };
}

function calc(i: RetireeIncome, R: RatesYear, r: RetirementRules): Omit<RetireeTax, "marginal"> {
  const on = R.provinces.ontario, cf = r.credits.federal, co = r.credits.ontario;
  const eligible = clamp0(i.pension + (i.age >= 65 ? i.rrif : 0) - (i.splitOut ?? 0) + (i.splitIn ?? 0));
  const net = clamp0(i.cpp + i.oas + i.pension + i.rrif + i.work + (i.other ?? 0) - (i.splitOut ?? 0) + (i.splitIn ?? 0));
  const claw = oasClawback(net, i.oas, r);
  const taxable = clamp0(net - claw); // the recovery tax is deducted on line 23500

  // Federal
  const age = (x: { ageAmount: number; ageThreshold: number; ageRate: number }) => (i.age >= 65 ? clamp0(x.ageAmount - clamp0(taxable - x.ageThreshold) * x.ageRate) : 0);
  const fCredits = R.federal.creditRate * (federalBasicPersonalAmount(taxable, R) + age(cf) + Math.min(cf.pensionAmount, eligible) + Math.min(R.federal.canadaEmploymentAmount, clamp0(i.work)));
  const federal = clamp0(taxOnBrackets(taxable, R.federal.brackets) - fCredits);

  // Ontario
  const pCredits = on.creditRate * (on.basicPersonalAmount + age(co) + Math.min(co.pensionAmount, eligible));
  const basic = clamp0(taxOnBrackets(taxable, on.brackets) - pCredits);
  const surtax = on.surtax.reduce((s, x) => s + clamp0(basic - x.over) * x.rate, 0);
  const before = basic + surtax;
  const reduction = Math.min(before, clamp0(2 * on.taxReduction.basicAmount - before));
  const hp = healthPremium(taxable, on.healthPremium);
  const ontario = before - reduction + hp;

  const incomeTax = federal + ontario;
  return {
    netIncome: cents(net), clawback: cents(claw), taxable: cents(taxable),
    federal: cents(federal), ontario: cents(ontario), healthPremium: cents(hp),
    incomeTax: cents(incomeTax), totalTaken: cents(incomeTax + claw),
    afterTax: cents(net - incomeTax - claw),
  };
}

// ---------------------------------------------------------------- the whole picture at one age

export interface Person {
  cpp65: number;          // CPP pension at 65, a month
  cppStart: number;       // 60–70
  oasStart: number;       // 65–70
  yearsInCanada: number;  // after 18
  pension: number;        // workplace pension, a year
  work: number;           // part-time pay, a year
  other?: number;         // other taxable income (interest, taxable capital gains), a year
}

export interface Household {
  you: Person;
  couple: boolean;
  partner?: Person;       // only used when couple
  split: boolean;         // pension splitting on
}

export interface YearPicture {
  age: number;
  rrif: number;                  // your RRIF withdrawal this year
  cpp: number; oas: number;      // yours, a year (OAS before clawback)
  gis: number;                   // yours, a year
  you: RetireeTax;
  partner: RetireeTax | null;
  partnerCpp: number; partnerOas: number; partnerGis: number;
  splitAmount: number;           // eligible pension moved from you to your partner (negative = other way)
  gross: number;                 // household, before tax, incl. GIS
  tax: number;                   // household income tax
  clawback: number;              // household OAS clawback
  afterTax: number;              // household, after tax and clawback, incl. GIS
}

/** One year of household income at `age` (your age; your partner is taken to be the same age). */
export function yearAt(h: Household, age: number, rrif: number, R: RatesYear, r: RetirementRules, splitSteps = 50): YearPicture {
  const you = h.you, p = h.couple ? h.partner ?? null : null;
  const cpp = age >= you.cppStart ? cppAt(you.cpp65, you.cppStart, r) * 12 : 0;
  const oas = age >= you.oasStart ? oasAt(you.oasStart, you.yearsInCanada, r, age >= 75) * 12 : 0;
  const pCpp = p && age >= p.cppStart ? cppAt(p.cpp65, p.cppStart, r) * 12 : 0;
  const pOas = p && age >= p.oasStart ? oasAt(p.oasStart, p.yearsInCanada, r, age >= 75) * 12 : 0;

  const base = { age };
  const mine = (split: number) => ({ ...base, cpp, oas, pension: you.pension, rrif, work: you.work, other: you.other ?? 0, splitOut: Math.max(0, split), splitIn: Math.max(0, -split) });
  const theirs = (split: number) => ({ ...base, cpp: pCpp, oas: pOas, pension: p!.pension, rrif: 0, work: p!.work, other: p!.other ?? 0, splitIn: Math.max(0, split), splitOut: Math.max(0, -split) });

  let split = 0;
  if (p && h.split && age >= 65) {
    // Up to 50% of each spouse's eligible pension income can go to the other. Try steps, keep the best.
    const myElig = you.pension + rrif, theirElig = p.pension;
    const lo = -theirElig * r.splitShare, hi = myElig * r.splitShare;
    let best = Infinity;
    const steps = splitSteps;
    for (let k = 0; k <= steps; k++) {
      const s = lo + ((hi - lo) * k) / steps;
      const cost = retireeTax(mine(s), R, r).totalTaken + retireeTax(theirs(s), R, r).totalTaken;
      if (cost < best - 0.005) { best = cost; split = s; }
    }
  }
  const tYou = retireeTax(mine(split), R, r);
  const tP = p ? retireeTax(theirs(split), R, r) : null;

  // GIS: needs OAS paid; income is last year's in real life, here the same year's (steady state).
  let gis = 0, pGis = 0;
  if (p) {
    const both = oas > 0 && pOas > 0;
    const inc = gisIncome(cpp + you.pension + rrif + (you.other ?? 0), you.work, r) + gisIncome(pCpp + p.pension + (p.other ?? 0), p.work, r);
    // Only the both-on-OAS case is modelled; with one partner deferring OAS, GIS is left at 0 (the page says so).
    if (both) { const g = gisMonthly(inc, true, r) * 12; gis = g; pGis = g; }
  } else if (oas > 0) {
    gis = gisMonthly(gisIncome(cpp + you.pension + rrif + (you.other ?? 0), you.work, r), false, r) * 12;
  }

  const gross = cpp + oas + you.pension + rrif + you.work + (you.other ?? 0) + gis + (p ? pCpp + pOas + p.pension + p.work + (p.other ?? 0) + pGis : 0);
  const tax = tYou.incomeTax + (tP?.incomeTax ?? 0);
  const claw = tYou.clawback + (tP?.clawback ?? 0);
  return {
    age, rrif, cpp, oas, gis, you: tYou, partner: tP, partnerCpp: pCpp, partnerOas: pOas, partnerGis: pGis,
    splitAmount: split, gross: cents(gross), tax: cents(tax), clawback: cents(claw), afterTax: cents(gross - tax - claw),
  };
}

// ---------------------------------------------------------------- drawdown

/** RRIF minimum withdrawal rate at an age (age at January 1). Under 71: 1 ÷ (90 − age). */
export function rrifMinRate(age: number, r: RetirementRules): number {
  if (age < 71) return 1 / (90 - age);
  return r.rrifFactors[String(Math.min(95, age))] ?? r.rrifFactors["95"];
}

export interface DrawdownInput {
  household: Household;
  balance: number;        // RRSP/RRIF when you retire
  startAge: number;       // age the drawdown starts (when you retire)
  spending: number;       // household spending a year, after tax, today's dollars
  growth: number;         // yearly growth after inflation
  toAge?: number;         // default 100
}

export interface DrawRow { age: number; start: number; withdrawal: number; minimum: number; growth: number; end: number; afterTax: number; short: number; picture: YearPicture }
export interface Drawdown { rows: DrawRow[]; runOutAge: number | null; neverRunsOut: boolean; shortFromStart: number }

/** The RRIF withdrawal (gross) that leaves `need` after tax, at least `min`, at most `cap`. */
function withdrawalFor(h: Household, age: number, need: number, min: number, cap: number, R: RatesYear, r: RetirementRules): number {
  const at = (w: number) => yearAt(h, age, w, R, r).afterTax;
  if (cap <= 0) return 0;
  if (at(min) >= need) return min;
  if (at(cap) <= need) return cap;
  let lo = min, hi = cap;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (at(m) < need) lo = m; else hi = m; }
  return hi;
}

export function drawdown(i: DrawdownInput, R: RatesYear, r: RetirementRules): Drawdown {
  const to = i.toAge ?? 100;
  let bal = Math.max(0, i.balance);
  const rows: DrawRow[] = [];
  let runOut: number | null = null;
  for (let age = i.startAge; age <= to; age++) {
    const start = bal;
    const minimum = age >= 72 ? start * rrifMinRate(age - 1, r) : 0; // must be a RRIF by the end of 71; first minimum the next year
    const w = withdrawalFor(i.household, age, i.spending, minimum, start, R, r);
    const pic = yearAt(i.household, age, w, R, r);
    const g = (start - w) * i.growth;
    bal = Math.max(0, start - w + g);
    const short = Math.max(0, i.spending - pic.afterTax);
    rows.push({ age, start: cents(start), withdrawal: cents(w), minimum: cents(minimum), growth: cents(g), end: cents(bal), afterTax: pic.afterTax, short: cents(short), picture: pic });
    if (runOut === null && short > 0.5) runOut = age;
  }
  const first = rows[0];
  return { rows, runOutAge: runOut, neverRunsOut: runOut === null, shortFromStart: first && first.start === 0 ? first.short : 0 };
}

/** Lifetime CPP (today's dollars, no growth) from a start age to an age. */
export function lifetimeCpp(at65: number, startAge: number, toAge: number, r: RetirementRules): number {
  return cppAt(at65, startAge, r) * 12 * Math.max(0, toAge - startAge);
}

/** Age at which starting later catches up with starting earlier (lifetime totals equal). */
export function breakEvenAge(at65: number, early: number, late: number, r: RetirementRules): number {
  const a = cppAt(at65, early, r), b = cppAt(at65, late, r);
  // a × (x − early) = b × (x − late)  →  x = (b·late − a·early) / (b − a)
  return (b * late - a * early) / (b - a);
}
