import rates from "../../data/rates-2026.json";
import { fhsaPlan, fhsaVsTfsa, closeByYear, type FhsaPlan } from "../lib/calc/fhsa";
import { rrspRefund } from "../lib/calc/rrsp-vs-tfsa";
import type { RatesYear } from "../lib/calc/salary";
import { money, percent } from "../lib/site";

const R = rates as unknown as RatesYear;
const F = rates.registered.fhsa;
const L = { annual: F.annual, lifetime: F.lifetime, carryMax: F.carryMax, maxYears: F.maxYears };
const YEAR = rates.taxYear;
const PROFILE_KEY = "ontario-money-profile-v1";

interface State {
  opened: boolean; openYear: number; past: Record<number, number>; soFar: number; perYear: number;
  years: number; down: number; salary: number; rate: number; balance: number | null; partner: boolean;
}
const DEFAULTS: State = { opened: true, openYear: YEAR, past: {}, soFar: 0, perYear: F.annual, years: 3, down: 0, salary: 75000, rate: 0.05, balance: null, partner: false };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const blankZero = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// ---------- the year-by-year "put in" boxes for past years ----------
function drawPastList(openYear: number, past: Record<number, number>) {
  const years: number[] = [];
  for (let y = openYear; y < YEAR; y++) years.push(y);
  $("pastField").hidden = !years.length;
  $("pastList").innerHTML = years.map((y) => `<label class="om-yearrow"><span>${y}</span><span class="om-money"><input class="om-input" data-y="${y}" inputmode="numeric" placeholder="0" autocomplete="off" value="${blankZero(past[y] ?? 0)}" aria-label="Put in during ${y}" /></span></label>`).join("");
}
function readPast(): Record<number, number> {
  const out: Record<number, number> = {};
  $("pastList").querySelectorAll<HTMLInputElement>("input[data-y]").forEach((el) => { out[+el.dataset.y!] = num(el.value); });
  return out;
}

function readForm(): State {
  const bal = inp("balance").value.trim();
  return {
    opened: inp("oYes").checked,
    openYear: +$<HTMLSelectElement>("openYear").value || YEAR,
    past: readPast(),
    soFar: num(inp("soFar").value),
    perYear: num(inp("perYear").value),
    years: +inp("years").value || 3,
    down: num(inp("down").value),
    salary: num(inp("salary").value),
    rate: +inp("growth").value,
    balance: bal === "" ? null : num(bal),
    partner: inp("partner").checked,
  };
}
function writeForm(s: Partial<State>) {
  if (s.opened != null) inp(s.opened ? "oYes" : "oNo").checked = true;
  if (s.openYear) { const sel = $<HTMLSelectElement>("openYear"); sel.value = String(s.openYear); if (sel.value !== String(s.openYear)) sel.value = String(YEAR); }
  drawPastList(+$<HTMLSelectElement>("openYear").value, s.past ?? {});
  if (s.soFar != null) inp("soFar").value = blankZero(s.soFar);
  if (s.perYear != null) inp("perYear").value = s.perYear ? Math.round(s.perYear).toLocaleString("en-CA") : "0";
  if (s.years) inp("years").value = String(s.years);
  if (s.down) inp("down").value = Math.round(s.down).toLocaleString("en-CA");
  if (s.salary) inp("salary").value = Math.round(s.salary).toLocaleString("en-CA");
  if (s.rate != null) inp("growth").value = String(s.rate);
  if (s.balance !== undefined) inp("balance").value = s.balance == null ? "" : Math.round(s.balance).toLocaleString("en-CA");
  if (s.partner != null) inp("partner").checked = s.partner;
  if (s.balance != null || s.partner || (s.rate != null && s.rate !== DEFAULTS.rate)) ($("more") as HTMLDetailsElement).open = true;
}

