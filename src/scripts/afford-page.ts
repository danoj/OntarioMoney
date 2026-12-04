import rates from "../../data/rates-2026.json";
import { clearProfile } from "./clear-profile";
import type { HousingRates } from "../lib/calc/rent-vs-buy";
import { affordability, checkPrice, whatItTakes, sensitivity, hackCareful, hackMostGenerous, rentNeeded, type AffordInput, type AffordResult, type StressTest } from "../lib/calc/affordability";
import type { HackRules, Units } from "../lib/calc/house-hack";
import { formatDate, money, percent } from "../lib/site";

const Hs = rates.housing;
const H = Hs as unknown as HousingRates;
const S = Hs.stressTest as StressTest;
const D = Hs.defaults;
const HR = Hs.houseHack as unknown as HackRules;
const UNIT_NAME: Record<Units, string> = { suite: "a suite", duplex: "half a duplex", triplex: "two units of a triplex" };
const PROFILE_KEY = "ontario-money-profile-v1";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
const fmt = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const floor100 = (n: number) => Math.floor(n / 100) * 100;
const short = (v: number) => { const a = Math.abs(v); return a >= 1e6 ? "$" + (a / 1e6).toFixed(2).replace(/0$/, "") + "M" : "$" + Math.round(a / 1000) + "k"; };

interface State {
  city: string; income: number; co: number; down: number; debts: number; rate: number; first: boolean; comfort: number;
  amort: number; ptax: number; heat: number; condo: number; close: number; toronto: boolean; target: number;
  hackOn: boolean; units: Units; hackRent: number;
}
const C0 = Hs.cities[0];
const DEFAULTS: State = {
  city: C0.id, income: 100000, co: 0, down: 100000, debts: 0, rate: Hs.mortgageRate.rate, first: false, comfort: D.comfortPct,
  amort: D.amortYears, ptax: C0.propertyTaxRate!, heat: D.heat, condo: 0, close: D.closingCosts, toronto: C0.toronto, target: C0.price,
  hackOn: false, units: "suite", hackRent: HR.defaultRent,
};
let toronto = DEFAULTS.toronto;

