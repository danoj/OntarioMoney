import rates from "../../data/rates-2026.json";
import { clearProfile } from "./clear-profile";
import type { RatesYear } from "../lib/calc/salary";
import { bracketRateAt } from "../lib/calc/rrsp-vs-tfsa";
import { rentVsBuy, sensitivity, flipPoint, type HousingRates, type RentBuyInput, type RentBuyResult } from "../lib/calc/rent-vs-buy";
import type { HackRules, Units } from "../lib/calc/house-hack";
import { money, percent } from "../lib/site";

const Hs = rates.housing;
const H = Hs as unknown as HousingRates;
const D = Hs.defaults;
const HR = Hs.houseHack as unknown as HackRules;
const R = rates as unknown as RatesYear;
const PROFILE_KEY = "ontario-money-profile-v1";
const SCEN_KEY = "ontario-money-rentbuy-a";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
const fmt = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

interface State {
  city: string; price: number; downPct: number; rent: number; years: number; toronto: boolean; first: boolean;
  rate: number; renewal: number; amort: number; homeGrowth: number; investReturn: number; rentGrowth: number;
  ptax: number; maint: number; condo: number; hins: number; tins: number; close: number; taxed: boolean; salary: number;
  hackOn: boolean; units: Units; hackRent: number;
}
const C0 = Hs.cities[0];
const DEFAULTS: State = {
  city: C0.id, price: C0.price, downPct: D.downPct, rent: C0.rent, years: D.years, toronto: C0.toronto, first: false,
  rate: Hs.mortgageRate.rate, renewal: Hs.mortgageRate.rate, amort: D.amortYears, homeGrowth: D.homeGrowth, investReturn: D.investReturn,
  rentGrowth: D.rentGrowth, ptax: C0.propertyTaxRate!, maint: D.maintenancePct, condo: 0, hins: D.homeInsurance, tins: D.tenantInsurance,
  close: D.closingCosts, taxed: false, salary: 75000, hackOn: false, units: "suite", hackRent: HR.defaultRent,
};

