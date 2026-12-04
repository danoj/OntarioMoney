import { payoff, type Payoff } from "../lib/calc/payoff";
import { money } from "../lib/site";

const KEY = "ontario-money-kids-v1";
type View = "kid" | "grown";
interface S { price: number; rate: number; fixed: number; pct: number }
const DEFAULTS: S = { price: 500, rate: 0.1999, fixed: 50, pct: 0.03 };
const FLOOR = 10;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");
const pctTxt = (r: number) => parseFloat((r * 100).toFixed(2)) + "%";
const yrs = (m: number | null) => { if (m == null) return "never"; if (m === 0) return "today"; const y = Math.floor(m / 12), r = m % 12; return `${y ? `${y} year${y > 1 ? "s" : ""}` : ""}${y && r ? " and " : ""}${r ? `${r} month${r > 1 ? "s" : ""}` : ""}`; };

function read(): S { return { price: Math.min(100000, num(inp("price").value)), rate: +inp("rate").value, fixed: num(inp("fixed").value), pct: +inp("pct").value }; }
function write(s: Partial<S>) {
  if (s.price != null) inp("price").value = String(s.price);
  if (s.rate != null) inp("rate").value = String(s.rate);
  if (s.fixed != null) inp("fixed").value = String(s.fixed);
  if (s.pct != null) inp("pct").value = String(s.pct);
}
function save(patch: Record<string, unknown>) { try { const prev = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ ...prev, version: 1, ...patch })); } catch { /* blocked */ } }
function load(): { s?: Partial<S>; view?: View } { try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && p.version === 1 ? { s: p.borrow, view: p.borrowView } : {}; } catch { return {}; } }
const plans = (s: S) => ({ fx: payoff(s.price, s.rate, { kind: "fixed", amount: s.fixed }), mn: payoff(s.price, s.rate, { kind: "minimum", pct: s.pct, floor: FLOOR }) });

