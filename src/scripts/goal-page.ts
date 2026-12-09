import { goalPlan, weeklyNeeded, WEEKS_PER_MONTH, type GoalInput, type GoalResult } from "../lib/calc/goal";
import { money } from "../lib/site";

// Kids pages keep their own device-only key; never the adult profile.
const KEY = "ontario-money-kids-v1";
type View = "kid" | "grown";
const GOALS: Record<string, { icon: string; name: string; price: number }> = {
  bike: { icon: "🚲", name: "Bike", price: 450 },
  laptop: { icon: "💻", name: "Laptop", price: 1200 },
  trip: { icon: "🎒", name: "School trip", price: 800 },
  console: { icon: "🎮", name: "Game console", price: 600 },
  car: { icon: "🚗", name: "First car", price: 8000 },
};
const INCOME = ["Allowance", "Chores, babysitting, part-time job"];
const SPEND = ["Snacks and treats", "Games, apps and music", "Other"];
interface State { goal: string; price: number; hst: boolean; saved: number; inc: number[]; out: number[]; rate: number; by: number }
const DEFAULTS: State = { goal: "laptop", price: 1200, hst: true, saved: 100, inc: [15, 10], out: [6, 4, 0], rate: 0, by: 12 };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");
const cents = (n: number) => money(n, n % 1 ? 2 : 0);
const mo = (n: number) => `${n} month${n === 1 ? "" : "s"}`;

let goalId = DEFAULTS.goal;
function read(): State {
  return {
    goal: goalId, price: Math.min(100000, num(inp("price").value)), hst: inp("hst").checked, saved: num(inp("saved").value),
    inc: INCOME.map((_, i) => num(document.querySelector<HTMLInputElement>(`[data-in="${i}"]`)!.value)),
    out: SPEND.map((_, i) => num(document.querySelector<HTMLInputElement>(`[data-out="${i}"]`)!.value)),
    rate: +(document.querySelector<HTMLInputElement>('input[name="where"]:checked')?.value ?? 0), by: +inp("by").value,
  };
}
function write(s: Partial<State>) {
  if (s.goal) goalId = s.goal;
  if (s.price != null) inp("price").value = String(s.price);
  if (s.hst != null) inp("hst").checked = s.hst;
  if (s.saved != null) inp("saved").value = String(s.saved);
  s.inc?.forEach((v, i) => { const el = document.querySelector<HTMLInputElement>(`[data-in="${i}"]`); if (el) el.value = String(v); });
  s.out?.forEach((v, i) => { const el = document.querySelector<HTMLInputElement>(`[data-out="${i}"]`); if (el) el.value = String(v); });
  if (s.rate != null) inp(s.rate > 0 ? "w25" : "w0").checked = true;
  if (s.by != null) inp("by").value = String(Math.max(1, Math.min(60, Math.round(s.by))));
}
const toInput = (s: State): GoalInput => ({
  price: s.price, hst: s.hst, saved: s.saved, rate: s.rate,
  income: INCOME.map((label, i) => ({ label, amount: s.inc[i] ?? 0 })), spending: SPEND.map((label, i) => ({ label, amount: s.out[i] ?? 0 })),
});
function save(patch: Record<string, unknown>) {
  try { const prev = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ ...prev, version: 1, ...patch })); } catch { /* storage blocked */ }
}
function load(): { s?: Partial<State>; view?: View } {
  try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && p.version === 1 ? { s: p.goal, view: p.goalView } : {}; } catch { return {}; }
}
/** Balance at the end of month m (whole weeks, 52/12 weeks a month). */
function atMonth(r: GoalResult, m: number) { const w = Math.min(r.path.length - 1, Math.round(m * WEEKS_PER_MONTH)); return r.path[w]; }
/** The date the goal is reached, from the exact number of weeks (not the rounded-up months). */
function whenText(weeks: number) {
  const d = new Date(); d.setDate(d.getDate() + weeks * 7);
  return d.toLocaleDateString("en-CA", { month: "long", year: "numeric" });
}
function name(s: State) { return GOALS[s.goal]?.name ?? "goal"; }