function readForm(): State {
  const pressed = document.querySelector<HTMLButtonElement>('#cities button[aria-pressed="true"]');
  return {
    city: pressed?.dataset.city ?? $<HTMLSelectElement>("moreCity").value,
    income: num(inp("income").value), co: num(inp("co").value), down: num(inp("down").value), debts: num(inp("debts").value),
    rate: +inp("rate").value, first: inp("first").checked, comfort: +inp("comfort").value, amort: inp("a30").checked ? 30 : 25,
    ptax: num(inp("ptax").value) / 100, heat: num(inp("heat").value), condo: num(inp("condo").value), close: num(inp("close").value),
    toronto, target: num(inp("target").value),
    hackOn: inp("hackOn").checked, units: (document.querySelector<HTMLInputElement>('input[name="units"]:checked')?.value ?? "suite") as Units, hackRent: num(inp("hackRent").value),
  };
}
function showCity(id: string) {
  document.querySelectorAll<HTMLButtonElement>("#cities button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.city === id)));
  const sel = $<HTMLSelectElement>("moreCity"); const c = Hs.cities.find((x) => x.id === id);
  sel.value = c && !c.featured ? id : "";
}
function writeForm(s: Partial<State>) {
  if (s.city !== undefined) showCity(s.city);
  if (s.income != null) inp("income").value = fmt(s.income) || "0";
  if (s.co != null) inp("co").value = fmt(s.co);
  if (s.down != null) inp("down").value = fmt(s.down) || "0";
  if (s.debts != null) inp("debts").value = fmt(s.debts);
  if (s.rate != null) inp("rate").value = String(clamp(s.rate, 0.02, 0.08));
  if (s.first != null) inp("first").checked = s.first;
  if (s.comfort != null) inp("comfort").value = String(clamp(s.comfort, 0.25, 0.39));
  if (s.amort != null) inp(s.amort === 30 ? "a30" : "a25").checked = true;
  if (s.ptax != null) inp("ptax").value = (s.ptax * 100).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  if (s.heat != null) inp("heat").value = fmt(s.heat) || "0";
  if (s.condo != null) inp("condo").value = fmt(s.condo);
  if (s.close != null) inp("close").value = fmt(s.close) || "0";
  if (s.toronto != null) toronto = s.toronto;
  if (s.target != null) inp("target").value = fmt(s.target) || "0";
  if (s.hackOn != null) inp("hackOn").checked = s.hackOn;
  if (s.units != null) inp({ suite: "uSuite", duplex: "uDuplex", triplex: "uTriplex" }[s.units] ?? "uSuite").checked = true;
  if (s.hackRent != null) inp("hackRent").value = fmt(s.hackRent) || "0";
  const moreKeys: (keyof State)[] = ["amort", "heat", "condo", "close"];
  if (moreKeys.some((k) => s[k] != null && s[k] !== DEFAULTS[k])) ($("more") as HTMLDetailsElement).open = true;
}
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");

function toInput(s: State): AffordInput {
  return {
    income: s.income + s.co, down: s.down, debts: s.debts, propertyTaxRate: s.ptax, heat: s.heat, condoFees: s.condo, rate: s.rate,
    amortYears: s.amort, comfortPct: s.comfort, closingCosts: s.close, firstTimeBuyer: s.first, toronto: s.toronto,
    hack: s.hackOn ? hackCareful(s.hackRent, s.units, HR) : undefined,
  };
}

// ---------- share link + shared profile ----------
const PCT = new Set<keyof State>(["rate", "comfort", "ptax"]);
const BOOL = new Set<keyof State>(["first", "toronto", "hackOn"]);
const STR = new Set<keyof State>(["city", "units"]);
const KEYS: [keyof State, string][] = [["city", "city"], ["income", "income"], ["co", "coincome"], ["down", "down"], ["debts", "debts"], ["rate", "rate"],
  ["first", "first"], ["comfort", "comfort"], ["amort", "amort"], ["ptax", "ptax"], ["heat", "heat"], ["condo", "condo"], ["close", "closing"],
  ["toronto", "toronto"], ["target", "price"], ["hackOn", "hack"], ["units", "units"], ["hackRent", "hackrent"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!KEYS.some(([, p]) => q.has(p)) && !q.has("salary")) return null;
  const s: Record<string, unknown> = {};
  if (q.has("salary")) s.income = num(q.get("salary"));
  for (const [k, p] of KEYS) {
    if (!q.has(p)) continue;
    const v = q.get(p)!;
    s[k] = STR.has(k) ? v : BOOL.has(k) ? v === "1" : PCT.has(k) ? num(v) / 100 : num(v);
  }
  const c = Hs.cities.find((x) => x.id === s.city);
  if (c) Object.assign(s, { ptax: s.ptax ?? c.propertyTaxRate, toronto: s.toronto ?? c.toronto });
  return s as Partial<State>;
}
function shareUrl(s: State) {
  const q = new URLSearchParams();
  for (const [k, p] of KEYS) {
    const v = s[k];
    if (v === DEFAULTS[k] && !["income", "down", "city", "price"].includes(k)) continue;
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
    const s: Partial<State> = { ...(p.affordability ?? {}) };
    if (p.salary) s.income = p.salary;
    if (p.downPayment) s.down = p.downPayment;
    if (p.homePrice) s.target = p.homePrice;
    const c = Hs.cities.find((x) => x.id === p.city);
    if (c) Object.assign(s, { city: c.id, ptax: c.propertyTaxRate, toronto: c.toronto });
    if (p.firstTimeBuyer != null) s.first = !!p.firstTimeBuyer;
    return Object.keys(s).length ? s : null;
  } catch { return null; }
}
function saveProfile(s: State, r: AffordResult) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    const { down, target, city, ...rest } = s;
    const next = { ...prev, version: 1, downPayment: down, homePrice: target, city: city || prev.city, maxPrice: r.maxPrice, mortgageRate: s.rate, firstTimeBuyer: s.first, affordability: rest };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
  } catch { /* storage blocked: the page still works */ }
}

