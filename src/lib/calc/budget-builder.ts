/** Budget builder (Kids, Grade 9 MTH1W F1.4): a first full-time job's monthly budget and life events. */
import { paycheque } from "./paycheque";
import type { RatesYear } from "./salary";
import { budgetCheck, type Line } from "./teen";

export const BASE = { wage: 20, hours: 37.5, age: 19 };
export const LINES: Line[] = [
  { id: "rent", label: "Rent (a room in a shared apartment)", amount: 900, shelter: true },
  { id: "food", label: "Groceries", amount: 400 },
  { id: "transit", label: "Transit pass", amount: 156 },
  { id: "phone", label: "Phone", amount: 55 },
  { id: "personal", label: "Clothes and personal care", amount: 120 },
  { id: "fun", label: "Fun and eating out", amount: 200 },
  { id: "save", label: "Savings", amount: 300, saving: true },
];
export const EVENTS = [
  { id: "rentup", label: "Rent goes up $150", icon: "🏠" },
  { id: "hours", label: "Hours cut to 30 a week", icon: "⏱️" },
  { id: "raise", label: "Raise to $22 an hour", icon: "📈" },
  { id: "car", label: "Need a car instead of transit", icon: "🚗" },
  { id: "dental", label: "Surprise $600 dental bill", icon: "🦷" },
] as const;
export type EventId = (typeof EVENTS)[number]["id"];

export function buildBudget(amounts: Record<string, number>, on: Set<EventId>, R: RatesYear) {
  const wage = on.has("raise") ? 22 : BASE.wage, hours = on.has("hours") ? 30 : BASE.hours;
  const p = paycheque({ wage, hoursPerWeek: hours, age: BASE.age }, R);
  const gross = p.yearGross / 12, net = p.yearNet / 12;
  const lines: Line[] = LINES.map((l) => ({ ...l, amount: amounts[l.id] ?? l.amount }));
  const rent = lines.find((l) => l.id === "rent")!; if (on.has("rentup")) rent.amount += 150;
  if (on.has("car")) { const t = lines.find((l) => l.id === "transit")!; t.label = "Car: insurance, gas, upkeep"; t.amount = 650; }
  if (on.has("dental")) lines.push({ id: "dental", label: "Dental bill (this month)", amount: 600 });
  const c = budgetCheck(net, lines);
  return { wage, hours, gross, net, lines, ...c, shelterOfGross: gross > 0 ? c.shelter / gross : 0 };
}
