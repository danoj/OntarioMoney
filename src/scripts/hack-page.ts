import rates from "../../data/rates-2027.json";
import { clearProfile } from "./clear-profile";
import type { RatesYear } from "../lib/calc/salary";
import { bracketRateAt } from "../lib/calc/rrsp-vs-tfsa";
import { rentVsBuy, type HousingRates, type RentBuyResult } from "../lib/calc/rent-vs-buy";
import type { HackRules, Units } from "../lib/calc/house-hack";
import type { StressTest } from "../lib/calc/affordability";
import { houseHackReport, minDownByUnits, hackGrid, hackFlip, incomeNeeded, type HackPageInput, type HackReport } from "../lib/calc/house-hack-report";
import { money, percent } from "../lib/site";
import { reformat } from "./money-input";

const Hs = rates.housing;
const H = Hs as unknown as HousingRates;
const D = Hs.defaults;
const HX = Hs.houseHack;
const HR = HX as unknown as HackRules;
const S = Hs.stressTest as StressTest;
const R = rates as unknown as RatesYear;
const PROFILE_KEY = "ontario-money-profile-v1";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
const fmt = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const UNIT_ID: Record<Units, string> = { suite: "uSuite", duplex: "uDuplex", triplex: "uTriplex" };
const WHAT: Record<Units, string> = { suite: "the suite", duplex: "the other half", triplex: "the other two units" };
const WHAT_CAP: Record<Units, string> = { suite: "Renting out the suite", duplex: "Renting out the other half", triplex: "Renting out the other two units" };

interface State {
  city: string; units: Units; price: number; downPct: number; hackRent: number; vacancy: number; share: number; salary: number;
  rent: number; years: number; toronto: boolean; first: boolean;
  rate: number; renewal: number; amort: number; homeGrowth: number; investReturn: number; rentGrowth: number;
  ptax: number; maint: number; hins: number; lins: number; xup: number; tins: number; close: number;
}
const C0 = Hs.cities[0];
/** Default rent for the rented part: a typical suite, or the city's average 2-bedroom apartment rent per rented unit. */
function unitRent(units: Units, cityId: string): number {
  const c = Hs.cities.find((x) => x.id === cityId);
  if (units === "suite" || !c) return units === "triplex" ? HX.suiteRentDefault * 2 : HX.suiteRentDefault;
  return Math.round(c.rent2 * (units === "triplex" ? 2 : 1));
}
const DEFAULTS: State = {
  city: C0.id, units: "suite", price: C0.price, downPct: D.downPct, hackRent: HX.suiteRentDefault, vacancy: HX.vacancy, share: HX.rentalShare.suite,
  salary: 75000, rent: C0.rent, years: D.years, toronto: C0.toronto, first: false,
  rate: Hs.mortgageRate.rate, renewal: Hs.mortgageRate.rate, amort: D.amortYears, homeGrowth: D.homeGrowth, investReturn: D.investReturn,
  rentGrowth: D.rentGrowth, ptax: C0.propertyTaxRate!, maint: D.maintenancePct, hins: D.homeInsurance, lins: HX.landlordInsurance, xup: HX.extraUpkeep,
  tins: D.tenantInsurance, close: D.closingCosts,
};

