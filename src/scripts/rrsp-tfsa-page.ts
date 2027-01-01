import rates from "../../data/rates-2027.json";
import { clearProfile } from "./clear-profile";
import { marginalTaxRate, type RatesYear } from "../lib/calc/salary";
import { rrspVsTfsa, grossUp, newRrspRoom, bracketRateAt, type RrspTfsaResult } from "../lib/calc/rrsp-vs-tfsa";
import { money, percent } from "../lib/site";
import { reformat } from "./money-input";

const R = rates as RatesYear;
const L = rates.registered;
const PROFILE_KEY = "ontario-money-profile-v1";
const MAX_RATE = 0.55;
const DEFAULTS = { salary: 75000, cash: 7000, yearly: true, invest: true, later: bracketRateAt(55000, R), years: 25, growth: 0.05, rrspRoom: 0, tfsaRoom: 0 };
type State = typeof DEFAULTS;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const fmt = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");

function readForm(): State {
  return {
    salary: num(inp("salary").value), cash: num(inp("cash").value),
    yearly: inp("oYear").checked, invest: inp("rInvest").checked,
    later: +inp("later").value, years: +inp("years").value, growth: +inp("growth").value,
    rrspRoom: num(inp("rrspRoom").value), tfsaRoom: num(inp("tfsaRoom").value),
  };
}
function writeForm(s: Partial<State>) {
  if (s.salary != null) inp("salary").value = fmt(s.salary) || "0";
  if (s.cash != null) inp("cash").value = fmt(s.cash) || "0";
  if (s.yearly != null) inp(s.yearly ? "oYear" : "oOnce").checked = true;
  if (s.invest != null) inp(s.invest ? "rInvest" : "rSpend").checked = true;
  if (s.later != null) inp("later").value = String(Math.max(0, Math.min(MAX_RATE, s.later)));
  if (s.years != null) inp("years").value = String(Math.max(1, Math.min(45, Math.round(s.years))));
  if (s.growth != null) inp("growth").value = String(Math.max(0, Math.min(0.1, s.growth)));
  if (s.rrspRoom != null) inp("rrspRoom").value = fmt(s.rrspRoom);
  if (s.tfsaRoom != null) inp("tfsaRoom").value = fmt(s.tfsaRoom);
  if ((s.years != null && s.years !== DEFAULTS.years) || (s.growth != null && s.growth !== DEFAULTS.growth) || s.rrspRoom || s.tfsaRoom) ($("more") as HTMLDetailsElement).open = true;
}
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");

// ---------- share link + shared profile ----------
const KEYS: [keyof State, string][] = [["salary", "salary"], ["cash", "save"], ["yearly", "yearly"], ["invest", "invest"], ["later", "later"], ["years", "years"], ["growth", "growth"], ["rrspRoom", "rrsproom"], ["tfsaRoom", "tfsaroom"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("save") && !q.has("salary")) return q.has("tfsaroom") ? { ...(loadProfile() ?? {}), tfsaRoom: num(q.get("tfsaroom")) } : null;
  const s: Record<string, number | boolean> = {};
  for (const [k, p] of KEYS) if (q.has(p)) s[k] = k === "yearly" || k === "invest" ? q.get(p) === "1" : k === "later" || k === "growth" ? num(q.get(p)) / 100 : num(q.get(p));
  return s as Partial<State>;
}
function shareUrl(s: State) {
  const q = new URLSearchParams();
  for (const [k, p] of KEYS) {
    const v = s[k];
    if (typeof v === "boolean") q.set(p, v ? "1" : "0");
    else if (k === "later" || k === "growth") q.set(p, (v * 100).toFixed(2).replace(/\.?0+$/, ""));
    else if (v) q.set(p, String(v));
  }
  return location.origin + location.pathname + "?" + q.toString();
}
function loadProfile(): Partial<State> | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!p || p.version !== 1) return null;
    const s: Partial<State> = {};
    if (p.salary) s.salary = p.salary;
    if (p.rrspRoom) s.rrspRoom = p.rrspRoom;
    if (p.tfsaRoom) s.tfsaRoom = p.tfsaRoom;
    const t = p.rrspVsTfsa;
    if (t) Object.assign(s, { cash: t.cash, yearly: t.yearly, invest: t.invest, later: t.later, years: t.years, growth: t.growth });
    return Object.keys(s).length ? s : null;
  } catch { return null; }
}
function saveProfile(s: State) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    const next = { ...prev, version: 1, salary: s.salary, rrspVsTfsa: { cash: s.cash, yearly: s.yearly, invest: s.invest, later: s.later, years: s.years, growth: s.growth } } as Record<string, unknown>;
    if (s.rrspRoom) next.rrspRoom = s.rrspRoom; else delete next.rrspRoom;
    if (s.tfsaRoom) next.tfsaRoom = s.tfsaRoom; else delete next.tfsaRoom;
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
  } catch { /* storage blocked: the page still works */ }
}