// ---------- share link + shared profile ----------
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!["open", "per", "years", "down", "salary"].some((k) => q.has(k))) return null;
  const s: Partial<State> = {};
  if (q.has("open")) { const o = q.get("open")!; s.opened = o !== "no"; if (o !== "no") s.openYear = num(o); }
  if (q.has("past")) { s.past = {}; q.get("past")!.split(",").forEach((pair) => { const [y, v] = pair.split(":"); if (y && v) s.past![num(y)] = num(v); }); }
  if (q.has("sofar")) s.soFar = num(q.get("sofar"));
  if (q.has("per")) s.perYear = num(q.get("per"));
  if (q.has("years")) s.years = Math.min(10, Math.max(1, num(q.get("years"))));
  if (q.has("down")) s.down = num(q.get("down"));
  if (q.has("salary")) s.salary = num(q.get("salary"));
  if (q.has("growth")) s.rate = Math.min(0.1, num(q.get("growth")) / 100);
  if (q.has("balance")) s.balance = num(q.get("balance"));
  if (q.has("partner")) s.partner = q.get("partner") === "1";
  return s;
}
function shareQuery(s: State) {
  const q = new URLSearchParams();
  q.set("open", s.opened ? String(s.openYear) : "no");
  const past = Object.entries(s.past).filter(([, v]) => v > 0).map(([y, v]) => `${y}:${Math.round(v)}`).join(",");
  if (s.opened && past) q.set("past", past);
  if (s.opened && s.soFar) q.set("sofar", String(Math.round(s.soFar)));
  q.set("per", String(Math.round(s.perYear)));
  q.set("years", String(s.years));
  q.set("down", String(Math.round(s.down)));
  q.set("salary", String(Math.round(s.salary)));
  if (s.rate !== DEFAULTS.rate) q.set("growth", String(+(s.rate * 100).toFixed(2)));
  if (s.balance != null) q.set("balance", String(Math.round(s.balance)));
  if (s.partner) q.set("partner", "1");
  return "?" + q.toString();
}
function loadProfile(): Partial<State> | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!p || p.version !== 1) return null;
    const s: Partial<State> = {};
    if (p.salary) s.salary = p.salary;
    if (p.downPayment) s.down = p.downPayment;
    if (p.fhsa) Object.assign(s, p.fhsa);
    return Object.keys(s).length ? s : null;
  } catch { return null; }
}
function saveProfile(s: State, plan: FhsaPlan) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    const { down: _d, salary: _s, ...fhsa } = s;
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...prev, version: 1, salary: s.salary || prev.salary, downPayment: s.down || prev.downPayment, fhsaRoom: Math.round(plan.roomToday), fhsaAtPurchase: Math.round(plan.atPurchase), fhsa }));
  } catch { /* storage blocked: the page still works */ }
}

// ---------- charts ----------
function short(v: number) { return v >= 1e6 ? "$" + (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : v >= 1000 ? "$" + (Math.round(v / 100) / 10).toString().replace(/\.0$/, "") + "k" : money(v); }
function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }

function timeline(plan: FhsaPlan) {
  const svg = $("timeline");
  const rows = plan.rows;
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), small = W < 480, H = small ? 220 : 250, pl = 40, pr = 8, pt = 22, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const yMax = F.annual + F.carryMax;
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  const n = rows.length, slot = (W - pl - pr) / Math.max(1, n), bw = Math.min(56, slot * 0.62);
  let g = "";
  for (const v of [0, F.annual, yMax]) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  rows.forEach((r, i) => {
    const cx = pl + slot * (i + 0.5), x0 = cx - bw / 2;
    let base = 0;
    const seg = (v: number, cls: string) => { if (v <= 0) return; g += `<rect class="${cls}" x="${x0.toFixed(1)}" y="${y(base + v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(base) - y(base + v)).toFixed(1)}" rx="2"/>`; base += v; };
    seg(r.contributed, "in"); seg(r.carryOut, "carry"); seg(r.lost, "lost");
    if (r.room === 0) g += `<text class="k" x="${cx}" y="${y(0) - 6}" text-anchor="middle">full</text>`;
    else g += `<text class="v" x="${cx}" y="${(y(r.room) - 6).toFixed(1)}" text-anchor="middle">${short(r.room)}</text>`;
    const mark = r.year === YEAR ? (small ? "now" : "this year") : r.year === plan.purchaseYear ? "buy" : "";
    g += `<text class="k${r.year === YEAR ? " now" : ""}" x="${cx}" y="${H - pb + 14}" text-anchor="middle">${small && n > 7 ? "’" + String(r.year).slice(2) : r.year}</text>`;
    if (mark) g += `<text class="k mk" x="${cx}" y="${H - pb + 27}" text-anchor="middle">${mark}</text>`;
  });
  svg.innerHTML = `<desc id="tlDesc">${rows.map((r) => `${r.year}: room ${money(r.room)}, put in ${money(r.contributed)}, carried ${money(r.carryOut)}, lost ${money(r.lost)}`).join(". ")}.</desc>` + g;
  ($("tlTable") as HTMLTableElement).tBodies[0].innerHTML = rows.map((r) => `<tr class="${r.year === YEAR ? "now" : ""}"><td>${r.year}</td><td class="r">${money(r.room)}</td><td class="r">${money(r.contributed)}</td><td class="r">${money(r.carryOut)}</td><td class="r">${r.lost ? money(r.lost) : "–"}</td><td class="r">${money(r.cumulative)}</td></tr>`).join("");
}

