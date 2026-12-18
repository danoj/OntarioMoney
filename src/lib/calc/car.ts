/**
 * Car loan, Ontario (gap-fill batch, page 3).
 * Dealer purchase: 13% HST on (price − trade-in). Private sale: 13% RST on the greater of the purchase
 * price or the Red Book wholesale value, no trade-in credit (paid at ServiceOntario when you register).
 * Down payment is paid AFTER tax. Loan payment is the standard monthly-compounding amortization.
 * Checked against Muse's vector: $35,000, $5,000 down, no trade-in -> financed $34,550, 60 months at 6.99% = $683.97.
 */
export type Sale = "dealer" | "private";
export interface CarInput { price: number; down: number; tradeIn: number; fees: number; rate: number; months: number; sale: Sale; wholesale?: number; taxRate?: number }
export interface CarResult {
  taxableAmount: number; tax: number; totalDue: number; financed: number; payment: number;
  totalPaid: number; interest: number; totalCost: number; tradeInUsed: number; ltv: number;
}
const cents = (n: number) => Math.round(n * 100) / 100;
export const HST = 0.13;

export function loanPayment(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const i = annualRate / 12;
  return i === 0 ? principal / months : (principal * i) / (1 - Math.pow(1 + i, -months));
}

export function carLoan(c: CarInput): CarResult {
  const price = Math.max(0, c.price), rate = c.taxRate ?? HST;
  const trade = c.sale === "dealer" ? Math.min(price, Math.max(0, c.tradeIn)) : 0;
  const taxable = c.sale === "dealer" ? price - trade : Math.max(price, Math.max(0, c.wholesale ?? 0));
  const tax = cents(taxable * rate);
  const fees = Math.max(0, c.fees);
  const totalDue = cents(price - trade + tax + fees); // what you owe the seller after the trade-in credit
  const financed = Math.max(0, cents(totalDue - Math.max(0, c.down)));
  const n = Math.max(1, Math.round(c.months));
  const payment = cents(loanPayment(financed, Math.max(0, c.rate), n));
  const totalPaid = cents(payment * n);
  const interest = cents(Math.max(0, totalPaid - financed));
  return { taxableAmount: cents(taxable), tax, totalDue, financed, payment, totalPaid, interest, totalCost: cents(price + tax + fees + interest), tradeInUsed: trade, ltv: price > 0 ? financed / price : 0 };
}
