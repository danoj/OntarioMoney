/**
 * Mortgage penalty and break-even (gap-fill batch, page 4). Builds on the renewal engine (renewal.ts).
 * Penalty = the greater of 3 months' interest or the interest rate differential (IRD), fixed rates only;
 * variable rates are normally 3 months' interest. Two IRD methods:
 *   posted-rate (most big banks): comparison rate = today's POSTED rate for the time left - the discount you got at signing
 *   offered-rate (monolines and many others): comparison rate = the lender's current OFFERED rate for the time left
 * IRD = balance x (your rate - comparison rate) x years left. A lump-sum prepayment privilege paid first
 * shrinks the balance the penalty is charged on, so the penalty drops in proportion.
 */
import { breakVerdict, postedForMonths, type RenewalRules } from "./renewal";

const cents = (n: number) => Math.round(n * 100) / 100;

export interface PenaltyIn {
  balance: number; rate: number; fixed: boolean; monthsLeft: number;
  postedAtSigning?: number; postedToday?: number; offeredToday?: number;
  lump?: number;
}
export interface PenaltyOut {
  threeMonths: number; irdPosted: number; irdOffered: number;
  postedPenalty: number; offeredPenalty: number; discount: number; comparisonPosted: number; comparisonOffered: number;
  postedToday: number; offeredToday: number;
}

export function penalty(i: PenaltyIn, r: RenewalRules, defaultOffered: number): PenaltyOut {
  const b = Math.max(0, i.balance - Math.max(0, i.lump ?? 0)), yrs = Math.max(0, i.monthsLeft) / 12;
  const three = b * i.rate * 0.25;
  const postedToday = i.postedToday ?? postedForMonths(i.monthsLeft, r);
  const offeredToday = i.offeredToday ?? defaultOffered;
  const discount = Math.max(0, (i.postedAtSigning ?? i.rate + r.defaultSigningDiscount) - i.rate);
  const cmpPosted = postedToday - discount, cmpOffered = offeredToday;
  if (!i.fixed) return { threeMonths: cents(three), irdPosted: 0, irdOffered: 0, postedPenalty: cents(three), offeredPenalty: cents(three), discount, comparisonPosted: cmpPosted, comparisonOffered: cmpOffered, postedToday, offeredToday };
  const irdP = b * Math.max(0, i.rate - cmpPosted) * yrs, irdO = b * Math.max(0, i.rate - cmpOffered) * yrs;
  return { threeMonths: cents(three), irdPosted: cents(irdP), irdOffered: cents(irdO), postedPenalty: cents(Math.max(three, irdP)), offeredPenalty: cents(Math.max(three, irdO)), discount, comparisonPosted: cmpPosted, comparisonOffered: cmpOffered, postedToday, offeredToday };
}

/** What a lump-sum prepayment (inside your yearly privilege) made BEFORE you break saves on the penalty. */
export function lumpSaving(fullPenalty: number, balance: number, lump: number): number {
  if (balance <= 0) return 0;
  const l = Math.min(Math.max(0, lump), balance);
  return cents(fullPenalty * (l / balance));
}

export interface BreakEvenIn { balance: number; rate: number; newRate: number; monthsLeft: number; amortYearsLeft: number; penalty: number; fees: number }
export interface BreakEven { totalCost: number; savedOverTerm: number; net: number; paybackMonths: number | null; worthIt: boolean; savedPerMonth: number }
export function breakEven(i: BreakEvenIn): BreakEven {
  const cost = i.penalty + Math.max(0, i.fees);
  const v = breakVerdict(i.balance, i.rate, i.newRate, i.monthsLeft, cost, i.amortYearsLeft);
  const net = cents(v.savedOverTerm - cost);
  return { totalCost: cents(cost), savedOverTerm: v.savedOverTerm, net, paybackMonths: v.paybackMonths, worthIt: v.worthIt, savedPerMonth: v.savedPerMonth };
}

/** Interest Act s.10: a fixed mortgage with a term over 5 years can be prepaid after year 5 for at most 3 months' interest. */
export const INTEREST_ACT_YEARS = 5;
export const interestActApplies = (termYears: number, yearsSinceSigned: number) => termYears > INTEREST_ACT_YEARS && yearsSinceSigned >= INTEREST_ACT_YEARS;