/* ---------- Kid view: month by month toward the flag ---------- */
let month = 0;
function drawKid() {
  const s = read(), r = goalPlan(toInput(s)), root = $("goalStage"), q = (sel: string) => root.querySelector(sel) as HTMLElement;
  const total = r.weeks == null ? null : Math.ceil(r.weeks / WEEKS_PER_MONTH);
  const p = total != null && month >= total ? r.path[r.path.length - 1] : atMonth(r, month);
  const g = GOALS[s.goal] ?? GOALS.laptop;
  q("[data-icon]").textContent = g.icon; q("[data-name]").textContent = g.name;
  q("[data-cost]").innerHTML = `${money(r.cost)} <small>${s.hst ? "with 13% HST" : "no tax added"}</small>`;
  const inPart = Math.min(p.putIn, r.cost), grewPart = Math.min(p.interest, Math.max(0, r.cost - inPart));
  q("[data-bar=in]").style.width = (inPart / Math.max(1, r.cost) * 100).toFixed(2) + "%";
  q("[data-bar=grew]").style.width = (grewPart / Math.max(1, r.cost) * 100).toFixed(2) + "%";
  const done = p.balance >= r.cost - 1e-9;
  q("[data-mo]").textContent = month === 0 ? "Start" : `Month ${month}`;
  q("[data-left]").textContent = done ? "Goal reached!" : `${money(r.cost - p.balance)} to go`;
  q("[data-saved]").textContent = money(p.balance);
  q("[data-budget]").textContent = `You get ${cents(r.incomeWeekly)} a week, spend ${cents(r.spendWeekly)}, and save ${cents(Math.max(0, r.saveWeekly))}.`;
  root.classList.toggle("is-done", done);
  const need = weeklyNeeded(r.cost, s.saved, Math.round(s.by * WEEKS_PER_MONTH), s.rate), fast = $("kidFaster");
  fast.hidden = need <= 0.005 || need <= Math.max(0, r.saveWeekly) + 0.005;
  fast.innerHTML = `<span>Want it sooner? To have it in ${mo(s.by)} instead, save <strong>${money(need, 2)}</strong> a week.</span>`;
  const msg = q("[data-msg]"); msg.className = "om-jar-msg";
  if (r.weeks == null) msg.textContent = "You're spending as much as you get, so the bar never moves. Something in the budget has to change.";
  else if (month === 0) msg.textContent = r.weeks === 0 ? "You already have enough!" : `The tag says ${money(s.price)}${s.hst ? `, but with tax it's ${money(r.cost)}` : ""}. Press the button to jump ahead one month.`;
  else if (done) { msg.classList.add("is-done"); msg.innerHTML = `<span class="star" aria-hidden="true">🏁</span><span>You did it! The ${g.name.toLowerCase()} is yours after ${mo(total!)}. Was your guess close?</span>`; }
  else if (total != null && month === Math.floor(total / 2)) { msg.classList.add("is-big"); msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>Halfway there in time! ${money(p.balance)} saved, ${money(r.cost - p.balance)} to go.</span>`; }
  else msg.textContent = `One more month of saving: ${money(p.balance)} in the jar. ${total != null ? `${mo(total - month)} to go.` : ""}`;
  const step = q("[data-step]") as HTMLButtonElement;
  step.disabled = done || r.weeks == null; step.textContent = done ? "Goal reached" : "Wait another month";
  document.querySelectorAll<HTMLButtonElement>("[data-goal]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.goal === s.goal)));
}

/* ---------- Grown-up view ---------- */
function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
function short(v: number) { return v >= 1000 ? "$" + (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : money(v); }
function chart(r: GoalResult) {
  const svg = $("chart");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 220 : 260, pl = 48, pr = 8, pt = 24, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const months = r.weeks == null ? 24 : Math.max(1, Math.ceil(r.weeks / WEEKS_PER_MONTH));
  const shown = Math.min(months, 60);
  const top = Math.max(1, r.cost) * 1.08, step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const slot = (W - pl - pr) / shown, bw = Math.max(3, Math.min(26, slot * 0.68));
  const x = (i: number) => pl + slot * i + (slot - bw) / 2, y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  const every = shown > 24 ? 6 : shown > 12 ? 3 : 1;
  for (let m = 1; m <= shown; m++) {
    const p = m === months && r.weeks != null ? r.path[r.path.length - 1] : atMonth(r, m), i = m - 1;
    const h1 = y(0) - y(p.putIn), h2 = y(0) - y(p.balance);
    g += `<rect class="b1" x="${x(i).toFixed(1)}" y="${y(p.putIn).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, h1).toFixed(1)}" rx="2"/>`;
    if (p.interest > 0.5) g += `<rect class="b3" x="${x(i).toFixed(1)}" y="${y(p.balance).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, h2 - h1).toFixed(1)}" rx="2"/>`;
    if (m % every === 0 || m === shown) g += `<text class="ax" x="${(x(i) + bw / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${m}</text>`;
  }
  g += `<line class="waitln" x1="${pl}" x2="${W - pr}" y1="${y(r.cost)}" y2="${y(r.cost)}" style="stroke:var(--keep);stroke-width:2"/><text class="tot" x="${W - pr}" y="${y(r.cost) - 8}" text-anchor="end">Goal ${money(r.cost)}</text>`;
  svg.innerHTML = `<desc id="chDesc">Savings at the end of each month for ${shown} months, toward a goal of ${money(r.cost)}.</desc>` + g;
}

