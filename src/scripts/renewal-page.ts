import rates from "../../data/rates-2027.json";
import { renewal, paymentGrid, qualifyingRate, breakPenalty, breakVerdict, postedForMonths, shopBy, type RenewalRules, type RenewalPath, type RenewalResult } from "../lib/calc/renewal";
import { money, percent } from "../lib/site";
import { reformat } from "./money-input";

const Hs = rates.housing;
const RN = Hs.renewal as unknown as RenewalRules;
const PROFILE_KEY = "ontario-money-profile-v1";

interface State {
  balance: number; curRate: number; remain: number; offer: number; amort: "keep" | "25" | "30"; renewDate: string;
  path: RenewalPath; shop: number; shopTouched: boolean; term: number; payNow: number | null;
  fixed: boolean; posted: number; postedTouched: boolean; quote: number | null;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const iso = (d: Date) => d.toISOString().slice(0, 10);
const longDate = (d: Date) => d.toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
const today = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); };
const defaultRenewal = () => { const t = today(); return iso(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 6, 1))); };

let shopTouched = false, postedTouched = false;

function readForm(): State {
  const pay = inp("payNow").value.trim(), q = inp("quote").value.trim();
  return {
    balance: num(inp("balance").value), curRate: +inp("curRate").value, remain: +inp("remain").value, offer: +inp("offer").value,
    amort: (document.querySelector<HTMLInputElement>('input[name="amort"]:checked')?.value ?? "keep") as State["amort"],
    renewDate: inp("renewDate").value || defaultRenewal(),
    path: (document.querySelector<HTMLInputElement>('input[name="path"]:checked')?.value ?? "stay") as RenewalPath,
    shop: +inp("shop").value, shopTouched, term: +$<HTMLSelectElement>("term").value || 5,
    payNow: pay === "" ? null : num(pay),
    fixed: inp("tFixed").checked, posted: +inp("posted").value, postedTouched, quote: q === "" ? null : num(q),
  };
}
function writeForm(s: Partial<State>) {
  if (s.balance) inp("balance").value = Math.round(s.balance).toLocaleString("en-CA");
  if (s.curRate) inp("curRate").value = String(clamp(s.curRate, 0.005, 0.08));
  if (s.remain) inp("remain").value = String(clamp(Math.round(s.remain), 1, 30));
  if (s.offer) inp("offer").value = String(clamp(s.offer, 0.02, 0.08));
  if (s.amort) { const el = inp(s.amort === "keep" ? "aKeep" : "a" + s.amort); if (el) el.checked = true; }
  if (s.renewDate) inp("renewDate").value = s.renewDate;
  if (s.path) inp(s.path === "stay" ? "pStay" : s.path === "switch" ? "pSwitch" : "pRefi").checked = true;
  if (s.shop) { inp("shop").value = String(clamp(s.shop, 0.02, 0.08)); shopTouched = true; }
  if (s.term) $<HTMLSelectElement>("term").value = String(s.term);
  if (s.payNow) inp("payNow").value = Math.round(s.payNow).toLocaleString("en-CA");
  if (s.fixed === false) inp("tVar").checked = true;
  if (s.posted) { inp("posted").value = String(clamp(s.posted, 0.01, 0.09)); postedTouched = true; }
  if (s.quote) inp("quote").value = Math.round(s.quote).toLocaleString("en-CA");
  if (s.shop || s.payNow || (s.term && s.term !== 5)) ($("more") as HTMLDetailsElement).open = true;
  if (s.posted || s.quote || s.fixed === false) ($("breakMore") as HTMLDetailsElement).open = true;
}

