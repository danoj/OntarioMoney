import { allowanceProject, type AllowanceInput, type AllowanceResult } from "../lib/calc/allowance";
import { money, percent } from "../lib/site";
import { mountJar } from "./kid-jar";

// Kids pages keep their own device-only key; never the adult profile.
const KEY = "ontario-money-kids-v1";
const DEFAULTS: AllowanceInput = { weekly: 10, startAge: 8, growth: 0.08, years: 10 };
type View = "kid" | "grown";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");

function read(): AllowanceInput {
  return { weekly: Math.min(500, num(inp("weekly").value)), startAge: +inp("age").value, years: +inp("years").value, growth: +inp("growth").value };
}
function write(s: Partial<AllowanceInput>) {
  if (s.weekly != null) inp("weekly").value = String(s.weekly);
  if (s.startAge != null) inp("age").value = String(Math.max(4, Math.min(16, Math.round(s.startAge))));
  if (s.years != null) inp("years").value = String(Math.max(1, Math.min(30, Math.round(s.years))));
  if (s.growth != null) inp("growth").value = String(Math.max(0, Math.min(0.1, s.growth)));
}
function load(): { a?: Partial<AllowanceInput>; view?: View } {
  try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && p.version === 1 ? { a: p.allowance, view: p.allowanceView } : {}; } catch { return {}; }
}
function save(patch: Record<string, unknown>) {
  try { const prev = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ ...prev, version: 1, ...patch })); } catch { /* storage blocked */ }
}
function fromUrl(): { a: Partial<AllowanceInput> | null; view: View | null } {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") === "grown" ? "grown" : q.get("view") === "kid" ? "kid" : null;
  if (!q.has("weekly")) return { a: null, view };
  return { view, a: { weekly: num(q.get("weekly")), startAge: num(q.get("age") ?? "8"), years: num(q.get("years") ?? "10"), growth: num(q.get("growth") ?? "8") / 100 } };
}

