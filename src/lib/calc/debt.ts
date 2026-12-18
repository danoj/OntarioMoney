/**
 * Debt payoff (gap-fill batch, page 2).
 * Interest each month = balance × (APR ÷ 12), added BEFORE the payment comes off (real cards charge
 * daily; monthly is close and checkable by hand). Minimum-only: the greater of a dollar floor and a
 * percentage of the balance (after that month's interest) - the FCAC's typical rule is $10 or 3%.
 * Multi-debt: every debt gets its minimum; whatever is left of the monthly budget goes to one target
 * debt (snowball: smallest balance first; avalanche: highest rate first). When a debt is cleared
 * its payment rolls into the next target, so the monthly budget never changes.
 */
export interface CardRun { months: number | null; interest: number; paid: number; balances: number[]; lastPayment: number }
const MAX_MONTHS = 1200;
const cents = (n: number) => Math.round(n * 100) / 100;

function run(P: number, apr: number, payFor: (balAfterInterest: number) => number): CardRun {
  const r = Math.max(0, apr) / 12;
  let b = Math.max(0, P), interest = 0, paid = 0, last = 0;
  const balances = [b];
  if (b === 0) return { months: 0, interest: 0, paid: 0, balances, lastPayment: 0 };
  for (let m = 1; m <= MAX_MONTHS; m++) {
    const i = b * r; interest += i; b += i;
    const pay = Math.min(b, Math.max(0, payFor(b)));
    if (pay <= i + 1e-9 && pay < b) { balances.push(b); return { months: null, interest, paid, balances, lastPayment: pay }; } // payment never beats the interest
    b -= pay; paid += pay; last = pay; balances.push(Math.max(0, b));
    if (b <= 0.005) return { months: m, interest: cents(interest), paid: cents(paid), balances, lastPayment: cents(pay) };
  }
  return { months: null, interest, paid, balances, lastPayment: last };
}

/** One card, fixed monthly payment. */
export const cardFixed = (balance: number, apr: number, payment: number) => run(balance, apr, () => payment);
/** One card, minimum payments only: max(floor, pct × balance). */
export const cardMinimum = (balance: number, apr: number, pct = 0.03, floor = 10) => run(balance, apr, (b) => Math.max(floor, b * pct));
/** The payment needed to clear a card in `months` (fixed payment). */
export function paymentFor(balance: number, apr: number, months: number): number {
  const r = apr / 12;
  if (months <= 0 || balance <= 0) return 0;
  return cents(r === 0 ? balance / months : (balance * r) / (1 - Math.pow(1 + r, -months)));
}

export interface Debt { name: string; balance: number; apr: number; min: number }
export type Strategy = "snowball" | "avalanche";
export interface MultiRun {
  months: number | null; interest: number; paid: number;
  order: { name: string; month: number }[];
  /** total owed at the end of each month, starting with month 0 */
  owed: number[];
}

export function multiPayoff(debts: Debt[], extra: number, strategy: Strategy): MultiRun {
  const ds = debts.filter((d) => d.balance > 0).map((d) => ({ ...d, b: d.balance, done: false }));
  const budget = ds.reduce((a, d) => a + Math.max(0, d.min), 0) + Math.max(0, extra);
  let interest = 0, paid = 0;
  const order: { name: string; month: number }[] = [];
  const owed = [ds.reduce((a, d) => a + d.b, 0)];
  if (!ds.length) return { months: 0, interest: 0, paid: 0, order, owed };
  for (let m = 1; m <= MAX_MONTHS; m++) {
    let intThisMonth = 0;
    for (const d of ds) if (!d.done) { const i = d.b * d.apr / 12; d.b += i; interest += i; intThisMonth += i; }
    let left = budget;
    // minimums first
    for (const d of ds) if (!d.done) { const p = Math.min(d.b, Math.max(0, d.min)); d.b -= p; left -= p; paid += p; }
    // then the rest to the target, rolling on to the next target if one clears
    while (left > 0.005) {
      const open = ds.filter((d) => !d.done && d.b > 0.005);
      if (!open.length) break;
      const t = strategy === "snowball" ? open.sort((a, b) => a.b - b.b || b.apr - a.apr)[0] : open.sort((a, b) => b.apr - a.apr || a.b - b.b)[0];
      const p = Math.min(t.b, left); t.b -= p; left -= p; paid += p;
    }
    for (const d of ds) if (!d.done && d.b <= 0.005) { d.done = true; d.b = 0; order.push({ name: d.name, month: m }); }
    const total = ds.reduce((a, d) => a + d.b, 0);
    owed.push(total);
    if (total <= 0.005) return { months: m, interest: cents(interest), paid: cents(paid), order, owed };
    if (budget <= intThisMonth + 1e-9) return { months: null, interest, paid, order, owed }; // budget can't beat the interest
  }
  return { months: null, interest, paid, order, owed };
}
