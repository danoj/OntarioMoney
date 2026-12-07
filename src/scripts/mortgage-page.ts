import rates from "../../data/rates-2026.json";
import { clearProfile } from "./clear-profile";
import type { HousingRates } from "../lib/calc/rent-vs-buy";
import { minimumDown } from "../lib/calc/rent-vs-buy";
import { mortgageCalc, FREQ, type Frequency, type MortgageInput, type MortgageResult } from "../lib/calc/mortgage";
import { money, percent } from "../lib/site";

const Hs = rates.housing;
const H = Hs as unknown as HousingRates;
const D = Hs.defaults;
const CL = Hs.closing;
const PROFILE_KEY = "ontario-money-profile-v1";
const DLO = 0.05, DHI = 0.35;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const sel = (id: string) => $<HTMLSelectElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
const fmt = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const short = (v: number) => { const a = Math.abs(v); return a >= 1e6 ? "$" + (a / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : a >= 1000 ? "$" + Math.round(a / 1000) + "k" : money(v); };
const pctTxt = (p: number) => (Math.round(p * 1000) / 10).toString().replace(/\.0$/, "") + "%";
const yrs = (y: number) => { const w = Math.floor(y + 1e-6), m = Math.round((y - w) * 12); return m === 12 ? `${w + 1} years` : m ? `${w} yr ${m} mo` : `${w} years`; };

interface State {
  city: string; price: number; down: number; rate: number; amort: number; freq: Frequency; first: boolean; toronto: boolean;
  term: number; ptax: number; legal: number; inspect: number; other: number; lump: number; extra: number;
}
const C0 = Hs.cities[0];
const DEFAULTS: State = {
  city: C0.id, price: C0.price, down: Math.round(C0.price * D.downPct), rate: Hs.mortgageRate.rate, amort: D.amortYears, freq: "monthly", first: false, toronto: C0.toronto,
  term: 5, ptax: C0.propertyTaxRate!, legal: CL.legal, inspect: CL.inspection, other: CL.other, lump: 0, extra: 0,
};
let toronto = DEFAULTS.toronto;

function readForm(): State {
  const pressed = document.querySelector<HTMLButtonElement>('#cities button[aria-pressed="true"]');
  return {
    city: pressed?.dataset.city ?? sel("moreCity").value,
    price: num(inp("price").value), down: num(inp("down").value), rate: +inp("rate").value, amort: inp("a30").checked ? 30 : 25,
    freq: sel("freq").value as Frequency, first: inp("first").checked, toronto, term: +sel("term").value,
    ptax: num(inp("ptax").value) / 100, legal: num(inp("legal").value), inspect: num(inp("inspect").value), other: num(inp("other").value),
    lump: num(inp("lump").value), extra: num(inp("extra").value),
  };
}
function showCity(id: string) {
  document.querySelectorAll<HTMLButtonElement>("#cities button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.city === id)));
  const c = Hs.cities.find((x) => x.id === id);
  sel("moreCity").value = c && !c.featured ? id : "";
}
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");
function syncDownSlider() {
  const p = num(inp("price").value), d = num(inp("down").value), r = inp("downR");
  r.value = String(clamp(p ? d / p : DLO, DLO, DHI)); setPct(r);
}
function writeForm(s: Partial<State>) {
  if (s.city !== undefined) showCity(s.city);
  if (s.price != null) { inp("price").value = fmt(s.price) || "0"; inp("priceR").value = String(clamp(s.price, 100000, 2500000)); }
  if (s.down != null) inp("down").value = fmt(s.down) || "0";
  if (s.rate != null) inp("rate").value = String(clamp(s.rate, 0.02, 0.08));
  if (s.amort != null) inp(s.amort === 30 ? "a30" : "a25").checked = true;
  if (s.freq != null && FREQ[s.freq]) sel("freq").value = s.freq;
  if (s.first != null) inp("first").checked = s.first;
  if (s.toronto != null) toronto = s.toronto;
  if (s.term != null) sel("term").value = String(s.term);
  if (s.ptax != null) inp("ptax").value = (s.ptax * 100).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  if (s.legal != null) inp("legal").value = fmt(s.legal) || "0";
  if (s.inspect != null) inp("inspect").value = fmt(s.inspect) || "0";
  if (s.other != null) inp("other").value = fmt(s.other) || "0";
  if (s.lump != null) inp("lump").value = fmt(s.lump);
  if (s.extra != null) inp("extra").value = fmt(s.extra);
  if ((["term", "legal", "inspect", "other"] as (keyof State)[]).some((k) => s[k] != null && s[k] !== DEFAULTS[k])) ($("more") as HTMLDetailsElement).open = true;
  if ((s.lump ?? 0) > 0 || (s.extra ?? 0) > 0) ($("prepay") as HTMLDetailsElement).open = true;
  syncDownSlider();
}

function toInput(s: State): MortgageInput {
  return {
    price: s.price, down: s.down, rate: s.rate, amortYears: s.amort, termYears: s.term, frequency: s.freq, firstTimeBuyer: s.first, toronto: s.toronto,
    propertyTaxRate: s.ptax, legal: s.legal, inspection: s.inspect, other: s.other, lumpSum: s.lump, extraPerPayment: s.extra,
  };
}

// ---------- share link + shared profile ----------
const PCT = new Set<keyof State>(["rate", "ptax"]);
const BOOL = new Set<keyof State>(["first", "toronto"]);
const STR = new Set<keyof State>(["city", "freq"]);
const KEYS: [keyof State, string][] = [["city", "city"], ["price", "price"], ["down", "downamt"], ["rate", "rate"], ["amort", "amort"], ["freq", "freq"],
  ["first", "first"], ["toronto", "toronto"], ["term", "term"], ["ptax", "ptax"], ["legal", "legal"], ["inspect", "inspect"], ["other", "other"], ["lump", "lump"], ["extra", "extra"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!KEYS.some(([, p]) => q.has(p)) && !q.has("down")) return null;
  const s: Record<string, unknown> = {};
  for (const [k, p] of KEYS) {
    if (!q.has(p)) continue;
    const v = q.get(p)!;
    s[k] = STR.has(k) ? v : BOOL.has(k) ? v === "1" : PCT.has(k) ? num(v) / 100 : num(v);
  }
  // ?down= is a percent (as on the rent vs buy page)
  if (q.has("down") && !q.has("downamt") && s.price) s.down = (num(q.get("down")) / 100) * (s.price as number);
  const c = Hs.cities.find((x) => x.id === s.city);
  if (c) Object.assign(s, { ptax: s.ptax ?? c.propertyTaxRate, toronto: s.toronto ?? c.toronto });
  return s as Partial<State>;
}
function shareUrl(s: State) {
  const q = new URLSearchParams();
  for (const [k, p] of KEYS) {
    const v = s[k];
    if (v === DEFAULTS[k] && !["price", "down", "city"].includes(k)) continue;
    if (typeof v === "boolean") q.set(p, v ? "1" : "0");
    else if (typeof v === "string") { if (v) q.set(p, v); }
    else if (PCT.has(k)) q.set(p, (v * 100).toFixed(3).replace(/\.?0+$/, ""));
    else q.set(p, String(Math.round(v)));
  }
  return location.origin + location.pathname + "?" + q.toString();
}
function loadProfile(): Partial<State> | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!p || p.version !== 1) return null;
    // This page's own settings first, then the answers shared by every tool (newer, so they win).
    const s: Partial<State> = { ...(p.mortgage ?? {}) };
    if (p.homePrice) s.price = p.homePrice;
    if (p.downPayment) s.down = p.downPayment;
    if (p.mortgageRate) s.rate = p.mortgageRate;
    if (p.firstTimeBuyer != null) s.first = !!p.firstTimeBuyer;
    const c = Hs.cities.find((x) => x.id === p.city);
    if (c) Object.assign(s, { city: c.id, ptax: c.propertyTaxRate, toronto: c.toronto });
    return Object.keys(s).length ? s : null;
  } catch { return null; }
}
function saveProfile(s: State) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    const { price, down, city, rate, first, ...rest } = s;
    const next = { ...prev, version: 1, homePrice: price, downPayment: down, city: city || prev.city, mortgageRate: rate, firstTimeBuyer: first, mortgage: rest };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
  } catch { /* storage blocked: the page still works */ }
}

