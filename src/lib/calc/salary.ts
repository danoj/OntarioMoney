/**
 * Salary after tax — pure functions, no DOM, no hard-coded rates.
 * Annual (T1-style) estimate for one employee, single, under 65, no dependants.
 * All rates come from a RatesYear object (data/rates-YYYY.json), province selected by key.
 */

export interface Bracket { upTo: number | null; rate: number }
export interface HealthBand { from: number; to: number | null; base: number; rate: number; max: number }
export interface ProvinceRates {
  name: string;
  brackets: Bracket[];
  creditRate: number;
  basicPersonalAmount: number;
  surtax: { over: number; rate: number }[];
  taxReduction: { basicAmount: number; perDependant: number };
  healthPremium: HealthBand[];
}
export interface RatesYear {
  taxYear: number;
  checked: string;
  federal: {
    brackets: Bracket[];
    creditRate: number;
    basicPersonalAmount: { max: number; min: number; phaseOutFrom: number; phaseOutTo: number };
    canadaEmploymentAmount: number;
  };
  payroll: {
    cpp: { ympe: number; basicExemption: number; baseRate: number; firstAdditionalRate: number; maxContribution: number };
    cpp2: { yampe: number; rate: number; maxContribution: number };
    ei: { rate: number; maxInsurableEarnings: number; maxPremium: number };
  };
  provinces: Record<string, ProvinceRates>;
}

export interface SalaryInput {
  salary: number;   // yearly employment income
  bonus?: number;   // bonus / commission (employment income)
  rrsp?: number;    // RRSP deduction claimed
  fhsa?: number;    // FHSA deduction claimed
  otherIncome?: number; // other taxable income (interest, rent, side work): no CPP or EI is taken from it
  rpp?: number;     // registered pension plan contributions
  unionDues?: number;
  province?: string; // default "ontario"
  noCpp?: boolean;   // under 18: no CPP is deducted, so there is no CPP credit or deduction either
}

export interface SalaryResult {
  gross: number;
  taxableIncome: number;
  cppBase: number; cppFirstAdditional: number; cpp: number; cpp2: number; ei: number;
  federal: { onBrackets: number; credits: number; tax: number; basicPersonalAmount: number };
  provincial: { onBrackets: number; credits: number; basic: number; surtax: number; reduction: number; healthPremium: number; tax: number };
  incomeTax: number;
  takeHome: number;          // cash after tax, CPP, EI, RRSP, RPP, dues
  effectiveTaxRate: number;  // income tax ÷ gross
}

const cents = (n: number) => Math.round(n * 100) / 100;
const clamp0 = (n: number) => (n > 0 ? n : 0);

export function taxOnBrackets(income: number, brackets: Bracket[]): number {
  let tax = 0, lower = 0;
  for (const b of brackets) {
    const upper = b.upTo ?? Infinity;
    if (income > lower) tax += (Math.min(income, upper) - lower) * b.rate;
    lower = upper;
  }
  return tax;
}

export function bracketRate(income: number, brackets: Bracket[]): number {
  for (const b of brackets) if (b.upTo === null || income <= b.upTo) return b.rate;
  return brackets[brackets.length - 1].rate;
}

export function healthPremium(taxable: number, bands: HealthBand[]): number {
  for (const b of bands) {
    if (taxable > b.from && (b.to === null || taxable <= b.to)) return Math.min(b.max, b.base + b.rate * (taxable - b.from));
  }
  return 0;
}

export function federalBasicPersonalAmount(netIncome: number, r: RatesYear): number {
  const b = r.federal.basicPersonalAmount;
  if (netIncome <= b.phaseOutFrom) return b.max;
  if (netIncome >= b.phaseOutTo) return b.min;
  return b.max - (b.max - b.min) * ((netIncome - b.phaseOutFrom) / (b.phaseOutTo - b.phaseOutFrom));
}

export function payrollDeductions(gross: number, r: RatesYear) {
  const { cpp, cpp2: c2, ei } = r.payroll;
  const contributory = clamp0(Math.min(gross, cpp.ympe) - cpp.basicExemption);
  const totalRate = cpp.baseRate + cpp.firstAdditionalRate;
  const cppTotal = Math.min(cpp.maxContribution, cents(contributory * totalRate));
  const cppBase = cents(cppTotal * (cpp.baseRate / totalRate));
  const cppFirstAdditional = cents(cppTotal - cppBase);
  const cpp2 = Math.min(c2.maxContribution, cents(clamp0(Math.min(gross, c2.yampe) - cpp.ympe) * c2.rate));
  const eiPremium = Math.min(ei.maxPremium, cents(Math.min(gross, ei.maxInsurableEarnings) * ei.rate));
  return { cpp: cppTotal, cppBase, cppFirstAdditional, cpp2, ei: eiPremium };
}

