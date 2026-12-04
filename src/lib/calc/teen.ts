/**
 * Kids Grades 7–12 (plan v2.2): currency, buy vs lease, budget, appreciation and depreciation,
 * annuities and the full cost of a car. Plain formulas, shown on the pages so students can check them.
 */
import { HST_ON } from "./goal";

/* ---------- Currency (Gr 7 F1.1, Gr 8 F1.1) ---------- */
/** Bank of Canada daily rates: Canadian dollars for one unit of each currency. */
export const FX_DATE = "2026-12-03";
export const FX: { code: string; name: string; flag: string; cad: number; sym: string }[] = [
  { code: "USD", name: "US dollar", flag: "🇺🇸", cad: 1.4266, sym: "US$" },
  { code: "EUR", name: "Euro", flag: "🇪🇺", cad: 1.5431, sym: "€" },
  { code: "GBP", name: "UK pound", flag: "🇬🇧", cad: 1.8507, sym: "£" },
  { code: "MXN", name: "Mexican peso", flag: "🇲🇽", cad: 0.07248, sym: "MX$" },
  { code: "JPY", name: "Japanese yen", flag: "🇯🇵", cad: 0.00888, sym: "¥" },
  { code: "CNY", name: "Chinese yuan", flag: "🇨🇳", cad: 0.2142, sym: "CN¥" },
  { code: "INR", name: "Indian rupee", flag: "🇮🇳", cad: 0.01535, sym: "₹" },
  { code: "AUD", name: "Australian dollar", flag: "🇦🇺", cad: 0.9446, sym: "A$" },
];
export const toForeign = (cad: number, rate: number) => cad / rate;
export const toCad = (foreign: number, rate: number) => foreign * rate;
/** Typical extra costs over the Bank of Canada rate. Illustrative: check your own bank and card. */
export const PAY_WAYS = [
  { id: "nofee", name: "Card with no foreign transaction fee", markup: 0 },
  { id: "card", name: "Most credit and debit cards (2.5% fee)", markup: 0.025 },
  { id: "bank", name: "Cash from your bank before you go", markup: 0.03 },
  { id: "airport", name: "Cash from an airport exchange booth", markup: 0.09 },
] as const;
export const payAbroad = (foreign: number, rate: number) => PAY_WAYS.map((w) => ({ ...w, cad: foreign * rate * (1 + w.markup) }));

/* ---------- Loans (shared) ---------- */
/** Monthly payment for a loan, interest compounded monthly. */
export function loanPayment(principal: number, annual: number, months: number) {
  if (months <= 0) return 0;
  const i = annual / 12;
  return i === 0 ? principal / months : principal * i / (1 - Math.pow(1 + i, -months));
}
export function balanceAfter(principal: number, annual: number, months: number, paid: number) {
  const i = annual / 12; if (i === 0) return Math.max(0, principal - (principal / months) * paid);
  const p = loanPayment(principal, annual, months);
  return Math.max(0, principal * Math.pow(1 + i, paid) - p * (Math.pow(1 + i, paid) - 1) / i);
}

/* ---------- Buy vs lease (Gr 9 MTH1W F1.3) ---------- */
export interface LeaseInput { price: number; down: number; rate: number; loanMonths: number; leaseMonths: number; residual: number }
export interface LeaseResult {
  buy: { financed: number; payment: number; paidByEnd: number; owedAtEnd: number; value: number; equity: number; net: number };
  lease: { residualValue: number; base: number; payment: number; paidByEnd: number; net: number; depreciation: number; finance: number };
  cheaper: "buy" | "lease";
}
/**
 * Compared over the lease term. Buying: HST is paid on the price and financed; at the end you own a car worth
 * the residual value and still owe the rest of the loan. Leasing: payment = depreciation part + finance part
 * (money factor = rate ÷ 2400 in percent, i.e. rate ÷ 24), and Ontario HST is charged on each payment.
 */