function readForm(): State {
  const pressed = document.querySelector<HTMLButtonElement>('#cities button[aria-pressed="true"]');
  return {
    city: pressed?.dataset.city ?? $<HTMLSelectElement>("moreCity").value, price: num(inp("price").value), downPct: +inp("down").value, rent: num(inp("rent").value),
    years: +inp("years").value, toronto: inp("toronto").checked, first: inp("first").checked,
    rate: +inp("rate").value, renewal: +inp("renewal").value, amort: inp("a30").checked ? 30 : 25,
    homeGrowth: +inp("hg").value, investReturn: +inp("ir").value, rentGrowth: +inp("rg").value,
    ptax: num(inp("ptax").value) / 100, maint: num(inp("maint").value) / 100, condo: num(inp("condo").value),
    hins: num(inp("hins").value), tins: num(inp("tins").value), close: num(inp("close").value),
    taxed: inp("sTax").checked, salary: num(inp("salary").value),
    hackOn: inp("hackOn").checked, units: inp("uDuplex").checked ? "duplex" : "suite", hackRent: num(inp("hackRent").value),
  };
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
function showCity(id: string) {
  document.querySelectorAll<HTMLButtonElement>("#cities button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.city === id)));
  const sel = $<HTMLSelectElement>("moreCity"); const c = Hs.cities.find((x) => x.id === id);
  sel.value = c && !c.featured ? id : "";
}
function writeForm(s: Partial<State>) {
  if (s.city !== undefined) showCity(s.city);
  if (s.price != null) inp("price").value = fmt(s.price) || "0";
  if (s.downPct != null) inp("down").value = String(clamp(s.downPct, 0.05, 0.5));
  if (s.rent != null) inp("rent").value = fmt(s.rent) || "0";
  if (s.years != null) inp("years").value = String(clamp(Math.round(s.years), 1, 30));
  if (s.toronto != null) inp(s.toronto ? "toronto" : "elsewhere").checked = true;
  if (s.first != null) inp("first").checked = s.first;
  if (s.rate != null) inp("rate").value = String(clamp(s.rate, 0.02, 0.08));
  if (s.renewal != null) inp("renewal").value = String(clamp(s.renewal, 0.02, 0.09));
  if (s.renewal != null || s.rate != null) renewalSame = Math.abs(+inp("renewal").value - +inp("rate").value) < 0.0001;
  if (s.amort != null) inp(s.amort === 30 ? "a30" : "a25").checked = true;
  if (s.homeGrowth != null) inp("hg").value = String(clamp(s.homeGrowth, -0.02, 0.08));
  if (s.investReturn != null) inp("ir").value = String(clamp(s.investReturn, 0, 0.1));
  if (s.rentGrowth != null) inp("rg").value = String(clamp(s.rentGrowth, 0, 0.06));
  if (s.ptax != null) inp("ptax").value = (s.ptax * 100).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  if (s.maint != null) inp("maint").value = String(+(s.maint * 100).toFixed(2));
  if (s.condo != null) inp("condo").value = fmt(s.condo);
  if (s.hins != null) inp("hins").value = fmt(s.hins) || "0";
  if (s.tins != null) inp("tins").value = fmt(s.tins) || "0";
  if (s.close != null) inp("close").value = fmt(s.close) || "0";
  if (s.taxed != null) inp(s.taxed ? "sTax" : "sFree").checked = true;
  if (s.salary != null) inp("salary").value = fmt(s.salary);
  if (s.hackOn != null) inp("hackOn").checked = s.hackOn;
  if (s.units != null) inp(s.units === "duplex" ? "uDuplex" : "uSuite").checked = true;
  if (s.hackRent != null) inp("hackRent").value = fmt(s.hackRent) || "0";
  const moreKeys: (keyof State)[] = ["rate", "renewal", "amort", "homeGrowth", "investReturn", "rentGrowth", "maint", "condo", "hins", "tins", "close", "taxed"];
  if (moreKeys.some((k) => s[k] != null && s[k] !== DEFAULTS[k])) ($("more") as HTMLDetailsElement).open = true;
}
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");

function toInput(s: State): RentBuyInput {
  return {
    price: s.price, downPct: s.downPct, rate: s.rate, renewalRate: s.renewal, amortYears: s.amort, rent: s.rent,
    homeGrowth: s.homeGrowth, investReturn: s.investReturn, rentGrowth: s.rentGrowth, years: s.years,
    propertyTaxRate: s.ptax, maintenancePct: s.maint, homeInsurance: s.hins, condoFees: s.condo, tenantInsurance: s.tins,
    costGrowth: D.costGrowth, closingCosts: s.close, sellingPct: D.sellingPct, sellingFixed: D.sellingFixed,
    firstTimeBuyer: s.first, toronto: s.toronto, taxedInvestments: s.taxed, marginalRate: s.taxed || s.hackOn ? bracketRateAt(s.salary, R) : 0,
  };
}
/** The same numbers with part of the home rented out (one engine: house-hack.ts via rentVsBuy). */
function toHackInput(s: State): RentBuyInput {
  return { ...toInput(s), hack: { units: s.units, rent: s.hackRent, vacancy: HR.vacancy, share: HR.rentalShare[s.units], extraCosts: 0, rules: HR } };
}

// ---------- share link + shared profile ----------
const PCT = new Set<keyof State>(["downPct", "rate", "renewal", "homeGrowth", "investReturn", "rentGrowth", "ptax", "maint"]);
const BOOL = new Set<keyof State>(["toronto", "first", "taxed", "hackOn"]);
const STR = new Set<keyof State>(["city", "units"]);
const KEYS: [keyof State, string][] = [["city", "city"], ["price", "price"], ["downPct", "down"], ["rent", "rent"], ["years", "years"], ["toronto", "toronto"], ["first", "first"],
  ["rate", "rate"], ["renewal", "renewal"], ["amort", "amort"], ["homeGrowth", "homegrowth"], ["investReturn", "return"], ["rentGrowth", "rentgrowth"],
  ["ptax", "ptax"], ["maint", "upkeep"], ["condo", "condo"], ["hins", "homeins"], ["tins", "tenantins"], ["close", "closing"], ["taxed", "taxed"], ["salary", "salary"],
  ["hackOn", "hack"], ["units", "units"], ["hackRent", "hackrent"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search); if (!q.has("price") && !q.has("rent") && !q.has("city")) return null;
  const s: Record<string, unknown> = {};
  for (const [k, p] of KEYS) {
    if (!q.has(p)) continue;
    const v = q.get(p)!;
    s[k] = STR.has(k) ? v : BOOL.has(k) ? v === "1" : PCT.has(k) ? num(v) / 100 : num(v);
  }
  const c = Hs.cities.find((x) => x.id === s.city);
  if (c) Object.assign(s, { price: s.price ?? c.price, rent: s.rent ?? c.rent, ptax: s.ptax ?? c.propertyTaxRate, toronto: s.toronto ?? c.toronto });
  return s as Partial<State>;
}
function shareUrl(s: State) {
  const q = new URLSearchParams();
  for (const [k, p] of KEYS) {
    const v = s[k];
    if (v === DEFAULTS[k] && !["price", "rent", "city"].includes(k)) continue;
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
    const s: Partial<State> = { ...(p.rentVsBuy ?? {}) };
    if (p.salary) s.salary = p.salary;
    if (p.homePrice) s.price = p.homePrice;
    if (p.homePrice && p.downPayment) s.downPct = p.downPayment / p.homePrice;
    const c = Hs.cities.find((x) => x.id === p.city);
    if (c) Object.assign(s, { city: c.id, ptax: c.propertyTaxRate, toronto: c.toronto, rent: c.rent });
    if (p.rent) s.rent = p.rent;
    if (p.firstTimeBuyer != null) s.first = !!p.firstTimeBuyer;
    return Object.keys(s).length ? s : null;
  } catch { return null; }
}
function saveProfile(s: State) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    const { price, rent, salary, ...rest } = s;
    // A city's average rent isn't the person's rent: only share a rent they typed.
    const cityRent = Hs.cities.find((x) => x.id === s.city)?.rent;
    const next = { ...prev, version: 1, homePrice: price, downPayment: Math.round(price * s.downPct), rent: rent === cityRent ? undefined : rent, city: s.city || prev.city, firstTimeBuyer: s.first, rentVsBuy: rest } as Record<string, unknown>;
    if (s.taxed && salary) next.salary = salary;
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
  } catch { /* storage blocked: the page still works */ }
}