// ---------- charts ----------
const RC: Record<string, string> = { down: "var(--brand)", ltt: "var(--s2)", mltt: "var(--s4)", pst: "var(--s3)", legal: "var(--s5)", inspect: "var(--ink-3)", other: "var(--line)", rebate: "var(--keep)" };
function receipt(r: MortgageResult) {
  $("receipt").innerHTML = r.receipt.map((l) =>
    `<div class="row${l.amount < 0 ? " neg" : ""}"><span class="sw" style="background:${RC[l.key]}"></span><span class="l">${l.label}${l.note ? `<span class="n">${l.note}</span>` : ""}</span><span class="a">${money(l.amount)}</span></div>`
  ).join("") + `<div class="row total"><span></span><span class="l">Cash to close</span><span class="a">${money(r.cashToClose)}</span></div>`;
  const pos = r.receipt.filter((l) => l.amount > 0);
  const net = new Map(pos.map((l) => [l.key, l.amount]));
  // Show rebates as a smaller land transfer tax slice.
  const reb = -(r.receipt.find((l) => l.key === "rebate")?.amount ?? 0);
  if (reb) { const on = Math.min(net.get("ltt") ?? 0, r.ltt.ontarioRebate); net.set("ltt", (net.get("ltt") ?? 0) - on); if (net.has("mltt")) net.set("mltt", net.get("mltt")! - (reb - on)); }
  const tot = [...net.values()].reduce((a, b) => a + b, 0) || 1;
  $("rbar").innerHTML = [...net.entries()].filter(([, v]) => v > 0).map(([k, v]) => `<i style="width:${(v / tot) * 100}%;background:${RC[k]}" title="${pos.find((l) => l.key === k)?.label}: ${money(v)}"></i>`).join("");
  $("rbar").setAttribute("aria-label", `Cash to close ${money(r.cashToClose)}: down payment ${money(r.downPayment)} is ${percent(r.downPayment / tot, 0)}, the rest is taxes and fees.`);
}

