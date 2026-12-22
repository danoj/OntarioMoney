import rates from "../../data/rates-2026.json";
import { rrifPlan } from "../lib/calc/retirement-plan";
import type { RetirementRules } from "../lib/calc/retirement";
import type { RatesYear } from "../lib/calc/salary";
import { money, percent } from "../lib/site";
import { reformat } from "./money-input";
import { $, inp, num, fmt, clamp, short, niceStep, setPct, loadSlice, saveSlice, clearSlice, wireShare, wirePin, onResizeRedraw, chartWidth, esc } from "./retire-common";

const R = rates as unknown as RatesYear;
const RT = rates.retirement as unknown as RetirementRules;
const T = rates.retirement;
const KEY = "rrif";
const real = (g: number) => (1 + g) / (1 + T.inflation) - 1;
interface State { balance: number; age: number; spouse: boolean; spouseAge: number; other: number; withdraw: number; growth: number; oas: number }
const DEFAULTS: State = { balance: 250000, age: 72, spouse: false, spouseAge: 69, other: 30000, withdraw: 0, growth: T.planner.defaultReturn, oas: 0 };

const read = (): State => ({
  balance: num(inp("balance").value), age: +inp("age").value, spouse: inp("useSpouse").checked, spouseAge: +inp("spouseAge").value,
  other: num(inp("other").value), withdraw: num(inp("withdraw").value), growth: +inp("growth").value, oas: num(inp("oas").value),
});
function write(s: Partial<State>) {
  if (s.balance != null) inp("balance").value = fmt(s.balance) || "0";
  if (s.age != null) inp("age").value = String(clamp(s.age, 55, 95));
  if (s.spouse != null) inp("useSpouse").checked = s.spouse;
  if (s.spouseAge != null) inp("spouseAge").value = String(clamp(s.spouseAge, 40, 95));
  if (s.other != null) inp("other").value = fmt(s.other) || "0";
  if (s.withdraw != null) inp("withdraw").value = s.withdraw ? fmt(s.withdraw) : "";
  if (s.growth != null) inp("growth").value = String(clamp(s.growth, 0, 0.1));
  if (s.oas != null) inp("oas").value = s.oas ? fmt(s.oas) : "";
  if (s.oas) ($("more") as HTMLDetailsElement).open = true;
}
const KEYS: [keyof State, string][] = [["balance", "bal"], ["age", "age"], ["spouseAge", "sage"], ["other", "other"], ["withdraw", "take"], ["oas", "oas"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!KEYS.some(([, k]) => q.has(k))) return null;
  const s: Partial<State> = {};
  for (const [f, k] of KEYS) if (q.has(k)) (s as Record<string, number>)[f] = num(q.get(k));
  s.spouse = q.get("spouse") === "1";
  if (q.has("growth")) s.growth = clamp(num(q.get("growth")) / 100, 0, 0.1);
  return s;
}
function shareQuery(s: State) {
  const q = new URLSearchParams();
  for (const [f, k] of KEYS) { const v = s[f] as number; if (v && (f !== "spouseAge" || s.spouse)) q.set(k, String(Math.round(v))); }
  if (s.spouse) q.set("spouse", "1");
  if (s.growth !== DEFAULTS.growth) q.set("growth", String(+(s.growth * 100).toFixed(2)));
  return "?" + q.toString();
}

function chart(plan: ReturnType<typeof rrifPlan>, s: State) {
  const svg = $("curve");
  const W = chartWidth("curve"), H = W < 480 ? 230 : 260, pl = 50, pr = 14, pt = 18, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const a = plan.rowsMin, b = plan.rowsChosen, n = a.length - 1;
  const top = Math.max(1, ...a.map((r) => r.start), ...b.map((r) => r.start));
  const step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const x = (i: number) => pl + (n ? (i / n) * (W - pl - pr) : 0);
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  a.forEach((r, i) => { if (r.age % 5 === 0) g += `<text class="ax" x="${x(i)}" y="${H - 10}" text-anchor="middle">${r.age}</text>`; });
  const path = (rows: typeof a) => "M" + rows.map((r, i) => `${x(i).toFixed(1)} ${y(r.start).toFixed(1)}`).join("L");
  g += `<path class="ln l4 is-on" d="${path(a)}"/>`;
  const same = plan.rowsChosen.every((r, i) => Math.abs(r.taken - a[i].taken) < 0.5);
  if (!same) g += `<path class="ln l1 is-on" d="${path(b)}"/>`;
  // Each "empty at" note names its line and keeps inside the chart (flips to the left near the right edge)
  const mark = (out: number | null, rows: typeof a, label: string, row: number, color: string) => {
    if (out === null) return;
    const i = rows.findIndex((r) => r.age === out), left = x(i) > W - 150;
    g += `<line class="run" x1="${x(i)}" x2="${x(i)}" y1="${pt}" y2="${y(0)}" style="stroke:${color}"/><text class="runt" x="${left ? x(i) - 5 : x(i) + 5}" y="${pt + 12 + row * 14}" text-anchor="${left ? "end" : "start"}" style="fill:${color}">${label} empty at ${out}</text>`;
  };
  mark(plan.lastsToChosen, b, same ? "Minimum:" : "Your amount:", 0, same ? "var(--s3)" : "var(--s1)");
  if (!same) mark(plan.lastsToMin, a, "Minimum:", 1, "var(--s3)");
  svg.innerHTML = `<desc id="curveDesc">RRIF balance from age ${a[0].age} to ${a[n].age}: at the minimum ${plan.lastsToMin ? `it runs out at ${plan.lastsToMin}` : "it lasts past 100"}${same ? "" : `; at ${money(plan.rowsChosen[0].taken)} a year ${plan.lastsToChosen ? `it runs out at ${plan.lastsToChosen}` : "it lasts past 100"}`}.</desc>` + g;
}

