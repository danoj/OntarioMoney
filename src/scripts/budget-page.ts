import rates from "../../data/rates-2027.json";
import type { RatesYear } from "../lib/calc/salary";
import { LINES, buildBudget, type EventId } from "../lib/calc/budget-builder";
import { money } from "../lib/site";
import { $, num, set, html, initShell, save, loadKey } from "./kids-common";

const R = rates as unknown as RatesYear;
let amounts: Record<string, number> = {}; const on = new Set<EventId>();
const pc = (x: number) => Math.round(x * 100) + "%";

function draw() {
  const b = buildBudget(amounts, on, R);
  set("hNet", money(b.net)); set("kNet", money(b.net)); set("kShare", pc(b.shelterOfGross));
  const left = $("kLeft"); left.textContent = money(b.left); left.classList.toggle("is-over", b.left < 0);
  $("barSpent").style.width = Math.min(100, b.spent / Math.max(1, b.net) * 100).toFixed(2) + "%";
  const lab = document.querySelector('[data-lab="transit"]')!; lab.textContent = b.lines.find((l) => l.id === "transit")!.label;
  document.querySelectorAll<HTMLInputElement>("[data-line]").forEach((i) => { const l = b.lines.find((x) => x.id === i.dataset.line)!; if (document.activeElement !== i) i.value = String(Math.round(l.amount)); });
  $("extraRow").hidden = !on.has("dental");
  document.querySelectorAll<HTMLButtonElement>("[data-ev]").forEach((x) => x.setAttribute("aria-pressed", String(on.has(x.dataset.ev as EventId))));
  const m = $("kMsg"); m.className = "om-jar-msg";
  if (b.left < 0) { m.classList.add("is-big"); m.textContent = `You're ${money(-b.left)} short this month. Cut a line, or take it from savings.`; }
  else if (b.overShelter || b.shelterOfGross > 0.3) { m.classList.add("is-big"); m.textContent = `It balances, but rent is ${pc(b.shelterOfGross)} of your pay before tax. The guideline is about 30%.`; }
  else { m.classList.add("is-done"); m.textContent = `Balanced, with ${money(b.left)} spare and ${money(b.saving)} going to savings. Rent is ${pc(b.shelterOfGross)} of pay before tax.`; }
  html("aLead", b.left >= 0 ? `This budget leaves <span class="big">${money(b.left)}</span> a month spare.` : `This budget is <span class="big">${money(-b.left)} short</span> a month.`);
  html("trio", `<div><span class="k">Pay before tax</span><span class="v">${money(b.gross)}</span></div><div><span class="k">Take-home</span><span class="v">${money(b.net)}</span></div><div class="is-on"><span class="k">Rent, % of pay before tax</span><span class="v">${pc(b.shelterOfGross)}</span></div>`);
  $("tbl").querySelector("tbody")!.innerHTML = b.lines.map((l) => `<tr><td>${l.label}</td><td class="r">${money(l.amount)}</td><td class="r">${pc(l.amount / b.net)}</td></tr>`).join("") + `<tr class="sum"><td>Left over</td><td class="r">${money(b.left)}</td><td class="r">${pc(b.left / b.net)}</td></tr>`;
  html("formula", `<b>Pay before tax: ${money(b.wage, 2)} × ${b.hours} hours × 52 weeks ÷ 12 = ${money(b.gross)} a month</b><span>Take-home after income tax, CPP and EI (${R.taxYear} Ontario rates): ${money(b.net)} a month</span><b>30% guideline: ${money(b.gross)} × 0.30 = ${money(b.gross * 0.3)} for housing</b>`);
  const t = buildBudget({}, new Set<EventId>(["hours", "rentup"]), R);
  set("lAns", `Take-home falls to ${money(t.net)} and rent rises to ${money(LINES[0].amount + 150)}, so the starting budget is ${money(-t.left)} short. Students cut fun, personal or savings, or find a cheaper place.`);
  save({ budget: { amounts, on: [...on] } });
}
export function initBudgetPage() {
  initShell("budget");
  const st = loadKey<{ amounts: Record<string, number>; on: EventId[] }>("budget");
  if (st) { amounts = st.amounts ?? {}; (st.on ?? []).forEach((e) => on.add(e)); }
  $("rows").addEventListener("input", (e) => {
    const i = e.target as HTMLInputElement; if (!i.dataset.line) return;
    let v = num(i.value); if (i.dataset.line === "rent" && on.has("rentup")) v -= 150; if (i.dataset.line === "transit" && on.has("car")) return;
    amounts[i.dataset.line] = Math.max(0, Math.min(100000, v)); draw();
  });
  $("rows").addEventListener("submit", (e) => e.preventDefault());
  $("events").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-ev]"); if (!b) return; const id = b.dataset.ev as EventId; on.has(id) ? on.delete(id) : on.add(id); draw(); });
  draw();
}