function tiers(r: MortgageResult, s: State) {
  const box = $("tiers");
  if (r.needs20) {
    $("tierNote").hidden = true;
    box.innerHTML = `<div class="row is-you"><span class="p">20%+</span><span class="d">Homes at ${money(H.insuredPriceCap)} or more can't be insured, so you need at least 20% down (${money(r.minDown)}). No CMHC insurance.</span><span class="c">$0</span></div>`;
    return;
  }
  const cur = r.cmhcRate;
  box.innerHTML = r.tiers.map((t, i) => {
    const you = (i === 3 ? r.downPct >= 0.2 - 1e-9 : r.downPct + 1e-9 >= t.downPct && r.downPct < r.tiers[i + 1].downPct - 1e-9);
    const next = r.nextTier && t.downPct === r.nextTier.downPct;
    const label = i === 3 ? "No insurance" : `${percent(t.premiumRate, 2)} insurance`;
    const cost = t.premium * (1 + H.cmhcPstRate);
    const right = you ? `<small>you're here</small>${money(cost)}` : next ? `<small>save</small>${money(t.saving)}` : t.saving > 0 ? `<small>save</small>${money(t.saving)}` : `<small>costs</small>${money(cost)}`;
    return `<button type="button" class="row${you ? " is-you" : ""}${next ? " is-next" : ""}" data-down="${Math.ceil(t.down)}"><span class="p">${i === 0 ? pctTxt(Math.max(0.05, r.minDown / Math.max(1, s.price))) : pctTxt(t.downPct)}</span><span class="d"><b>${money(Math.ceil(t.down))}</b> down · ${label}${t.premium ? `<span class="x"> = ${money(t.premium)} + ${money(t.premium * H.cmhcPstRate)} tax</span>` : ""}</span><span class="c">${right}</span></button>`;
  }).join("");
  const note = $("tierNote");
  if (r.nextTier && cur > 0 && !r.downTooLow) {
    const t = r.nextTier;
    const isFree = t.premiumRate === 0;
    note.hidden = false;
    note.querySelector("span:last-child")!.innerHTML = `Put in <strong>${money(Math.ceil(t.extra))} more</strong> to reach ${pctTxt(t.downPct)} down and ${isFree ? "skip CMHC insurance" : `drop to the ${percent(t.premiumRate, 2)} tier`}. You'd save <strong>${money(t.saving)}</strong> in insurance and its tax. Tap a row to try it.`;
  } else note.hidden = true;
}

