/**
 * First Home Savings Account (FHSA), following the CRA rules (checked 2026-12-04):
 *  - Participation room starts the year you open your first FHSA: $8,000 that year.
 *  - Each later year: $8,000 plus a carryforward, capped by what's left of the $40,000 lifetime limit.
 *  - Carryforward = unused room from last year, but never more than $8,000. Anything above that is gone.
 *  - Contributions are deductible; a qualifying withdrawal for a first home is tax-free.
 *  - The account must close by December 31 of the year of the 15th anniversary of opening,
 *    the year you turn 71, or the year after your first qualifying withdrawal, whichever is first.
 * Limits come from data/rates-*.json (registered.fhsa). Nothing hard-coded here.
 */

export interface FhsaLimits { annual: number; lifetime: number; carryMax: number; maxYears: number }

export interface FhsaYear {
  year: number;
  /** Room you could use this year (annual + carry, capped by lifetime left). */
  room: number;
  /** Carried in from last year (0 in the opening year). */
  carryIn: number;
  /** Put in this year (capped at the room: excess isn't modelled). */
  contributed: number;
  /** Unused room that carries into next year (at most carryMax). */
  carryOut: number;
  /** Unused room that is gone for good at the end of this year. */
  lost: number;
  /** Total put in, every year up to and including this one. */
  cumulative: number;
}

/**
 * Year-by-year room. `contributions` maps year → amount put in that year. Years after `toYear` are ignored.
 * A contribution above the room is capped at the room (the page warns separately).
 */
export function fhsaTimeline(openYear: number, contributions: Record<number, number>, toYear: number, L: FhsaLimits): FhsaYear[] {
  const rows: FhsaYear[] = [];
  let cumulative = 0, carry = 0;
  for (let y = openYear; y <= toYear; y++) {
    const room = Math.max(0, Math.min(L.annual + carry, L.lifetime - cumulative));
    const contributed = Math.max(0, Math.min(contributions[y] ?? 0, room));
    cumulative += contributed;
    const unused = room - contributed;
    // Lifetime room left also limits what can be carried: nothing carries once the $40,000 is used.
    const carryOut = Math.min(L.carryMax, unused, Math.max(0, L.lifetime - cumulative));
    rows.push({ year: y, room, carryIn: carry, contributed, carryOut, lost: Math.max(0, unused - carryOut), cumulative });
    carry = carryOut;
  }
  return rows;
}

/** Value of equal end-of-year contributions growing at `rate` a year (the annuity formula). */
export function annuityValue(amount: number, rate: number, years: number): number {
  if (years <= 0) return 0;
  return rate === 0 ? amount * years : amount * ((Math.pow(1 + rate, years) - 1) / rate);
}

/** Grow a starting balance and a list of end-of-year contributions, one per year. Returns the balance after each year. */
export function growPath(start: number, contributions: number[], rate: number): number[] {
  const out: number[] = [];
  let b = start;
  for (const c of contributions) { b = b * (1 + rate) + c; out.push(b); }
  return out;
}

/**
 * FHSA vs TFSA for the same pre-tax dollars: the FHSA gets the full amount (the deduction gives the tax back),
 * the TFSA gets what's left after tax. Same return on both, so the FHSA wins by the tax saved, not by a better return.
 */
export function fhsaVsTfsa(contributions: number[], taxRate: number, rate: number) {
  const fhsa = growPath(0, contributions, rate);
  const tfsa = growPath(0, contributions.map((c) => c * (1 - taxRate)), rate);
  const f = fhsa[fhsa.length - 1] ?? 0, t = tfsa[tfsa.length - 1] ?? 0;
  return { fhsa: f, tfsa: t, ahead: f - t, fhsaPath: fhsa, tfsaPath: tfsa };
}

/** Last year the account can stay open (December 31 of that year). */
export function closeByYear(openYear: number, birthYear: number | null, L: FhsaLimits, firstWithdrawalYear: number | null = null): number {
  const c = [openYear + L.maxYears];
  if (birthYear) c.push(birthYear + 71);
  if (firstWithdrawalYear) c.push(firstWithdrawalYear + 1);
  return Math.min(...c);
}