// ---------- chart: two wealth lines, crossover and horizon marked ----------
function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
function short(v: number) { const a = Math.abs(v), sg = v < 0 ? "−" : ""; return a >= 1e6 ? sg + "$" + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M" : a >= 1000 ? sg + "$" + Math.round(a / 1000) + "k" : money(v); }
function chart(r: RentBuyResult, s: State, rh: RentBuyResult | null = null) {
  const svg = $("lines");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), Ht = W < 480 ? 240 : 300, pl = 48, pr = W < 480 ? 92 : 118, pt = 18, pb = 34;
  svg.setAttribute("viewBox", `0 0 ${W} ${Ht}`);
  const n = Math.max(s.years, Math.min(30, (r.breakEvenYear ?? 0) + 2), 10);
  const pts = r.rows.slice(0, n + 1);
  const ptsH = rh ? rh.rows.slice(0, n + 1) : [];
  const vals = [...pts.flatMap((p) => [p.buy, p.rent]), ...ptsH.map((p) => p.buy)];
  const lo0 = Math.min(0, ...vals), hi0 = Math.max(1, ...vals);
  const step = niceStep((hi0 - lo0) / 4), yMin = Math.floor(lo0 / step) * step, yMax = Math.ceil(hi0 / step) * step;
  const x = (i: number) => pl + (i / n) * (W - pl - pr);
  const y = (v: number) => pt + (1 - (v - yMin) / (yMax - yMin)) * (Ht - pt - pb);
  const path = (k: "buy" | "rent") => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join("");
  let g = "";
  for (let v = yMin; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  const ticks = [0, Math.round(n / 3), Math.round((2 * n) / 3), n].filter((v, i, a) => a.indexOf(v) === i);
  for (const t of ticks) g += `<text class="ax" x="${x(t)}" y="${Ht - 10}" text-anchor="middle">${t === 0 ? "Today" : `Year ${t}`}</text>`;
  // Horizon marker
  g += `<line class="hz" x1="${x(s.years)}" x2="${x(s.years)}" y1="${pt}" y2="${Ht - pb}"/><text class="hzt" x="${x(s.years) + (s.years > n * 0.8 ? -6 : 6)}" y="${pt + 10}" text-anchor="${s.years > n * 0.8 ? "end" : "start"}">You stay ${s.years} yr</text>`;
  const buyOn = r.winner !== "rent", rentOn = r.winner !== "buy";
  g += `<path class="ln l1${buyOn ? " is-on" : ""}" d="${path("buy")}"/><path class="ln l2${rentOn ? " is-on" : ""}" d="${path("rent")}"/>`;
  if (rh) g += `<path class="ln l4 is-on" d="${ptsH.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.buy).toFixed(1)}`).join("")}"/>`;
  // Crossover point
  const be = r.breakEvenYear;
  if (be && be <= n) {
    const a = pts[be - 1], b = pts[be];
    const da = a.buy - a.rent, db = b.buy - b.rent, f = da === db ? 1 : da / (da - db);
    const cx = x(be - 1 + f), cy = y(a.buy + (b.buy - a.buy) * f);
    g += `<circle class="xo" cx="${cx}" cy="${cy}" r="5"/><text class="xot" x="${cx}" y="${cy + 20}" text-anchor="middle">Buying catches up</text>`;
  }
  const ends = [
    { k: "buy" as const, lbl: "Buy", cls: "l1", on: buyOn, v: pts[n].buy, yy: y(pts[n].buy) },
    { k: "rent" as const, lbl: "Rent + invest", cls: "l2", on: rentOn, v: pts[n].rent, yy: y(pts[n].rent) },
    ...(rh ? [{ k: "buy" as const, lbl: s.units === "duplex" ? "Buy + rent half" : "Buy + suite", cls: "l4", on: true, v: ptsH[n].buy, yy: y(ptsH[n].buy) }] : []),
  ].sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 30) ends[i].yy = ends[i - 1].yy + 30;
  for (const e of ends) g += `<circle class="dt ${e.cls}" cx="${x(n)}" cy="${y(e.v)}" r="4"/><text class="lb ${e.cls}${e.on ? " is-on" : ""}" x="${x(n) + 10}" y="${e.yy}"><tspan class="n">${short(e.v)}</tspan><tspan x="${x(n) + 10}" dy="13" class="s">${e.lbl}</tspan></text>`;
  svg.innerHTML = `<desc id="linesDesc">Wealth if you cashed out, by year. After ${s.years} years: buying ${money(r.atHorizon.buy)}, renting and investing ${money(r.atHorizon.rent)}.${rh ? ` Buying and renting out part of it: ${money(rh.atHorizon.buy)}.` : ""} ${be ? `Buying catches up in year ${be}.` : "Buying does not catch up within 30 years."}</desc>` + g;
}

