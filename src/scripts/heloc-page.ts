import rates from "../../data/rates-2027.json";
import { room, readvanceRoom, standaloneRoom, interestOnly, interestOnlyCost, payoffIn, payoffWith, primeStress, qualifying, refinance, type HelocRules, type HelocType, type Payoff } from "../lib/calc/heloc";
import { money, percent } from "../lib/site";
import { reformat } from "./money-input";

const Hs = rates.housing;
const HL = Hs.heloc as unknown as HelocRules & typeof Hs.heloc;
const FIXED = Hs.mortgageRate.rate;
const PROFILE_KEY = "ontario-money-profile-v1";
const MARGIN_MAX = 0.015;
const SAVE_V = 3; // 3: "Paid off by" became the default (Daniel, 2026-12-09)

type Repay = "io" | "fixed" | "by";
interface State { value: number; mort: number; have: number; type: HelocType; draw: number; margin: number; repay: Repay; pay: number; years: number; refi: boolean }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const signed = (v: number) => (v < 0 ? "−" : "+") + percent(Math.abs(v), 2);
const yrs = (m: number) => { const y = Math.floor(m / 12), r = m % 12; return y && r ? `${y} yr ${r} mo` : y ? `${y} year${y > 1 ? "s" : ""}` : `${r} month${r > 1 ? "s" : ""}`; };
const pc0 = (v: number) => Math.round(v * 100) + "%";

let typeTouched = false;

function readForm(): State {
  return {
    value: num(inp("value").value), mort: num(inp("mort").value), have: num(inp("have").value),
    type: (inp("tSa").checked ? "standalone" : "readvanceable"),
    draw: +inp("draw").value, margin: +inp("margin").value,
    repay: (document.querySelector<HTMLInputElement>('input[name="repay"]:checked')?.value ?? "by") as Repay,
    pay: num(inp("pay").value), years: +inp("years").value, refi: inp("refi").checked,
  };
}
function writeForm(s: Partial<State>) {
  const m = (id: string, v: number) => { inp(id).value = Math.round(v).toLocaleString("en-CA"); };
  if (s.value != null && s.value > 0) m("value", s.value);
  if (s.mort != null) m("mort", s.mort);
  if (s.have) { m("have", s.have); ($("more") as HTMLDetailsElement).open = true; }
  if (s.type) { inp(s.type === "standalone" ? "tSa" : "tRe").checked = true; typeTouched = true; }
  if (s.draw) inp("draw").value = String(clamp(Math.round(s.draw / 5000) * 5000, 5000, 500000));
  if (s.margin != null && isFinite(s.margin)) inp("margin").value = String(clamp(s.margin, HL.marginLow, MARGIN_MAX));
  if (s.repay) inp(s.repay === "fixed" ? "rFix" : s.repay === "by" ? "rBy" : "rIo").checked = true;
  if (s.pay) m("pay", s.pay);
  if (s.years) inp("years").value = String(clamp(Math.round(s.years), 1, 25));
  if (s.refi) { inp("refi").checked = true; ($("more") as HTMLDetailsElement).open = true; }
}