export function buyVsLease(i: LeaseInput): LeaseResult {
  const value = i.price * i.residual;
  const financed = Math.max(0, i.price * (1 + HST_ON) - i.down);
  const bp = loanPayment(financed, i.rate, i.loanMonths);
  const paidMonths = Math.min(i.leaseMonths, i.loanMonths);
  const owed = paidMonths >= i.loanMonths ? 0 : balanceAfter(financed, i.rate, i.loanMonths, paidMonths);
  const buyPaid = i.down + bp * paidMonths;
  const equity = value - owed;
  const cap = Math.max(0, i.price - i.down / (1 + HST_ON));
  const depreciation = Math.max(0, cap - value) / i.leaseMonths;
  const finance = (cap + value) * (i.rate / 24);
  const base = depreciation + finance;
  const lp = base * (1 + HST_ON);
  const leasePaid = i.down + lp * i.leaseMonths;
  const buyNet = buyPaid - equity;
  return {
    buy: { financed, payment: bp, paidByEnd: buyPaid, owedAtEnd: owed, value, equity, net: buyNet },
    lease: { residualValue: value, base, payment: lp, paidByEnd: leasePaid, net: leasePaid, depreciation, finance },
    cheaper: buyNet <= leasePaid ? "buy" : "lease",
  };
}

/* ---------- Budget builder (Gr 9 MTH1W F1.4) ---------- */
export interface Line { id: string; label: string; amount: number; shelter?: boolean; saving?: boolean }
export const SHELTER_GUIDE = 0.3;
export function budgetCheck(income: number, lines: Line[]) {
  const spent = lines.reduce((s, l) => s + l.amount, 0);
  const shelter = lines.filter((l) => l.shelter).reduce((s, l) => s + l.amount, 0);
  const saving = lines.filter((l) => l.saving).reduce((s, l) => s + l.amount, 0);
  return { spent, left: income - spent, shelter, shelterShare: income > 0 ? shelter / income : 0, saving, overShelter: income > 0 && shelter / income > SHELTER_GUIDE };
}

/* ---------- Appreciation and depreciation (Gr 9 MTH1W F1.2) ---------- */
/** Value after t years changing by r a year (r < 0 for depreciation): V = P(1 + r)^t. */
export const valueAt = (p: number, r: number, t: number) => p * Math.pow(1 + r, t);

/* ---------- Annuities (Gr 11–12) ---------- */
/** Periodic rate: the yearly rate split across the payment periods (compounding matches the payments). */
export const periodRate = (annual: number, perYear: number) => annual / perYear;
export const fvAnnuity = (pmt: number, i: number, n: number) => (i === 0 ? pmt * n : pmt * (Math.pow(1 + i, n) - 1) / i);
export const pvAnnuity = (pmt: number, i: number, n: number) => (i === 0 ? pmt * n : pmt * (1 - Math.pow(1 + i, -n)) / i);
export const pmtForFv = (fv: number, i: number, n: number) => (n <= 0 ? 0 : i === 0 ? fv / n : fv * i / (Math.pow(1 + i, n) - 1));
export const pmtForPv = (pv: number, i: number, n: number) => (n <= 0 ? 0 : i === 0 ? pv / n : pv * i / (1 - Math.pow(1 + i, -n)));
/** The terms of the geometric series for a future value: last payment earns nothing, first earns n−1 periods. */
export const fvTerms = (pmt: number, i: number, n: number) => Array.from({ length: n }, (_, k) => pmt * Math.pow(1 + i, n - 1 - k));

/* ---------- Full cost of a car (Gr 11–12) ---------- */
export interface CarInput {
  price: number; years: number; dep1: number; depAfter: number; // value drops dep1 in year 1, depAfter each later year
  insurance: number; km: number; fuel: "gas" | "ev"; lPer100: number; gasPrice: number; kwhPer100: number; kwhPrice: number;
  maintenance: number; rate: number; down: number; loanMonths: number;
}
export function carCost(c: CarInput) {
  const value = c.price * (1 - c.dep1) * Math.pow(1 - c.depAfter, Math.max(0, c.years - 1));
  const depreciation = c.price - value;
  const energyYear = c.fuel === "gas" ? c.km / 100 * c.lPer100 * c.gasPrice : c.km / 100 * c.kwhPer100 * c.kwhPrice;
  const financed = Math.max(0, c.price * (1 + HST_ON) - c.down);
  const pmt = loanPayment(financed, c.rate, c.loanMonths);
  const months = Math.min(c.years * 12, c.loanMonths);
  const interest = pmt * months - (financed - balanceAfter(financed, c.rate, c.loanMonths, months));
  const hst = c.price * HST_ON;
  const parts = { depreciation, hst, interest, insurance: c.insurance * c.years, energy: energyYear * c.years, maintenance: c.maintenance * c.years };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  return { value, parts, total, perYear: total / c.years, perMonth: total / (c.years * 12), perKm: total / (c.km * c.years), energyYear, payment: pmt };
}