function lines(f: number[], t: number[]) {
  const svg = $("lines");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 220 : 260, pl = 44, pr = W < 480 ? 86 : 110, pt = 16, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const F0 = [0, ...f], T0 = [0, ...t], n = F0.length - 1;
  const top = Math.max(1, ...F0), step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const x = (i: number) => pl + (n ? (i / n) * (W - pl - pr) : 0);
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  const path = (a: number[]) => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  g += `<text class="ax" x="${x(0)}" y="${H - 8}" text-anchor="start">Today</text><text class="ax" x="${x(n)}" y="${H - 8}" text-anchor="end">You buy</text>`;
  g += `<path class="ln l1 is-on" d="${path(F0)}"/><path class="ln l2 is-on" d="${path(T0)}"/>`;
  let yf = y(F0[n]), yt = y(T0[n]);
  if (yt - yf < 30) yt = yf + 30;
  g += `<circle class="dt l1" cx="${x(n)}" cy="${y(F0[n])}" r="4"/><circle class="dt l2" cx="${x(n)}" cy="${y(T0[n])}" r="4"/>`;
  g += `<text class="lb l1 is-on" x="${x(n) + 10}" y="${yf + 4}"><tspan class="n">FHSA ${short(F0[n])}</tspan></text><text class="lb l2 is-on" x="${x(n) + 10}" y="${yt + 4}"><tspan class="n">TFSA ${short(T0[n])}</tspan></text>`;
  svg.innerHTML = `<desc id="linesDesc">By the time you buy: FHSA ${money(F0[n])}, TFSA ${money(T0[n])}.</desc>` + g;
}

