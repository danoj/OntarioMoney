import rates from "../../data/rates-2026.json";
import { respProject, yearlyForMaxGrant, type IncomeBand, type RespInput, type RespResult } from "../lib/calc/resp";
import { money, percent } from "../lib/site";

const R = rates.resp;
// Kids/family pages keep their own device-only key; they never touch the adult profile.
const KEY = "ontario-money-kids-v1";
const DEFAULTS = { age: 0, amount: 2500, monthly: false, cesg: true, income: "high" as IncomeBand, growth: 0.05, balance: 0, grantSoFar: 0 };
type State = typeof DEFAULTS;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const fmt = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");
const ageTxt = (a: number) => (a === 0 ? "Newborn" : `${a} year${a === 1 ? "" : "s"}`);

function readForm(): State {
  return {
    age: +inp("age").value, amount: num(inp("amount").value), monthly: inp("oMonth").checked,
    cesg: inp("gOn").checked, income: (document.querySelector<HTMLInputElement>('input[name="inc"]:checked')?.value ?? "high") as IncomeBand,
    growth: +inp("growth").value, balance: num(inp("balance").value), grantSoFar: num(inp("grantSoFar").value),
  };
}
function writeForm(s: Partial<State>) {
  if (s.age != null) inp("age").value = String(Math.max(0, Math.min(17, Math.round(s.age))));
  if (s.monthly != null) inp(s.monthly ? "oMonth" : "oYear").checked = true;
  if (s.amount != null) inp("amount").value = fmt(s.amount) || "0";
  if (s.cesg != null) inp(s.cesg ? "gOn" : "gOff").checked = true;
  if (s.income != null) inp(s.income === "low" ? "iLow" : s.income === "mid" ? "iMid" : "iHigh").checked = true;
  if (s.growth != null) inp("growth").value = String(Math.max(0, Math.min(0.08, s.growth)));
  if (s.balance != null) inp("balance").value = fmt(s.balance);
  if (s.grantSoFar != null) inp("grantSoFar").value = fmt(s.grantSoFar);
  if ((s.growth != null && s.growth !== DEFAULTS.growth) || s.balance || s.grantSoFar) ($("more") as HTMLDetailsElement).open = true;
}
/** Put a yearly amount into the form, in whichever unit is showing. */
function setYearly(y: number) { const m = inp("oMonth").checked; inp("amount").value = fmt(m ? Math.round(y / 12) : y) || "0"; }
const yearlyOf = (s: State) => (s.monthly ? s.amount * 12 : s.amount);
const input = (s: State, over: Partial<RespInput> = {}): RespInput => ({ age: s.age, yearly: yearlyOf(s), growth: s.growth, cesg: s.cesg, income: s.income, balance: s.balance, grantSoFar: s.grantSoFar, ...over });

// ---------- share link + device-only memory ----------
const KEYS: [keyof State, string][] = [["age", "age"], ["amount", "amount"], ["monthly", "monthly"], ["cesg", "grant"], ["income", "income"], ["growth", "growth"], ["balance", "balance"], ["grantSoFar", "grantsofar"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("amount")) return null;
  const s: Record<string, unknown> = {};
  for (const [k, p] of KEYS) if (q.has(p)) s[k] = k === "monthly" || k === "cesg" ? q.get(p) === "1" : k === "income" ? q.get(p) : k === "growth" ? num(q.get(p)) / 100 : num(q.get(p));
  if (s.income !== "low" && s.income !== "mid") s.income = "high";
  return s as Partial<State>;
}
function shareQuery(s: State) {
  const q = new URLSearchParams();
  for (const [k, p] of KEYS) {
    const v = s[k];
    if (typeof v === "boolean") q.set(p, v ? "1" : "0");
    else if (k === "growth") q.set(p, ((v as number) * 100).toFixed(2).replace(/\.?0+$/, ""));
    else if (k === "income") q.set(p, v as string);
    else if (v || k === "age" || k === "amount") q.set(p, String(v));
  }
  return "?" + q.toString();
}
function load(): Partial<State> | null {
  try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && p.version === 1 && p.resp ? p.resp : null; } catch { return null; }
}
function save(s: State) {
  try { const prev = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ ...prev, version: 1, resp: s })); } catch { /* storage blocked: the page still works */ }
}