function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
function short(v: number) { return v >= 1000 ? "$" + (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : money(v); }

function chart(r: AllowanceResult, s: AllowanceInput) {
  const svg = $("stack");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 240 : 300, pl = 44, pr = 8, pt = 26, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const top = Math.max(1, r.jar), step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const n = r.years.length, slot = (W - pl - pr) / n, bw = Math.max(4, Math.min(30, slot * 0.68));
  const x = (i: number) => pl + slot * i + (slot - bw) / 2, y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  const every = n > 16 ? 5 : n > 10 ? 2 : 1;
  if (r.crossoverYear != null) {
    const cx = x(r.crossoverYear) - (slot - bw) / 2;
    g += `<rect class="wait" x="${cx.toFixed(1)}" y="${pt}" width="${(W - pr - cx).toFixed(1)}" height="${H - pt - pb}"/>`;
  }
  r.years.forEach((yr, i) => {
    const h1 = y(0) - y(yr.putIn), h2 = y(0) - y(yr.jar);
    g += `<rect class="b1" x="${x(i).toFixed(1)}" y="${y(yr.putIn).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, h1).toFixed(1)}" rx="2"/>`;
    if (yr.grew > 0.5) g += `<rect class="b3" x="${x(i).toFixed(1)}" y="${y(yr.jar).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, h2 - h1).toFixed(1)}" rx="2"/>`;
    if (i === n - 1 || i % every === 0) g += `<text class="ax" x="${(x(i) + bw / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${yr.age + 1}</text>`;
  });
  g += `<text class="tot" x="${(x(n - 1) + bw).toFixed(1)}" y="${(y(r.jar) - 8).toFixed(1)}" text-anchor="end">${money(r.jar)} at ${r.endAge}</text>`;
  svg.innerHTML = `<desc id="stackDesc">Jar value on each birthday from ${s.startAge + 1} to ${r.endAge}. At ${r.endAge}: ${money(r.jar)}, of which ${money(r.putIn)} was put in and ${money(r.grew)} is growth.</desc>` + g;
}

let jar: { refresh(): void } | null = null;
let levers: (() => void)[] = [];

function render(opts: { save?: boolean } = {}) {
  const s = read(), r = allowanceProject(s);
  const set = (id: string, t: string) => { const el = $(id); if (el) el.textContent = t; };
  set("hW", money(s.weekly, s.weekly % 1 ? 2 : 0)); set("hA", String(s.startAge)); set("hE", String(r.endAge)); set("hJ", money(r.jar)); set("hI", money(r.putIn));
  set("aW", money(s.weekly, s.weekly % 1 ? 2 : 0)); set("aJ", money(r.jar)); set("aSub", `by age ${r.endAge}.`);
  $("trio").innerHTML =
    `<div><span class="k"><span class="sw b1"></span>You put in</span><span class="v">${money(r.putIn)}</span></div>` +
    `<div><span class="k"><span class="sw b3"></span>Growth added</span><span class="v">${money(r.grew)}</span></div>` +
    `<div class="is-on"><span class="k">Growth's share</span><span class="v">${r.jar ? Math.round(r.grew / r.jar * 100) : 0}%</span></div>`;
  const c = r.crossoverYear != null ? r.years[r.crossoverYear] : null;
  const ov = r.overtakeYear != null ? r.years[r.overtakeYear] : null;
  $("p1").innerHTML = "<span>" + (c
    ? `The lesson moment: from age ${c.age} to ${c.age + 1}, the jar grows <strong>${money(c.grewThisYear)}</strong> on its own. That's more than the ${money(c.putInThisYear)} put in that year.${ov ? ` By ${ov.age + 1}, growth is more than everything put in.` : ""}`
    : s.growth > 0 ? `Growth hasn't caught up with the allowance yet. Show more years to see the moment it does.` : `At 0% nothing grows: the jar is just what went in.`) + "</span>";
  const bank = allowanceProject({ ...s, growth: 0.025 });
  $("p2").innerHTML = `<span>In a piggy bank it would be <strong>${money(r.putIn)}</strong>. In a savings account at 2.5%, about <strong>${money(bank.jar)}</strong>.</span>`;
  chart(r, s);

  const L: { if: string; then: string; up: boolean; why: string; act: () => void }[] = [];
  if (s.startAge > 4) { const e = allowanceProject({ ...s, startAge: s.startAge - 1, years: s.years + 1 }); L.push({ if: `Start a year earlier, at ${s.startAge - 1}`, then: `+${money(e.jar - r.jar)} at ${r.endAge}`, up: true, why: `Only ${money(e.putIn - r.putIn)} more put in. The extra year of growth does the rest.`, act: () => write({ startAge: s.startAge - 1, years: s.years + 1 }) }); }
  { const w = s.weekly + 5, e = allowanceProject({ ...s, weekly: w }); L.push({ if: `Save ${money(w)} a week`, then: `+${money(e.jar - r.jar)} at ${r.endAge}`, up: true, why: `${money(e.putIn - r.putIn)} more put in, plus its growth.`, act: () => write({ weekly: w }) }); }
  { const g2 = s.growth > 0.03 ? 0.025 : 0.08, e = allowanceProject({ ...s, growth: g2 }); L.push({ if: g2 < s.growth ? "A savings account at 2.5%" : "Invested at 8%", then: `${e.jar >= r.jar ? "+" : "−"}${money(Math.abs(e.jar - r.jar))}`, up: e.jar >= r.jar, why: g2 < s.growth ? "Safer, but growth barely shows in the jar." : "Bigger growth, with ups and downs along the way.", act: () => write({ growth: g2 }) }); }
  levers = L.map((l) => l.act);
  $("levers").innerHTML = L.map((l, i) => `<div class="om-lever"><span class="if">${l.if}</span><span class="then${l.up ? " up" : ""}">${l.then}</span><span class="why">${l.why}</span><button class="try" type="button" data-l="${i}">Try it</button></div>`).join("");

  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = r.years.map((y, i) =>
    `<tr${r.crossoverYear === i ? ' style="font-weight:600"' : ""}><td>${y.age} to ${y.age + 1}${r.crossoverYear === i ? " ★" : ""}</td><td class="r">${money(y.putInThisYear)}</td><td class="r">${money(y.grewThisYear)}</td><td class="r">${money(y.jar)}</td></tr>`).join("") +
    `<tr class="sum"><td>At ${r.endAge}</td><td class="r">${money(r.putIn)}</td><td class="r">${money(r.grew)}</td><td class="r">${money(r.jar)}</td></tr>`;

  // Lesson sheet follows the numbers
  const fill = (k: string, t: string) => document.querySelectorAll<HTMLElement>(`[data-l="${k}"]`).forEach((el) => (el.textContent = t));
  fill("age", String(s.startAge)); fill("w", money(s.weekly, s.weekly % 1 ? 2 : 0)); fill("g", percent(s.growth, s.growth * 1000 % 10 ? 1 : 0));
  fill("end", String(r.endAge)); fill("in", money(r.putIn)); fill("jar", money(r.jar)); fill("grew", money(r.grew));

  $("ageOut").textContent = String(s.startAge); $("yearsOut").textContent = String(s.years); $("growthOut").textContent = percent(s.growth);
  ["age", "years", "growth"].forEach((id) => setPct(inp(id)));
  document.querySelectorAll<HTMLButtonElement>("#chips button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.w! === s.weekly)));
  jar?.refresh();
  if (opts.save !== false) save({ allowance: s });
}

function setView(v: View, remember = true) {
  $("main").dataset.view = v;
  document.querySelectorAll<HTMLButtonElement>(".om-viewswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  if (remember) save({ allowanceView: v });
  if (v === "grown") render({ save: false });
}

export function initAllowancePage() {
  const u = fromUrl(), stored = load();
  const start = u.a ?? stored.a;
  if (start) write(start);
  jar = mountJar($("jar"), read);
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-v]"); if (b) setView(b.dataset.v as View); });
  inp("weekly").addEventListener("input", () => render());
  ["age", "years", "growth"].forEach((id) => inp(id).addEventListener("input", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("chips").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return; write({ weekly: +b.dataset.w! }); render(); });
  $("levers").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".try"); if (!b) return; levers[+b.dataset.l!]?.(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" }); });
  $("clear").addEventListener("click", () => { write(DEFAULTS); render(); });
  $("print").addEventListener("click", () => { document.body.classList.add("print-lesson"); window.print(); });
  addEventListener("afterprint", () => document.body.classList.remove("print-lesson"));
  let rt = 0; addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => render({ save: false }), 150); });
  setView(u.view ?? stored.view ?? "kid", false);
  render({ save: false });
}