// ---------- share link + profile (P6/P11 hand over the balance; P4/P5/P6 the home price) ----------
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!["value", "mort", "draw"].some((k) => q.has(k))) return null;
  const s: Partial<State> = {};
  if (q.has("value")) s.value = num(q.get("value"));
  if (q.has("mort")) s.mort = num(q.get("mort"));
  if (q.has("have")) s.have = num(q.get("have"));
  if (q.has("type")) s.type = q.get("type") === "standalone" ? "standalone" : "readvanceable";
  if (q.has("draw")) s.draw = num(q.get("draw"));
  if (q.has("margin")) s.margin = num(q.get("margin")) / 100;
  if (q.has("repay")) s.repay = (["io", "fixed", "by"].includes(q.get("repay")!) ? q.get("repay") : "by") as Repay;
  if (q.has("pay")) s.pay = num(q.get("pay"));
  if (q.has("years")) s.years = num(q.get("years"));
  if (q.get("refi") === "1") s.refi = true;
  return s;
}
function shareQuery(s: State) {
  const q = new URLSearchParams();
  q.set("value", String(Math.round(s.value))); q.set("mort", String(Math.round(s.mort)));
  if (s.have) q.set("have", String(Math.round(s.have)));
  q.set("type", s.type); q.set("draw", String(s.draw)); q.set("margin", (s.margin * 100).toFixed(2));
  q.set("repay", s.repay);
  if (s.repay === "fixed") q.set("pay", String(Math.round(s.pay)));
  if (s.repay === "by") q.set("years", String(s.years));
  if (s.refi) q.set("refi", "1");
  return "?" + q.toString();
}
function loadProfile(): Partial<State> | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!p || p.version !== 1) return null;
    // Saved HELOC numbers from before 2026-12-09 23:55 UTC (v1) are ignored: they could carry a buying-page
    // price into "what your home is worth" (Daniel saw $1,600,000).
    if (p.helocPage && p.helocPage.v === SAVE_V) return p.helocPage as Partial<State>;
    // Home value is NOT taken from the buying pages: their price is a home you plan to buy, not what yours is worth now.
    // Mortgage balance only from the renewal calculator (your real mortgage today), not the payment page's projection.
    const s: Partial<State> = {};
    const bal = p.renewalPage?.balance;
    if (bal > 0) { s.mort = bal; $("mortTxt").textContent = "From your numbers on the mortgage renewal calculator. Use your latest statement if it's changed."; }
    return Object.keys(s).length ? s : null;
  } catch { return null; }
}
function saveProfile(s: State) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...prev, version: 1, helocPage: { ...s, v: SAVE_V }, heloc: { drawn: s.draw + s.have, rate: HL.prime + s.margin } }));
  } catch { /* storage blocked: the page still works */ }
}

