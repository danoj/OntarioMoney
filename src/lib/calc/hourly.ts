/**
 * Hourly wage <-> salary (gap-fill batch, page 5).
 * annual = hourly × hours a week × weeks paid in the year (52 if you're paid for holidays and vacation).
 * Other periods are the annual pay divided by the number of pay periods: 52 weekly, 26 bi-weekly,
 * 24 semi-monthly, 12 monthly. Daily assumes a 5-day week.
 */
export interface HourlyInput { hourly: number; hours: number; weeks: number }
export interface Pay { annual: number; monthly: number; semiMonthly: number; biWeekly: number; weekly: number; daily: number; hourly: number }
const cents = (n: number) => Math.round(n * 100) / 100;

export function fromHourly(i: HourlyInput): Pay {
  const hourly = Math.max(0, i.hourly), hours = Math.max(0, i.hours), weeks = Math.max(0, i.weeks);
  return fromAnnual(hourly * hours * weeks, hours, weeks, hourly);
}
export function fromAnnual(annual: number, hours: number, weeks: number, hourlyKnown?: number): Pay {
  const a = Math.max(0, annual);
  const hr = hourlyKnown ?? (hours * weeks > 0 ? a / (hours * weeks) : 0);
  return { annual: cents(a), monthly: cents(a / 12), semiMonthly: cents(a / 24), biWeekly: cents(a / 26), weekly: cents(a / 52), daily: cents(hr * (hours / 5)), hourly: cents(hr) };
}