// ---------- render ----------
let levers: (() => void)[] = [];
let renewalSame = true;
function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  const I = toInput(s);
  const r = rentVsBuy(I, H);
  const tie = r.winner === "tie";
  const who = tie ? "Buying and renting" : r.winner === "buy" ? "Buying" : "Renting";
  const yrs = plural(s.years, "year");

  $("heroWho").textContent = who;
  $("heroGap").textContent = tie ? "about the same" : money(Math.abs(r.gap));
  ($("heroGap").nextElementSibling as HTMLElement).hidden = tie;
  $("heroSub").textContent = `after ${yrs}.`;
  $("pinLbl").textContent = tie ? "Rent vs buy" : `${who} ahead by`;
  $("pinVal").textContent = tie ? "tie" : money(Math.abs(r.gap));
  $("duo").innerHTML = `<div class="${r.winner === "buy" ? "is-on" : ""}"><span class="k">Buy, then sell</span><span class="v">${money(r.atHorizon.buy)}</span></div><div class="${r.winner === "rent" ? "is-on" : ""}"><span class="k">Rent and invest</span><span class="v">${money(r.atHorizon.rent)}</span></div>`;
  const be = r.breakEvenYear;
  $("plain1").textContent = be
    ? be <= s.years ? `Buying catches up in year ${be}, so staying ${yrs} works in its favour.` : `Buying catches up in year ${be}. Stay that long and it comes out ahead.`
    : "Buying never catches up within 30 years at these numbers.";
  const m = r.monthOne, d = m.own - m.renting;
  $("plain2").textContent = d >= 0
    ? `Month one, owning costs ${money(m.own)} and renting ${money(m.renting)}. The renter invests the ${money(d)} difference.`
    : `Month one, renting costs ${money(m.renting)} and owning ${money(m.own)}. The owner invests the ${money(-d)} difference.`;

  $("stBe").textContent = be ? `Year ${be}` : "Never";
  $("stBeP").textContent = be ? "when buying pulls ahead" : "in 30 years";
  $("stCash").textContent = money(r.upfront);
  $("stCashP").textContent = `${money(r.downPayment)} down plus ${money(r.upfront - r.downPayment)} in taxes and fees`;
  $("stPr").textContent = isFinite(r.priceToRent) ? r.priceToRent.toFixed(1) : "—";
  $("stPrP").textContent = r.priceToRent > 20 ? "over 20 usually favours renting" : r.priceToRent < 15 ? "under 15 usually favours buying" : "15 to 20 is a toss-up";

  const rh = s.hackOn && s.hackRent > 0 ? rentVsBuy(toHackInput(s), H) : null;
  chart(r, s, rh);
  const p3 = $("plain3"); p3.hidden = !rh;
  if (rh) {
    const what = s.units === "duplex" ? "renting out the other half" : "the suite";
    const hb = rh.breakEvenYear, hg = rh.atHorizon.buy - rh.atHorizon.rent;
    p3.textContent = (hg > 0
      ? `With ${what}, buying comes out ${money(hg)} ahead after ${yrs}${hb ? `, pulling ahead in year ${hb}` : ""}.`
      : `Even with ${what}, renting still wins by ${money(-hg)} after ${yrs}${hb ? `; buying catches up in year ${hb}` : ""}.`)
      + ` It brings in ${money(rh.monthOne.hackNet)} a month after vacancy and tax.`;
  }

  // Month one table
  const row = (k: string, own: number | null, rent: number | null, note = "", cls = "") =>
    `<tr class="${cls}"><td>${k}${note ? `<br><span class="om-help">${note}</span>` : ""}</td><td class="r">${own == null ? "" : money(own)}</td><td class="r">${rent == null ? "" : money(rent)}</td></tr>`;
  ($("m1") as HTMLTableElement).innerHTML = `<thead><tr><th></th><th class="r">Own</th><th class="r">Rent</th></tr></thead><tbody>` +
    row("Mortgage interest", m.interest, null, `${percent(s.rate, 2)}, ${s.amort}-year amortization`) +
    row("Mortgage principal", m.principal, null, "Not a cost: it's paying off your home") +
    row("Property tax", m.propertyTax, null, `${percent(s.ptax, 3)} of the home's value a year`) +
    row("Upkeep and repairs", m.maintenance, null, `${percent(s.maint, 1)} of the home's value a year`) +
    row("Insurance", m.insurance, m.tenantInsurance) +
    (s.condo ? row("Condo fees", m.condo, null) : "") +
    row("Rent", null, m.rent) +
    row("Total", m.own, m.renting, "", "sum") +
    row("Gone for good", m.own - m.principal, m.renting, "Everything except principal", "") +
    (rh ? row(s.units === "duplex" ? "Rent from the other half" : "Rent from the suite", -rh.monthOne.hackNet, null, `${money(s.hackRent)} less ${percent(HR.vacancy, 0)} vacancy and tax on the profit`) +
      row("Owning, less the rent", rh.monthOne.own - rh.monthOne.hackNet, m.renting, "The owner invests the rent", "sum") : "") + `</tbody>`;

  // What would change this: the inputs that flip the verdict with the smallest change, plus renewal shock
  const cands: { key: "rent" | "homeGrowth" | "investReturn" | "price" | "rate"; rel: number; v: number }[] = [];
  const base: Record<string, number> = { rent: s.rent, homeGrowth: s.homeGrowth, investReturn: s.investReturn, price: s.price, rate: s.rate };
  for (const key of ["rent", "homeGrowth", "investReturn", "price", "rate"] as const) {
    const v = flipPoint(I, H, key); if (v == null) continue;
    const rel = key === "rent" || key === "price" ? Math.abs(v / Math.max(1, base[key]) - 1) / 0.1 : Math.abs(v - base[key]) / 0.01; // 10% of a dollar amount ≈ 1 point of a rate
    cands.push({ key, rel, v });
  }
  cands.sort((a, b) => a.rel - b.rel);
  const towards = r.winner === "rent" ? "buying" : "renting";
  const Ls: { if: string; then: string; up: boolean; why: string; act: () => void }[] = [];
  for (const c of cands.slice(0, 2)) {
    const rr = (v: number) => rentVsBuy({ ...I, [c.key]: v }, H);
    const nudge = c.key === "rent" || c.key === "price" ? c.v * (c.v > base[c.key] ? 1.03 : 0.97) : c.v + (c.v > base[c.key] ? 0.0025 : -0.0025);
    const res = rr(nudge);
    const what = { rent: `Rent ${c.v > s.rent ? "above" : "below"} ${money(Math.ceil(c.v / 10) * 10)}`, price: `A home ${c.v > s.price ? "above" : "below"} ${money(Math.round(c.v / 1000) * 1000)}`,
      homeGrowth: `Home prices grow ${c.v > s.homeGrowth ? "faster than" : "slower than"} ${percent(c.v)}`, investReturn: `Investments earn ${c.v > s.investReturn ? "more than" : "less than"} ${percent(c.v)}`,
      rate: `A mortgage rate ${c.v > s.rate ? "above" : "below"} ${percent(c.v, 2)}` }[c.key];
    const why = { rent: `Today you pay ${money(s.rent)}. Rent is the biggest lever on the renter's side.`, price: `The same rent for a ${c.v < s.price ? "cheaper" : "pricier"} home flips it.`,
      homeGrowth: `You picked ${percent(s.homeGrowth)}. Because you own the whole home on a small down payment, growth is magnified.`,
      investReturn: `You picked ${percent(s.investReturn)}. That's what the renter's savings earn.`, rate: `You picked ${percent(s.rate, 2)}.` }[c.key];
    const key = { rent: "rent", price: "price", homeGrowth: "homeGrowth", investReturn: "investReturn", rate: "rate" }[c.key] as keyof State;
    Ls.push({ if: what, then: `${res.winner === "buy" ? "Buying" : "Renting"} wins`, up: res.winner === "buy", why: `${why} This flips the answer to ${towards}.`,
      act: () => { writeForm({ [key]: nudge } as Partial<State>); } });
  }
  const shock = Math.min(0.09, s.rate + 0.02);
  const rs = rentVsBuy({ ...I, renewalRate: shock }, H);
  Ls.push({ if: `Rates rise to ${percent(shock, 2)} at renewal`, then: `${rs.winner === "buy" ? "Buying" : "Renting"} ahead ${money(Math.abs(rs.gap))}`, up: rs.winner === "buy",
    why: `Your payment goes from ${money(r.payment)} to ${money(rs.renewalPayment)} a month in year 6.`, act: () => writeForm({ renewal: shock }) });
  if (Ls.length < 3) Ls.unshift({ if: "Stay 10 more years", then: (() => { const z = rentVsBuy({ ...I, years: Math.min(30, s.years + 10) }, H); return `${z.winner === "buy" ? "Buying" : "Renting"} ahead ${money(Math.abs(z.gap))}`; })(), up: false,
    why: "Nothing in a sensible range flips the verdict, so time is the main lever.", act: () => writeForm({ years: Math.min(30, s.years + 10) }) });
  levers = Ls.map((l) => l.act);
  $("levers").innerHTML = Ls.slice(0, 3).map((l, i) => `<div class="om-lever"><span class="if">${l.if}</span><span class="then${l.up ? " up" : ""}">${l.then}</span><span class="why">${l.why}</span><button class="try" type="button" data-l="${i}">Try it</button></div>`).join("");

  // Down payment notes
  const notes: string[] = [];
  if (r.downTooLow) notes.push(`The minimum down payment on a ${money(s.price)} home is ${money(r.minDown)} (${percent(r.minDown / Math.max(1, s.price), 1)}). ${s.price >= H.insuredPriceCap ? `Homes at ${money(H.insuredPriceCap)} or more need 20% down.` : ""}`);
  if (s.amort === 30 && r.cmhcRate > 0 && !s.first) notes.push("A 30-year amortization with under 20% down is only for first-time buyers or new builds.");
  const dn = $("downNote"); dn.hidden = !notes.length; (dn.lastElementChild as HTMLElement).textContent = notes.join(" ");

  // Sensitivity grid
  const OFF = [-0.01, -0.005, 0, 0.005, 0.01], half = (i: number) => (i === 1 || i === 3 ? " half" : "");
  const sg = sensitivity(I, H, OFF);
  const cell = (g: number, me: boolean, extra = "") => `<td class="${Math.abs(g) < 1 ? "" : g > 0 ? "buy" : "rent"}${me ? " me" : ""}${extra}"><span class="w">${Math.abs(g) < 1 ? "Tie" : g > 0 ? "Buy" : "Rent"}</span><span class="a">${short(Math.abs(g))}</span></td>`;
  ($("grid") as HTMLTableElement).innerHTML = `<thead><tr><th class="row">Homes ↓</th><th colspan="5">Investments earn →</th></tr><tr><th></th>${sg.investReturn.map((v, i) => `<th class="${half(i).trim()}">${percent(v)}</th>`).join("")}</tr></thead><tbody>` +
    sg.homeGrowth.map((g, gi) => ({ g, gi })).reverse().map(({ g, gi }) => `<tr class="${half(gi).trim()}"><th class="row">${percent(g)}</th>${sg.gap[gi].map((v, ci) => cell(v, gi === 2 && ci === 2, half(ci))).join("")}</tr>`).join("") + "</tbody>";
  $("gdSub").textContent = `After ${yrs}. Your numbers are outlined.`;

  // Worksheet
  const rows: [string, string, number, boolean?][] = [
    ["1", `Down payment (${percent(s.downPct, 0)})`, r.downPayment],
    ["2", "Ontario land transfer tax", r.ontarioLtt],
    ...(s.toronto ? [["3", "Toronto land transfer tax (plus $115.89 registration fee)", r.torontoMltt + H.torontoAdminFee] as [string, string, number]] : []),
    ...(r.rebates ? [["4", "First-time buyer rebates", -r.rebates] as [string, string, number]] : []),
    ...(r.cmhcPst ? [["5", "8% Ontario sales tax on the CMHC premium (cash)", r.cmhcPst] as [string, string, number]] : []),
    ["6", "Legal, inspection and other closing costs", s.close],
    ["7", "Cash to buy, which the renter invests instead", r.upfront, true],
    ["8", `Mortgage${r.cmhcPremium ? `, incl. CMHC premium ${money(r.cmhcPremium)} (${percent(r.cmhcRate, 2)})` : ""}`, r.mortgage],
    ["9", `Monthly payment (${percent(s.rate, 2)}, ${s.amort} years)`, r.payment],
    ["10", `Home value after ${yrs} (${percent(s.homeGrowth)} a year)`, r.atHorizon.homeValue],
    ["11", "Mortgage left", -r.atHorizon.balance],
    ["12", "Cost of selling (5% + HST, legal)", -r.atHorizon.sellCost],
    ["13", "Owner's own investments (months when renting cost more)", r.atHorizon.buyerInvest],
    ["14", "Buy: what you walk away with", r.atHorizon.buy, true],
    ["15", `Rent: cash to buy + monthly differences, invested at ${percent(s.investReturn)}${s.taxed ? ", after tax on gains" : ", tax-free"}`, r.atHorizon.rent, true],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([, k, v, sum], i) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${i + 1}</td><td>${k}</td><td class="r">${money(v)}</td></tr>`).join("");

  // Slider labels
  $("downOut").textContent = `${percent(s.downPct, Math.abs(s.downPct * 100 - Math.round(s.downPct * 100)) > 0.05 ? 1 : 0)} · ${money(r.downPayment)}`;
  $("downHelp").textContent = r.cmhcRate ? `Under 20% down, CMHC insurance of ${percent(r.cmhcRate, 2)} (${money(r.cmhcPremium)}) is added to your mortgage.` : "20% or more down: no CMHC insurance.";
  $("yearsOut").textContent = yrs;
  $("rateOut").textContent = percent(s.rate, 2);
  $("renewalOut").textContent = Math.abs(s.renewal - s.rate) < 0.0001 ? "same" : percent(s.renewal, 2);
  $("hgOut").textContent = `${percent(s.homeGrowth)} a year`;
  $("irOut").textContent = percent(s.investReturn);
  $("rgOut").textContent = percent(s.rentGrowth);
  inp("priceR").value = String(clamp(s.price, 200000, 2500000));
  ["priceR", "down", "years", "rate", "renewal", "hg", "ir", "rg"].forEach((id) => setPct(inp(id)));
  $("salaryField").hidden = !(s.taxed || s.hackOn);
  $("salaryLbl").textContent = s.hackOn && !s.taxed ? "Your yearly salary, for the tax on rent" : s.hackOn ? "Your yearly salary, for the tax on rent and gains" : "Your yearly salary, for the tax on gains";
  $("hackBox").hidden = !s.hackOn;
  $("hackHelp").textContent = `We assume it sits empty ${percent(HR.vacancy, 0)} of the time, the ${s.units === "duplex" ? "rented half is 50%" : `suite is ${percent(HR.rentalShare.suite, 0)}`} of the home, and the profit is taxed at your ${percent(bracketRateAt(s.salary, R), 1)} tax rate (salary under "Rates, growth and running costs"). The house hack calculator has the full breakdown.`;
  ($("hackLink") as HTMLAnchorElement).href = `/house-hack-calculator/?city=${s.city || ""}&units=${s.units}&price=${Math.round(s.price)}&down=${(s.downPct * 100).toFixed(0)}&hackrent=${Math.round(s.hackRent)}&rent=${Math.round(s.rent)}&salary=${Math.round(s.salary)}`;
  const c = Hs.cities.find((x) => x.id === s.city);
  $("rentHelp").textContent = !c ? "Use the rent for the kind of home you'd live in. Renting a house usually costs more than an apartment."
    : c.rentBasis === "direct" ? `Filled in with ${c.name}'s average 3-bedroom apartment rent (${money(c.rent)}, ${c.rentAsOf}). If you'd rent a house instead, it usually costs more, so use the rent for the kind of home you'd live in.`
    : `Filled in with an estimate for a 3-bedroom apartment in ${c.name} (${money(c.rent)}): its 2-bedroom average of ${money(c.rent2)} (${c.rentAsOf}), raised by the ${Math.round((Hs.rent3Ratio.value - 1) * 100)}% more that 3-bedrooms cost across Ontario. Use your own figure if you have one.`;
  $("cityHelp").textContent = c ? `Typical home ${money(c.price)} (${c.priceArea}, ${c.priceAsOf}) and 3-bedroom apartment rent ${money(c.rent)}${c.rentBasis === "estimate" ? " (estimate)" : ""}. Property tax ${percent(c.propertyTaxRate, 3)}${c.taxYear < 2026 ? ` (${c.taxYear} rate)` : ""}. Change any of these to match yours.` : "Your own numbers.";
  $("nx1d").textContent = `Check whether lenders would approve a ${money(s.price)} home, and what's comfortable.`;
  ($("nx1a") as HTMLAnchorElement).href = `/how-much-mortgage-can-i-afford/?price=${Math.round(s.price)}&down=${Math.round(s.price * s.downPct)}${s.city ? `&city=${s.city}` : ""}`;

  renderCompare(s, r);

  if (opts.save !== false) {
    saveProfile(s);
    try { history.replaceState(null, "", location.pathname + new URL(shareUrl(s)).search); } catch { /* ignore */ }
  }
}