// ---------- chart: stacked bars, one per birthday ----------
function stack(r: RespResult, s: State) {
  const svg = $("stack");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 240 : 300, pl = 44, pr = 8, pt = 26, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const bars = [{ age: s.age, own: r.balance, grant: 0, growth: 0, total: r.balance }, ...r.years.map((y) => ({ age: y.age + 1, own: y.ownSum, grant: y.grantSum, growth: y.endTotal - y.ownSum - y.grantSum, total: y.endTotal }))];
  const top = Math.max(1, ...bars.map((b) => b.total));
  const step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const n = bars.length, slot = (W - pl - pr) / n, bw = Math.max(4, Math.min(26, slot * 0.68));
  const x = (i: number) => pl + slot * i + (slot - bw) / 2;
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  const every = n > 12 ? 3 : n > 7 ? 2 : 1;
  bars.forEach((b, i) => {
    let base = 0;
    for (const [v, cls] of [[b.own, "b1"], [b.grant, "b2"], [Math.max(0, b.growth), "b3"]] as [number, string][]) {
      if (v > 0.5) { const h = y(base) - y(base + v); g += `<rect class="${cls}" x="${x(i).toFixed(1)}" y="${y(base + v).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, h).toFixed(1)}" rx="2"/>`; }
      base += v;
    }
    if (i === n - 1 || i % every === 0) g += `<text class="ax" x="${(x(i) + bw / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${i === 0 ? (b.age === 0 ? "Now" : `Now (${b.age})`) : b.age}</text>`;
  });
  const last = bars[n - 1];
  g += `<text class="tot" x="${Math.min(W - pr, x(n - 1) + bw)}" y="${y(last.total) - 8}" text-anchor="end">${money(last.total)} at 18</text>`;
  svg.innerHTML = `<desc id="stackDesc">Value on each birthday to 18. At 18: ${money(last.total)}, made of ${money(last.own)} of your money, ${money(last.grant)} of grant and ${money(last.growth)} of growth.</desc>` + g;
}
function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
function short(v: number) { return v >= 1e6 ? "$" + (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : v >= 1000 ? "$" + Math.round(v / 1000) + "k" : money(v); }

/** Same plan, started `wait` years later; money already in the plan keeps growing meanwhile. */
function waited(s: State, wait: number) {
  return respProject(input(s, { age: s.age + wait, balance: s.balance * Math.pow(1 + s.growth, wait) }), R);
}

// ---------- render ----------
let levers: (() => void)[] = [];
function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  const yearly = yearlyOf(s);
  const r = respProject(input(s), R);
  const full = yearlyForMaxGrant(input(s), R);

  $("heroTotal").textContent = money(r.total);
  $("heroSub").textContent = s.age >= 17 && yearly === 0 && !s.balance ? "when they turn 18. Add an amount to see it grow." : "when they turn 18.";
  $("pinVal").textContent = money(r.total);
  const own = r.balance + r.contributions;
  $("trio").innerHTML =
    `<div><span class="k"><span class="sw b1"></span>Your money</span><span class="v">${money(own)}</span></div>` +
    `<div class="${r.grant > 0 ? "is-on" : ""}"><span class="k"><span class="sw b2"></span>Free grant</span><span class="v">${money(r.grant)}</span></div>` +
    `<div><span class="k"><span class="sw b3"></span>Growth</span><span class="v">${money(r.growth)}</span></div>`;

  // Plain-English lines
  const add = s.income === "low" ? " plus an extra 20% on the first $500" : s.income === "mid" ? " plus an extra 10% on the first $500" : "";
  $("plain1").innerHTML = "<span>" + (!s.cesg
    ? `Grant left out. With it, the total would be <strong>${money(respProject(input(s, { cesg: true }), R).total)}</strong>.`
    : r.grant > 0
      ? `The government adds <strong>20%</strong> to the first $2,500 you put in each year${add}. That's <strong>${money(r.grant)}</strong> of free money by 18.`
      : `No grant on these numbers. The grant is 20% of what you put in, up to $500 a year.`) + "</span>";
  const waitTo = s.age < 9 ? 9 : s.age < 17 ? s.age + 1 : null;
  const p2 = $("plain2");
  if (waitTo != null && yearly > 0) {
    const w = waited(s, waitTo - s.age);
    p2.hidden = false;
    p2.innerHTML = `<span>${waitTo === 9 ? "Wait until age 9 to start" : "Wait one more year to start"} and you'd have <strong>${money(r.total - w.total)} less</strong> at 18.</span>`;
  } else p2.hidden = true;

  // Key numbers
  const y0 = r.years[0];
  $("stYear").textContent = money(y0?.grant ?? 0);
  $("stYearP").textContent = `on ${money(y0?.contributed ?? 0)} put in this year`;
  $("stLeft").textContent = money(s.cesg ? r.grantLeft : R.cesgLifetime - Math.min(R.cesgLifetime, s.grantSoFar));
  $("stLeftP").textContent = `of the ${money(R.cesgLifetime)} lifetime grant, unclaimed at 18`;
  if (full.grant > 0) {
    $("stFull").textContent = money(full.yearly);
    $("stFullP").textContent = `a year (${money(Math.ceil(full.yearly / 12))}/mo) from now to 17 gets ${full.grant + Math.min(R.cesgLifetime, s.grantSoFar) >= R.cesgLifetime - 0.5 ? "the full grant" : `the most grant still possible, ${money(full.grant)}`}`;
  } else { $("stFull").textContent = "—"; $("stFullP").textContent = "no more grant is possible from this age"; }

  stack(r, s);

  // What would change this
  const Ls: { if: string; then: string; up: boolean; why: string; act: () => void }[] = [];
  if (s.cesg && full.grant > 0 && r.grant < full.grant - 0.5) {
    const f = respProject(input(s, { yearly: full.yearly }), R);
    Ls.push({ if: `Put in ${money(full.yearly)} a year`, then: `${f.total >= r.total ? "+" : "−"}${money(Math.abs(f.total - r.total))} at 18`, up: f.total >= r.total,
      why: `Collects ${money(f.grant - r.grant)} more grant${full.yearly > R.cesgMatchedPerYear ? ", using the catch-up room you've built since birth" : ""}.`, act: () => setYearly(full.yearly) });
  } else {
    const more = yearly + 600, f = respProject(input(s, { yearly: more }), R);
    Ls.push({ if: "Add $50 a month", then: `+${money(f.total - r.total)} at 18`, up: true,
      why: r.grantLeft < 0.5 || !s.cesg ? "You already get all the grant these numbers allow, so this is your money and growth." : `Includes ${money(f.grant - r.grant)} more grant.`, act: () => setYearly(more) });
  }
  if (waitTo != null && yearly > 0) {
    const w = waited(s, waitTo - s.age);
    Ls.push({ if: waitTo === 9 ? "Start at age 9 instead" : "Start a year later", then: `−${money(r.total - w.total)} at 18`, up: false,
      why: `${money(r.grant - w.grant)} less grant and ${money(r.growth - w.growth)} less growth. Starting early matters more than the amount.`, act: () => { inp("age").value = String(waitTo); } });
  }
  const g2 = s.growth >= 0.04 ? s.growth - 0.02 : s.growth + 0.02, gr = respProject(input(s, { growth: g2 }), R);
  Ls.push({ if: `Growth of ${percent(g2)} a year`, then: `${gr.total >= r.total ? "+" : "−"}${money(Math.abs(gr.total - r.total))} at 18`, up: gr.total >= r.total,
    why: g2 < s.growth ? "Closer to what GICs or a high-interest account pay. The grant still adds 20%." : "Closer to a growth fund over long periods, with bigger ups and downs.", act: () => { inp("growth").value = String(g2); } });
  levers = Ls.map((l) => l.act);
  $("levers").innerHTML = Ls.map((l, i) => `<div class="om-lever"><span class="if">${l.if}</span><span class="then${l.up ? " up" : ""}">${l.then}</span><span class="why">${l.why}</span><button class="try" type="button" data-l="${i}">Try it</button></div>`).join("");
  $("lateNote").hidden = !(s.cesg && r.lateGrantBlocked);
  $("limitNote").hidden = !r.overLifetimeLimit;
  $("clbNote").hidden = s.income !== "low";

  // Worksheet
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML =
    (r.balance ? `<tr><td>Today</td><td class="r">${money(r.balance)}</td><td class="r">already in</td><td class="r">${money(r.balance)}</td></tr>` : "") +
    r.years.map((y) => `<tr class="${y.grant ? "" : "zero"}"><td>${y.age === 0 ? "Birth to 1" : y.age}</td><td class="r">${money(y.contributed)}</td><td class="r">${money(y.grant)}</td><td class="r">${money(y.endTotal)}</td></tr>`).join("") +
    `<tr class="sum"><td>At 18</td><td class="r">${money(r.contributions)}</td><td class="r">${money(r.grant)}</td><td class="r">${money(r.total)}</td></tr>`;

  // Labels
  $("ageOut").textContent = ageTxt(s.age);
  $("growthOut").textContent = percent(s.growth);
  ["age", "growth"].forEach((id) => setPct(inp(id)));
  document.querySelectorAll<HTMLButtonElement>("#chips button").forEach((b) => b.setAttribute("aria-pressed", String(Math.abs(+b.dataset.y! - yearly) < 13)));

  if (opts.save !== false) {
    save(s);
    try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ }
  }
}

