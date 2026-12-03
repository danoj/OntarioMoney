/**
 * TFSA contribution room, following the CRA rules:
 *  - You earn the full annual limit for every year from 2009 in which you are 18 or older
 *    and resident in Canada at any time in the year. A year spent outside Canada for the
 *    whole year earns nothing.
 *  - Unused room carries forward forever.
 *  - Withdrawals are added back to your room on January 1 of the next year, not right away.
 *  - Any excess is taxed 1% a month on the highest excess in each month, until it is
 *    withdrawn or absorbed by new room on January 1.
 * Limits come from data/rates-*.json (registered.tfsaLimitsByYear). Nothing hard-coded.
 */

export type Limits = Record<string, number>;

export interface TfsaInput {
  /** Year you were born. */
  birthYear: number;
  /** Year you became a Canadian resident. 0 (or anything before 2009) means since 2009 or earlier. */
  residentSince: number;
  /** Whole calendar years since then that you lived outside Canada for the entire year. */
  yearsAway?: number;
  /** The year "today" falls in (the tracker's current year). */
  year: number;
  /** Total put in, every year before `year`. */
  contributedBefore: number;
  /** Total taken out, every year before `year`. */
  withdrawnBefore: number;
  /** Put in so far this year. */
  contributedThisYear: number;
  /** Taken out so far this year. */
  withdrawnThisYear: number;
  /** Optional: room on January 1 of `year` as shown in CRA My Account. If given, it is used instead of the history. */
  craRoom?: number | null;
}

export interface TfsaYearRow { year: number; age: number; limit: number; earned: boolean; cumulative: number }

export interface TfsaResult {
  firstYear: number;
  /** Sum of the annual limits you've earned through `year`. */
  limitsEarned: number;
  /** Room on January 1 of `year` (from history, or CRA's number if given). */
  roomJan1: number;
  /** Room you can use today. Negative means you are over. */
  roomToday: number;
  /** How much you are over right now (0 if not). */
  excess: number;
  /** The next year's limit, or null if it isn't announced yet. */
  nextLimit: number | null;
  /** Room on January 1 of next year: today + this year's withdrawals + next year's limit. Null if next limit unknown. */
  roomNextJan1: number | null;
  /** Room you'd have from history alone, for comparing with CRA's number. */
  roomJan1FromHistory: number;
  rows: TfsaYearRow[];
}

export function firstEligibleYear(birthYear: number, residentSince: number) {
  return Math.max(2009, birthYear + 18, residentSince || 0);
}

export function tfsaRoom(i: TfsaInput, limits: Limits): TfsaResult {
  const firstYear = firstEligibleYear(i.birthYear, i.residentSince);
  const away = Math.max(0, Math.round(i.yearsAway ?? 0));
  const rows: TfsaYearRow[] = [];
  let cumulative = 0;
  const years = Object.keys(limits).map(Number).sort((a, b) => a - b);
  // Years away are taken off the most recent eligible years before this year (we don't know which; the total is what matters).
  // This year always counts: you're resident now.
  const pastEligible = years.filter((y) => y >= firstYear && y < i.year);
  const skip = new Set(away ? pastEligible.slice(-away) : []);
  for (const y of years) {
    const earned = y >= firstYear && y <= i.year && !skip.has(y);
    if (earned) cumulative += limits[y];
    rows.push({ year: y, age: y - i.birthYear, limit: limits[y], earned, cumulative });
  }
  const limitsEarned = cumulative;
  const roomJan1FromHistory = limitsEarned + i.withdrawnBefore - i.contributedBefore;
  const roomJan1 = i.craRoom != null && isFinite(i.craRoom) ? i.craRoom : roomJan1FromHistory;
  const roomToday = roomJan1 - i.contributedThisYear;
  const excess = Math.max(0, -roomToday);
  const nl = limits[i.year + 1];
  const nextLimit = nl == null ? null : nl;
  const nextEligible = i.year + 1 >= firstYear;
  const roomNextJan1 = nextLimit == null ? null : roomToday + i.withdrawnThisYear + (nextEligible ? nextLimit : 0);
  return { firstYear, limitsEarned, roomJan1, roomToday, excess, nextLimit, roomNextJan1, roomJan1FromHistory, rows };
}

export interface CheckResult {
  fits: boolean;
  /** Room left after the deposit (negative = over). */
  leftAfter: number;
  /** Amount over the limit after the deposit. */
  excess: number;
  /** Months the excess would be taxed if left in until December 31 (this month counts). */
  months: number;
  /** 1% × excess × months, if left in until December 31. */
  taxIfLeft: number;
  /** 1% × excess: the least it costs, even if taken out this month. */
  taxIfFixedNow: number;
  /** Excess still there after January 1 (new room absorbs the rest). Null if next limit unknown. */
  excessAfterJan1: number | null;
}

/**
 * "Can I put $X in today?" `month` is 1–12 (the month the deposit is made).
 * CRA charges 1% of the highest excess in each month the excess exists, including the
 * month it starts, even if it is fixed later that month.
 */
export function checkDeposit(r: TfsaResult, amount: number, month: number): CheckResult {
  const leftAfter = r.roomToday - amount;
  const excess = Math.max(0, -leftAfter);
  const months = excess > 0 ? 13 - Math.min(12, Math.max(1, Math.round(month))) : 0;
  const taxIfLeft = round2(excess * 0.01 * months);
  const taxIfFixedNow = round2(excess * 0.01);
  const excessAfterJan1 = r.roomNextJan1 == null ? null : Math.max(0, -(r.roomNextJan1 - amount));
  return { fits: excess === 0, leftAfter, excess, months, taxIfLeft, taxIfFixedNow, excessAfterJan1 };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The tracker's current year: today's year, kept inside the years we have limits for. */
export function trackerYear(today: Date, limits: Limits) {
  const ys = Object.keys(limits).map(Number);
  return Math.min(Math.max(...ys), Math.max(Math.min(...ys), today.getFullYear()));
}