// ---------- compare A vs now ----------
function renderCompare(s: State, r: RentBuyResult) {
  let a: { s: State; label: string } | null = null;
  try { a = JSON.parse(localStorage.getItem(SCEN_KEY) || "null"); } catch { /* ignore */ }
  if (!a) { $("cmp").innerHTML = `<button class="om-btn ghost" type="button" id="keep">Keep these numbers as scenario A</button>`; return; }
  const ra = rentVsBuy(toInput({ ...DEFAULTS, ...a.s }), H);
  const line = (k: string, x: string, y: string) => `<tr><td>${k}</td><td class="r">${x}</td><td class="r">${y}</td></tr>`;
  const verdict = (q: RentBuyResult) => q.winner === "tie" ? "Tie" : `${q.winner === "buy" ? "Buy" : "Rent"} +${short(Math.abs(q.gap))}`;
  $("cmp").innerHTML = `<div class="om-sheet-scroll"><table class="om-sheet om-cost"><thead><tr><th></th><th class="r">Scenario A</th><th class="r">Now</th></tr></thead><tbody>` +
    line("Home price", money(a.s.price), money(s.price)) + line("Down payment", percent(a.s.downPct, 0), percent(s.downPct, 0)) + line("Rent", money(a.s.rent), money(s.rent)) +
    line("Mortgage rate", percent(a.s.rate, 2), percent(s.rate, 2)) + line("Years", String(a.s.years), String(s.years)) +
    `<tr class="sum"><td>Who's ahead</td><td class="r">${verdict(ra)}</td><td class="r">${verdict(r)}</td></tr>` +
    line("Break-even year", ra.breakEvenYear ? String(ra.breakEvenYear) : "Never", r.breakEvenYear ? String(r.breakEvenYear) : "Never") +
    `</tbody></table></div><div class="om-share" style="margin-top:8px"><button class="om-btn ghost" type="button" id="keep">Replace A with these numbers</button><button class="om-linkbtn" type="button" id="loadA">Go back to A</button></div>`;
}