function render(opts: { save?: boolean } = {}) {
  const s = read(), r = goalPlan(toInput(s)), set = (id: string, t: string) => { const el = $(id); if (el) el.textContent = t; };
  const months = r.weeks == null ? null : Math.ceil(r.weeks / WEEKS_PER_MONTH);
  set("hN", name(s).toLowerCase()); set("hP", money(s.price)); set("hC", money(r.cost)); set("hW", cents(Math.max(0, r.saveWeekly)));
  set("hM", months == null ? "never, at this budget" : months === 0 ? "no time: you have it" : mo(months));
  if (r.weeks == null) { $("aLead").firstChild!.textContent = "At this budget you'll "; set("aM", "never get there"); set("aSub", "until something changes."); }
  else if (r.weeks === 0) { $("aLead").firstChild!.textContent = "You can "; set("aM", "buy it now"); set("aSub", "with what's saved."); }
  else { $("aLead").firstChild!.textContent = `You'll have the ${name(s).toLowerCase()} in `; set("aM", mo(months!)); set("aSub", `(${r.weeks} weeks), around ${whenText(r.weeks)}.`); }
  $("trio").innerHTML =
    `<div><span class="k">Real cost${s.hst ? " with HST" : ""}</span><span class="v">${money(r.cost)}</span></div>` +
    `<div><span class="k">Still to save</span><span class="v">${money(r.need)}</span></div>` +
    `<div class="is-on"><span class="k">Saved each week</span><span class="v">${cents(r.saveWeekly)}</span></div>`;
  $("p1").innerHTML = "<span>" + (s.hst ? `The tag says ${money(s.price)}. Ontario's 13% HST adds <strong>${money(r.tax)}</strong> at the till.` : `No tax added. Most things in Ontario get 13% HST at the till, which would add ${money(s.price * 0.13)}.`)
    + (r.interest > 0.5 ? ` The savings account adds ${money(r.interest, 2)} of interest along the way.` : "") + "</span>";
  const need = weeklyNeeded(r.cost, s.saved, Math.round(s.by * WEEKS_PER_MONTH), s.rate), extra = need - Math.max(0, r.saveWeekly);
  $("p2").innerHTML = "<span>" + (need <= 0 ? `You already have enough for it in ${mo(s.by)}.`
    : extra <= 0.005 ? `To have it in ${mo(s.by)}, save <strong>${money(need, 2)}</strong> a week. You're already saving enough.`
    : `To have it in ${mo(s.by)}, save <strong>${money(need, 2)}</strong> a week. That's ${money(extra, 2)} more than now: spend less, earn more, or both.`) + "</span>";
  chart(r);

  const row = (k: string, w: number, cls = "") => `<tr${cls}><td>${k}</td><td class="r">${cents(w)}</td><td class="r">${money(w * 52 / 12)}</td><td class="r">${money(w * 52)}</td></tr>`;
  ($("budget") as HTMLTableElement).tBodies[0].innerHTML =
    INCOME.map((l, i) => row(l, s.inc[i] ?? 0)).join("") + row("Total in", r.incomeWeekly, ' class="sum"') +
    SPEND.map((l, i) => row(l, -(s.out[i] ?? 0))).join("").replace(/\$-|−\$/g, "−$") + row("Total out", -r.spendWeekly, ' class="sum"') +
    row("Left to save", r.saveWeekly, ' class="sum" style="color:var(--keep)"');

  type L = { if: string; then: string; up: boolean; why: string; act: () => void };
  const Ls: L[] = [];
  const faster = (s2: State) => { const r2 = goalPlan(toInput(s2)); return r2.weeks == null ? null : Math.ceil(r2.weeks / WEEKS_PER_MONTH); };
  const fmt = (m2: number | null) => months == null ? (m2 == null ? "still never" : `there in ${mo(m2)}`) : m2 == null ? "never" : m2 < months ? `${mo(months - m2)} sooner` : m2 > months ? `${mo(m2 - months)} later` : "about the same";
  const big = s.out.reduce((a, b, i) => (b > s.out[a] ? i : a), 0);
  if (s.out[big] >= 5) { const out = s.out.slice(); out[big] -= 5; const m2 = faster({ ...s, out }); Ls.push({ if: `Spend ${money(5)} less on ${SPEND[big].toLowerCase()}`, then: fmt(m2), up: true, why: `${money(5 * 52 / 12)} more saved each month.`, act: () => write({ out }) }); }
  { const inc = s.inc.slice(); inc[1] = (inc[1] ?? 0) + 15; const m2 = faster({ ...s, inc }); Ls.push({ if: `Earn ${money(15)} more a week`, then: fmt(m2), up: true, why: "About one more hour of babysitting or yard work.", act: () => write({ inc }) }); }
  { const m2 = faster({ ...s, rate: s.rate > 0 ? 0 : 0.025 }); Ls.push({ if: s.rate > 0 ? "Keep it in a piggy bank" : "Use a savings account at 2.5%", then: fmt(m2), up: s.rate === 0, why: s.rate > 0 ? "No interest, but no bank needed." : "Interest helps a little. On short goals, the budget does most of the work.", act: () => write({ rate: s.rate > 0 ? 0 : 0.025 }) }); }
  if (s.hst) { const m2 = faster({ ...s, hst: false }); Ls.push({ if: "Forget the HST", then: fmt(m2), up: false, why: "Looks faster on paper, but you'd be short at the till. Tax isn't optional.", act: () => write({ hst: false }) }); }
  levers = Ls.map((l) => l.act);
  $("levers").innerHTML = Ls.map((l, i) => `<div class="om-lever"><span class="if">${l.if}</span><span class="then${l.up ? " up" : ""}">${l.then}</span><span class="why">${l.why}</span><button class="try" type="button" data-l="${i}">Try it</button></div>`).join("");

  const tot = months == null ? 12 : Math.min(60, months);
  let rows = "";
  for (let m = 1; m <= tot; m++) { const p = m === months ? r.path[r.path.length - 1] : atMonth(r, m); rows += `<tr${m === months ? ' class="sum"' : ""}><td>${m}${m === months ? " 🏁" : ""}</td><td class="r">${money(p.putIn, 2)}</td><td class="r">${money(p.interest, 2)}</td><td class="r">${money(p.balance, 2)}</td></tr>`; }
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows;

  const fill = (k: string, t: string) => document.querySelectorAll<HTMLElement>(`[data-l="${k}"]`).forEach((el) => (el.textContent = t));
  fill("name", name(s).toLowerCase()); fill("price", money(s.price)); fill("saved", money(s.saved)); fill("w", cents(Math.max(0, r.saveWeekly)));
  fill("cost", money(r.cost, r.cost % 1 ? 2 : 0)); fill("need", money(r.need, r.need % 1 ? 2 : 0)); fill("need12", money(weeklyNeeded(r.cost, s.saved, 52, 0), 2));
  fill("weeks", r.weeks == null ? "never" : `${r.weeks} weeks`); fill("months", months == null ? "never" : mo(months));

  $("byOut").textContent = mo(s.by); setPct(inp("by"));
  document.querySelectorAll<HTMLButtonElement>("#goals [data-goal]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.goal === s.goal)));
  drawKid();
  if (opts.save !== false) save({ goal: s });
}
let levers: (() => void)[] = [];

function setView(v: View, remember = true) {
  $("main").dataset.view = v;
  document.querySelectorAll<HTMLButtonElement>(".om-viewswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  if (remember) save({ goalView: v });
  if (v === "grown") render({ save: false });
}

export function initGoalPage() {
  const q = new URLSearchParams(location.search), stored = load();
  if (stored.s) write(stored.s);
  const ug = q.get("goal"); if (ug && GOALS[ug]) write({ goal: ug, price: GOALS[ug].price });
  document.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const v = t.closest<HTMLElement>("[data-v]"); if (v) { setView(v.dataset.v as View); return; }
    const gb = t.closest<HTMLElement>("[data-goal]"); if (gb) { const id = gb.dataset.goal!; write({ goal: id, price: GOALS[id].price }); month = 0; render(); }
  });
  const st = $("goalStage");
  st.querySelector("[data-step]")!.addEventListener("click", () => { month++; drawKid(); });
  st.querySelector("[data-reset]")!.addEventListener("click", () => { month = 0; drawKid(); });
  $("inputs").addEventListener("input", () => { month = 0; render(); });
  $("inputs").addEventListener("change", () => { month = 0; render(); });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("levers").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".try"); if (!b) return; levers[+b.dataset.l!]?.(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" }); });
  $("clear").addEventListener("click", () => { write(DEFAULTS); month = 0; render(); });
  $("print").addEventListener("click", () => { document.body.classList.add("print-lesson"); window.print(); });
  addEventListener("afterprint", () => document.body.classList.remove("print-lesson"));
  let rt = 0; addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => render({ save: false }), 150); });
  setView(q.get("view") === "grown" ? "grown" : q.get("view") === "kid" ? "kid" : stored.view ?? "kid", false);
  render({ save: false });
}