function area(r: MortgageResult, s: State) {
  const svg = $("area");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), Ht = W < 480 ? 220 : 260, pl = 52, pr = 12, pt = 16, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${Ht}`);
  const pts = r.schedule.slice(1);
  if (!pts.length) { svg.innerHTML = ""; return; }
  const n = pts.length;
  const hi0 = Math.max(1, ...pts.map((p) => p.principal + p.interest));
  const raw = hi0 / 4, pw = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / pw;
  const step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * pw, yMax = Math.ceil(hi0 / step) * step;
  const bw = (W - pl - pr) / n;
  const x = (i: number) => pl + i * bw;
  const y = (v: number) => pt + (1 - v / yMax) * (Ht - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  pts.forEach((p, i) => {
    const gap = Math.min(2, bw * 0.15), x0 = x(i) + gap / 2, w = bw - gap;
    g += `<rect class="a2" x="${x0}" y="${y(p.interest)}" width="${w}" height="${y(0) - y(p.interest)}"><title>Year ${p.year}: interest ${money(p.interest)}</title></rect>`;
    g += `<rect class="a1" x="${x0}" y="${y(p.interest + p.principal)}" width="${w}" height="${y(p.interest) - y(p.interest + p.principal)}"><title>Year ${p.year}: principal ${money(p.principal)}</title></rect>`;
  });
  const tickYears = [1, Math.round(n / 3), Math.round((2 * n) / 3), n].filter((v, i, a) => v >= 1 && a.indexOf(v) === i);
  for (const t of tickYears) g += `<text class="ax" x="${x(t - 0.5)}" y="${Ht - 10}" text-anchor="middle">Year ${t}</text>`;
  if (s.term < n) g += `<line class="hz" x1="${x(s.term)}" x2="${x(s.term)}" y1="${pt}" y2="${Ht - pb}"/><text class="hzt" x="${x(s.term) + 6}" y="${pt + 10}">Renewal</text>`;
  const first = pts[0];
  svg.innerHTML = `<desc id="areaDesc">Principal and interest paid each year. In year 1 you pay ${money(first.interest)} of interest and ${money(first.principal)} of principal. Paid off in ${yrs(r.life.years)}.</desc>` + g;
}

const DC = ["var(--s1)", "var(--s3)", "var(--s2)"];
function donut(parts: { k: string; v: number; sub?: string }[]) {
  const total = parts.reduce((a, p) => a + p.v, 0) || 1;
  const cx = 110, cy = 110, ro = 100, ri = 66, gap = 0.018;
  let a0 = -Math.PI / 2, html = "";
  const pt = (rr: number, a: number) => `${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`;
  parts.forEach((s, i) => {
    const sweep = (s.v / total) * Math.PI * 2; if (sweep <= 0.0001) return;
    const a1 = a0 + sweep, g = Math.min(gap, sweep / 3), s0 = a0 + g / 2, s1 = a1 - g / 2, large = s1 - s0 > Math.PI ? 1 : 0;
    html += `<path class="seg" fill="${DC[i]}" d="M${pt(ro, s0)} A${ro} ${ro} 0 ${large} 1 ${pt(ro, s1)} L${pt(ri, s1)} A${ri} ${ri} 0 ${large} 0 ${pt(ri, s0)}Z"><title>${s.k}: ${money(s.v)}</title></path>`;
    a0 = a1;
  });
  html += `<text class="c-big" x="110" y="112" text-anchor="middle">${money(total)}</text><text class="c-small" x="110" y="132" text-anchor="middle">a month</text>`;
  $("donut").innerHTML = html;
  $("donut").setAttribute("aria-label", "First month: " + parts.map((p) => `${p.k} ${money(p.v)}`).join(", "));
  ($("legend") as HTMLTableElement).tBodies[0].innerHTML = parts.map((s, i) =>
    `<tr><td><span class="sw" style="background:${DC[i]}"></span>${s.k}${s.sub ? ` <span class="sub">${s.sub}</span>` : ""}</td><td class="amt">${money(s.v)}</td><td class="pct">${percent(s.v / total, 0)}</td></tr>`
  ).join("") + `<tr class="total"><td>Mortgage + property tax</td><td class="amt">${money(total)}</td><td class="pct">100%</td></tr>`;
}

// ---------- render ----------
function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  const I = toInput(s);
  const r = mortgageCalc(I, H);
  const f = FREQ[s.freq];
  ["rate", "priceR"].forEach((id) => setPct(inp(id)));
  syncDownSlider();
  $("rateOut").textContent = percent(s.rate, 2);
  $("downOut").textContent = pctTxt(r.downPct);
  document.querySelectorAll<HTMLElement>("#ticks span").forEach((el, i) => el.classList.toggle("is-past", r.downPct + 1e-9 >= [0.1, 0.15, 0.2][i]));

  $("heroPay").textContent = money(r.payment);
  $("pinVal").textContent = money(r.payment);
  $("heroSub").textContent = `${f.per}, on a ${money(r.mortgage)} mortgage.`;
  $("duoPayK").textContent = `Payment, ${f.label.toLowerCase()}`;
  $("duoPay").textContent = money(r.payment);
  $("duoCash").textContent = money(r.cashToClose);
  const ins = r.cmhcPremium > 0 ? `You borrow ${money(r.loan)}, and ${money(r.cmhcPremium)} of CMHC insurance is added on top because you're putting down less than 20%.` : `You borrow ${money(r.loan)}. You're putting down 20% or more, so there's no CMHC insurance.`;
  $("plain1").textContent = `${ins} With property tax of about ${money(r.monthlyPropertyTax)} a month, owning costs about ${money(r.monthlyEquivalent + r.monthlyPropertyTax)} a month before upkeep and insurance.`;
  $("plain2").textContent = `On closing day you need ${money(r.cashToClose)}: your ${money(r.downPayment)} down payment plus ${money(r.cashToClose - r.downPayment)} in taxes and fees.`;

  $("stCmhc").textContent = money(r.cmhcPremium);
  $("stCmhcP").textContent = r.cmhcPremium > 0 ? `${percent(r.cmhcRate, 2)} of the loan, added to the mortgage` : "none with 20% or more down";
  $("stBalK").textContent = `Owing after ${s.term} year${s.term > 1 ? "s" : ""}`;
  $("stBal").textContent = money(r.term.balance);
  $("stBalP").textContent = `when you renew. You'll have paid ${money(r.term.interest)} interest`;
  $("stInt").textContent = money(r.life.interest);
  $("stIntP").textContent = r.interestSaved > 1 ? `paid off in ${yrs(r.life.years)}, ${money(r.interestSaved)} less` : `over ${yrs(r.life.years)}, if the rate stayed the same`;

  receipt(r);
  const rc = $("rcNote");
  const notes: string[] = [];
  if (s.toronto && !s.first) notes.push(`First-time buyers get up to ${money(H.ontarioFirstTimeRebateMax + H.torontoFirstTimeRebateMax)} of this back in Toronto.`);
  else if (!s.toronto && !s.first) notes.push(`First-time buyers get up to ${money(H.ontarioFirstTimeRebateMax)} of the land transfer tax back.`);
  if (r.cmhcPst > 0) notes.push(`The ${money(r.cmhcPst)} sales tax on CMHC insurance can't be added to the mortgage.`);
  rc.hidden = !notes.length; rc.querySelector("span:last-child")!.textContent = notes.join(" ");

  tiers(r, s);
  const dw = $("downWarn");
  if (r.downTooLow) { dw.hidden = false; dw.querySelector("span:last-child")!.textContent = r.needs20 ? `Homes at ${money(H.insuredPriceCap)} or more need 20% down: ${money(r.minDown)}.` : `The minimum down payment on ${money(s.price)} is ${money(Math.ceil(r.minDown))}: 5% of the first ${money(500000)} and 10% of the rest.`; }
  else if (r.long30NeedsFirstTime && !s.first) { dw.hidden = false; dw.querySelector("span:last-child")!.textContent = "With under 20% down, a 30-year amortization is only for first-time buyers and new builds. It adds 0.20% to the CMHC premium."; }
  else dw.hidden = true;

  area(r, s);
  donut([
    { k: "Principal", v: r.firstPayment.principal * f.perYear / 12, sub: "your equity grows" },
    { k: "Interest", v: r.firstPayment.interest * f.perYear / 12, sub: "to the lender" },
    { k: "Property tax", v: r.monthlyPropertyTax, sub: "to the city" },
  ]);

  // Renewal shock
  const left = s.amort - s.term;
  $("rnSub").textContent = `After ${s.term} years you'll owe ${money(r.term.balance)}, paid over the next ${left} years`;
  ($("renew") as HTMLTableElement).tBodies[0].innerHTML = r.renewal.map((x, i) =>
    `<tr class="${i === 0 ? "is-on" : ""}"><td>${percent(x.rate, 2)}${i === 0 ? " (same as now)" : ` (+${i}%)`}</td><td class="r">${money(x.payment)}</td><td class="r ${x.change > 0.5 ? "up" : ""}">${i === 0 ? "—" : "+" + money(x.change)}</td></tr>`).join("");
  $("rnHelp").textContent = `A 1% higher rate at renewal adds about ${money(r.renewal[1].change * 12)} a year. Paying down more before renewal, or a bigger down payment now, softens it.${s.lump || s.extra ? " Shown with your extra payments counted." : ""}`;

  // Frequency table
  const rows = (Object.keys(FREQ) as Frequency[]).map((k) => ({ k, x: mortgageCalc({ ...I, frequency: k }, H) }));
  ($("freqT") as HTMLTableElement).tBodies[0].innerHTML = rows.map(({ k, x }) =>
    `<tr class="${k === s.freq ? "is-on" : ""}"><td>${FREQ[k].label}</td><td class="r">${money(x.payment)}</td><td class="r">${yrs(x.life.years)}</td><td class="r">${money(x.life.interest)}</td></tr>`).join("");

  // Working
  const mi = Math.pow(1 + s.rate / 2, 1 / 6) - 1;
  const sheet: [string, string, string][] = [
    ["A", "Home price", money(s.price)],
    ["B", `Down payment (${pctTxt(r.downPct)})`, "−" + money(r.downPayment)],
    ["C", "Loan (A − B)", money(r.loan)],
    ["D", `CMHC insurance (${percent(r.cmhcRate, 2)} of C)`, money(r.cmhcPremium)],
    ["E", "Mortgage (C + D)", money(r.mortgage)],
    ["F", `Monthly rate: (1 + ${percent(s.rate, 2)} ÷ 2)^(1/6) − 1`, (mi * 100).toFixed(5) + "%"],
    ["G", `Monthly payment over ${s.amort * 12} months`, money(mortgageCalc({ ...I, frequency: "monthly" }, H).payment, 2)],
  ];
  if (s.freq !== "monthly") sheet.push(["H", `${f.label} payment`, money(r.payment, 2)]);
  sheet.push(["", "Ontario land transfer tax", money(r.ltt.ontario)]);
  if (s.toronto) sheet.push(["", "Toronto land transfer tax + processing fee", money(r.ltt.toronto + r.ltt.adminFee)]);
  if (r.ltt.rebates) sheet.push(["", "First-time buyer rebates", "−" + money(r.ltt.rebates)]);
  if (r.cmhcPst) sheet.push(["", "8% Ontario sales tax on D (cash)", money(r.cmhcPst)]);
  sheet.push(["", "Lawyer, inspection, other", money(s.legal + s.inspect + s.other)]);
  sheet.push(["", "Cash to close", money(r.cashToClose)]);
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = sheet.map(([a, b, c], i) => `<tr class="${i === 4 || i === sheet.length - 1 ? "sum" : ""}"><td class="ln">${a}</td><td>${b}</td><td class="r">${c}</td></tr>`).join("");

  const cc = Hs.cities.find((x) => x.id === s.city);
  ($("nx1") as HTMLAnchorElement).href = `/land-transfer-tax-ontario/?price=${Math.round(s.price)}&toronto=${s.toronto ? 1 : 0}&first=${s.first ? 1 : 0}`;
  $("nx1d").textContent = `Every bracket on ${money(s.price)}${s.toronto ? " in Toronto" : ""}, the first-time buyer rebates and who qualifies.`;
  ($("nx2") as HTMLAnchorElement).href = `/how-much-mortgage-can-i-afford/?down=${Math.round(s.down)}&price=${Math.round(s.price)}${cc ? `&city=${cc.id}` : ""}&rate=${(s.rate * 100).toFixed(2)}`;
  ($("nx3") as HTMLAnchorElement).href = `/rent-vs-buy/?price=${Math.round(s.price)}&down=${(clamp(r.downPct * 100, 5, 50)).toFixed(3)}${cc ? `&city=${cc.id}&rent=${cc.rent}` : ""}`;

  if (opts.save !== false) {
    saveProfile(s);
    // For the renewal calculator (P11): where this mortgage stands when the term ends.
    try {
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      p.renewal = { balance: Math.round(r.term.balance), rate: s.rate, remainingYears: Math.max(1, Math.round(r.life.years - s.term)), payment: Math.round(r.monthlyEquivalent * 100) / 100 };
      localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    } catch { /* storage blocked */ }
    try { history.replaceState(null, "", location.pathname + new URL(shareUrl(s)).search); } catch { /* ignore */ }
  }
}