export function initRentBuyPage() {
  const start = fromUrl() ?? loadProfile();
  if (start) writeForm(start);
  const moneyField = (id: string, clearCity = false) => { const el = inp(id); el.addEventListener("input", () => { const v = num(el.value); if (el.value.trim() !== "") el.value = v.toLocaleString("en-CA"); if (clearCity) showCity(""); render(); }); };
  moneyField("price"); moneyField("rent");
  inp("priceR").addEventListener("input", () => { inp("price").value = (+inp("priceR").value).toLocaleString("en-CA"); render(); });
  ["condo", "hins", "tins", "close", "salary"].forEach((id) => moneyField(id));
  ["ptax", "maint"].forEach((id) => inp(id).addEventListener("input", () => render()));
  ["down", "years", "rate", "hg", "ir", "rg"].forEach((id) => inp(id).addEventListener("input", () => {
    if (id === "rate" && renewalSame) inp("renewal").value = inp("rate").value;
    render();
  }));
  inp("renewal").addEventListener("input", () => { renewalSame = Math.abs(+inp("renewal").value - +inp("rate").value) < 0.0001; render(); });
  moneyField("hackRent");
  document.querySelectorAll('input[name="amort"], input[name="shelter"], input[name="where"], input[name="units"], #first, #hackOn').forEach((el) => el.addEventListener("change", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  const pick = (id: string) => { const c = Hs.cities.find((x) => x.id === id); if (!c) return; writeForm({ city: c.id, price: c.price, rent: c.rent, ptax: c.propertyTaxRate!, toronto: c.toronto }); render(); };
  $("cities").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (b) pick(b.dataset.city!); });
  $<HTMLSelectElement>("moreCity").addEventListener("change", (e) => { const v = (e.target as HTMLSelectElement).value; if (v) pick(v); else { showCity(""); render(); } });
  $("clear").addEventListener("click", () => {
    if (!clearProfile()) return;
    try { localStorage.removeItem(SCEN_KEY); } catch { /* ignore */ }
    writeForm(DEFAULTS); render({ save: false }); history.replaceState(null, "", location.pathname);
  });
  $("levers").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".try"); if (!b) return;
    levers[+b.dataset.l!]?.(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("cmp").addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.id === "keep") { try { localStorage.setItem(SCEN_KEY, JSON.stringify({ s: readForm(), label: "A" })); } catch { /* ignore */ } render({ save: false }); }
    if (t.id === "loadA") { try { const a = JSON.parse(localStorage.getItem(SCEN_KEY) || "null"); if (a) { writeForm(a.s); render(); } } catch { /* ignore */ } }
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
