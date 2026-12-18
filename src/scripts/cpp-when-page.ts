import rates from "../../data/rates-2027.json";
import { cppTiming } from "../lib/calc/retirement-plan";
import type { RetirementRules } from "../lib/calc/retirement";
import { money, percent } from "../lib/site";
import { $, inp, num, clamp, short, niceStep, setPct, loadSlice, saveSlice, clearSlice, wireShare, wirePin, onResizeRedraw, chartWidth, esc } from "./retire-common";

const RT = rates.retirement as unknown as RetirementRules;
const T = rates.retirement;
const KEY = "cppTiming";
interface State { cpp65: number; start: number; life: number }
const DEFAULTS: State = { cpp65: T.cpp.avgNew65, start: 65, life: T.planner.lifeExpectancy };

const read = (): State => ({ cpp65: +inp("cpp65").value, start: +inp("start").value, life: +inp("life").value });
function write(s: Partial<State>) {
  if (s.cpp65 != null) inp("cpp65").value = String(clamp(s.cpp65, 0, T.cpp.max65));
  if (s.start != null) inp("start").value = String(clamp(s.start, 60, 70));
  if (s.life != null) inp("life").value = String(clamp(s.life, 70, 100));
}
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!["cpp", "start", "life"].some((k) => q.has(k))) return null;
  const s: Partial<State> = {};
  if (q.has("cpp")) s.cpp65 = num(q.get("cpp"));
  if (q.has("start")) s.start = num(q.get("start"));
  if (q.has("life")) s.life = num(q.get("life"));
  return s;
}
const shareQuery = (s: State) => `?cpp=${s.cpp65.toFixed(2)}&start=${s.start}&life=${s.life}`;
/** The CPP and OAS page keeps your CPP at 65 in the shared profile: pick it up from there. */
function fromProfile(): Partial<State> | null {
  const own = loadSlice<State>(KEY);
  if (own) return own;
  const p = loadSlice<{ cpp65: number }>("retirement");
  return p && p.cpp65 ? { cpp65: p.cpp65 } : null;
}

function chart(t: ReturnType<typeof cppTiming>, s: State) {
  const svg = $("curve");
  const W = chartWidth("curve"), H = W < 480 ? 250 : 280, pl = 50, pr = 44, pt = 22, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const rows = t.curve, n = rows.length - 1;
  const top = Math.max(1, ...rows.map((r) => Math.max(r.at60, r.at65, r.at70, r.chosen)));
  const step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const x = (age: number) => pl + ((age - 60) / n) * (W - pl - pr);
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  rows.forEach((r) => { if (r.age % 5 === 0) g += `<text class="ax" x="${x(r.age)}" y="${H - 10}" text-anchor="middle">${r.age}</text>`; });
  const line = (k: "at60" | "at65" | "at70" | "chosen") => "M" + rows.map((r) => `${x(r.age).toFixed(1)} ${y(r[k]).toFixed(1)}`).join("L");
  const isCard = s.start === 60 || s.start === 65 || s.start === 70;
  // life expectancy marker
  const lx = x(clamp(s.life, 60, 95));
  g += `<line class="hz" x1="${lx}" x2="${lx}" y1="${pt}" y2="${y(0)}" style="stroke-dasharray:3 4"/><text class="hzt" x="${lx}" y="${pt - 6}" text-anchor="middle">Age ${s.life}</text>`;
  g += `<path class="ln l4 is-on" d="${line("at60")}"/><path class="ln l1 is-on" d="${line("at65")}"/><path class="ln l2 is-on" d="${line("at70")}"/>`;
  if (!isCard) g += `<path class="ln l3 is-on" style="stroke:var(--ink);stroke-dasharray:6 5" d="${line("chosen")}"/>`;
  // crossing points
  const last = rows[n];
  const cross = (a: number, key: "at60" | "at65" | "at70") => {
    const lowAge = Math.floor(a), f = a - lowAge, r0 = rows.find((r) => r.age === lowAge)!, r1 = rows.find((r) => r.age === lowAge + 1) ?? r0;
    const val = r0[key] + (r1[key] - r0[key]) * f;
    g += `<circle class="dot" cx="${x(a)}" cy="${y(val)}" r="5" fill="var(--ink)"/><text class="xot" x="${x(a)}" y="${y(val) + 18}" text-anchor="middle">${a.toFixed(1)}</text>`;
  };
  t.breakEven.forEach((b) => { if (b.age <= 95) cross(b.age, b.early === 60 ? "at60" : "at65"); });
  const ends = [["60", last.at60, "c3"], ["65", last.at65, "c1"], ["70", last.at70, "c2"]] as const;
  ends.forEach(([l, v, c]) => { g += `<text class="endlb ${c}" x="${W - pr + 5}" y="${y(v) + 4}">${l}</text>`; });
  svg.innerHTML = `<desc id="curveDesc">Total CPP collected by age. Starting at 65 overtakes starting at 60 at ${t.breakEven[0].age.toFixed(1)}; starting at 70 overtakes 65 at ${t.breakEven[1].age.toFixed(1)}.</desc>` + g;
}