export function initMortgagePage() {
  const u = fromUrl(), pr = loadProfile();
  const start: Partial<State> | null = u || pr ? { ...(pr ?? {}), ...(u ?? {}) } : null;
  if (start && start.price && start.down == null) start.down = Math.round(start.price * D.downPct);
  if (start) writeForm(start);
  const moneyField = (id: string, after?: () => void) => {
    const el = inp(id);
    el.addEventListener("input", () => { const v = num(el.value); if (el.value.trim() !== "") el.value = v.toLocaleString("en-CA"); after?.(); render(); });
  };
  // Price keeps the down payment's percent, like a real search.
  let downPct = clamp(num(inp("down").value) / Math.max(1, num(inp("price").value)), 0, 1);
  // ...but never below the legal minimum (20% from the insured-price cap up).
  const keepPct = () => { const p = num(inp("price").value); inp("down").value = fmt(Math.max(downPct * p, Math.ceil(minimumDown(p, H)))) || "0"; };
  moneyField("price", keepPct);
  inp("priceR").addEventListener("input", () => { inp("price").value = (+inp("priceR").value).toLocaleString("en-CA"); keepPct(); render(); });
  moneyField("down", () => { downPct = clamp(num(inp("down").value) / Math.max(1, num(inp("price").value)), 0, 1); });
  inp("downR").addEventListener("input", () => {
    downPct = +inp("downR").value;
    // Snap to a tier mark when close, so the cliff is easy to hit.
    for (const t of [0.1, 0.15, 0.2]) if (Math.abs(downPct - t) < 0.004) downPct = t;
    inp("down").value = fmt(Math.ceil(downPct * num(inp("price").value))) || "0"; render();
  });
  ["legal", "inspect", "other", "lump", "extra"].forEach((id) => moneyField(id));
  inp("ptax").addEventListener("input", () => { showCity(""); render(); });
  inp("rate").addEventListener("input", () => render());
  document.querySelectorAll('input[name="amort"], #first').forEach((el) => el.addEventListener("change", () => render()));
  ["freq", "term"].forEach((id) => sel(id).addEventListener("change", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  const pick = (id: string) => { const c = Hs.cities.find((x) => x.id === id); if (!c) return; inp("price").value = fmt(c.price); keepPct(); writeForm({ city: c.id, price: c.price, ptax: c.propertyTaxRate!, toronto: c.toronto }); render(); };
  $("cities").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (b) pick(b.dataset.city!); });
  sel("moreCity").addEventListener("change", (e) => { const v = (e.target as HTMLSelectElement).value; if (v) pick(v); });
  $("tiers").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button.row"); if (!b) return;
    inp("down").value = fmt(+b.dataset.down!); downPct = +b.dataset.down! / Math.max(1, num(inp("price").value)); render();
  });
  $("clear").addEventListener("click", () => {
    if (!clearProfile()) return;
    writeForm(DEFAULTS); downPct = D.downPct; render({ save: false }); history.replaceState(null, "", location.pathname);
  });
  $("share").addEventListener("click", async () => {
    const url = shareUrl(readForm()), msg = $("shareMsg");
    try { await navigator.clipboard.writeText(url); msg.textContent = "Link copied."; msg.dataset.state = "ok"; }
    catch { msg.textContent = url; msg.dataset.state = ""; }
  });
  let ticking = false;
  const checkPin = () => { ticking = false; $("pin").classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(checkPin); } }, { passive: true });
  let rw = 0;
  addEventListener("resize", () => { cancelAnimationFrame(rw); rw = requestAnimationFrame(() => render({ save: false })); });
  render({ save: !!start });
}