// ---------- render ----------
function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  $("openFields").hidden = !s.opened;
  $("notYetTxt").hidden = s.opened;
  inp("growth").style.setProperty("--pct", `${(s.rate / 0.1 * 100).toFixed(2)}%`);
  inp("years").style.setProperty("--pct", `${((s.years - 1) / 9 * 100).toFixed(2)}%`);
  $("yearsOut").textContent = String(s.years);
  $("growthOut").textContent = percent(s.rate, 1);

  const openYear = s.opened ? s.openYear : YEAR;
  const base = { year: YEAR, perYear: s.perYear, years: s.years, rate: s.rate };
  const plan = fhsaPlan({ ...base, openYear, past: s.opened ? s.past : {}, soFar: s.opened ? s.soFar : 0, balance: s.opened ? s.balance : null }, L);
  const people = s.partner ? 2 : 1;
  const refund = (c: number) => (s.salary > 0 ? rrspRefund(s.salary, c, R) : 0);
  const rate = F.annual && s.salary > 0 ? refund(F.annual) / F.annual : 0;
  const taxFuture = plan.future.reduce((a, c) => a + refund(c), 0);
  const atBuy = plan.atPurchase * people;

  // Hero
  const full = plan.lifetimeLeft <= 0 && plan.over === 0;
  $("heroLead").textContent = plan.over > 0 ? "You're over your FHSA room by" : full ? "Your FHSA is full:" : "You can put";
  $("heroVal").textContent = plan.over > 0 ? money(plan.over) : full ? money(F.lifetime) : money(plan.roomToday);
  $("heroSub").textContent = plan.over > 0 ? "this year. Take the extra out to stop the 1% a month tax."
    : full ? "the lifetime most. It can keep growing until you buy."
    : `in your FHSA this year${s.salary > 0 && plan.roomToday > 0 ? `, and get about ${money(refund(plan.roomToday))} back in tax` : ""}.`;
  $("pinLbl").textContent = plan.over > 0 ? "Over your FHSA room by" : "FHSA room this year";
  $("pinVal").textContent = money(plan.over > 0 ? plan.over : plan.roomToday);
  $("vRoom").textContent = money(plan.roomThisYear);
  $("vLife").textContent = money(plan.lifetimeLeft);
  $("kAt").textContent = `In your FHSA${s.partner ? "s" : ""} by ${plan.purchaseYear}`;
  $("vAt").textContent = money(atBuy);
  $("vTax").textContent = money(taxFuture * people);
  const carry = plan.rows.find((r) => r.year === YEAR)?.carryIn ?? 0;
  $("plain1").innerHTML = "<span>" + (carry > 0
    ? `This year's room is ${money(F.annual)} plus <strong>${money(carry)}</strong> carried from ${YEAR - 1}. Use the carried part this year or lose it.`
    : `The most anyone can put in one year is ${money(F.annual + F.carryMax)}: this year's ${money(F.annual)} plus up to ${money(F.carryMax)} you didn't use last year.`) + "</span>";
  $("perYearTxt").textContent = s.perYear > F.annual + F.carryMax ? `More than anyone can put in a year. We cap it at your room each year.` : `Capped at your room each year. Most people can put in ${money(F.annual)}.`;
  $("rateTxt").innerHTML = s.salary > 0 ? `Each ${money(F.annual)} you put in gets you back about <strong>${percent(rate)}</strong> in tax.` : "Add your salary to see the tax you get back.";

  // Down payment coverage, with the HBP on top
  const hbp = F.hbpLimit * people, down = Math.max(0, s.down);
  const fShare = down ? Math.min(1, atBuy / down) : 0, hShare = down ? Math.min(1 - fShare, hbp / down) : 0;
  $("coverLine").innerHTML = down
    ? `Your FHSA${s.partner ? "s cover" : " covers"} <strong>${money(Math.min(atBuy, down))}</strong> of your <strong>${money(down)}</strong> down payment: <strong>${Math.round(fShare * 100)}%</strong>.${atBuy > down ? ` The other ${money(atBuy - down)} can go to closing costs.` : ""}`
    : `By ${plan.purchaseYear} you'll have <strong>${money(atBuy)}</strong> in your FHSA${s.partner ? "s" : ""}. Add your down payment to see how much it covers.`;
  ($("coverBar").querySelector(".f") as HTMLElement).style.width = (fShare * 100).toFixed(1) + "%";
  ($("coverBar").querySelector(".h") as HTMLElement).style.width = (hShare * 100).toFixed(1) + "%";
  $("coverBar").setAttribute("aria-label", `FHSA ${Math.round(fShare * 100)}%, Home Buyers' Plan up to ${Math.round(hShare * 100)}% of the down payment.`);
  $("coverHbp").textContent = down
    ? (fShare >= 1 ? `Your FHSA covers it all, no RRSP needed.` : `With the Home Buyers' Plan you can add up to ${money(hbp)} from your RRSP${s.partner ? "s" : ""}: ${money(Math.min(down, atBuy + hbp))} in all${fShare + hShare >= 1 ? ", the whole down payment" : ""}. You'd pay the HBP part back over ${F.hbpRepayYears} years; the FHSA part never.`)
    : `FHSA ${money(F.lifetime)} + Home Buyers' Plan ${money(F.hbpLimit)} = ${money(F.lifetime + F.hbpLimit)} from registered accounts${s.partner ? ", each" : ""}.`;

  // Notes
  const on = $("overNote"), ln = $("lostNote");
  if (plan.over > 0) { on.hidden = false; (on.lastElementChild as HTMLElement).innerHTML = `You've put in <strong>${money(plan.over)}</strong> more than your ${money(plan.roomThisYear)} of room this year. CRA charges 1% of the excess each month, about ${money(plan.over * 0.01)}, until it's out. Money moved in from an RRSP counts too.`; }
  else on.hidden = true;
  if (plan.lostSoFar > 0 || plan.lostByPurchase > plan.lostSoFar) {
    ln.hidden = false;
    (ln.lastElementChild as HTMLElement).innerHTML = plan.lostSoFar > 0
      ? `<strong>${money(plan.lostSoFar)}</strong> of your room is already gone: unused room only carries one year. It isn't banked like a TFSA.`
      : `At ${money(s.perYear)} a year you'll leave room unused, and <strong>${money(plan.lostByPurchase)}</strong> of it will be gone before you buy. Unused room only carries one year.`;
  } else ln.hidden = true;

  timeline(plan);

  // FHSA vs TFSA for the dollars from now on
  const vs = fhsaVsTfsa(plan.future, rate, s.rate);
  $("vsF").textContent = money(vs.fhsa * people);
  $("vsT").textContent = money(vs.tfsa * people);
  lines(vs.fhsaPath.map((v) => v * people), vs.tfsaPath.map((v) => v * people));
  $("vsPlain").innerHTML = "<span>" + (vs.fhsa > 0 && rate > 0
    ? `Put the same pre-tax money in each and the FHSA ends up <strong>${money(vs.ahead * people)}</strong> ahead. Same growth: the gap is the ${percent(rate)} tax you get back on the way in, and both come out tax-free for your home.`
    : vs.fhsa > 0 ? "With no salary entered there's no tax back, so the two grow the same. Add your salary to see the gap." : "Nothing goes in from now on in this plan, so there's nothing to compare.") + "</span>";

  // Wait a year
  const wc = $("waitCard");
  if (!s.opened) {
    wc.hidden = false;
    const later = fhsaPlan({ ...base, openYear: YEAR + 1, past: {}, soFar: 0, balance: null }, L);
    $("wNow").textContent = money(plan.atPurchase * people);
    $("wLater").textContent = money(later.atPurchase * people);
    const d = (plan.totalIn - later.totalIn) * people;
    $("waitPlain").innerHTML = "<span>" + (d > 0
      ? `Waiting until ${YEAR + 1} means <strong>${money(d)}</strong> less room you can use before you buy in ${plan.purchaseYear}. A year you don't have an account earns no room, and it doesn't come back. Open one now, even with $0 in it.`
      : `With your plan, waiting a year doesn't cost you room before ${plan.purchaseYear}. Opening early still starts the clock on carry-forward room, so there's no reason to wait.`) + "</span>";
  } else wc.hidden = true;

  // Worksheet
  const closeBy = closeByYear(openYear, null, L);
  const pastIn = plan.rows.filter((r) => r.year < YEAR).reduce((a, r) => a + r.contributed, 0);
  const rows: [string, string, string, boolean?][] = [
    ["1", `Room in ${YEAR} (${money(F.annual)} + ${money(carry)} carried, capped by ${money(F.lifetime)} lifetime)`, money(plan.roomThisYear)],
    ["2", `Put in so far in ${YEAR}`, "−" + money(s.opened ? s.soFar : 0)],
    ["3", "Room you can still use this year (1 − 2)", money(plan.roomToday), true],
    ["4", `Put in before ${YEAR}`, money(pastIn)],
    ["5", `Planned from ${YEAR} to ${plan.purchaseYear}, after room caps`, money(plan.future.reduce((a, b) => a + b, 0))],
    ["6", `Balance today${s.opened && s.balance != null ? " (yours)" : " (what you've put in)"}`, money(s.opened && s.balance != null ? s.balance : pastIn)],
    ["7", `In your FHSA when you buy, at ${percent(s.rate, 1)} a year`, money(plan.atPurchase), true],
    ["8", `Tax back on the planned deposits, at about ${percent(rate)}`, money(taxFuture)],
    ...(s.partner ? [["9", "Doubled for your partner's FHSA", money(atBuy), true] as [string, string, string, boolean]] : []),
    [s.partner ? "10" : "9", "The account must close by", `Dec 31, ${closeBy}`],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([n, k, v, sum]) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${n}</td><td>${esc(k)}</td><td class="r">${v}</td></tr>`).join("");

  // Next: affordability with the down payment and salary
  ($("nx1") as HTMLAnchorElement).href = `/how-much-mortgage-can-i-afford/?salary=${Math.round(s.salary)}&down=${Math.round(Math.max(down, atBuy))}`;
  $("nx1d").textContent = `With ${money(Math.max(down, atBuy))} down, including your FHSA${s.partner ? "s" : ""}, and your salary filled in.`;

  if (opts.save !== false) {
    saveProfile(s, plan);
    try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ }
  }
}

export function initFhsaPage() {
  const start = fromUrl() ?? loadProfile();
  if (start) writeForm(start); else drawPastList(YEAR, {});
  if (!num(inp("down").value)) inp("down").value = $("down").getAttribute("value") ?? "";
  const moneyField = (el: HTMLInputElement) => el.addEventListener("input", () => { if (el.value.trim() !== "") el.value = num(el.value).toLocaleString("en-CA"); render(); });
  ["soFar", "perYear", "down", "salary", "balance"].forEach((id) => moneyField(inp(id)));
  $("pastList").addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (el.value.trim() !== "") el.value = num(el.value).toLocaleString("en-CA"); render(); });
  $("openYear").addEventListener("change", () => { drawPastList(+$<HTMLSelectElement>("openYear").value, readPast()); render(); });
  ["years", "growth"].forEach((id) => inp(id).addEventListener("input", () => render()));
  inp("partner").addEventListener("change", () => render());
  document.querySelectorAll('input[name="opened"]').forEach((el) => el.addEventListener("change", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => {
    try { const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); delete p.fhsa; delete p.fhsaRoom; delete p.fhsaAtPurchase; localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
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
  addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => { const w = $("timeline").clientWidth; if (Math.abs(w - lastW) > 20) { lastW = w; render({ save: false }); } }, 150); });
  render({ save: !!start });
}