// ---------- share link + profile (P6 hands over its balance at renewal) ----------
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!["bal", "rate", "offer", "left"].some((k) => q.has(k))) return null;
  const s: Partial<State> = {};
  const pc = (k: string) => num(q.get(k)) / 100;
  if (q.has("bal")) s.balance = num(q.get("bal"));
  if (q.has("rate")) s.curRate = pc("rate");
  if (q.has("left")) s.remain = num(q.get("left"));
  if (q.has("offer")) s.offer = pc("offer");
  if (q.has("amort")) s.amort = (["keep", "25", "30"].includes(q.get("amort")!) ? q.get("amort") : "keep") as State["amort"];
  if (q.has("date")) s.renewDate = q.get("date")!;
  if (q.has("path")) s.path = (["stay", "switch", "refinance"].includes(q.get("path")!) ? q.get("path") : "stay") as RenewalPath;
  if (q.has("shop")) s.shop = pc("shop");
  if (q.has("term")) s.term = clamp(num(q.get("term")), 1, 5);
  if (q.has("pay")) s.payNow = num(q.get("pay"));
  if (q.has("type")) s.fixed = q.get("type") !== "variable";
  if (q.has("posted")) s.posted = pc("posted");
  if (q.has("quote")) s.quote = num(q.get("quote"));
  return s;
}
function shareQuery(s: State) {
  const q = new URLSearchParams();
  const p = (v: number) => (v * 100).toFixed(2);
  q.set("bal", String(Math.round(s.balance))); q.set("rate", p(s.curRate)); q.set("left", String(s.remain)); q.set("offer", p(s.offer));
  if (s.amort !== "keep") q.set("amort", s.amort);
  q.set("date", s.renewDate);
  if (s.path !== "stay") q.set("path", s.path);
  if (s.shopTouched) q.set("shop", p(s.shop));
  if (s.term !== 5) q.set("term", String(s.term));
  if (s.payNow) q.set("pay", String(Math.round(s.payNow)));
  if (!s.fixed) q.set("type", "variable");
  if (s.postedTouched) q.set("posted", p(s.posted));
  if (s.quote) q.set("quote", String(Math.round(s.quote)));
  return "?" + q.toString();
}
function loadProfile(): Partial<State> | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!p || p.version !== 1) return null;
    if (p.renewalPage) return p.renewalPage as Partial<State>;
    if (p.renewal && p.renewal.balance > 0) {
      $("balTxt").textContent = "From your numbers on the mortgage payment calculator.";
      return { balance: p.renewal.balance, curRate: p.renewal.rate, remain: p.renewal.remainingYears, payNow: p.renewal.payment };
    }
    return null;
  } catch { return null; }
}
function saveProfile(s: State) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...prev, version: 1, renewalPage: s }));
  } catch { /* storage blocked: the page still works */ }
}

