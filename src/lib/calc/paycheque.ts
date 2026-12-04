/**
 * First paycheque (Kids K6, Grades 9–10).
 * A steady part-time job, paid every two weeks. Yearly amounts use the salary engine (same rules as
 * the salary after tax page) and are split evenly across 26 pays, which is how payroll withholding
 * works for steady pay. CPP is only deducted from age 18; EI is deducted at any age.
 */
import { salaryAfterTax, payrollDeductions, type RatesYear } from "./salary";

export interface PayInput { wage: number; hoursPerWeek: number; age: number; weeksPerYear?: number }
export interface PayStub {
  periods: number;
  hoursPerPay: number;
  gross: number; cpp: number; ei: number; tax: number; net: number;
  yearGross: number; yearCpp: number; yearEi: number; yearTax: number; yearNet: number;
  cppApplies: boolean;
}

export const PAYS_PER_YEAR = 26;

export function paycheque(i: PayInput, r: RatesYear): PayStub {
  const weeks = i.weeksPerYear ?? 52;
  const yearGross = Math.max(0, i.wage) * Math.max(0, i.hoursPerWeek) * weeks;
  const s = salaryAfterTax({ salary: yearGross }, r);
  const p = payrollDeductions(yearGross, r);
  const cppApplies = i.age >= 18;
  const yearCpp = cppApplies ? p.cpp + p.cpp2 : 0;
  const yearEi = p.ei, yearTax = s.incomeTax;
  const yearNet = yearGross - yearCpp - yearEi - yearTax;
  const n = PAYS_PER_YEAR, per = (v: number) => v / n;
  return {
    periods: n, hoursPerPay: i.hoursPerWeek * weeks / n,
    gross: per(yearGross), cpp: per(yearCpp), ei: per(yearEi), tax: per(yearTax), net: per(yearNet),
    yearGross, yearCpp, yearEi, yearTax, yearNet, cppApplies,
  };
}