function render(opts: { save?: boolean } = {}) {
  const s = read();
  setPct("cpp65", 0, T.cpp.max65); setPct("start", 60, 70); setPct("life", 70, 100);
  $("cpp65Out").textContent = money(s.cpp65, 2);
  $("startOut").textContent = String(s.start);
  $("lifeOut").textContent = String(s.life);
  const t = cppTiming(s.cpp65, s.start, s.life, RT);
  const [c60, c65, c70] = t.cards;
  const [b6065, b6570, b6070] = t.breakEven.map((b) => b.age);

  $("heroLead").textContent = `Starting CPP at ${s.start} pays`;
  $("heroVal").textContent = money(t.monthly, 2);
  const dv = Math.abs(t.vs65) < 0.0005 ? "the same as the pension at 65" : `${percent(Math.abs(t.vs65), 1)} ${t.vs65 < 0 ? "less" : "more"} than at 65 (${money(c65.monthly, 2)})`;
  $("heroSub").textContent = `a month, ${dv}.`;
  $("pinLbl").textContent = `CPP at ${s.start}`;
  $("pinVal").textContent = money(t.monthly, 2) + " a month";

  // Verdict: which start wins in total at the chosen life expectancy
  const best = t.leadAtLifeExp;
  const margin = (a: number, b: number) => Math.abs(a - b);
  const sorted = [...t.cards].sort((a, b) => b.total - a.total);
  const v = s.cpp65 > 0
    ? `<strong class="good">To age ${s.life}, starting at ${best.bestAge} pays the most in total</strong>: ${money(best.best)}, which is ${money(margin(sorted[0].total, sorted[1].total))} more than ${sorted[1].age}.`
    : `Add your CPP at 65 to see totals. The break-even ages below don't depend on it.`;
  $("verdict").innerHTML = v;

  $("cards").innerHTML = t.cards.map((c) => {
    const me = c.age === s.start;
    return `<div class="${me ? "is-on" : ""}${c.age === best.bestAge && s.cpp65 > 0 ? " is-best" : ""}"><span class="k">At ${c.age}${me ? " (your pick)" : ""}${c.age === best.bestAge && s.cpp65 > 0 ? ", most in total" : ""}</span><span class="v">${money(c.monthly, 2)}<small> a month</small></span><span class="s">${c.age === 65 ? "Standard age" : `${percent(Math.abs(c.vs65), 0)} ${c.vs65 < 0 ? "less" : "more"} than at 65`}</span><span class="s">${money(c.total)} to age ${s.life}</span></div>`;
  }).join("");

  $("plain").innerHTML = `<span>Waiting from 65 to 70 pays off if you live past <strong>${b6570.toFixed(1)}</strong>. Starting at 60 instead of 65 comes out ahead only if you die before about <strong>${b6065.toFixed(1)}</strong>. Those ages are the same whatever your pension.${s.start !== 65 && s.start !== 60 && s.start !== 70 ? ` Your ${s.start} start is ${money(t.monthly, 2)} a month for life.` : ""}</span>`;

  chart(t, s);
  const pickLabel = [60, 65, 70].includes(s.start) ? "" : `Start at ${s.start}`;
  ($("keyPick") as HTMLElement).style.display = pickLabel ? "" : "none";
  $("keyPick").lastChild!.textContent = pickLabel || "Your pick";
  $("chartPlain").innerHTML = `<span>The lines show the running total. Dots mark where a later start catches up: ${b6065.toFixed(1)} (65 passes 60), ${b6070.toFixed(1)} (70 passes 60) and ${b6570.toFixed(1)} (70 passes 65). To your age ${s.life}, the three starts total ${money(c60.total)}, ${money(c65.total)} and ${money(c70.total)}.</span>`;

  $("yrPick").textContent = pickLabel || "Your pick";
  ($("yrTable") as HTMLTableElement).tBodies[0].innerHTML = t.curve.filter((r) => r.age >= 60 && r.age <= 95).map((r) => {
    const mx = Math.max(r.at60, r.at65, r.at70);
    const cls = (v: number) => (v === mx && mx > 0 ? ' class="r" style="font-weight:700"' : ' class="r"');
    return `<tr class="${r.age === s.life ? "hit" : ""}"><td>${r.age}${r.age === s.life ? " ←" : ""}</td><td${cls(r.at60)}>${money(r.at60)}</td><td${cls(r.at65)}>${money(r.at65)}</td><td${cls(r.at70)}>${money(r.at70)}</td><td class="r">${money(r.chosen)}</td></tr>`;
  }).join("");

  const mo = Math.round((s.start - 65) * 12);
  const rows: [string, string, string, boolean?][] = [
    ["1", `CPP at 65, a month (${s.cpp65 === Math.round(T.cpp.avgNew65) ? "the average new pension" : "your number"})`, money(s.cpp65, 2)],
    ["2", mo === 0 ? "Start at 65: no change" : `Start at ${s.start}: ${Math.abs(mo)} months ${mo < 0 ? "early × −0.6%" : "late × +0.7%"} = ${mo < 0 ? "−" : "+"}${percent(Math.abs(t.vs65), 1)}`, mo === 0 ? "×1.000" : `×${(1 + t.vs65).toFixed(3)}`],
    ["", "Pension a month at your start age", money(t.monthly, 2), true],
    ["3", `Years collected, ${s.start} to ${s.life}`, String(Math.max(0, s.life - s.start))],
    ["", "Lifetime total", money(t.total), true],
    ["4", "Break-even, 70 vs 65: (1.42 × 70 − 1 × 65) ÷ (1.42 − 1)", b6570.toFixed(2)],
    ["5", "Break-even, 65 vs 60: (1 × 65 − 0.64 × 60) ÷ (1 − 0.64)", b6065.toFixed(2)],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([n, k, val, sum]) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${n}</td><td>${esc(k)}</td><td class="r">${val}</td></tr>`).join("");

  if (opts.save !== false) {
    saveSlice(KEY, s);
    try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ }
  }
}

export function initCppWhenPage() {
  const start = fromUrl() ?? fromProfile();
  if (start) write(start);
  ["cpp65", "start", "life"].forEach((id) => inp(id).addEventListener("input", () => render()));
  document.querySelectorAll<HTMLButtonElement>("[data-cpp]").forEach((b) => b.addEventListener("click", () => { inp("cpp65").value = b.dataset.cpp!; render(); }));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  onResizeRedraw("curve", () => render({ save: false }));
  render({ save: !!start });
}