function readForm(): State {
  const pressed = document.querySelector<HTMLButtonElement>('#cities button[aria-pressed="true"]');
  return {
    city: pressed?.dataset.city ?? $<HTMLSelectElement>("moreCity").value,
    units: inp("uTriplex").checked ? "triplex" : inp("uDuplex").checked ? "duplex" : "suite",
    price: num(inp("price").value), downPct: +inp("down").value, hackRent: num(inp("hackRent").value), vacancy: +inp("vac").value, share: +inp("share").value,
    salary: num(inp("salary").value), rent: num(inp("rent").value), years: +inp("years").value, toronto: inp("toronto").checked, first: inp("first").checked,
    rate: +inp("rate").value, renewal: +inp("renewal").value, amort: inp("a30").checked ? 30 : 25,
    homeGrowth: +inp("hg").value, investReturn: +inp("ir").value, rentGrowth: +inp("rg").value,
    ptax: num(inp("ptax").value) / 100, maint: num(inp("maint").value) / 100,
    hins: num(inp("hins").value), lins: num(inp("lins").value), xup: num(inp("xup").value), tins: num(inp("tins").value), close: num(inp("close").value),
  };
}
function showCity(id: string) {
  document.querySelectorAll<HTMLButtonElement>("#cities button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.city === id)));
  const sel = $<HTMLSelectElement>("moreCity"); const c = Hs.cities.find((x) => x.id === id);
  sel.value = c && !c.featured ? id : "";
}
function writeForm(s: Partial<State>) {
  if (s.city !== undefined) showCity(s.city);
  if (s.units != null) inp(UNIT_ID[s.units] ?? "uSuite").checked = true;
  if (s.price != null) inp("price").value = fmt(s.price) || "0";
  if (s.downPct != null) inp("down").value = String(clamp(s.downPct, 0.05, 0.5));
  if (s.hackRent != null) inp("hackRent").value = fmt(s.hackRent) || "0";
  if (s.vacancy != null) inp("vac").value = String(clamp(s.vacancy, 0, 0.3));
  if (s.share != null) inp("share").value = String(clamp(s.share, 0.1, 0.8));
  if (s.salary != null) inp("salary").value = fmt(s.salary);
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
  for (const k of ["hins", "lins", "xup", "tins", "close"] as const) if (s[k] != null) inp(k).value = fmt(s[k]!) || "0";
  const moreKeys: (keyof State)[] = ["rate", "renewal", "amort", "homeGrowth", "investReturn", "rentGrowth", "maint", "hins", "lins", "xup", "tins", "close"];
  if (moreKeys.some((k) => s[k] != null && s[k] !== DEFAULTS[k])) ($("more") as HTMLDetailsElement).open = true;
}
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");

function toInput(s: State): HackPageInput {
  return {
    price: s.price, downPct: s.downPct, rate: s.rate, renewalRate: s.renewal, amortYears: s.amort, rent: s.rent,
    homeGrowth: s.homeGrowth, investReturn: s.investReturn, rentGrowth: s.rentGrowth, years: s.years,
    propertyTaxRate: s.ptax, maintenancePct: s.maint, homeInsurance: s.hins, condoFees: 0, tenantInsurance: s.tins,
    costGrowth: D.costGrowth, closingCosts: s.close, sellingPct: D.sellingPct, sellingFixed: D.sellingFixed,
    firstTimeBuyer: s.first, toronto: s.toronto, marginalRate: bracketRateAt(s.salary, R),
    hack: { units: s.units, rent: s.hackRent, vacancy: s.vacancy, share: s.share, extraCosts: s.lins + s.xup, rules: HR },
  };
}

// ---------- share link + shared profile ----------
const PCT = new Set<keyof State>(["downPct", "vacancy", "share", "rate", "renewal", "homeGrowth", "investReturn", "rentGrowth", "ptax", "maint"]);
const BOOL = new Set<keyof State>(["toronto", "first"]);
const STR = new Set<keyof State>(["city", "units"]);
const KEYS: [keyof State, string][] = [["city", "city"], ["units", "units"], ["price", "price"], ["downPct", "down"], ["hackRent", "hackrent"], ["vacancy", "vacancy"],
  ["share", "share"], ["salary", "salary"], ["rent", "rent"], ["years", "years"], ["toronto", "toronto"], ["first", "first"],
  ["rate", "rate"], ["renewal", "renewal"], ["amort", "amort"], ["homeGrowth", "homegrowth"], ["investReturn", "return"], ["rentGrowth", "rentgrowth"],
  ["ptax", "ptax"], ["maint", "upkeep"], ["hins", "homeins"], ["lins", "landlordins"], ["xup", "extraupkeep"], ["tins", "tenantins"], ["close", "closing"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search); if (!KEYS.some(([, p]) => q.has(p))) return null;
  const s: Record<string, unknown> = {};
  for (const [k, p] of KEYS) {
    if (!q.has(p)) continue;
    const v = q.get(p)!;
    s[k] = STR.has(k) ? v : BOOL.has(k) ? v === "1" : PCT.has(k) ? num(v) / 100 : num(v);
  }
  if (s.units && !["suite", "duplex", "triplex"].includes(s.units as string)) delete s.units;
  // P5 passes the down payment in dollars
  if (q.has("down") && num(q.get("down")) > 100 && s.price) s.downPct = num(q.get("down")) / (s.price as number);
  const c = Hs.cities.find((x) => x.id === s.city);
  if (c) Object.assign(s, { price: s.price ?? c.price, rent: s.rent ?? c.rent, ptax: s.ptax ?? c.propertyTaxRate, toronto: s.toronto ?? c.toronto });
  if (s.units && s.share == null) s.share = HR.rentalShare[s.units as Units];
  if (s.units && s.hackRent == null) s.hackRent = unitRent(s.units as Units, (s.city as string) ?? "");
  return s as Partial<State>;
}
function shareUrl(s: State) {
  const q = new URLSearchParams();
  for (const [k, p] of KEYS) {
    const v = s[k];
    if (v === DEFAULTS[k] && !["price", "city", "units", "hackRent"].includes(k)) continue;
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
    const s: Partial<State> = { ...(p.houseHack ?? {}) };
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
    const { price, rent, salary, city, ...rest } = s;
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...prev, version: 1, homePrice: price, downPayment: Math.round(price * s.downPct), rent: rent === Hs.cities.find((x) => x.id === city)?.rent ? undefined : rent, salary, city: city || prev.city, firstTimeBuyer: s.first, houseHack: rest }));
  } catch { /* storage blocked: the page still works */ }
}