export interface FhsaPlanInput {
  /** Year the first FHSA was (or will be) opened. */
  openYear: number;
  /** The current year. */
  year: number;
  /** Put in each past year (openYear … year − 1). */
  past: Record<number, number>;
  /** Put in so far this year. */
  soFar: number;
  /** Planned contribution each year from this year on (this year's total includes `soFar`). */
  perYear: number;
  /** Years until you buy: 1 = you buy at the end of this year. */
  years: number;
  /** Yearly return, e.g. 0.05. */
  rate: number;
  /** Balance in the FHSA today; null = assume past contributions with no growth. */
  balance: number | null;
}

export interface FhsaPlan {
  rows: FhsaYear[];
  /** Room for this year, before this year's deposits. */
  roomThisYear: number;
  /** Room left to use today (this year's room minus what's already in this year). */
  roomToday: number;
  /** What you've put in this year beyond the room (0 if none). */
  over: number;
  /** Lifetime room not yet used, today. */
  lifetimeLeft: number;
  /** Room lost so far (unused room older than one year). */
  lostSoFar: number;
  /** Room that will be lost by the purchase year if you follow the plan. */
  lostByPurchase: number;
  /** Contributions from this year to the purchase year, as planned (after room caps). */
  future: number[];
  /** Calendar years for `future`. */
  futureYears: number[];
  /** FHSA balance at the end of each year to the purchase. */
  path: number[];
  /** Balance at the purchase date. */
  atPurchase: number;
  /** All contributions, past and planned, to the purchase. */
  totalIn: number;
  purchaseYear: number;
}

export function fhsaPlan(i: FhsaPlanInput, L: FhsaLimits): FhsaPlan {
  const purchaseYear = i.year + Math.max(1, Math.round(i.years)) - 1;
  const contrib: Record<number, number> = {};
  for (let y = i.openYear; y < i.year; y++) contrib[y] = Math.max(0, i.past[y] ?? 0);
  // This year and later: the plan, but this year is at least what's already in.
  for (let y = Math.max(i.openYear, i.year); y <= purchaseYear; y++) contrib[y] = y === i.year ? Math.max(i.soFar, i.perYear) : i.perYear;
  const rows = fhsaTimeline(i.openYear, contrib, Math.max(purchaseYear, i.year), L);
  const now = rows.find((r) => r.year === i.year);
  const pastIn = rows.filter((r) => r.year < i.year).reduce((a, r) => a + r.contributed, 0);
  // Room "today" uses the soFar amount only, not the plan.
  const roomThisYear = now ? now.room : 0;
  const roomToday = now ? Math.max(0, now.room - i.soFar) : 0;
  const over = now ? Math.max(0, i.soFar - now.room) : 0;
  const lifetimeLeft = Math.max(0, L.lifetime - pastIn - Math.min(i.soFar, roomThisYear));
  const lostSoFar = rows.filter((r) => r.year < i.year).reduce((a, r) => a + r.lost, 0);
  const lostByPurchase = rows.filter((r) => r.year < purchaseYear).reduce((a, r) => a + r.lost, 0);
  const futureRows = rows.filter((r) => r.year >= i.year && r.year <= purchaseYear);
  // A year before the account opens adds nothing.
  const futureYears: number[] = [], future: number[] = [];
  for (let y = i.year; y <= purchaseYear; y++) { futureYears.push(y); future.push(futureRows.find((r) => r.year === y)?.contributed ?? 0); }
  const start = i.balance ?? pastIn;
  const path = growPath(start, future, i.rate);
  return {
    rows: rows.filter((r) => r.year <= Math.max(purchaseYear, i.year)),
    roomThisYear, roomToday, over, lifetimeLeft, lostSoFar, lostByPurchase,
    future, futureYears, path, atPurchase: path[path.length - 1] ?? start,
    totalIn: pastIn + future.reduce((a, b) => a + b, 0), purchaseYear,
  };
}
