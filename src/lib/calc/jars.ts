/**
 * Spend, save, give jars (Kids K3, Grades 1–3). Whole loonies only, no percentages.
 * Each week the allowance is split the same way; the Save jar counts toward a goal.
 */
export interface JarSplit { spend: number; save: number; give: number }
export function weeksToGoal(goal: number, savePerWeek: number) { return savePerWeek > 0 ? Math.ceil(goal / savePerWeek) : null; }
export function afterWeeks(split: JarSplit, weeks: number): JarSplit {
  return { spend: split.spend * weeks, save: split.save * weeks, give: split.give * weeks };
}