/* Kid view: three lanes */
let month = 0;
function lane(name: string, price: number, p: Payoff | null) {
  const el = document.querySelector<HTMLElement>(`[data-lane=${name}]`)!, q = (s: string) => el.querySelector(s) as HTMLElement;
  let owed = 0, interest = 0;
  if (p && p.months !== 0) { const rows = p.rows.slice(0, month); owed = month === 0 ? price : rows.at(-1)?.owed ?? price; interest = rows.reduce((a, r) => a + r.interest, 0); if (month > p.rows.length) owed = p.rows.at(-1)!.owed; }
  const done = owed <= 0.005;
  q("[data-bar]").style.width = (Math.max(0, owed) / Math.max(1, price) * 100).toFixed(2) + "%";
  q("[data-owed]").textContent = done ? "✓ Paid off" : `${money(owed, 2)} owed`;
  q("[data-int]").textContent = `${money(interest, 2)} interest`;
  el.classList.toggle("is-done", done);
  return { done, interest };
}
function drawKid() {
  const s = read(), { fx, mn } = plans(s), root = $("lanes"), q = (x: string) => root.querySelector(x) as HTMLElement;
  lane("full", s.price, null); const f = lane("fixed", s.price, fx), m = lane("min", s.price, mn);
  q("[data-mo]").textContent = `Month ${month}`; q("[data-yr]").textContent = month === 0 ? "Today" : yrs(month) + " later";
  const msg = q("[data-msg]"); msg.className = "om-jar-msg";
  if (month === 0) msg.textContent = `You owe ${money(s.price)}. Every month, ${pctTxt(s.rate)} ÷ 12 is added as interest, then you pay. Press the button.`;
  else if (m.done) { msg.classList.add("is-done"); msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>Finally paid off after ${yrs(mn.months)}! The minimum cost ${money(mn.interest, 2)} in interest. Paying ${money(s.fixed)} a month cost ${money(fx.interest, 2)}.</span>`; }
  else if (f.done && fx.months === month) { msg.classList.add("is-big"); msg.innerHTML = `<span class="star" aria-hidden="true">✓</span><span>The ${money(s.fixed)}-a-month plan is done: ${money(fx.interest, 2)} of interest. The minimum still owes ${money(mn.rows[month - 1].owed, 2)}.</span>`; }
  else if (month === 1) msg.textContent = `Month 1: the minimum payment was ${money(mn.rows[0].payment, 2)}, and ${money(mn.rows[0].interest, 2)} of it was interest.`;
  else msg.textContent = mn.months == null ? "The minimum never catches up with the interest." : `${yrs(month)} in. The minimum lane still owes ${money(mn.rows[Math.min(month, mn.rows.length) - 1].owed, 2)}.`;
  const end = mn.months == null ? 600 : mn.months;
  (q("[data-step]") as HTMLButtonElement).disabled = month >= end; (q("[data-year]") as HTMLButtonElement).disabled = month >= end;
}

function chart(s: S, fx: Payoff, mn: Payoff) {
  const svg = $("chart");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 220 : 280, pl = 48, pr = 12, pt = 20, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const n = Math.min(600, Math.max(fx.rows.length, mn.rows.length, 1));
  const step = s.price <= 0 ? 1 : Math.pow(10, Math.floor(Math.log10(s.price))) / (s.price / Math.pow(10, Math.floor(Math.log10(s.price))) > 4 ? 1 : 2), yMax = Math.ceil(s.price / step) * step || 1;
  const x = (m: number) => pl + (W - pl - pr) * (m / n), y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.1; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${money(v)}</text>`;
  const ty = n > 60 ? 12 : n > 24 ? 6 : 3;
  for (let m = 0; m <= n; m += ty) g += `<text class="ax" x="${x(m).toFixed(1)}" y="${H - 10}" text-anchor="middle">${n > 24 ? (m / 12) + "y" : m}</text>`;
  const path = (p: Payoff) => `M${x(0)},${y(s.price)}` + p.rows.slice(0, n).map((r) => `L${x(r.month).toFixed(1)},${y(Math.max(0, r.owed)).toFixed(1)}`).join("");
  g += `<path class="ln is-on rs" d="${path(fx)}"/><path class="ln is-on" style="stroke:var(--bad)" d="${path(mn)}"/>`;
  if (fx.months) g += `<text class="tot" x="${x(fx.months).toFixed(1)}" y="${(y(0) - 8).toFixed(1)}" text-anchor="middle">${fx.months} mo</text>`;
  svg.innerHTML = `<desc id="chDesc">Balance owed each month. Fixed payment: paid off in ${yrs(fx.months)}. Minimum: ${yrs(mn.months)}.</desc>` + g;
}

function render(opts: { save?: boolean } = {}) {
  const s = read(), { fx, mn } = plans(s), set = (id: string, t: string) => { const el = $(id); if (el) el.textContent = t; };
  set("hP", money(s.price)); set("hR", pctTxt(s.rate)); set("hT", yrs(mn.months)); set("hC", mn.months == null ? "more and more" : money(mn.paid));
  set("aI", mn.months == null ? "forever" : money(mn.interest)); set("aSub", mn.months == null ? "— the minimum never beats the interest." : `of interest over ${yrs(mn.months)}.`);
  $("trio").innerHTML = `<div><span class="k">Pay in full</span><span class="v">${money(s.price)}</span></div><div><span class="k"><span class="sw" style="background:var(--s2)"></span>${money(s.fixed)} a month</span><span class="v">${fx.months == null ? "never" : money(fx.paid)}</span></div><div class="is-on"><span class="k"><span class="sw" style="background:var(--bad)"></span>Minimum only</span><span class="v">${mn.months == null ? "never" : money(mn.paid)}</span></div>`;
  $("p1").innerHTML = `<span>${fx.months == null ? `${money(s.fixed)} a month is less than the first month's interest (${money(s.price * s.rate / 12, 2)}), so the debt never goes down.` : `The minimum's first payment is ${money(mn.rows[0]?.payment ?? 0, 2)}, and ${money(mn.rows[0]?.interest ?? 0, 2)} of it is interest. Paying ${money(s.fixed)} a month instead saves <strong>${money(Math.max(0, mn.interest - fx.interest))}</strong> in interest.`}</span>`;
  ($("cmp") as HTMLTableElement).tBodies[0].innerHTML = [["Pay in full", 0, 0, s.price], [`${money(s.fixed)} a month`, fx.months, fx.interest, fx.paid], [`Minimum (${pctTxt(s.pct)} or ${money(FLOOR)})`, mn.months, mn.interest, mn.paid]]
    .map(([k, m, i, t]) => `<tr><td>${k}</td><td class="r">${m == null ? "never" : yrs(m as number)}</td><td class="r">${money(i as number, 2)}</td><td class="r">${m == null ? "—" : money(t as number, 2)}</td></tr>`).join("");
  chart(s, fx, mn);
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = mn.rows.slice(0, 600).map((r) => `<tr><td>${r.month}</td><td class="r">${money(r.interest, 2)}</td><td class="r">${money(r.payment, 2)}</td><td class="r">${money(Math.max(0, r.owed), 2)}</td></tr>`).join("");
  const fill = (k: string, t: string) => document.querySelectorAll<HTMLElement>(`[data-l="${k}"]`).forEach((el) => (el.textContent = t));
  fill("p", money(s.price)); fill("r", pctTxt(s.rate)); fill("f", money(s.fixed)); fill("fm", fx.months == null ? "never" : `${fx.months} months`); fill("fi", money(fx.interest, 2)); fill("mm", yrs(mn.months)); fill("mi", money(mn.interest, 2));
  set("rateOut", pctTxt(s.rate)); set("pctOut", pctTxt(s.pct)); setPct(inp("rate")); setPct(inp("pct"));
  document.querySelectorAll<HTMLButtonElement>("#prices button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.p! === s.price)));
  document.querySelectorAll<HTMLButtonElement>("#rates button").forEach((b) => b.setAttribute("aria-pressed", String(Math.abs(+b.dataset.r! - s.rate) < 1e-9)));
  document.querySelectorAll<HTMLElement>("[data-lane=fixed] .nm").forEach((el) => (el.textContent = `📅 Pay ${money(s.fixed)} a month`));
  drawKid();
  if (opts.save !== false) save({ borrow: s });
}
function setView(v: View, remember = true) {
  $("main").dataset.view = v;
  document.querySelectorAll<HTMLButtonElement>(".om-viewswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  if (remember) save({ borrowView: v });
  if (v === "grown") render({ save: false });
}
export function initBorrowPage() {
  const stored = load(), q = new URLSearchParams(location.search);
  if (stored.s) write(stored.s);
  const root = $("lanes");
  const end = () => { const { mn } = plans(read()); return mn.months == null ? 600 : mn.months; };
  root.querySelector("[data-step]")!.addEventListener("click", () => { month = Math.min(end(), month + 1); drawKid(); });
  root.querySelector("[data-year]")!.addEventListener("click", () => { month = Math.min(end(), month + 12); drawKid(); });
  root.querySelector("[data-reset]")!.addEventListener("click", () => { month = 0; drawKid(); });
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-v]"); if (b) setView(b.dataset.v as View); });
  ["price", "rate", "fixed", "pct"].forEach((id) => inp(id).addEventListener("input", () => { month = 0; render(); }));
  $("prices").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return; write({ price: +b.dataset.p! }); month = 0; render(); });
  $("rates").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return; write({ rate: +b.dataset.r! }); month = 0; render(); });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { write(DEFAULTS); month = 0; render(); });
  $("print").addEventListener("click", () => { document.body.classList.add("print-lesson"); window.print(); });
  addEventListener("afterprint", () => document.body.classList.remove("print-lesson"));
  let rt = 0; addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => render({ save: false }), 150); });
  setView(q.get("view") === "grown" ? "grown" : q.get("view") === "kid" ? "kid" : stored.view ?? "kid", false);
  render({ save: false });
}