function render(opts: { save?: boolean } = {}) {
  const s = read();
  setPct("age", 55, 95); setPct("spouseAge", 40, 95); setPct("growth", 0, 0.1);
  $("ageOut").textContent = String(s.age);
  $("spouseOut").textContent = String(s.spouseAge);
  $("growthOut").textContent = percent(s.growth, 1);
  $("spouseBox").hidden = !s.spouse;
  const factorAge = s.spouse ? Math.min(s.age, s.spouseAge) : s.age;
  const plan = rrifPlan({ balance: s.balance, age: factorAge, growth: real(s.growth), withdraw: s.withdraw || undefined, other: s.other, oas: s.oas, taxAge: s.age }, R, RT);
  const warn: string[] = [];
  if (s.balance <= 0) warn.push("Enter your RRIF balance to see your minimum.");
  if (s.withdraw > 0 && s.withdraw < plan.minimum - 0.5) warn.push(`You can't take less than the minimum, so we used ${money(plan.minimum)}.`);
  if (s.spouse && s.spouseAge >= s.age) warn.push("Your spouse isn't younger, so their age doesn't lower your minimum. We used the younger of the two ages.");
  const mb = $("msg"); mb.hidden = warn.length === 0; (mb.lastElementChild as HTMLElement).textContent = warn.join(" ");
  const taken = plan.rowsChosen[0].taken, bumped = taken > plan.minimum + 0.5;
  const rate = plan.rate;

  $("heroVal").textContent = money(plan.minimum);
  $("heroSub").textContent = `${percent(rate, 2)} of ${money(s.balance)} at age ${factorAge}${s.spouse && s.spouseAge < s.age ? " (your spouse's age)" : ""}. About ${money(plan.tax.onMinimum)} of tax${plan.tax.clawbackMin > 0.5 ? " and OAS clawback" : ""} on it.`;
  $("pinVal").textContent = money(plan.minimum);

  const minKept = Math.round(plan.minimum) - Math.round(plan.tax.onMinimum), chKept = Math.round(taken) - Math.round(plan.tax.onChosen);
  const card = (title: string, amt: number, tax: number, kept: number, out: number | null, on: boolean) =>
    `<div class="${on ? "is-on" : ""}"><span class="k">${title}</span><span class="v">${money(amt)}<small> a year</small></span><span class="s">${money(amt / 12)} a month</span><span class="s">Tax on it: ${money(tax)} · Kept: ${money(kept)}</span><span class="s">${out ? `Empty at ${out}` : "Lasts past 100"}</span></div>`;
  $("cards").innerHTML = bumped
    ? card("Minimum only", plan.minimum, plan.tax.onMinimum, minKept, plan.lastsToMin, false) + card("Your amount", taken, plan.tax.onChosen, chKept, plan.lastsToChosen, true)
    : card("Minimum", plan.minimum, plan.tax.onMinimum, minKept, plan.lastsToMin, true) + `<div><span class="k">Want more?</span><span class="v" style="font-size:var(--t-md)">Pick a bigger amount</span><span class="s">Try "+25%" on the left to see the extra tax and how it shortens the years.</span></div>`;
  const eff = plan.minimum > 0 ? plan.tax.onMinimum / plan.minimum : 0;
  $("plain").innerHTML = `<span>${s.balance > 0 ? `Of every $100 the minimum pays, about <strong>$${Math.round(eff * 100)}</strong> goes to tax${plan.tax.clawbackMin > 0.5 ? " and clawback" : ""}, on top of your ${money(s.other)} of other income.${bumped ? ` Taking ${money(Math.round(taken) - Math.round(plan.minimum))} more adds <strong>${money(Math.round(plan.tax.onChosen) - Math.round(plan.tax.onMinimum))}</strong> of tax and keeps ${money(Math.round(chKept) - Math.round(minKept))} of it.` : ""} ${s.age < 71 ? `You're under 71, so you may not have to open a RRIF yet. This is what the RRIF minimum would be if you did.` : ""}` : "Add your RRIF balance to see your minimum."}</span>`;
  const cn = $("clawNote");
  if (plan.tax.clawbackChosen > 0.5) {
    cn.hidden = false;
    (cn.lastElementChild as HTMLElement).innerHTML = `This pushes your income over ${money(T.oasRecovery.threshold)}, so about <strong>${money(plan.tax.clawbackChosen)}</strong> of your OAS is clawed back (15% of the extra). <a href="/cpp-oas-calculator/">See how it works.</a>`;
  } else cn.hidden = true;

  $("keyBump").hidden = !bumped;
  $("keyAmt").textContent = `Your amount: ${money(taken)} a year, same in today's dollars every year`;
  $("keyMin").textContent = bumped ? "Minimum only (the CRA percentage each year)" : "The minimum each year";
  chart(plan, s);
  const mid = plan.rowsMin.find((r) => r.age === 85);
  $("chartPlain").innerHTML = `<span>${plan.lastsToMin === null ? `At the minimum, your RRIF never runs out: the percentage rises each year, so it always leaves some.` : `At the minimum the RRIF is empty at ${plan.lastsToMin}.`}${mid ? ` At 85 it would hold about ${money(mid.start)}.` : ""}${bumped ? (plan.lastsToChosen ? ` At ${money(taken)} a year it runs out at ${plan.lastsToChosen}.` : ` At ${money(taken)} a year it still lasts past 100.`) : ""} Growth is ${percent(s.growth, 1)} less ${percent(T.inflation, 0)} inflation.</span>`;

  document.querySelectorAll<HTMLElement>("#pctTable div").forEach((d) => d.classList.toggle("now", +d.dataset.age! === factorAge));
  ($("yrTable") as HTMLTableElement).tBodies[0].innerHTML = plan.rowsChosen.map((r, i) => `<tr><td>${r.age}</td><td class="r">${money(r.start)}</td><td class="r">${percent(r.rate, 2)}</td><td class="r">${money(r.minimum)}</td><td class="r">${money(r.taken)}</td><td class="r">${money(r.end)}</td></tr>`).join("");

  const rows: [string, string, string, boolean?][] = [
    ["1", `Your balance on January 1`, money(s.balance)],
    ["2", `CRA percentage at age ${factorAge}${s.age < 71 ? ` (1 ÷ (90 − ${factorAge}))` : ""}`, percent(rate, 2)],
    ["", "Minimum withdrawal this year", money(plan.minimum, 2), true],
    ["3", `Your other income (CPP, OAS, pensions)`, money(s.other)],
    ["4", "Extra federal + Ontario tax caused by the minimum (including Health Premium)", money(plan.tax.onMinimum - plan.tax.clawbackMin) ],
    ["5", "Extra OAS clawback caused by it", money(plan.tax.clawbackMin)],
    ["", "Left after tax", money(minKept), true],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([n, k, v, sum]) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${n}</td><td>${esc(k)}</td><td class="r">${v}</td></tr>`).join("");

  if (opts.save !== false) {
    saveSlice(KEY, s);
    try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ }
  }
}

export function initRrifPage() {
  const start = fromUrl() ?? loadSlice<State>(KEY);
  if (start) write(start);
  ["balance", "other", "withdraw", "oas"].forEach((id) => inp(id).addEventListener("input", () => { reformat(inp(id)); render(); }));
  ["age", "spouseAge", "growth"].forEach((id) => inp(id).addEventListener("input", () => render()));
  inp("useSpouse").addEventListener("change", () => render());
  document.querySelectorAll<HTMLButtonElement>("[data-mult]").forEach((b) => b.addEventListener("click", () => {
    const s = read(), age = s.spouse ? Math.min(s.age, s.spouseAge) : s.age;
    const min = rrifPlan({ balance: s.balance, age, growth: 0, other: 0, taxAge: s.age }, R, RT).minimum;
    inp("withdraw").value = b.dataset.mult === "1" ? "" : fmt(Math.round(min * +b.dataset.mult!)); render();
  }));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  onResizeRedraw("curve", () => render({ save: false }));
  render({ save: !!start });
}