// ---------- charts ----------
const short = (v: number) => (v >= 1e6 ? "$" + (v / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M" : v >= 10000 ? "$" + Math.round(v / 1000) + "k" : v >= 1000 ? "$" + (v / 1000).toFixed(1).replace(/\.0$/, "") + "k" : money(v));
function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }

interface Series { cls: string; name: string; pts: [number, number][]; on: boolean }
function lineChart(id: string, series: Series[], xLabel: (x: number) => string, xTicks: number[], desc: string, yFmt = short) {
  const svg = $(id);
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 210 : 240, pl = 54, pr = W < 480 ? 96 : 130, pt = 14, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const xs = series.flatMap((s) => s.pts.map((p) => p[0])), ys = series.flatMap((s) => s.pts.map((p) => p[1]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const step = niceStep((Math.max(...ys) - 0) / 4 || 1), lo = 0, hi = Math.ceil(Math.max(...ys) / step) * step || step;
  const xx = (v: number) => pl + ((v - x0) / (x1 - x0 || 1)) * (W - pl - pr);
  const y = (v: number) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  let g = "";
  for (let v = lo; v <= hi + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${yFmt(v)}</text>`;
  xTicks.forEach((t) => { g += `<text class="ax" x="${xx(t)}" y="${H - 8}" text-anchor="middle">${xLabel(t)}</text>`; });
  const ends: { s: Series; y: number }[] = [];
  series.forEach((s) => {
    const d = s.pts.map(([a, b], i) => `${i ? "L" : "M"}${xx(a).toFixed(1)} ${y(b).toFixed(1)}`).join("");
    g += `<path class="ln ${s.cls}${s.on ? " is-on" : ""}" d="${d}"/>`;
    const last = s.pts[s.pts.length - 1];
    ends.push({ s, y: y(last[1]) });
  });
  ends.sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 16) ends[i].y = ends[i - 1].y + 16;
  const floor = H - pb - 2, over = ends.length ? ends[ends.length - 1].y - floor : 0;
  if (over > 0) ends.forEach((e) => { e.y -= over; });
  ends.forEach(({ s, y: ly }) => { g += `<text class="lb ${s.cls}${s.on ? " is-on" : ""}" x="${W - pr + 8}" y="${ly + 4}"><tspan class="n">${esc(s.name)}</tspan></text>`; });
  svg.innerHTML = `<desc>${esc(desc)}</desc>` + g;
}

// ---------- render ----------
function render(opts: { save?: boolean } = {}) {
  // No mortgage → default to standalone (plan §5), unless the user picked a type.
  if (!typeTouched) inp(num(inp("mort").value) > 0 ? "tRe" : "tSa").checked = true;
  const s = readForm();
  const rate = HL.prime + s.margin;
  const setPct = (id: string, lo: number, hi: number) => inp(id).style.setProperty("--pct", `${(((+inp(id).value - lo) / (hi - lo)) * 100).toFixed(2)}%`);
  setPct("draw", 5000, 500000); setPct("margin", HL.marginLow, MARGIN_MAX); setPct("years", 1, 25);
  $("drawOut").textContent = money(s.draw);
  $("marginOut").textContent = `${signed(s.margin)} = ${percent(rate, 2)}`;
  $("yearsOut").textContent = `${s.years} year${s.years > 1 ? "s" : ""}`;
  $("fixField").hidden = s.repay !== "fixed";
  $("byField").hidden = s.repay !== "by";

  const home = { value: s.value, mortgage: s.mort, existing: s.have };
  const ra = readvanceRoom(home, HL), st = standaloneRoom(home, HL), mine = room(s.type, home, HL);
  const other = s.type === "readvanceable" ? st : ra;
  const owed = s.draw + s.have; // everything drawn on the line
  $("typeTxt").textContent = s.type === "readvanceable"
    ? `Combined with the mortgage under one lender (a "readvanceable" plan). Needs at least ${pc0(HL.readvanceMinEquity)} equity.`
    : `A separate line, from any lender or on a paid-off home. Needs more than ${pc0(HL.standaloneMinEquity)} equity.`;

  // Hero: the amount on the slider; the maximum room goes in the sub-headline (Daniel, 2026-12-09).
  const equity = s.value > 0 ? (s.value - s.mort) / s.value : 0;
  const after = s.have ? `, after the ${money(s.have)} you already owe` : "";
  $("heroLead").textContent = "You're borrowing";
  $("heroVal").textContent = money(s.draw);
  const maxLine = s.mort <= 0
    ? `The most you can borrow is ${money(mine.available)}${after}: ${pc0(HL.revolvingMaxLtv)} of your home's value, since it's paid off.`
    : mine.eligible || other.eligible
      ? `The most you can borrow: ${money(ra.eligible ? ra.available : 0)} on a HELOC with your mortgage, or ${st.eligible ? money(st.available) : "none"} on a standalone HELOC${after}.`
      : `You own ${pc0(Math.max(0, equity))} of your home: not enough for a HELOC yet. With your mortgage needs at least ${pc0(HL.readvanceMinEquity)}, standalone more than ${pc0(HL.standaloneMinEquity)}.`;
  $("heroSub").textContent = maxLine;
  $("pinLbl").textContent = "You're borrowing";
  $("pinVal").textContent = money(s.draw);

  // Hero 2: interest-only minimum
  const io = interestOnly(owed, rate), five = interestOnlyCost(owed, rate, 60);
  $("vAvg").textContent = money(io.avg);
  $("v30").textContent = money(io.d30, 2);
  $("v31").textContent = money(io.d31, 2);
  $("v5").textContent = money(owed);
  $("trapLine").innerHTML = `<span><strong>${money(io.avg)} a month, and the balance never falls.</strong> Five years of minimums on ${money(owed)} costs ${money(five.paid)} and you still owe ${money(owed)}.</span>`;

  // Over the limit?
  const over = $("overNote");
  if (s.draw > mine.available + 0.5) {
    over.hidden = false;
    (over.lastElementChild as HTMLElement).innerHTML = mine.available > 0
      ? `<strong>${money(s.draw)} is more than your ${money(mine.available)} of room.</strong> The numbers below show the full ${money(s.draw)}, but a lender wouldn't approve it on this home.`
      : `<strong>There's no HELOC room on these numbers.</strong> The numbers below show what ${money(s.draw)} would cost, but a lender wouldn't approve it on this home.`;
  } else over.hidden = true;
  (($("varNote").lastElementChild) as HTMLElement).innerHTML = `<strong>Your rate is variable:</strong> prime ${percent(HL.prime, 2)} ${signed(s.margin)} = ${percent(rate, 2)} today. It changes the day prime changes; the next Bank of Canada decision is ${new Date(HL.nextDecision + "T00:00:00Z").toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}.`;

  // Three ways to pay it back
  const months = s.years * 12;
  const fixed: Payoff = payoffWith(owed, rate, s.pay);
  const by: Payoff = payoffIn(owed, rate, months);
  const cell = (on: boolean, k: string, v: string, sub: string, bad = false) => `<div class="${on ? "is-on" : ""}"><span class="k">${k}</span><span class="v${bad ? " bad" : ""}">${v}</span><span class="s">${sub}</span></div>`;
  $("ways").innerHTML =
    cell(s.repay === "io", "Interest only", `${money(io.avg)}/mo`, `Never paid off. ${money(io.avg * 120)} of interest in 10 years, and you still owe ${money(owed)}.`, false) +
    cell(s.repay === "fixed", `${money(s.pay)} a month`, fixed.months == null ? "Never" : yrs(fixed.months), fixed.months == null ? `${money(s.pay)} doesn't cover the ${money(io.avg)} of interest. Pay more to make a dent.` : `to pay it off, ${money(fixed.totalInterest)} of interest.`, fixed.months == null) +
    cell(s.repay === "by", `Paid off in ${s.years} year${s.years > 1 ? "s" : ""}`, `${money(by.payment)}/mo`, `${money(by.totalInterest)} of interest, then it's gone.`);
  $("waySub").textContent = `${money(owed)} at ${percent(rate, 2)}`;
  const pick = s.repay === "fixed" ? fixed : s.repay === "by" ? by : null;
  $("wayPlain").innerHTML = pick && pick.months != null
    ? `<span>Paying ${money(pick.payment)} a month instead of ${money(io.avg)} costs ${money(pick.payment - io.avg)} more a month, and you're debt-free in ${yrs(pick.months)}.${s.repay === "by" ? "" : ` Interest: ${money(pick.totalInterest)}.`}</span>`
    : `<span>Every dollar above the ${money(io.avg)} minimum goes straight to the balance. Pick a set amount or a payoff date to see when you'd be done.</span>`;

  // Balance over time
  const horizon = Math.max(10, Math.min(25, Math.ceil(Math.max(by.months ?? 0, fixed.months ?? 0) / 12)));
  const toPts = (path: number[]) => { const p = path.map((b, i) => [i, b] as [number, number]).filter(([i]) => i <= horizon); if (p[p.length - 1][0] < horizon) p.push([horizon, 0]); return p; };
  const series: Series[] = [
    { cls: "l2", name: `Interest only ${short(owed)}`, pts: [[0, owed], [horizon, owed]], on: s.repay === "io" },
    ...(fixed.months != null ? [{ cls: "l1", name: `${money(s.pay)}/mo`, pts: toPts(fixed.path), on: s.repay === "fixed" }] : []),
    { cls: "l4", name: `${s.years}-yr payoff`, pts: toPts(by.path), on: s.repay === "by" },
  ];
  const ticks = Array.from({ length: horizon / (horizon > 12 ? 5 : 2) + 1 }, (_, i) => i * (horizon > 12 ? 5 : 2)).filter((t) => t <= horizon);
  lineChart("bal", series, (t) => (t === 0 ? "Now" : `Yr ${t}`), ticks, `Balance over ${horizon} years: interest only stays at ${money(owed)}; ${s.years}-year payoff reaches zero.`);
  $("balSub").textContent = `${horizon} years`;

  // Where your home's value goes
  const segs = (parts: [string, number][]) => parts.filter(([, v]) => v > 0.5).map(([c, v]) => `<i class="${c}" style="flex-grow:${v.toFixed(0)}"></i>`).join("");
  const bar = (k: string, r: typeof ra) => {
    const draw = Math.min(owed, r.limit), left = Math.max(0, r.limit - draw), kept = Math.max(0, s.value - s.mort - r.limit);
    return `<div class="om-stackrow wide"><span class="k">${k}</span><span class="om-stackbar" role="img" aria-label="Mortgage ${money(s.mort)}, you draw ${money(draw)}, room left ${money(left)}, equity kept ${money(kept)}">${segs([["mort", Math.min(s.mort, s.value)], ["used", draw], ["room", left], ["kept", kept]])}</span><span class="v">${r.eligible ? money(r.limit) : "Not eligible"}</span></div>`;
  };
  $("roomBars").innerHTML = bar("With mortgage", ra) + bar("Standalone", st);
  $("roomPlain").innerHTML = s.mort > 0
    ? `<span>With your mortgage: the lower of ${pc0(HL.revolvingMaxLtv)} of ${money(s.value)} (${money(HL.revolvingMaxLtv * s.value)}) and ${pc0(HL.totalMaxLtv)} minus your mortgage (${money(Math.max(0, HL.totalMaxLtv * s.value - s.mort))}). ${ra.cap === "80%" ? `Here the ${pc0(HL.totalMaxLtv)} cap is the one that binds.` : ra.cap === "65%" ? `Here the ${pc0(HL.revolvingMaxLtv)} cap binds.` : ""} Standalone: ${pc0(HL.revolvingMaxLtv)} of value minus the mortgage.</span>`
    : `<span>With no mortgage, both kinds cap the line at ${pc0(HL.revolvingMaxLtv)} of your home's value: ${money(HL.revolvingMaxLtv * s.value)}.</span>`;

  // Prime stress
  const ps = primeStress(owed, rate, months);
  $("stress").innerHTML = ps.map((p, i) => cell(i === 0, i === 0 ? `Today, ${percent(p.rate, 2)}` : `Prime +${i}%, ${percent(p.rate, 2)}`,
    `${money(p.interestOnly)}/mo`, i === 0 ? `interest only; ${money(p.payoff)} to clear it in ${s.years} yrs` : `+${money(p.interestOnly - ps[0].interestOnly)} interest only; ${money(p.payoff)} to clear it in ${s.years} yrs`)).join("");
  $("primeSub").textContent = `${money(owed)} drawn`;
  const rs = [-0.01, -0.005, 0, 0.005, 0.01, 0.015, 0.02, 0.025, 0.03].map((d) => rate + d).filter((r) => r > 0);
  lineChart("prime", [
    { cls: "l2", name: "Interest only", pts: rs.map((r) => [r * 100, (owed * r) / 12]), on: true },
    { cls: "l4", name: `${s.years}-yr payoff`, pts: rs.map((r) => [r * 100, payoffIn(owed, r, months).payment]), on: true },
  ], (t) => t.toFixed(2) + "%", rs.filter((_, i) => i % 2 === 0).map((r) => r * 100), `Monthly payment on ${money(owed)} from ${percent(rs[0], 2)} to ${percent(rs[rs.length - 1], 2)}.`);
  const q = qualifying(mine.limit, rate, HL);
  $("qualLine").innerHTML = mine.limit > 0
    ? `<span>To approve it, the lender tests the <strong>full ${money(mine.limit)} limit</strong> at ${percent(q.rate, 2)} over ${HL.qualifyAmortYears} years: <strong>${money(q.payment)} a month</strong>, not the ${money(io.avg)} minimum on what you draw.</span>`
    : `<span>Lenders test the full limit at the higher of your rate + 2% or ${percent(HL.stressFloor, 2)}, over ${HL.qualifyAmortYears} years.</span>`;

  // HELOC or refinance?
  $("refiCard").hidden = !s.refi;
  if (s.refi) {
    const rf = refinance(owed, FIXED, 25), ten = payoffIn(owed, rate, 120);
    $("refiSub").textContent = `${money(owed)}, today's rates`;
    $("refiGrid").innerHTML =
      cell(false, `HELOC, interest only`, `${money(io.avg)}/mo`, `Never paid off. Rate moves with prime.`) +
      cell(false, `HELOC, paid off in 10 years`, `${money(ten.payment)}/mo`, `${money(ten.totalInterest)} of interest, if prime doesn't move.`) +
      cell(true, `Refinance at ${percent(FIXED, 2)} fixed`, `${money(rf.payment)}/mo`, `Over 25 years, ${money(rf.totalInterest)} of interest. Rate locked for the term.`);
    $("refiPlain").innerHTML = `<span><strong>A HELOC is not a refinance.</strong> A refinance folds the money into a new, bigger mortgage at a fixed rate, paid down on a schedule, and you'd need to break or renew your current mortgage and pass the stress test. A HELOC sits on top of the mortgage: flexible, but variable, and only as disciplined as you are.</span>`;
  }

  // Worksheet
  const rows: [string, string, string, boolean?][] = [
    ["1", "Your home's value", money(s.value)],
    ["2", `${pc0(HL.revolvingMaxLtv)} of value (the revolving cap)`, money(HL.revolvingMaxLtv * s.value)],
    ["3", `${pc0(HL.totalMaxLtv)} of value − mortgage ${money(s.mort)}`, money(Math.max(0, HL.totalMaxLtv * s.value - s.mort))],
    ["4", `Room with your mortgage: lower of 2 and 3${s.have ? `, less ${money(s.have)} owed` : ""}`, money(ra.available), s.type === "readvanceable"],
    ["5", `Standalone room: 2 − mortgage${s.have ? `, less ${money(s.have)} owed` : ""}`, money(st.available), s.type === "standalone"],
    ["6", `Daily interest: ${money(owed)} × ${percent(rate, 2)} ÷ 365`, money(io.daily, 2)],
    ["7", "Interest-only minimum, average month (× 365 ÷ 12)", money(io.avg, 2), true],
    ["8", `Payment to clear it in ${months} months at ${percent(rate, 2)} ÷ 12`, money(by.payment, 2)],
    ["9", `Qualifying payment: full limit at ${percent(q.rate, 2)}, ${HL.qualifyAmortYears} years`, money(q.payment, 2)],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([n, k, val, sum]) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${n}</td><td>${esc(k)}</td><td class="r">${val}</td></tr>`).join("");

  ($("nx1") as HTMLAnchorElement).href = s.mort > 0 ? `/mortgage-renewal-calculator/?bal=${Math.round(s.mort)}` : "/mortgage-renewal-calculator/";
  ($("nx2") as HTMLAnchorElement).href = `/mortgage-payment-calculator/?price=${Math.round(s.value)}`;

  if (opts.save !== false) {
    saveProfile(s);
    try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ }
  }
}

export function initHelocPage() {
  const u = fromUrl(), pr = u && (u.value != null || u.draw != null) ? null : loadProfile();
  const start: Partial<State> | null = u || pr ? { ...(pr ?? {}), ...(u ?? {}) } : null;
  if (start) writeForm(start);
  const moneyField = (el: HTMLInputElement) => el.addEventListener("input", () => { reformat(el); render(); });
  ["value", "mort", "have", "pay"].forEach((id) => moneyField(inp(id)));
  ["draw", "margin", "years"].forEach((id) => inp(id).addEventListener("input", () => render()));
  document.querySelectorAll('input[name="type"]').forEach((el) => el.addEventListener("change", () => { typeTouched = true; render(); }));
  document.querySelectorAll('input[name="repay"]').forEach((el) => el.addEventListener("change", () => render()));
  inp("refi").addEventListener("change", () => render());
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => {
    try { const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); delete p.helocPage; delete p.heloc; localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
    location.href = location.pathname;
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
  addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => { const w = $("bal").clientWidth; if (Math.abs(w - lastW) > 20) { lastW = w; render({ save: false }); } }, 150); });
  render({ save: !!start });
}