export function initRespPage() {
  const start = fromUrl() ?? load();
  if (start) writeForm(start);
  const moneyInput = (id: string) => { const el = inp(id); el.addEventListener("input", () => { const v = num(el.value); if (el.value.trim() !== "") el.value = v.toLocaleString("en-CA"); render(); }); };
  ["amount", "balance", "grantSoFar"].forEach(moneyInput);
  ["age", "growth"].forEach((id) => inp(id).addEventListener("input", () => render()));
  document.querySelectorAll('input[name="cesg"], input[name="inc"]').forEach((el) => el.addEventListener("change", () => render()));
  // Switching month/year keeps the same yearly amount.
  document.querySelectorAll('input[name="often"]').forEach((el) => el.addEventListener("change", () => {
    const a = num(inp("amount").value);
    inp("amount").value = fmt(inp("oMonth").checked ? Math.round(a / 12) : a * 12) || "0";
    render();
  }));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("chips").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return; setYearly(+b.dataset.y!); render(); });
  $("clear").addEventListener("click", () => {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    writeForm(DEFAULTS); render({ save: false }); history.replaceState(null, "", location.pathname);
  });
  $("levers").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".try"); if (!b) return;
    levers[+b.dataset.l!]?.(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("share").addEventListener("click", async () => {
    const url = location.origin + location.pathname + shareQuery(readForm()), msg = $("shareMsg");
    try { await navigator.clipboard.writeText(url); msg.textContent = "Link copied."; msg.dataset.state = "ok"; }
    catch { msg.textContent = url; msg.dataset.state = ""; }
  });
  let ticking = false;
  const checkPin = () => { ticking = false; $("pin").classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(checkPin); } }, { passive: true });
  let lastW = 0, rt = 0;
  addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => { const w = $("stack").clientWidth; if (Math.abs(w - lastW) > 20) { lastW = w; render({ save: false }); } }, 150); });
  render({ save: !!start });
}
