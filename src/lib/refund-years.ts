import r26 from "../../data/rates-2026.json";
import r27 from "../../data/rates-2027.json";
import type { RatesYear } from "./calc/salary";

/**
 * The RRSP refund page works for two tax years at once. A contribution made in the first 60 days of 2027
 * (until the deadline) can be claimed on the 2026 return at 2026 rates, so 2026 stays the default until that
 * deadline has passed, then 2027 becomes the default.
 */
export type RefundYear = 2026 | 2027;
export const REFUND_YEARS: Record<RefundYear, { rates: RatesYear; reg: typeof r26.registered; checked: string; sources: typeof r26.sources; prime: number }> = {
  2026: { rates: r26 as unknown as RatesYear, reg: r26.registered, checked: r26.checked, sources: r26.sources, prime: r26.housing.heloc.prime },
  2027: { rates: r27 as unknown as RatesYear, reg: r27.registered as unknown as typeof r26.registered, checked: r27.checked, sources: r27.sources as unknown as typeof r26.sources, prime: r27.housing.heloc.prime },
};

/** Calendar date as YYYY-MM-DD in the given date's own (local) time. */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** 2026 until its contribution deadline (inclusive) has passed, then 2027. */
export function defaultRefundYear(now: Date): RefundYear {
  return isoDay(now) <= REFUND_YEARS[2026].reg.rrspDeadline ? 2026 : 2027;
}