// ---------- charts ----------
function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
function short(v: number) { const a = Math.abs(v), sg = v < 0 ? "−" : ""; return a >= 1e6 ? sg + "$" + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M" : a >= 10000 ? sg + "$" + Math.round(a / 1000) + "k" : sg + money(a); }

const STEP_NAME: Record<string, string> = { payment: "Mortgage", propertyTax: "Property tax", insurance: "Insurance", maintenance: "Upkeep", condo: "Condo fees", extra: "Rental costs", rent: "Rent in", tax: "Tax on rent" };
function waterfall(r: HackReport) {
  const svg = $("fall");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), small = W < 480, Ht = small ? 240 : 260, pl = 6, pr = 6, pt = 22, pb = small ? 44 : 40;
  svg.setAttribute("viewBox", `0 0 ${W} ${Ht}`);
  type Bar = { k: string; v: number; a: number; b: number; kind: "add" | "use" | "tot" };
  let run = 0;
  // On a phone, the running costs share one bar so the labels fit.
  const steps = small ? [
    ...r.steps.filter((st) => st.key === "payment"),
    { key: "Other costs", amount: r.steps.filter((st) => !["payment", "rent", "tax"].includes(st.key)).reduce((t, st) => t + st.amount, 0) },
    ...r.steps.filter((st) => st.key === "rent" || st.key === "tax"),
  ] : r.steps;
  const bars: Bar[] = steps.map((st) => { const a = run; run += st.amount; return { k: STEP_NAME[st.key] ?? st.key, v: st.amount, a, b: run, kind: st.amount < 0 ? "use" : "add" }; });
  bars.push({ k: r.outAfter < 0 ? "You gain" : "You pay", v: r.outAfter, a: 0, b: r.outAfter, kind: "tot" });
  const lo = Math.min(0, ...bars.map((b) => Math.min(b.a, b.b))), hi = Math.max(1, ...bars.map((b) => Math.max(b.a, b.b)));
  const y = (v: number) => pt + (1 - (v - lo) / (hi - lo)) * (Ht - pt - pb);
  const n = bars.length, slot = (W - pl - pr) / n, bw = Math.min(64, slot * 0.66);
  let g = `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}"/>`;
  bars.forEach((b, i) => {
    const cx = pl + slot * (i + 0.5), x0 = cx - bw / 2;
    const top = y(Math.max(b.a, b.b)), h = Math.max(2, Math.abs(y(b.a) - y(b.b)));
    const cls = b.kind === "tot" ? (b.v < 0 ? "tot" : "pay") : b.kind;
    g += `<rect class="${cls}" x="${x0.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3"/>`;
    if (i < n - 1 && bars[i + 1].kind !== "tot") g += `<line class="link" x1="${(x0 + bw).toFixed(1)}" x2="${(cx + slot - bw / 2).toFixed(1)}" y1="${y(b.b)}" y2="${y(b.b)}"/>`;
    const sign = b.kind === "tot" ? "" : b.v >= 0 ? "+" : "−";
    g += `<text class="v" x="${cx}" y="${(top - 6).toFixed(1)}" text-anchor="middle">${sign}${small && Math.abs(b.v) >= 1000 ? "$" + (Math.abs(b.v) / 1000).toFixed(1) + "k" : short(Math.abs(b.v))}</text>`;
    const words = b.k.split(" "), half = Math.ceil(words.length / 2);
    const two = words.length > 1 && (small || b.k.length > 9);
    g += `<text class="k" x="${cx}" y="${Ht - pb + 16}" text-anchor="middle">${two ? words.slice(0, half).join(" ") : b.k}${two ? `<tspan x="${cx}" dy="13">${words.slice(half).join(" ")}</tspan>` : ""}</text>`;
  });
  svg.innerHTML = `<desc id="fallDesc">Month one: ${bars.map((b) => `${b.k} ${money(b.v)}`).join(", ")}.</desc>` + g;
}

