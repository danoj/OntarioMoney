/**
 * Cost of borrowing on a credit card (Kids K6, Grades 9–10).
 * Interest is charged monthly at (yearly rate ÷ 12) on what's owed, then the payment comes off.
 * Real cards charge daily interest; monthly is close and easy to check by hand.
 * Minimum payment: a common Canadian rule is a percentage of the balance or a dollar floor, whichever is more.
 */
export type Plan = { kind: "full" } | { kind: "fixed"; amount: number } | { kind: "minimum"; pct: number; floor: number };
export interface PayoffMonth { month: number; interest: number; payment: number; owed: number }
export interface Payoff { months: number | null; interest: number; paid: number; rows: PayoffMonth[] }

const MAX_MONTHS = 1200;

export function payoff(principal: number, rate: number, plan: Plan): Payoff {
  const P = Math.max(0, principal), r = Math.max(0, rate) / 12;
  if (plan.kind === "full" || P === 0) return { months: 0, interest: 0, paid: P, rows: [] };
  let owed = P, interest = 0, paid = 0;
  const rows: PayoffMonth[] = [];
  for (let m = 1; m <= MAX_MONTHS; m++) {
    const start = owed, i = start * r;
    owed += i; interest += i;
    const due = plan.kind === "fixed" ? plan.amount : Math.max(plan.floor, start * plan.pct);
    const pay = Math.min(owed, Math.max(0, due));
    owed -= pay; paid += pay;
    rows.push({ month: m, interest: i, payment: pay, owed });
    if (owed <= 0.005) return { months: m, interest, paid, rows };
    if (pay <= i + 1e-9) return { months: null, interest, paid, rows }; // payment never beats the interest
  }
  return { months: null, interest, paid, rows };
}