export function salaryAfterTax(input: SalaryInput, r: RatesYear): SalaryResult {
  const prov = r.provinces[input.province ?? "ontario"];
  if (!prov) throw new Error(`No rates for province "${input.province}"`);
  const employment = clamp0(input.salary) + clamp0(input.bonus ?? 0);
  const rrsp = clamp0(input.rrsp ?? 0), fhsa = clamp0(input.fhsa ?? 0), other = clamp0(input.otherIncome ?? 0), rpp = clamp0(input.rpp ?? 0), dues = clamp0(input.unionDues ?? 0);

  const p0 = payrollDeductions(employment, r);
  const p = input.noCpp ? { ...p0, cpp: 0, cppBase: 0, cppFirstAdditional: 0, cpp2: 0 } : p0;
  // Enhanced CPP (first additional) and CPP2 are deductions; base CPP and EI are credits.
  const taxable = clamp0(employment + other - rrsp - fhsa - rpp - dues - p.cppFirstAdditional - p.cpp2);

  // Federal
  const fBpa = federalBasicPersonalAmount(taxable, r);
  const fOnBrackets = taxOnBrackets(taxable, r.federal.brackets);
  const fCredits = r.federal.creditRate * (fBpa + Math.min(r.federal.canadaEmploymentAmount, employment) + p.cppBase + p.ei);
  const fTax = clamp0(fOnBrackets - fCredits);

  // Provincial
  const pOnBrackets = taxOnBrackets(taxable, prov.brackets);
  const pCredits = prov.creditRate * (prov.basicPersonalAmount + p.cppBase + p.ei);
  const pBasic = clamp0(pOnBrackets - pCredits);
  const surtax = prov.surtax.reduce((s, t) => s + clamp0(pBasic - t.over) * t.rate, 0);
  const beforeReduction = pBasic + surtax;
  const reduction = Math.min(beforeReduction, clamp0(2 * prov.taxReduction.basicAmount - beforeReduction));
  const hp = healthPremium(taxable, prov.healthPremium);
  const pTax = beforeReduction - reduction + hp;

  const incomeTax = fTax + pTax;
  const takeHome = employment + other - incomeTax - p.cpp - p.cpp2 - p.ei - rrsp - fhsa - rpp - dues;

  return {
    gross: employment,
    taxableIncome: cents(taxable),
    cppBase: p.cppBase, cppFirstAdditional: p.cppFirstAdditional, cpp: p.cpp, cpp2: p.cpp2, ei: p.ei,
    federal: { onBrackets: cents(fOnBrackets), credits: cents(fCredits), tax: cents(fTax), basicPersonalAmount: cents(fBpa) },
    provincial: { onBrackets: cents(pOnBrackets), credits: cents(pCredits), basic: cents(pBasic), surtax: cents(surtax), reduction: cents(reduction), healthPremium: cents(hp), tax: cents(pTax) },
    incomeTax: cents(incomeTax),
    takeHome: cents(takeHome),
    effectiveTaxRate: employment > 0 ? incomeTax / employment : 0,
  };
}

/** Share of the next `step` dollars of salary lost to tax, CPP and EI. */
export function nextDollarsLost(input: SalaryInput, r: RatesYear, step = 1000): number {
  const a = salaryAfterTax(input, r), b = salaryAfterTax({ ...input, salary: input.salary + step }, r);
  return (step - (b.takeHome - a.takeHome)) / step;
}

/** Combined federal + provincial income-tax rate on the next dollar (ignores CPP/EI). */
export function marginalTaxRate(input: SalaryInput, r: RatesYear, step = 100): number {
  const a = salaryAfterTax(input, r), b = salaryAfterTax({ ...input, salary: input.salary + step }, r);
  return (b.incomeTax - a.incomeTax) / step;
}

/** Next federal or provincial bracket threshold above the taxable income, or null in the top bracket. */
export function nextBracket(taxable: number, r: RatesYear, province = "ontario"): number | null {
  const all = [...r.federal.brackets, ...r.provinces[province].brackets]
    .map((b) => b.upTo).filter((x): x is number => x !== null && x > taxable).sort((a, b) => a - b);
  return all[0] ?? null;
}