function chart(rep: HackReport, s: State) {
  const r = rep.plain, rh = rep.hack, svg = $("lines");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), Ht = W < 480 ? 240 : 300, pl = 48, pr = W < 480 ? 92 : 118, pt = 18, pb = 34;
  svg.setAttribute("viewBox", `0 0 ${W} ${Ht}`);
  const n = Math.max(s.years, Math.min(30, Math.max(rh.breakEvenYear ?? 0, r.breakEvenYear ?? 0) + 2), 10);
  const P = r.rows.slice(0, n + 1), PH = rh.rows.slice(0, n + 1);
  const vals = [...P.flatMap((p) => [p.buy, p.rent]), ...PH.map((p) => p.buy)];
  const lo0 = Math.min(0, ...vals), hi0 = Math.max(1, ...vals);
  const step = niceStep((hi0 - lo0) / 4), yMin = Math.floor(lo0 / step) * step, yMax = Math.ceil(hi0 / step) * step;
  const x = (i: number) => pl + (i / n) * (W - pl - pr);
  const y = (v: number) => pt + (1 - (v - yMin) / (yMax - yMin)) * (Ht - pt - pb);
  const path = (rows: typeof P, k: "buy" | "rent") => rows.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join("");
  let g = "";
  for (let v = yMin; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  const ticks = [0, Math.round(n / 3), Math.round((2 * n) / 3), n].filter((v, i, a) => a.indexOf(v) === i);
  for (const t of ticks) g += `<text class="ax" x="${x(t)}" y="${Ht - 10}" text-anchor="middle">${t === 0 ? "Today" : `Year ${t}`}</text>`;
  g += `<line class="hz" x1="${x(s.years)}" x2="${x(s.years)}" y1="${pt}" y2="${Ht - pb}"/><text class="hzt" x="${x(s.years) + (s.years > n * 0.8 ? -6 : 6)}" y="${pt + 10}" text-anchor="${s.years > n * 0.8 ? "end" : "start"}">You stay ${s.years} yr</text>`;
  g += `<path class="ln l1" d="${path(P, "buy")}"/><path class="ln l2 is-on" d="${path(P, "rent")}"/><path class="ln l4 is-on" d="${path(PH, "buy")}"/>`;
  const be = rh.breakEvenYear;
  if (be && be <= n) {
    const a = PH[be - 1], b = PH[be];
    const da = a.buy - a.rent, db = b.buy - b.rent, f = da === db ? 1 : da / (da - db);
    const cx = x(be - 1 + f), cy = y(a.buy + (b.buy - a.buy) * f);
    g += `<circle class="xo" cx="${cx}" cy="${cy}" r="5"/><text class="xot" x="${cx}" y="${cy + 20}" text-anchor="middle">Beats renting</text>`;
  }
  const lbl = { suite: "Buy + suite", duplex: "Buy + rent half", triplex: "Buy + 2 units" }[s.units];
  const ends = [
    { lbl: "Buy, live alone", cls: "l1", on: false, v: P[n].buy, yy: y(P[n].buy) },
    { lbl: "Rent + invest", cls: "l2", on: true, v: P[n].rent, yy: y(P[n].rent) },
    { lbl, cls: "l4", on: true, v: PH[n].buy, yy: y(PH[n].buy) },
  ].sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 30) ends[i].yy = ends[i - 1].yy + 30;
  for (const e of ends) g += `<circle class="dt ${e.cls}" cx="${x(n)}" cy="${y(e.v)}" r="4"/><text class="lb ${e.cls}${e.on ? " is-on" : ""}" x="${x(n) + 10}" y="${e.yy}"><tspan class="n">${short(e.v)}</tspan><tspan x="${x(n) + 10}" dy="13" class="s">${e.lbl}</tspan></text>`;
  svg.innerHTML = `<desc id="linesDesc">Wealth if you cashed out, by year. After ${s.years} years: buying and renting part out ${money(rh.atHorizon.buy)}, buying alone ${money(r.atHorizon.buy)}, renting and investing ${money(r.atHorizon.rent)}.</desc>` + g;
}