// ---------- chart: growth lines, labelled directly ----------
function lines(r: RrspTfsaResult, s: State) {
  const svg = $("lines");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 240 : 300, pl = 44, pr = W < 480 ? 96 : 128, pt = 16, pb = 34;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const pts = r.series, n = pts.length - 1;
  const top = Math.max(1, ...pts.map((p) => Math.max(p.tfsa, p.rrspInvested, p.rrspSpent)));
  const step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const x = (i: number) => pl + (n ? (i / n) * (W - pl - pr) : 0);
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  const path = (k: "tfsa" | "rrspInvested" | "rrspSpent") => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join("");
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  const ticks = [0, Math.round(n / 2), n].filter((v, i, a) => a.indexOf(v) === i);
  for (const t of ticks) g += `<text class="ax" x="${x(t)}" y="${H - 10}" text-anchor="middle">${t === 0 ? "Today" : `Year ${t}`}</text>`;
  const rows = [
    { k: "rrspInvested" as const, lbl: "RRSP", sub: "refund invested", cls: "l1", on: s.invest },
    { k: "tfsa" as const, lbl: "TFSA", sub: "", cls: "l2", on: true },
    { k: "rrspSpent" as const, lbl: "RRSP", sub: "refund spent", cls: "l3", on: !s.invest },
  ];
  // Direct labels at the line ends, nudged apart so they never overlap.
  const ends = rows.map((rw) => ({ ...rw, v: pts[n][rw.k], yy: y(pts[n][rw.k]) })).sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 30) ends[i].yy = ends[i - 1].yy + 30;
  for (const e of rows) g += `<path class="ln ${e.cls}${e.on ? " is-on" : ""}" d="${path(e.k)}"/>`;
  for (const e of ends) g += `<circle class="dt ${e.cls}" cx="${x(n)}" cy="${y(e.v)}" r="4"/><text class="lb ${e.cls}${e.on ? " is-on" : ""}" x="${x(n) + 10}" y="${e.yy}"><tspan class="n">${e.lbl} ${short(e.v)}</tspan>${e.sub ? `<tspan x="${x(n) + 10}" dy="13" class="s">${e.sub}</tspan>` : ""}</text>`;
  svg.innerHTML = `<desc id="linesDesc">After ${n} years, after tax: RRSP with the refund invested ${money(r.rrspInvested)}, TFSA ${money(r.tfsa)}, RRSP with the refund spent ${money(r.rrspSpent)}.</desc>` + g;
}
function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
function short(v: number) { return v >= 1e6 ? "$" + (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M" : v >= 1000 ? "$" + Math.round(v / 1000) + "k" : money(v); }

// ---------- render ----------
let levers: (() => void)[] = [];
function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  const g = grossUp(s.salary, s.cash, R);
  const r = rrspVsTfsa({ cash: s.cash, years: s.years, growth: s.growth, rateNow: g.rate, rateLater: s.later, yearly: s.yearly });
  const rrsp = s.invest ? r.rrspInvested : r.rrspSpent;
  const gap = rrsp - r.tfsa, tie = Math.abs(gap) < 0.5;
  const winner = tie ? "tie" : gap > 0 ? "RRSP" : "TFSA";
  const when = `after tax in ${s.years} year${s.years === 1 ? "" : "s"}`;
  const refundTxt = s.invest ? "if you invest the refund" : "if you spend the refund";

  $("heroWinner").textContent = tie ? "Both accounts" : `The ${winner}`;
  $("heroGap").textContent = tie ? "the same" : money(Math.abs(gap));
  ($("heroGap").nextElementSibling as HTMLElement).hidden = tie;
  $("heroSub").textContent = `${when}, ${refundTxt}.`;
  $("pinLbl").textContent = tie ? "RRSP and TFSA" : `${winner} ahead by`;
  $("pinVal").textContent = tie ? "tie" : money(Math.abs(gap));
  $("duo").innerHTML = `<div class="${gap > 0 ? "is-on" : ""}"><span class="k">RRSP, after tax</span><span class="v">${money(rrsp)}</span></div><div class="${gap < 0 ? "is-on" : ""}"><span class="k">TFSA</span><span class="v">${money(r.tfsa)}</span></div>`;

  const be = s.invest ? r.breakEven : 0;
  $("plain1").innerHTML = "<span>" + (s.invest
    ? `The RRSP wins as long as your tax rate in retirement stays below <strong>${percent(be)}</strong>. You picked ${percent(s.later, 2)}.`
    : `When you spend the refund, the TFSA wins at any tax rate in retirement above <strong>0%</strong>. Investing the refund is what makes the RRSP worth it.`) + "</span>";
  const other = s.invest ? r.rrspSpent - r.tfsa : r.rrspInvested - r.tfsa;
  $("plain2").textContent = s.invest
    ? `Spend the refund instead and the TFSA wins by ${money(r.tfsa - r.rrspSpent)}.`
    : Math.abs(other) < 0.5 ? "Invest the refund instead and the two tie." : `Invest the refund instead and the ${other > 0 ? "RRSP" : "TFSA"} wins by ${money(Math.abs(other))}.`;

  // Key numbers + room check
  const estRoom = newRrspRoom(s.salary, L.rrspDollarLimit);
  const room = s.rrspRoom || estRoom;
  const contrib = s.invest ? g.contribution : s.cash;
  const refundEach = s.invest ? g.refund : g.rate * s.cash;
  $("stRefund").textContent = money(refundEach);
  $("stRefundP").textContent = `${s.yearly ? "a year, " : ""}on a ${money(contrib)} RRSP contribution`;
  $("stBe").textContent = percent(be);
  $("stRoom").textContent = room ? percent(contrib / room, 0) : "—";
  $("stRoomP").textContent = `${money(contrib)} of ${s.rrspRoom ? "your" : "about"} ${money(room)}`;
  const tfsaRoom = s.tfsaRoom || (s.yearly ? L.tfsaAnnualLimit : 0);
  const warn: string[] = [];
  if (contrib > room) warn.push(`This RRSP contribution (${money(contrib)}) is more than ${s.rrspRoom ? "your" : "the estimated"} RRSP room of ${money(room)}. Over-contributions above a $2,000 buffer are taxed 1% a month.`);
  if (tfsaRoom && s.cash > tfsaRoom) warn.push(`${money(s.cash)} is more than ${s.tfsaRoom ? `your TFSA room of ${money(tfsaRoom)}` : `the ${money(L.tfsaAnnualLimit)} of new TFSA room you get each year${L.next.tfsaAnnualLimit ? ` (${money(L.next.tfsaAnnualLimit)} from ${L.next.year})` : ""}`}.`);
  const rn = $("roomNote"); rn.hidden = !warn.length; (rn.lastElementChild as HTMLElement).textContent = warn.join(" ");

  // Chart + invested/spent table
  lines(r, s);
  ($("splitTable") as HTMLTableElement).tHead!.rows[0].cells[0].textContent = `After ${s.years} years`;
  const tr = (k: string, a: number, b: number, bold = false) => `<tr class="${bold ? "sum" : ""}"><td>${k}</td><td class="r">${money(a)}</td><td class="r">${money(b)}</td></tr>`;
  ($("splitTable") as HTMLTableElement).tBodies[0].innerHTML =
    tr("Your own money in", r.paidIn, r.paidIn) +
    tr("RRSP, after tax", r.rrspInvested, r.rrspSpent, true) +
    tr("TFSA", r.tfsa, r.tfsa, true) +
    tr("RRSP minus TFSA", r.rrspInvested - r.tfsa, r.rrspSpent - r.tfsa) +
    tr("Refunds you spent along the way", 0, r.refundsSpent);

  // What would change this
  const lower = Math.max(0, be - 0.05);
  const rLow = rrspVsTfsa({ cash: s.cash, years: s.years, growth: s.growth, rateNow: g.rate, rateLater: lower, yearly: s.yearly });
  const more10 = rrspVsTfsa({ cash: s.cash, years: s.years + 10, growth: s.growth, rateNow: g.rate, rateLater: s.later, yearly: s.yearly });
  const Ls = [
    { if: `Retire at a ${percent(lower, 1)} tax rate`, then: `RRSP ahead ${money(rLow.rrspInvested - rLow.tfsa)}`, up: true,
      why: `Five points below your break-even. The lower your income in retirement, the more the RRSP wins.`, act: () => { inp("later").value = String(lower); inp("rInvest").checked = true; } },
    s.invest
      ? { if: "Spend the refund instead", then: `TFSA ahead ${money(r.tfsa - r.rrspSpent)}`, up: false,
          why: `Your ${money(g.refund)} refund${s.yearly ? " each year" : ""} never gets invested, so the RRSP falls behind at any tax rate.`, act: () => { inp("rSpend").checked = true; } }
      : { if: "Invest the refund instead", then: `${r.rrspInvested >= r.tfsa ? "RRSP" : "TFSA"} ahead ${money(Math.abs(r.rrspInvested - r.tfsa))}`, up: r.rrspInvested >= r.tfsa,
          why: `Put the refund back in and the RRSP wins whenever your rate later is below ${percent(r.breakEven)}.`, act: () => { inp("rInvest").checked = true; } },
    { if: "Leave it 10 more years", then: `Gap ${money(Math.abs((s.invest ? more10.rrspInvested : more10.rrspSpent) - more10.tfsa))}`, up: false,
      why: `Time makes the gap bigger, but never changes the winner. Only the two tax rates decide that.`, act: () => { inp("years").value = String(Math.min(45, s.years + 10)); } },
  ];
  levers = Ls.map((l) => l.act);
  $("levers").innerHTML = Ls.map((l, i) => `<div class="om-lever"><span class="if">${l.if}</span><span class="then${l.up ? " up" : ""}">${l.then}</span><span class="why">${l.why}</span><button class="try" type="button" data-l="${i}">Try it</button></div>`).join("");
  $("oasNote").hidden = s.later < 0.29;
  $("gisNote").hidden = s.later > 0.21;

  // Worksheet
  const rows: [string, string, number, boolean?][] = [
    ["1", `Money from your pocket${s.yearly ? ", each year" : ""}`, s.cash],
    ["2", `RRSP contribution that costs that after the refund (refund ${percent(g.rate)})`, g.contribution],
    ["3", "Tax refund on it (federal + Ontario, from your salary)", g.refund],
    ["4", `Growth: each $1 becomes (${s.yearly ? `${s.years} yearly deposits` : "one deposit"} at ${percent(s.growth, 2)})`, r.growthFactor],
    ["5", "TFSA at the end, tax-free (1 × 4)", r.tfsa, true],
    ["6", "RRSP at the end, refund invested (2 × 4)", r.rrspValue],
    ["7", `Tax when you take it out (${percent(s.later, 2)} of 6)`, -r.rrspTax],
    ["8", "RRSP after tax, refund invested", r.rrspInvested, true],
    ["9", "RRSP after tax, refund spent (1 × 4, less tax)", r.rrspSpent, true],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([ln, k, v, sum]) =>
    `<tr class="${sum ? "sum" : ""}"><td class="ln">${ln}</td><td>${k}</td><td class="r">${ln === "4" ? "$" + v.toFixed(2) : money(v, 2)}</td></tr>`).join("");

  // Slider labels and break-even marker
  $("laterOut").textContent = percent(s.later, 2);
  $("yearsOut").textContent = String(s.years);
  $("growthOut").textContent = percent(s.growth);
  $("proseSal").textContent = money(s.salary);
  $("proseRate").textContent = percent(g.rate);
  $("grossTxt").innerHTML = s.invest
    ? `To compare fairly, both cost you the same ${money(s.cash)}. In the RRSP that means a bigger contribution of <strong>${money(contrib)}</strong>, because the tax refund pays for the rest.`
    : `With the refund spent, the RRSP gets the same ${money(s.cash)} as the TFSA.`;
  $("rateNowTxt").innerHTML = `An RRSP contribution gets you back about <strong>${percent(g.rate)}</strong> in tax at this salary.${(() => { const m = marginalTaxRate({ salary: s.salary }, R); return g.rate > m + 0.005 ? ` It's higher than your tax rate on the next dollar of pay (${percent(m, 2)}) because the RRSP deduction also lowers your Ontario Health Premium.` : ""; })()}`;
  $("beMark").style.left = (be / MAX_RATE * 100).toFixed(2) + "%";
  $("beMarkTxt").textContent = `Break-even ${percent(be)}`;
  ["later", "years", "growth"].forEach((id) => setPct(inp(id)));
  document.querySelectorAll<HTMLButtonElement>("#chips button").forEach((b) => b.setAttribute("aria-pressed", String(Math.abs(+b.dataset.rate! - s.later) < 0.0003)));
  $("nx1d").textContent = `What ${money(s.salary)} leaves you after tax, and what a ${money(contrib)} RRSP contribution saves.`;
  ($("nx1") as HTMLAnchorElement).href = `/salary-after-tax-ontario/?salary=${Math.round(s.salary)}&rrsp=${Math.round(Math.min(contrib, L.rrspDollarLimit))}`;

  if (opts.save !== false) {
    saveProfile(s);
    try { history.replaceState(null, "", location.pathname + new URL(shareUrl(s)).search); } catch { /* ignore */ }
  }
}

export function initRrspTfsaPage() {
  const start = fromUrl() ?? loadProfile();
  if (start) writeForm(start);
  const money2 = (id: string) => { const el = inp(id); el.addEventListener("input", () => { const v = num(el.value); reformat(el); render(); }); };
  ["salary", "cash", "rrspRoom", "tfsaRoom"].forEach(money2);
  ["later", "years", "growth"].forEach((id) => inp(id).addEventListener("input", () => render()));
  document.querySelectorAll('input[name="often"], input[name="refund"]').forEach((el) => el.addEventListener("change", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("chips").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return; inp("later").value = b.dataset.rate!; render(); });
  $("clear").addEventListener("click", () => {
    if (!clearProfile()) return;
    writeForm(DEFAULTS); render({ save: false }); history.replaceState(null, "", location.pathname);
  });
  $("levers").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".try"); if (!b) return;
    levers[+b.dataset.l!]?.(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("share").addEventListener("click", async () => {
    const url = shareUrl(readForm()), msg = $("shareMsg");
    try { await navigator.clipboard.writeText(url); msg.textContent = "Link copied."; msg.dataset.state = "ok"; }
    catch { msg.textContent = url; msg.dataset.state = ""; }
  });
  let ticking = false;
  const checkPin = () => { ticking = false; $("pin").classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(checkPin); } }, { passive: true });
  let lastW = 0, rt = 0;
  addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => { const w = $("lines").clientWidth; if (Math.abs(w - lastW) > 20) { lastW = w; render({ save: false }); } }, 150); });
  render({ save: !!start });
}