// ---------- render ----------
const LIMIT = {
  gds: { name: "Housing costs", tag: "GDS, up to 39%", hero: "Your housing costs are what stop you." },
  tds: { name: "All your debts", tag: "TDS, up to 44%", hero: "Your other debts are what stop you." },
  down: { name: "Down payment rules", tag: "5%, 10% or 20%", hero: "Your down payment is what stops you." },
};
let levers: (() => void)[] = [];

function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  const I = toInput(s);
  const r = affordability(I, H, S);
  const m = r.atMax;
  const maxP = floor100(r.maxPrice), comfP = floor100(r.comfortPrice);
  const qr = percent(r.qualRate, 2);

  $("heroMax").textContent = money(maxP);
  $("heroSub").textContent = I.income ? LIMIT[r.limit].hero : "Add your income to see what lenders would approve.";
  $("pinVal").textContent = money(maxP);
  const hackOn = !!I.hack;
  const rPlain = hackOn ? affordability({ ...I, hack: undefined }, H, S) : r;
  const most = hackOn ? hackMostGenerous({ ...I, hack: undefined }, s.hackRent, s.units, HR, H, S) : null;
  const duo = $("duo"); duo.classList.toggle("om-duo3", hackOn);
  duo.innerHTML = hackOn
    ? `<div class="is-on"><span class="k">With the rent</span><span class="v">${money(maxP)}</span></div><div><span class="k">Without it</span><span class="v">${money(floor100(rPlain.maxPrice))}</span></div><div><span class="k">Comfortable (${percent(s.comfort, 0)})</span><span class="v">${money(comfP)}</span></div>`
    : `<div class="is-on"><span class="k">Lender maximum</span><span class="v">${money(maxP)}</span></div><div><span class="k">Comfortable (${percent(s.comfort, 0)})</span><span class="v">${money(comfP)}</span></div>`;
  const p3 = $("plain3"); p3.hidden = !hackOn;
  if (hackOn) p3.textContent = s.hackRent > 0
    ? `Renting out ${UNIT_NAME[s.units]} for ${money(s.hackRent)} adds ${money(floor100(r.maxPrice - rPlain.maxPrice))}. We count half the rent as extra income (${money(s.hackRent * HR.carefulAddBack * 12)} a year), the careful way. Some lenders allow up to ${money(floor100(most!.r.maxPrice))} by ${most!.method === "offset" ? "taking half the rent off your housing costs" : `counting ${s.units === "triplex" ? "half" : "all"} of the rent as income`}. Confirm with your broker.`
    : "Add the monthly rent you'd charge.";
  $("plain1").textContent = m.loan > 0
    ? `That's a ${money(m.mortgage)} mortgage${m.cmhcPremium ? `, including ${money(m.cmhcPremium)} of CMHC insurance` : ""}. At ${percent(s.rate, 2)} it costs ${money(m.payment)} a month, but lenders check you could pay ${money(m.qualPayment)} at ${qr}.`
    : "Your down payment covers the whole price, so there's no mortgage to test.";
  $("plain2").textContent = r.comfortPrice < r.maxPrice
    ? `To keep housing under ${percent(s.comfort, 0)} of your income${I.hack?.addBackIncome ? " (counting half the rent)" : ""}, look at homes up to ${money(comfP)}. That's ${money(r.atComfort.housingActual)} a month for the mortgage, property tax and heat.`
    : `At ${percent(s.comfort, 0)} of your income, comfortable and the lender maximum are the same.`;

  $("stQr").textContent = qr;
  $("stQrP").textContent = s.rate + S.buffer >= S.floor ? "your rate + 2%" : "the 5.25% floor (higher than your rate + 2%)";
  $("stPay").textContent = money(m.payment);
  $("stPayP").textContent = `a month at ${percent(s.rate, 2)}, plus ${money(m.propertyTax)} property tax`;
  $("stCash").textContent = money(m.cashToClose);
  $("stCashP").textContent = `${money(Math.min(s.down, m.price))} down plus ${money(m.cashToClose - Math.min(s.down, m.price))} in taxes and fees`;

  // What limits you: three bars, the shortest one wins.
  const items = (["gds", "tds", "down"] as const).map((k) => ({ k, v: k === "gds" ? r.maxByGds : k === "tds" ? r.maxByTds : r.maxByDown }));
  const top = Math.max(...items.map((x) => Math.min(x.v, 20_000_000)), 1);
  const why = {
    gds: `Mortgage at ${qr}, property tax, heat${s.condo ? " and half your condo fees" : ""} can take up to 39% of ${money(I.income)}${hackOn && s.hackRent ? ` (your income plus half the rent)` : ""}.`,
    tds: s.debts ? `The same, plus your ${money(s.debts)} a month of other debts, can take up to 44%.` : "The same plus other debts can take up to 44%. You have none, so this allows more.",
    down: `${money(s.down)} down covers a home up to ${money(r.maxByDown)}${r.maxByDown >= H.insuredPriceCap ? " at 20% down" : r.maxByDown === H.insuredPriceCap - 1 ? ` (just under ${money(H.insuredPriceCap)}, where 20% is needed)` : ""}.`,
  };
  $("limits").innerHTML = items.map(({ k, v }) => `<div class="row${k === r.limit ? " is-limit" : ""}"><div class="hd"><span class="n">${LIMIT[k].name} <span class="t">${LIMIT[k].tag}</span></span><span class="v">${v >= 20_000_000 ? "no limit" : money(floor100(v))}</span></div><div class="bar"><i style="width:${(Math.min(v, top) / top * 100).toFixed(1)}%"></i></div><span class="w">${k === r.limit ? "<strong>This is your limit.</strong> " : ""}${why[k]}</span></div>`).join("");

  // Notes: the 20% cliff and the 30-year rule.
  const next = checkPrice(r.maxPrice + 1, I, H, S);
  const cliff = r.limit !== "down" && m.cmhcRate === 0 && next.cmhcRate > 0;
  const cn = $("cliffNote"); cn.hidden = !cliff;
  if (cliff) (cn.lastElementChild as HTMLElement).textContent = `Your maximum stops where your down payment is exactly 20%. A dollar more and CMHC insurance (${percent(next.cmhcRate, 2)} of the loan) is added, which pushes the payment over the limit. More income or more down payment both get you past it.`;
  const warns: string[] = [];
  if (s.amort === 30 && m.cmhcRate > 0 && !s.first) warns.push("With under 20% down, a 30-year amortization is only for first-time buyers and new builds. Tick first-time buyer, or choose 25 years.");
  if (s.down < 5000 && I.income) warns.push("Every purchase needs at least 5% down.");
  const wn = $("warnNote"); wn.hidden = !warns.length; (wn.lastElementChild as HTMLElement).textContent = warns.join(" ");

  // Can I buy this home?
  const T = s.target, c = checkPrice(T, I, H, S);
  const room = r.maxPrice - T;
  $("tVerdict").innerHTML = !T ? "Enter a price." : c.ok
    ? `<strong class="yes">Yes.</strong> Lenders would approve a ${money(T)} home, with ${money(floor100(room))} to spare.${T > r.comfortPrice ? ` It's above your comfortable ${money(comfP)}, though.` : " It's within your comfortable range too."}`
    : `<strong class="no">Not yet.</strong> A ${money(T)} home is ${money(Math.ceil((T - r.maxPrice) / 100) * 100)} over your maximum.`;
  const gauge = (k: string, label: string, v: number, cap: number, ok: boolean, note: string) => {
    const scale = 0.6, w = Math.min(v, scale) / scale * 100;
    return `<div class="g${ok ? "" : " over"}"><div class="hd"><span>${label}</span><span class="v">${isFinite(v) ? percent(v, 1) : "—"} <span class="t">of ${percent(cap, 0)}</span></span></div><div class="bar" data-k="${k}"><i style="width:${w.toFixed(1)}%"></i><b style="left:${(cap / scale * 100).toFixed(1)}%"></b></div><span class="w">${note}</span></div>`;
  };
  $("gauges").innerHTML = T ? gauge("gds", "Housing costs (GDS)", c.gds, S.gdsMax, c.gdsOk, `${money(c.gdsCosts)} a month at the ${qr} stress-test rate, of ${money((I.income + (I.hack?.addBackIncome ?? 0)) / 12)} monthly income${I.hack?.addBackIncome ? " (with half the rent)" : ""}.`)
    + gauge("tds", "All debts (TDS)", c.tds, S.tdsMax, c.tdsOk, `${money(c.gdsCosts + s.debts)} a month with your other debts.`)
    + `<div class="g${c.downOk ? "" : " over"}"><div class="hd"><span>Down payment</span><span class="v">${money(Math.min(s.down, T))} <span class="t">of ${money(c.minDown)} minimum</span></span></div><span class="w">${c.downOk ? (c.cmhcRate ? `Under 20% down: CMHC insurance of ${money(c.cmhcPremium)} is added to the mortgage.` : "20% or more down: no CMHC insurance.") : T >= H.insuredPriceCap ? `Homes at ${money(H.insuredPriceCap)} or more need 20% down.` : hackOn && s.units === "triplex" ? "Below the minimum: a triplex needs 10% down." : "Below the minimum: 5% of the first $500,000 and 10% of the rest."}</span></div>` : "";

  // What would it take?
  const Ls: { if: string; then: string; why: string; act: (() => void) | null }[] = [];
  if (T && !c.ok) {
    const w = whatItTakes(T, I, H, S);
    if (w.income != null) Ls.push({ if: "More income", then: `+${money(Math.ceil((w.income - I.income) / 1000) * 1000)} a year`, why: `A household income of ${money(Math.ceil(w.income / 1000) * 1000)}.${s.co ? "" : " A co-signer's income counts too."}`, act: () => writeForm({ income: Math.ceil(w.income! / 1000) * 1000 - s.co }) });
    if (w.down != null) Ls.push({ if: "A bigger down payment", then: `+${money(Math.ceil((w.down - s.down) / 1000) * 1000)}`, why: `${money(Math.ceil(w.down / 1000) * 1000)} down in total. It shrinks the loan${c.cmhcRate ? " and can cut the CMHC premium" : ""}.`, act: () => writeForm({ down: Math.ceil(w.down! / 1000) * 1000 }) });
    if (w.debts != null && s.debts > 0) Ls.push({ if: "Pay down other debts", then: w.debts > 0 ? `To ${money(w.debts)} a month` : "Clear them", why: `From ${money(s.debts)} a month today. Your housing costs already fit.`, act: () => writeForm({ debts: w.debts! }) });
    else if (s.debts > 0 && c.downOk && !c.gdsOk) Ls.push({ if: "Pay down other debts", then: "Not enough", why: "Housing costs alone are over 39%, so clearing debts won't do it.", act: null });
    if (w.rate != null) Ls.push({ if: "A lower rate", then: percent(w.rate, 2), why: `Instead of ${percent(s.rate, 2)}. Lenders would test you at ${percent(Math.max(w.rate + S.buffer, S.floor), 2)}.`, act: () => writeForm({ rate: w.rate! }) });
    else if (c.downOk) Ls.push({ if: "A lower rate", then: "Won't help enough", why: "Even a very low rate is tested at the 5.25% floor.", act: null });
  }
  // Fourth lever: rent out part of it.
  if (T && !c.ok && hackOn) {
    const need = rentNeeded(T, { ...I, hack: undefined }, s.units, HR, H, S);
    if (need != null && need > s.hackRent && need <= Math.max(5000, s.hackRent * 2)) Ls.push({ if: `Rent out ${UNIT_NAME[s.units]}`, then: `${money(need)} a month`, why: `Instead of ${money(s.hackRent)}, with half counted as income.`, act: () => writeForm({ hackRent: need }) });
  } else if (!hackOn && I.income && T && !c.ok) {
    const units: Units = "suite", rent = HR.defaultRent;
    const rh = affordability({ ...I, hack: hackCareful(rent, units, HR) }, H, S);
    const gain = floor100(rh.maxPrice - r.maxPrice);
    if (gain > 0) Ls.push({ if: "Rent out a suite", then: `+${money(gain)} max price`, why: `At ${money(rent)} a month rent, with half counted as income.${T && !c.ok && rh.maxPrice >= T ? ` That's enough for ${money(T)}.` : ""}`, act: () => writeForm({ hackOn: true, units, hackRent: rent }) });
  }
  levers = Ls.map((l) => l.act ?? (() => {}));
  $("wtH").hidden = !Ls.length;
  $("levers").classList.toggle("four", Ls.length === 4);
  $("levers").innerHTML = Ls.map((l, i) => `<div class="om-lever"><span class="if">${l.if}</span><span class="then${l.act ? " up" : ""}">${l.then}</span><span class="why">${l.why}</span>${l.act ? `<button class="try" type="button" data-l="${i}">Try it</button>` : ""}</div>`).join("");

  // Sensitivity: income × rate → lender max. Green when it reaches the home you're looking at.
  const step = I.income >= 150000 ? 20000 : 10000;
  const IO = [-2 * step, -step, 0, step, 2 * step], RO = [-0.01, -0.005, 0, 0.005, 0.01];
  const g = sensitivity(I, H, S, IO, RO);
  const half = (i: number) => (i === 1 || i === 3 ? "half" : "");
  ($("grid") as HTMLTableElement).innerHTML = `<thead><tr><th class="row">Income ↓</th><th colspan="5">Mortgage rate →</th></tr><tr><th></th>${g.rates.map((v, i) => `<th class="${half(i)}">${percent(v, 2)}</th>`).join("")}</tr></thead><tbody>` +
    g.incomes.map((inc, ri) => ({ inc, ri })).reverse().map(({ inc, ri }) => `<tr class="${half(ri)}"><th class="row">${short(inc)}</th>${g.price[ri].map((p, ci) => `<td class="${T && p >= T ? "buy" : ""}${ri === 2 && ci === 2 ? " me" : ""} ${half(ci)}"><span class="a">${short(p)}</span></td>`).join("")}</tr>`).join("") + "</tbody>";
  $("gdSub").textContent = T ? `Lender maximum. Green reaches ${short(T)}. Yours is outlined.` : "Lender maximum. Your numbers are outlined.";

  // Worksheet at the maximum price
  const inc = I.income / 12;
  const rows: [string, string, string, boolean?][] = [
    ["1", `Household income${s.co ? ` (${money(s.income)} + ${money(s.co)})` : ""}, per month`, money(inc)],
    ["2", "Maximum home price", money(m.price), true],
    ["3", "Down payment", money(Math.min(s.down, m.price))],
    ["4", `Mortgage${m.cmhcPremium ? `, incl. CMHC premium ${money(m.cmhcPremium)} (${percent(m.cmhcRate, 2)})` : ""}`, money(m.mortgage)],
    ["5", `Stress-test payment at ${qr}, ${s.amort} years`, money(m.qualPayment)],
    ["6", `Property tax (${percent(s.ptax, 3)} a year)`, money(m.propertyTax)],
    ["7", "Heating", money(s.heat)],
    ...(s.condo ? [["8", "Half of condo fees", money(s.condo / 2)] as [string, string, string]] : []),
    ["9", `Housing costs (GDS): ${percent(m.gds, 1)} of income, limit 39%`, money(m.gdsCosts), true],
    ["10", "Other debts", money(s.debts)],
    ["11", `All debts (TDS): ${percent(m.tds, 1)} of income, limit 44%`, money(m.gdsCosts + s.debts), true],
    ["12", `Your real payment at ${percent(s.rate, 2)}`, money(m.payment)],
    ["13", `Land transfer tax${s.toronto ? " (Ontario + Toronto, incl. fee)" : ""}${s.first ? " after first-time rebates" : ""}`, money(m.landTransferTax)],
    ...(m.cmhcPst ? [["14", "8% Ontario sales tax on the CMHC premium (cash)", money(m.cmhcPst)] as [string, string, string]] : []),
    ["15", "Legal, inspection and other closing costs", money(s.close)],
    ["16", "Cash to close", money(m.cashToClose), true],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([, k, v, sum], i) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${i + 1}</td><td>${k}</td><td class="r">${v}</td></tr>`).join("");

  // Labels and sliders
  $("rateOut").textContent = percent(s.rate, 2);
  $("rateHelp").textContent = `Default is the ${Hs.mortgageRate.label} rate on ${formatDate(Hs.mortgageRate.asOf)}. Lenders test you at ${qr}.`;
  $("comfortOut").textContent = percent(s.comfort, 0);
  $("hackBox").hidden = !s.hackOn;
  ($("hackLink") as HTMLAnchorElement).href = `/house-hack-calculator/?city=${s.city || ""}&units=${s.units}&price=${Math.round(s.target)}&down=${Math.round(s.down)}&hackrent=${Math.round(s.hackRent)}`;
  $("hackHelp").textContent = s.units === "triplex"
    ? "A triplex needs at least 10% down. Lenders count up to half the rent from the other two units."
    : "We count half the rent as income. On a home with two units, CMHC lets lenders count all of it.";
  inp("incomeR").value = String(clamp(s.income, 30000, 400000));
  inp("downR").value = String(clamp(s.down, 5000, 600000));
  inp("targetR").value = String(clamp(s.target, 200000, 2500000));
  ["incomeR", "downR", "targetR", "rate", "comfort"].forEach((id) => setPct(inp(id)));
  const cc = Hs.cities.find((x) => x.id === s.city);
  $("cityHelp").textContent = cc ? `Property tax in ${cc.name}: ${percent(cc.propertyTaxRate!, 3)} of the home's value a year${cc.taxYear < 2026 ? ` (${cc.taxYear} rate)` : ""}.${cc.toronto ? " Toronto adds its own land transfer tax." : ""}` : `Your own property tax rate${s.toronto ? ", with Toronto's land transfer tax" : ""}.`;
  $("nx1d").textContent = `See whether buying a ${money(T || maxP)} home beats renting and investing.`;
  ($("nx1") as HTMLAnchorElement).href = `/rent-vs-buy/?price=${Math.round(T || maxP)}&down=${(Math.min(50, Math.max(5, (s.down / Math.max(1, T || maxP)) * 100))).toFixed(3)}${cc ? `&city=${cc.id}&rent=${cc.rent}` : ""}`;

  if (opts.save !== false) {
    saveProfile(s, r);
    try { history.replaceState(null, "", location.pathname + new URL(shareUrl(s)).search); } catch { /* ignore */ }
  }
}

export function initAffordPage() {
  const u = fromUrl(), pr = loadProfile();
  const start = u || pr ? { ...(pr ?? {}), ...(u ?? {}) } : null;
  if (start) writeForm(start);
  const moneyField = (id: string, slider?: string) => {
    const el = inp(id);
    el.addEventListener("input", () => { const v = num(el.value); if (el.value.trim() !== "") el.value = v.toLocaleString("en-CA"); render(); });
    if (slider) inp(slider).addEventListener("input", () => { el.value = (+inp(slider).value).toLocaleString("en-CA"); render(); });
  };
  moneyField("income", "incomeR"); moneyField("down", "downR"); moneyField("target", "targetR");
  ["co", "debts", "heat", "condo", "close"].forEach((id) => moneyField(id));
  inp("ptax").addEventListener("input", () => { showCity(""); render(); });
  ["rate", "comfort"].forEach((id) => inp(id).addEventListener("input", () => render()));
  moneyField("hackRent");
  document.querySelectorAll('input[name="amort"], input[name="units"], #first, #hackOn').forEach((el) => el.addEventListener("change", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  const pick = (id: string) => { const c = Hs.cities.find((x) => x.id === id); if (!c) return; writeForm({ city: c.id, ptax: c.propertyTaxRate!, toronto: c.toronto, target: c.price }); render(); };
  $("cities").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (b) pick(b.dataset.city!); });
  $<HTMLSelectElement>("moreCity").addEventListener("change", (e) => { const v = (e.target as HTMLSelectElement).value; if (v) pick(v); });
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
  render({ save: !!start });
}