// ---------- charts ----------
const short = (v: number) => (v >= 1e6 ? "$" + (v / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M" : v >= 1000 ? "$" + Math.round(v / 1000) + "k" : money(v));
function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }

function shockBars(x: RenewalResult, s: State) {
  const top = Math.max(x.currentPayment, x.newPayment, x.shoppedPayment, 1);
  const bar = (cls: string, k: string, v: number, sub: string) => `<div class="om-shockbar ${cls}"><div class="bar"><i style="height:${((v / top) * 100).toFixed(1)}%"></i></div><span class="v">${money(v)}</span><span class="k">${k}</span><span class="k">${sub}</span></div>`;
  $("shockBars").innerHTML = bar("", "Now", x.currentPayment, `at ${percent(s.curRate, 2)}`) + bar("after", "Offered", x.newPayment, `at ${percent(s.offer, 2)}`) + bar("shop", "Shopped", x.shoppedPayment, `at ${percent(s.shop, 2)}`);
}

function balChart(x: RenewalResult, s: State) {
  const svg = $("bal");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 220 : 250, pl = 52, pr = W < 480 ? 92 : 120, pt = 16, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const a = x.pathOffered, b = x.pathShopped, n = a.length - 1;
  const lo0 = Math.min(...a, ...b), hi0 = Math.max(...a, ...b);
  const step = niceStep((hi0 - lo0) / 4 || 1), lo = Math.floor(lo0 / step) * step, hi = Math.ceil(hi0 / step) * step;
  const xx = (i: number) => pl + (n ? (i / n) * (W - pl - pr) : 0);
  const y = (v: number) => pt + (1 - (v - lo) / (hi - lo || 1)) * (H - pt - pb);
  const path = (arr: number[]) => arr.map((v, i) => `${i ? "L" : "M"}${xx(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  let g = "";
  for (let v = lo; v <= hi + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  for (let i = 0; i <= n; i++) g += `<text class="ax" x="${xx(i)}" y="${H - 8}" text-anchor="middle">${i === 0 ? "Now" : (W < 480 ? "" : "Yr ") + i}</text>`;
  g += `<path class="ln l2 is-on" d="${path(a)}"/><path class="ln l1 is-on" d="${path(b)}"/>`;
  let ya = y(a[n]), yb = y(b[n]);
  if (Math.abs(ya - yb) < 18) { if (ya <= yb) yb = ya + 18; else ya = yb + 18; }
  g += `<text class="lb l2 is-on" x="${xx(n) + 8}" y="${ya + 4}"><tspan class="n">Offered ${short(a[n])}</tspan></text><text class="lb l1 is-on" x="${xx(n) + 8}" y="${yb + 4}"><tspan class="n">Shopped ${short(b[n])}</tspan></text>`;
  svg.innerHTML = `<desc id="balDesc">Balance over the ${s.term}-year term: offered rate ends at ${money(a[n])}, shopped rate at ${money(b[n])}.</desc>` + g;
  $("balSub").textContent = `${s.term}-year term`;
  $("balPlain").innerHTML = `<span>At the shopped rate you'd owe <strong>${money(a[n] - b[n])} less</strong> at the end of the term, and pay ${money(x.interestOverTerm.offered - x.interestOverTerm.shopped)} less interest along the way.</span>`;
}

function grid(s: State, amortYears: number) {
  const rates = [-0.01, -0.005, 0, 0.005, 0.01].map((d) => +(s.offer + d).toFixed(4)).filter((r) => r > 0);
  const amorts = Array.from(new Set([s.remain, 25, 30].filter((a) => a >= s.remain || a === s.remain))).sort((a, b) => a - b);
  const g = paymentGrid(s.balance, rates, amorts);
  const head = `<thead><tr><th class="row">Rate</th>${amorts.map((a) => `<th>${a} yrs${a === s.remain ? " (now)" : ""}</th>`).join("")}</tr></thead>`;
  const now = renewal({ balance: s.balance, currentRate: s.curRate, currentPayment: s.payNow ?? undefined, remainingYears: s.remain, offeredRate: s.offer, shoppedRate: s.shop, newAmortYears: amortYears, termYears: s.term }).currentPayment;
  const body = rates.map((r, i) => `<tr><th class="row">${percent(r, 2)}</th>${amorts.map((a, j) => {
    const v = g[i][j], me = Math.abs(r - s.offer) < 1e-6 && a === amortYears;
    const cls = v <= now ? "buy" : "";
    return `<td class="${cls}${me ? " me" : ""}"><span class="a">${money(v)}</span><span class="w">${v > now ? "+" : v < now ? "−" : ""}${money(Math.abs(v - now))}</span></td>`;
  }).join("")}</tr>`).join("");
  ($("grid") as HTMLTableElement).innerHTML = head + `<tbody>${body}</tbody>`;
}

// ---------- what would change this ----------
let levers: (() => void)[] = [];
function drawLevers(s: State, x: RenewalResult, amortYears: number) {
  const base = { balance: s.balance, currentRate: s.curRate, currentPayment: s.payNow ?? undefined, remainingYears: s.remain, offeredRate: s.offer, shoppedRate: s.shop, newAmortYears: amortYears, termYears: s.term };
  const L: { if: string; then: string; why: string; up: boolean; act: () => void }[] = [];
  const half = Math.max(0.02, s.offer - 0.005);
  const h = renewal({ ...base, offeredRate: half });
  L.push({ if: `Get ${percent(half, 2)} instead`, then: `−${money(x.newPayment - h.newPayment)} a month`, why: `Half a point off the offer saves ${money((x.newPayment - h.newPayment) * s.term * 12)} over the ${s.term}-year term. Ask your lender to match a broker's quote.`, up: true, act: () => { inp("offer").value = String(half); } });
  if (amortYears < 30 && s.remain < 30) {
    const to = amortYears < 25 && s.remain < 25 ? 25 : 30;
    const st = renewal({ ...base, newAmortYears: to });
    L.push({ if: `Stretch to ${to} years`, then: `−${money(x.newPayment - st.newPayment)} a month`, why: `Lower payment, but about ${money(st.extendCost - x.extendCost)} more interest over the life of the mortgage.`, up: false, act: () => { inp(to === 25 ? "a25" : "a30").checked = true; } });
  } else {
    const back = renewal({ ...base, newAmortYears: s.remain });
    L.push({ if: `Keep ${s.remain} years`, then: `+${money(back.newPayment - x.newPayment)} a month`, why: `Higher payment, but about ${money(x.extendCost)} less interest, and mortgage-free ${amortYears - s.remain} years sooner.`, up: true, act: () => { inp("aKeep").checked = true; } });
  }
  const pre = Math.min(10000, Math.max(0, s.balance - 1000));
  const p = renewal({ ...base, balance: s.balance - pre });
  L.push({ if: `Pay ${money(pre)} down at renewal`, then: `−${money(x.newPayment - p.newPayment)} a month`, why: "Renewal is the one time you can pay down any amount without a penalty.", up: true, act: () => { inp("balance").value = Math.round(s.balance - pre).toLocaleString("en-CA"); } });
  levers = L.map((l) => l.act);
  $("levers").innerHTML = L.map((l, i) => `<div class="om-lever"><span class="if">${l.if}</span><span class="then${l.up ? " up" : ""}">${l.then}</span><span class="why">${l.why}</span><button class="try" type="button" data-l="${i}">Try it</button></div>`).join("");
}

// ---------- render ----------
function render(opts: { save?: boolean } = {}) {
  if (!shopTouched) inp("shop").value = String(Math.max(0.02, +inp("offer").value - RN.shopDiscount));
  if (!postedTouched) inp("posted").value = String(clamp(+inp("curRate").value + RN.defaultSigningDiscount, 0.01, 0.09));
  const s = readForm();
  const setPct = (id: string, lo: number, hi: number) => inp(id).style.setProperty("--pct", `${(((+inp(id).value - lo) / (hi - lo)) * 100).toFixed(2)}%`);
  setPct("curRate", 0.005, 0.08); setPct("remain", 1, 30); setPct("offer", 0.02, 0.08); setPct("shop", 0.02, 0.08); setPct("posted", 0.01, 0.09);
  $("curRateOut").textContent = percent(s.curRate, 2);
  $("remainOut").textContent = String(s.remain);
  $("offerOut").textContent = percent(s.offer, 2);
  $("shopOut").textContent = percent(s.shop, 2);
  $("postedOut").textContent = percent(s.posted, 2);
  $("aKeepLbl").textContent = `Keep ${s.remain} year${s.remain > 1 ? "s" : ""}`;
  inp("a25").disabled = s.remain >= 25; inp("a30").disabled = s.remain >= 30;
  let amortYears = s.amort === "keep" ? s.remain : Math.max(s.remain, +s.amort);
  if (s.amort !== "keep" && +s.amort <= s.remain) { inp("aKeep").checked = true; amortYears = s.remain; }

  const x = renewal({ balance: s.balance, currentRate: s.curRate, currentPayment: s.payNow ?? undefined, remainingYears: s.remain, offeredRate: s.offer, shoppedRate: s.shop, newAmortYears: amortYears, termYears: s.term });

  // Hero
  const up = x.shock >= 0;
  $("heroVal").textContent = money(x.newPayment);
  $("heroSub").textContent = Math.abs(x.shock) < 1 ? "a month, about the same as now." : `a month. It ${up ? "rises" : "drops"} ${money(Math.abs(x.shock))} a month, ${up ? "+" : "−"}${Math.abs(Math.round(x.shockPct * 100))}%.`;
  $("pinVal").textContent = money(x.newPayment);
  $("vNow").textContent = money(x.currentPayment);
  $("vNew").textContent = money(x.newPayment);
  $("vShock").textContent = (up ? "+" : "−") + money(Math.abs(x.shock));
  $("vShop").textContent = money(x.shoppedPayment);
  const gap = s.offer - s.shop;
  $("shopLine").innerHTML = gap > 0.00001
    ? `<span>${percent(gap, 2)} less saves <strong>${money(x.shopSaves)} a month</strong>, ${money(x.shopSavesTerm)} over the ${s.term}-year term.</span>`
    : `<span>Set the shopped rate below the offer to see what shopping around saves.</span>`;

  // 120-day countdown
  const rd = new Date(s.renewDate + "T00:00:00Z"), t = today();
  const by = shopBy(rd, RN.rateHoldDays), days = Math.round((by.getTime() - t.getTime()) / 86400000), toRenew = Math.round((rd.getTime() - t.getTime()) / 86400000);
  $("countdown").innerHTML = isNaN(rd.getTime()) ? "" : toRenew < 0
    ? `<span>Your renewal date has passed. If you renewed automatically, check whether you're on a short open term you can still change.</span>`
    : days > 0
      ? `<span class="big">${days} days</span><span>until you should start shopping: by <strong>${longDate(by)}</strong>, ${RN.rateHoldDays} days before your ${longDate(rd)} renewal. Many lenders hold a rate that long; it's common practice, not a guarantee.</span>`
      : `<span class="big">Shop now</span><span>Your renewal on <strong>${longDate(rd)}</strong> is ${toRenew} days away, inside the ${RN.rateHoldDays}-day window lenders commonly hold a rate for.</span>`;

  // Stress test
  const notStraight = s.path === "switch" && amortYears > s.remain;
  const effPath: RenewalPath = notStraight ? "refinance" : s.path;
  const q = qualifyingRate(effPath, s.offer, RN);
  const sn = $("stressNote");
  sn.className = "om-note " + (effPath === "refinance" ? "warn" : "info");
  (sn.lastElementChild as HTMLElement).innerHTML = s.path === "stay"
    ? `<strong>Renewing is not refinancing.</strong> Staying with your lender, you don't requalify and there's no stress test. Still compare: you can switch at renewal without a penalty.`
    : s.path === "switch" && !notStraight
      ? `<strong>Straight switch: no stress test.</strong> Since Nov 21, 2024, moving an uninsured mortgage to another federally regulated lender at renewal, same balance and no longer amortization, doesn't need the minimum qualifying rate. The new lender still checks your income and credit.`
      : `<strong>Stress test applies</strong>: you'd qualify at <strong>${percent(q ?? 0, 2)}</strong>, the higher of your rate + 2% or ${percent(RN.stressFloor, 2)}. ${notStraight ? "Stretching the amortization when you switch lenders makes it more than a straight switch." : "Borrowing more is a refinance, not a renewal."}`;

  // Extend
  const en = $("extendNote");
  if (amortYears > s.remain) { en.hidden = false; (en.lastElementChild as HTMLElement).innerHTML = `Stretching to ${amortYears} years lowers the payment to ${money(x.newPayment)}, but adds about <strong>${money(x.extendCost)}</strong> of interest over the life of the mortgage, at ${percent(s.offer, 2)}.`; }
  else en.hidden = true;
  $("amortTxt").textContent = amortYears > s.remain ? `${amortYears - s.remain} more years to pay. Keep ${s.remain} to pay it off on time.` : "Stretching it lowers the payment and adds interest.";

  drawLevers(s, x, amortYears);
  shockBars(x, s);
  balChart(x, s);
  grid(s, amortYears);

  // Break early
  const monthsLeft = Math.max(0, Math.round(toRenew / 30.44));
  const pen = breakPenalty({ balance: s.balance, contractRate: s.curRate, fixed: s.fixed, monthsLeft, postedAtSigning: s.postedTouched ? s.posted : undefined, comparisonRate: postedForMonths(monthsLeft, RN) }, RN);
  const penalty = s.quote ?? pen.high;
  const best = Math.min(s.offer, s.shop);
  const v = breakVerdict(s.balance, s.curRate, best, monthsLeft, penalty, s.remain);
  $("penLow").textContent = money(pen.low);
  $("penHigh").textContent = s.fixed ? money(pen.high) : "–";
  $("brSub").textContent = monthsLeft > 0 ? `${monthsLeft} month${monthsLeft === 1 ? "" : "s"} left in your term` : "Your term is ending";
  $("brVerdict").innerHTML = monthsLeft <= 0
    ? "Your term is ending, so there's no penalty: renew or switch with no cost to break."
    : best >= s.curRate
      ? `<strong class="bad">Don't break.</strong> Your ${percent(s.curRate, 2)} is lower than today's ${percent(best, 2)}. Breaking would cost a penalty of about ${money(penalty)} <em>and</em> raise your interest. Keep your rate until renewal.`
      : v.worthIt
        ? `<strong class="good">Breaking could pay.</strong> It costs about ${money(penalty)} and saves ${money(v.savedOverTerm)} of interest over the ${monthsLeft} months left: it pays back in about ${v.paybackMonths} month${v.paybackMonths === 1 ? "" : "s"}. Get your lender's exact penalty first.`
        : `<strong class="bad">Don't break.</strong> It costs about ${money(penalty)} but saves only ${money(Math.max(0, v.savedOverTerm))} of interest over the ${monthsLeft} months left${v.paybackMonths ? `, a ${v.paybackMonths}-month payback` : ""}.`;
  $("brHelp").textContent = s.fixed
    ? `Low estimate: the greater of 3 months' interest (${money(pen.threeMonths)}) or the IRD at today's rate. Big-bank method: today's posted rate for ${Math.max(1, Math.floor(monthsLeft / 12)) || 1} year${monthsLeft >= 24 ? "s" : ""} (${percent(postedForMonths(monthsLeft, RN), 2)}, ${Hs.renewal.postedRates.lender} on ${Hs.renewal.postedRates.asOf}) minus your signing discount (${percent(Math.max(0, s.posted - s.curRate), 2)}).${s.quote ? " Your lender's quote is used for the verdict." : ""}`
    : `Variable-rate mortgages usually cost 3 months' interest to break.${s.quote ? " Your lender's quote is used for the verdict." : ""}`;

  // Worksheet
  const rows: [string, string, string, boolean?][] = [
    ["1", "What you'll owe at renewal", money(s.balance, 2)],
    ["2", s.payNow ? "Your payment now (yours)" : `Your payment now: ${money(s.balance)} at ${percent(s.curRate, 2)} over ${s.remain} years`, money(x.currentPayment, 2)],
    ["3", `Monthly rate at ${percent(s.offer, 2)}, compounded twice a year`, percent(Math.pow(1 + s.offer / 2, 1 / 6) - 1, 4)],
    ["4", `New payment over ${amortYears * 12} months`, money(x.newPayment, 2), true],
    ["5", "Change (4 − 2)", (up ? "+" : "−") + money(Math.abs(x.shock), 2), true],
    ["6", `Payment at the shopped ${percent(s.shop, 2)}`, money(x.shoppedPayment, 2)],
    ["7", `Saved a month (4 − 6) × ${s.term * 12} months`, money(x.shopSavesTerm, 2), true],
    ["8", `Owed after ${s.term} years at the offered rate`, money(x.balanceEndOfTerm.offered, 2)],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([n, k, val, sum]) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${n}</td><td>${esc(k)}</td><td class="r">${val}</td></tr>`).join("");

  ($("nxHeloc") as HTMLAnchorElement).href = `/heloc-calculator/?mort=${Math.round(s.balance)}`;

  if (opts.save !== false) {
    saveProfile(s);
    try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ }
  }
}

export function initRenewalPage() {
  inp("renewDate").value = defaultRenewal();
  const start = fromUrl() ?? loadProfile();
  if (start) writeForm(start);
  const moneyField = (el: HTMLInputElement) => el.addEventListener("input", () => { reformat(el); render(); });
  ["balance", "payNow", "quote"].forEach((id) => moneyField(inp(id)));
  ["curRate", "remain", "offer"].forEach((id) => inp(id).addEventListener("input", () => render()));
  inp("shop").addEventListener("input", () => { shopTouched = true; render(); });
  inp("posted").addEventListener("input", () => { postedTouched = true; render(); });
  inp("renewDate").addEventListener("change", () => render());
  $("term").addEventListener("change", () => render());
  document.querySelectorAll('input[name="amort"], input[name="path"], input[name="mtype"]').forEach((el) => el.addEventListener("change", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("levers").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-l]");
    if (!b) return;
    levers[+b.dataset.l!]?.(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("clear").addEventListener("click", () => {
    try { const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); delete p.renewalPage; localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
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