// ---------- render ----------
let levers: (() => void)[] = [];
let renewalSame = true;
function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  const I = toInput(s);
  const rep = houseHackReport(I, H);
  const { plain, hack } = rep;
  const yrs = plural(s.years, "year");
  const what = WHAT[s.units];

  // Hero
  if (rep.outAfter >= 0) {
    $("heroLead").textContent = `${WHAT_CAP[s.units]} cuts what you pay each month to`;
    $("heroVal").textContent = money(rep.outAfter);
    $("heroSub").textContent = `from ${money(rep.outBefore)}.`;
  } else {
    $("heroLead").textContent = `${WHAT_CAP[s.units]} covers all your costs and leaves you`;
    $("heroVal").textContent = money(-rep.outAfter);
    $("heroSub").textContent = `extra, instead of paying ${money(rep.outBefore)}.`;
  }
  $("pinLbl").textContent = "Your cost after rent";
  $("pinVal").textContent = money(rep.outAfter) + "/mo";
  $("duo").innerHTML = `<div><span class="k">Without the rent</span><span class="v">${money(rep.outBefore)}</span></div><div class="is-on"><span class="k">With the rent</span><span class="v">${money(rep.outAfter)}</span></div><div><span class="k">Rent covers</span><span class="v">${percent(rep.rentCover, 0)}</span><span class="k">of the mortgage payment</span></div>`;
  const hb = hack.breakEvenYear, pb = plain.breakEvenYear;
  const hg = hack.atHorizon.buy - hack.atHorizon.rent;
  $("plain1").textContent = hg >= 0
    ? `After ${yrs}, buying and renting out ${what} leaves you ${money(hg)} richer than renting and investing${hb ? `; it pulls ahead in year ${hb}` : ""}.`
    : `After ${yrs}, renting and investing still comes out ${money(-hg)} ahead, even with ${what} rented${hb ? `. Buying with a tenant catches up in year ${hb}` : ""}.`;
  $("plain2").textContent = `Without a tenant, buying ${pb ? `catches up with renting in year ${pb}` : "never catches up with renting in 30 years"}. The rent ${hb && (!pb || hb < pb) ? `moves that ${pb ? `${pb - hb} ${pb - hb === 1 ? "year" : "years"} sooner` : `to year ${hb}`}` : hb === pb ? "doesn't change the year, but adds " + money(hack.atHorizon.buy - plain.atHorizon.buy) + " by year " + s.years : "isn't enough to change that"}.`;

  // Stats
  $("stKeep").textContent = money(rep.year.keep);
  $("stKeepP").textContent = "a year, after empty months, costs and tax";
  $("stBe").textContent = hb ? `Year ${hb}` : "Never";
  $("stBeP").textContent = `with a tenant; ${pb ? `year ${pb}` : "never"} without`;
  $("stCash").textContent = money(hack.upfront);
  $("stCashP").textContent = `${money(hack.downPayment)} down plus ${money(hack.upfront - hack.downPayment)} in taxes and fees`;

  waterfall(rep);
  chart(rep, s);

  // Down payment by unit count
  const md = minDownByUnits(s.price, H, HR);
  $("unitsHelp").innerHTML = `Minimum down on a ${money(s.price)} home: ${s.price >= H.insuredPriceCap ? `20% (${money(md.suite)}) whatever the units, at ${money(H.insuredPriceCap)} or more` : `<b>${money(md.suite)}</b> with a suite or as a duplex, <b>${money(md.triplex)}</b> as a triplex (flat 10%)`}. You must live in one of the units.`;
  $("downOut").textContent = `${percent(s.downPct, Math.abs(s.downPct * 100 - Math.round(s.downPct * 100)) > 0.05 ? 1 : 0)} · ${money(hack.downPayment)}`;
  $("downHelp").textContent = hack.cmhcRate ? `Under 20% down, CMHC insurance of ${percent(hack.cmhcRate, 2)} (${money(hack.cmhcPremium)}) is added to your mortgage.` : "20% or more down: no CMHC insurance.";
  const notes: string[] = [];
  if (rep.downTooLow) notes.push(`The minimum down payment on a ${money(s.price)} ${s.units === "triplex" ? "triplex is 10%" : "home"}: ${money(rep.minDown)}. Move the down payment slider up to at least ${percent(Math.ceil(rep.minDown / Math.max(1, s.price) * 100) / 100, 0)}.`);
  if (s.amort === 30 && hack.cmhcRate > 0 && !s.first) notes.push("A 30-year amortization with under 20% down is only for first-time buyers or new builds.");
  const dn = $("downNote"); dn.hidden = !notes.length; (dn.lastElementChild as HTMLElement).textContent = notes.join(" ");

  // What flips it
  const Ls: { if: string; then: string; up: boolean; why: string; act: () => void }[] = [];
  const winsNow = hg >= 0;
  const fr = hackFlip(I, H, "rent");
  if (fr != null) {
    const v = Math.ceil(fr / 25) * 25 + (winsNow ? -50 : 25);
    Ls.push({ if: winsNow ? `Rent below ${money(Math.ceil(fr / 25) * 25)}` : `Rent above ${money(Math.ceil(fr / 25) * 25)}`, then: winsNow ? "Renting wins" : "Buying wins", up: !winsNow,
      why: `You'd charge ${money(s.hackRent)}. That's where buying with a tenant and renting tie after ${yrs}.`, act: () => writeForm({ hackRent: Math.max(0, v) }) });
  } else Ls.push({ if: winsNow ? "Even with no rent at all" : "Even at double the rent", then: winsNow ? "Buying still wins" : "Renting still wins", up: winsNow,
    why: winsNow ? "Buying comes out ahead here without a tenant." : "The rent alone can't close the gap at these numbers.", act: () => writeForm({ hackRent: winsNow ? 0 : s.hackRent * 2 }) });
  const fv = hackFlip(I, H, "vacancy");
  if (fv != null && fv <= 0.5) Ls.push({ if: winsNow ? `Empty more than ${percent(fv, 0)} of the year` : `Empty less than ${percent(fv, 0)} of the year`, then: winsNow ? "Renting wins" : "Buying wins", up: !winsNow,
    why: `About ${Math.round(fv * 12 * 10) / 10} months a year. You assumed ${percent(s.vacancy, 0)}.`, act: () => writeForm({ vacancy: clamp(fv + (winsNow ? 0.01 : -0.01), 0, 0.3) }) });
  else Ls.push({ if: "Empty a quarter of the year", then: (() => { const z = rentVsBuy({ ...I, hack: { ...I.hack, vacancy: 0.25 } }, H); const d = z.atHorizon.buy - z.atHorizon.rent; return `${d >= 0 ? "Buying" : "Renting"} ahead ${short(Math.abs(d))}`; })(), up: false,
    why: winsNow ? "Even long gaps between tenants don't flip it." : "Vacancy isn't what holds it back.", act: () => writeForm({ vacancy: 0.25 }) });
  const shock = Math.min(0.09, s.rate + 0.02);
  const rs = rentVsBuy({ ...I, renewalRate: shock }, H);
  const out6 = rs.renewalPayment - hack.payment;
  Ls.push({ if: `Rates rise to ${percent(shock, 2)} at renewal`, then: `${rs.atHorizon.buy >= rs.atHorizon.rent ? "Buying" : "Renting"} ahead ${short(Math.abs(rs.atHorizon.buy - rs.atHorizon.rent))}`, up: rs.atHorizon.buy >= rs.atHorizon.rent,
    why: `Your payment goes up ${money(out6)} a month in year 6. The rent cushions it.`, act: () => writeForm({ renewal: shock }) });
  levers = Ls.map((l) => l.act);
  $("levers").innerHTML = Ls.slice(0, 3).map((l, i) => `<div class="om-lever"><span class="if">${l.if}</span><span class="then${l.up ? " up" : ""}">${l.then}</span><span class="why">${l.why}</span><button class="try" type="button" data-l="${i}">Try it</button></div>`).join("");

  // Rent × vacancy grid
  const rents = [0.7, 0.85, 1, 1.15, 1.3].map((m) => Math.round(s.hackRent * m / 25) * 25);
  const vacs = s.vacancy > 0 ? [0, s.vacancy, Math.min(1, s.vacancy + 0.05), Math.min(1, s.vacancy + 0.1), Math.min(1, s.vacancy + 0.2)] : [0, 0.05, 0.1, 0.15, 0.25];
  const meCol = s.vacancy > 0 ? 1 : 0;
  const gd = hackGrid(I, H, rents, vacs);
  const half = (i: number) => (i === 1 || i === 3 ? " half" : "");
  const hcol = (i: number) => (meCol === 1 ? (i === 2 || i === 4 ? " half" : "") : half(i));
  const cell = (g: number, me: boolean, extra = "") => `<td class="${Math.abs(g) < 1 ? "" : g > 0 ? "buy" : "rent"}${me ? " me" : ""}${extra}"><span class="w">${Math.abs(g) < 1 ? "Tie" : g > 0 ? "Buy" : "Rent"}</span><span class="a">${short(Math.abs(g))}</span></td>`;
  ($("grid") as HTMLTableElement).innerHTML = `<thead><tr><th class="row">Rent ↓</th><th colspan="5">Empty part of the year →</th></tr><tr><th></th>${vacs.map((v, i) => `<th class="${hcol(i).trim()}">${percent(v, v * 100 % 1 ? 1 : 0)}</th>`).join("")}</tr></thead><tbody>` +
    rents.map((rv, ri) => ({ rv, ri })).reverse().map(({ rv, ri }) => `<tr class="${half(ri).trim()}"><th class="row">${money(rv)}</th>${gd.gap[ri].map((v, ci) => cell(v, ri === 2 && ci === meCol, hcol(ci))).join("")}</tr>`).join("") + "</tbody>";
  $("gdSub").textContent = `Buy with a tenant vs rent and invest, after ${yrs}. Your numbers are outlined.`;

  // Qualifying
  const q = incomeNeeded({ down: hack.downPayment, debts: 0, propertyTaxRate: s.ptax, heat: D.heat, condoFees: 0, rate: s.rate, amortYears: s.amort, comfortPct: D.comfortPct,
    closingCosts: s.close, firstTimeBuyer: s.first, toronto: s.toronto }, s.price, s.hackRent, s.units, HR, H, S);
  const qrow = (k: string, v: number | null, note = "", cls = "") => `<tr class="${cls}"><td>${k}${note ? `<br><span class="om-help">${note}</span>` : ""}</td><td class="r">${v == null ? "—" : money(Math.ceil(v / 100) * 100)}</td></tr>`;
  const capPct = s.units === "triplex" ? HR.addBackMax.multiUnit : HR.addBackMax.twoUnit;
  ($("qual") as HTMLTableElement).tBodies[0].innerHTML = rep.downTooLow
    ? `<tr><td>Raise the down payment to at least ${money(rep.minDown)} first. Lenders won't look at income until it meets the minimum.</td><td></td></tr>`
    : qrow("Without the rent", q.without, "No debts besides the mortgage") +
      qrow("Counting the rent, careful", q.careful, `Half the rent added to your income. Accepted by every insurer.`, "sum") +
      qrow("Some lenders may allow", q.generous, `Up to ${percent(capPct, 0)} of rent added to income (CMHC's cap for ${s.units === "triplex" ? "3 to 4" : "2"} units), or half the rent taken off your costs`);
  $("qualHelp").textContent = !rep.downTooLow && q.without != null && q.careful != null
    ? `Counting the rent, a lender wants about ${money(Math.round((q.without - q.careful) / 100) * 100)} a year less household income (stress-tested at ${percent(Math.max(s.rate + S.buffer, S.floor), 2)}). Each lender has its own rule; confirm with your broker.`
    : "";
  ($("qualLink") as HTMLAnchorElement).href = `/how-much-mortgage-can-i-afford/?price=${Math.round(s.price)}&down=${Math.round(hack.downPayment)}&hack=1&units=${s.units}&hackrent=${Math.round(s.hackRent)}${s.city ? `&city=${s.city}` : ""}`;

  // Tax table (T776)
  const y = rep.year;
  const t = (k: string, v: number, cls = "", note = "") => `<tr class="${cls}"><td>${k}${note ? `<br><span class="om-help">${note}</span>` : ""}</td><td class="r">${money(v)}</td></tr>`;
  ($("t776") as HTMLTableElement).tBodies[0].innerHTML =
    t("Rent charged", y.gross) + t("Less empty months", -y.vacancyLoss, "", `${percent(s.vacancy, 1)} of the year`) +
    t("Rent collected", y.gross - y.vacancyLoss, "sum") +
    t(`Mortgage interest × ${percent(s.share, 0)}`, -y.interest) + t(`Property tax × ${percent(s.share, 0)}`, -y.propertyTax) +
    t(`Home insurance × ${percent(s.share, 0)}`, -y.insurance) + t(`Upkeep × ${percent(s.share, 0)}`, -y.maintenance) +
    (y.extra ? t("Rental-only costs (insurance top-up, extra wear)", -y.extra) : "") +
    t(y.netIncome >= 0 ? "Rental profit you report" : "Rental loss (not used against your other income)", y.netIncome, "sum") +
    t(`Tax at your ${percent(I.marginalRate!, 2)} rate`, -y.tax) +
    t("What the rent saves you in a year", y.keep, "sum", "Rent collected, less rental-only costs and tax");

  // Worksheet
  const rows: [string, string, number, boolean?][] = [
    ["1", `Down payment (${percent(s.downPct, 0)})`, hack.downPayment],
    ["2", "Land transfer tax, less rebates", hack.landTransferTax],
    ...(hack.cmhcPst ? [["3", "8% Ontario sales tax on the CMHC premium (cash)", hack.cmhcPst] as [string, string, number]] : []),
    ["4", "Legal, inspection and other closing costs", s.close],
    ["5", "Cash to buy", hack.upfront, true],
    ["6", `Mortgage${hack.cmhcPremium ? `, incl. CMHC premium ${money(hack.cmhcPremium)}` : ""}`, hack.mortgage],
    ["7", `Monthly payment (${percent(s.rate, 2)}, ${s.amort} years)`, hack.payment],
    ["8", "Monthly cost of owning, before rent", rep.outBefore, true],
    ["9", `Rent collected (${money(s.hackRent)} less ${percent(s.vacancy, 1)} empty)`, -rep.rentCollected],
    ["10", "Rental-only costs", s.lins + s.xup],
    ["11", "Tax on the rental profit", rep.year.tax / 12],
    ["12", "Monthly cost after rent", rep.outAfter, true],
    ["13", `Buy with a tenant: what you'd walk away with after ${yrs}`, hack.atHorizon.buy, true],
    ["14", "Buy and live alone", plain.atHorizon.buy],
    ["15", `Rent at ${money(s.rent)} and invest at ${percent(s.investReturn)}`, plain.atHorizon.rent],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([ln, k, v, sum]) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${ln}</td><td>${k}</td><td class="r">${money(v)}</td></tr>`).join("");

  // Labels
  $("hackRentLbl").firstChild!.textContent = s.units === "suite" ? "Rent you'd charge for the suite " : s.units === "duplex" ? "Rent you'd charge for the other half " : "Rent you'd charge for both other units, together ";
  const c = Hs.cities.find((x) => x.id === s.city);
  $("hackRentHelp").textContent = s.units === "suite"
    ? "A guess for a basement suite. Check listings near you; suites rent for less than apartments."
    : c ? `Filled in with ${c.name}'s average 2-bedroom apartment rent (${money(c.rent2)}, ${c.rentAsOf})${s.units === "triplex" ? " for each unit" : ""}. Check listings for the actual units.` : "Check listings for similar units nearby.";
  $("rentHelp").textContent = c ? `Used only for the rent-or-buy comparison. ${c.name}'s average 3-bedroom apartment rent${c.rentBasis === "estimate" ? " (estimate)" : ""}, ${c.rentAsOf}.` : "Used only for the rent-or-buy comparison.";
  $("cityHelp").textContent = c ? `Typical home ${money(c.price)} (${c.priceArea}, ${c.priceAsOf}); homes with a legal suite or a duplex often cost more. Property tax ${percent(c.propertyTaxRate, 3)}. Change anything to match yours.` : "Your own numbers.";
  $("salaryHelp").textContent = `Your next dollar is taxed at ${percent(I.marginalRate!, 2)} (${rates.taxYear} federal + Ontario). Rental profit is added to your income.`;
  $("vacOut").textContent = `${percent(s.vacancy, s.vacancy * 100 % 1 ? 1 : 0)} of the year`;
  $("shareOut").textContent = percent(s.share, 0);
  $("yearsOut").textContent = yrs;
  $("rateOut").textContent = percent(s.rate, 2);
  $("renewalOut").textContent = Math.abs(s.renewal - s.rate) < 0.0001 ? "same" : percent(s.renewal, 2);
  $("hgOut").textContent = `${percent(s.homeGrowth)} a year`;
  $("irOut").textContent = percent(s.investReturn);
  $("rgOut").textContent = percent(s.rentGrowth);
  inp("priceR").value = String(clamp(s.price, 200000, 2500000));
  inp("hackRentR").value = String(clamp(s.hackRent, 0, 6000));
  ["priceR", "down", "hackRentR", "vac", "share", "years", "rate", "renewal", "hg", "ir", "rg"].forEach((id) => setPct(inp(id)));
  ($("nx1") as HTMLAnchorElement).href = ($("qualLink") as HTMLAnchorElement).href;
  ($("nx2") as HTMLAnchorElement).href = `/mortgage-payment-calculator/?price=${Math.round(s.price)}&downamt=${Math.round(hack.downPayment)}${s.city ? `&city=${s.city}` : ""}`;
  ($("nx3") as HTMLAnchorElement).href = `/rent-vs-buy/?city=${s.city || ""}&price=${Math.round(s.price)}&rent=${Math.round(s.rent)}&down=${(s.downPct * 100).toFixed(0)}${s.units !== "triplex" ? `&hack=1&units=${s.units}&hackrent=${Math.round(s.hackRent)}` : ""}`;

  if (opts.save !== false) {
    saveProfile(s);
    try { history.replaceState(null, "", location.pathname + new URL(shareUrl(s)).search); } catch { /* ignore */ }
  }
}

export function initHackPage() {
  const start = fromUrl() ?? loadProfile();
  let rentTyped = !!(start && start.hackRent != null && start.hackRent !== unitRent((start.units ?? "suite") as Units, start.city ?? ""));
  if (start) writeForm(start);
  const moneyField = (id: string, after?: () => void) => { const el = inp(id); el.addEventListener("input", () => { const v = num(el.value); reformat(el); after?.(); render(); }); };
  moneyField("price", () => showCity("")); moneyField("rent"); moneyField("hackRent", () => { rentTyped = true; }); moneyField("salary");
  ["hins", "lins", "xup", "tins", "close"].forEach((id) => moneyField(id));
  inp("priceR").addEventListener("input", () => { inp("price").value = (+inp("priceR").value).toLocaleString("en-CA"); render(); });
  inp("hackRentR").addEventListener("input", () => { rentTyped = true; inp("hackRent").value = (+inp("hackRentR").value).toLocaleString("en-CA"); render(); });
  ["ptax", "maint"].forEach((id) => inp(id).addEventListener("input", () => render()));
  ["down", "vac", "share", "years", "rate", "hg", "ir", "rg"].forEach((id) => inp(id).addEventListener("input", () => {
    if (id === "rate" && renewalSame) inp("renewal").value = inp("rate").value;
    render();
  }));
  inp("renewal").addEventListener("input", () => { renewalSame = Math.abs(+inp("renewal").value - +inp("rate").value) < 0.0001; render(); });
  // Switching units resets the rental share and the suggested rent; the down payment rises to the new minimum if needed.
  // A rent the person typed is kept (scaled when the number of rented units changes).
  const rentedUnits = (u: Units) => (u === "triplex" ? 2 : 1);
  let lastUnits = readForm().units;
  document.querySelectorAll('input[name="units"]').forEach((el) => el.addEventListener("change", () => {
    const s = readForm();
    const md = minDownByUnits(s.price, H, HR)[s.units];
    const hackRent = rentTyped ? Math.round(s.hackRent * rentedUnits(s.units) / rentedUnits(lastUnits)) : unitRent(s.units, s.city);
    lastUnits = s.units;
    writeForm({ share: HR.rentalShare[s.units], hackRent, ...(s.downPct * s.price + 0.5 < md ? { downPct: Math.ceil(md / Math.max(1, s.price) * 100) / 100 } : {}) });
    render();
  }));
  document.querySelectorAll('input[name="amort"], input[name="where"], #first').forEach((el) => el.addEventListener("change", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  const pick = (id: string) => {
    const c = Hs.cities.find((x) => x.id === id); if (!c) return;
    const units = readForm().units;
    writeForm({ city: c.id, price: c.price, rent: c.rent, ptax: c.propertyTaxRate!, toronto: c.toronto, ...(rentTyped ? {} : { hackRent: unitRent(units, c.id) }) }); render();
  };
  $("cities").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (b) pick(b.dataset.city!); });
  $<HTMLSelectElement>("moreCity").addEventListener("change", (e) => { const v = (e.target as HTMLSelectElement).value; if (v) pick(v); else { showCity(""); render(); } });
  $("clear").addEventListener("click", () => {
    if (!clearProfile()) return;
    rentTyped = false; lastUnits = DEFAULTS.units;
    writeForm(DEFAULTS); render({ save: false }); history.replaceState(null, "", location.pathname);
  });
  $("levers").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".try"); if (!b) return;
    levers[+b.dataset.l!]?.(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("shareLink").addEventListener("click", async () => {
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
