import {
  costOfLiving, summarize, inputFor, estimates, defaultType, sqftFor, households, dwellingTypes, GROUP_LABELS, propertyTaxYear,
  type ColInput, type HouseholdKind, type Line, type GroupId, type Ctx, type DwellingType, type DwellingSize,
} from "../lib/calc/cost-of-living";
import { salaryAfterTax, type RatesYear } from "../lib/calc/salary";
import rates from "../../data/rates-2026.json";
import { money } from "../lib/site";
import { reformat } from "./money-input";

const PROFILE_KEY = "ontario-money-profile-v1";
const COLORS: Record<GroupId, string> = { housing: "var(--s2)", utilities: "var(--s3)", food: "var(--s1)", transport: "var(--s4)", childcare: "var(--s5)" };
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
const fmt = (n: number) => Math.round(n).toLocaleString("en-CA");
const radio = (id: string, on = true) => { ($(id) as HTMLInputElement).checked = on; };

interface Meta { kind: string; source: string; asOf: string }
interface Data { muni: { name: string; rate: number; year: number; avgDwelling: number; standard: number }; ctx: Ctx; meta: Record<string, Meta> }
const D: Data = JSON.parse($("colData").textContent!);

interface State {
  hh: HouseholdKind; ten: "rent" | "own"; ga: "car" | "transit"; as: "typical" | "standard" | "custom"; assessed: number;
  type: DwellingType | null; size: DwellingSize; sqft: number | null;
  price: number | null; gasPrice: number | null; litres: number | null; edits: Record<string, number>;
}
const fresh = (): State => ({ hh: "couple", ten: "rent", ga: "car", as: "typical", assessed: 0, type: null, size: "average", sqft: null, price: null, gasPrice: null, litres: null, edits: {} });
let S = fresh();
const HH_HELP: Record<HouseholdKind, string> = { single: "One adult, one car.", couple: "Two adults, two cars.", family: "Two adults and two kids, two cars, one child in licensed child care." };

const dtype = (): DwellingType => S.type ?? defaultType(S.hh);
const sqft = (): number => S.sqft ?? sqftFor(dtype(), S.size);
const persons = () => households[S.hh].adults + households[S.hh].kids;

function input(): ColInput {
  const i = inputFor(D.ctx, { hh: S.hh, type: dtype(), sqft: sqft(), tenure: S.ten, getAround: S.ga, mode: S.as === "standard" ? "standard" : "typical" });
  if (S.as === "custom") i.assessedValue = S.assessed;
  if (S.price != null) i.homePrice = S.price;
  if (S.gasPrice != null) i.gasPrice = S.gasPrice;
  if (S.litres != null) i.litres = S.litres;
  return i;
}
function lines(): { base: Line[]; shown: Line[]; inp: ColInput } {
  const inp = input();
  const base = costOfLiving(inp).lines;
  const shown = base.map((l) => (S.edits[l.id] != null ? { ...l, month: S.edits[l.id] } : l));
  return { base, shown, inp };
}

function how(inp: ColInput): string {
  const e = estimates(dtype(), sqft(), persons());
  return S.as === "typical"
    ? `${money(D.muni.avgDwelling)} for an average home in ${D.muni.name} × ${(e.valueFactor * e.sizeFactor).toFixed(2)} (${e.work.value}) = ${money(inp.assessedValue)} assessed`
    : S.as === "standard" ? `A set ${money(D.muni.standard)} assessed value, the same in every city, so cities compare like for like` : `Your own assessed value`;
}
const field = (inner: string) => `<div class="om-field" style="margin-top:8px">${inner}</div>`;
function working(id: string, inp: ColInput): string {
  const e = estimates(dtype(), sqft(), persons());
  const d = (inner: string) => `<details><summary>Show the working</summary>${inner}</details>`;
  switch (id) {
    case "propertyTax": {
      return d(field(`<label for="w_asmt">Assessed value (2016 base, not today's price)</label><div class="om-money"><input class="om-input" id="w_asmt" inputmode="numeric" autocomplete="off" value="${fmt(inp.assessedValue)}" /></div><span class="om-help"><span id="w_how">${how(inp)}</span>.<br>Tax: ${(D.muni.rate * 100).toFixed(3)}% × ${money(inp.assessedValue)} ÷ 12 = <span id="w_ptax">${money(propertyTaxYear(inp.taxRate, inp.assessedValue) / 12)}</span> a month.</span>`));
    }
    case "mortgage": return d(field(`<label for="w_price">Home price</label><div class="om-money"><input class="om-input" id="w_price" inputmode="numeric" autocomplete="off" value="${inp.homePrice ? fmt(inp.homePrice) : ""}" /></div><span class="om-help">${D.ctx.market ? `Average sold price for a ${dwellingTypes[dtype()].label.toLowerCase()}: ${money(D.ctx.market.pricesByType[dtype()])} (Nov 2026, see Methodology), × ${e.sizeFactor.toFixed(2)} for ${fmt(sqft())} sq ft against ${fmt(dwellingTypes[dtype()].sqft.average)} typical. ` : "Enter a price. "}20% down, ${(inp.mortgageRate * 100).toFixed(2)}%, ${inp.amortYears} years. For other terms use the <a href="/mortgage-payment-calculator/">mortgage calculator</a>.</span>`));
    case "gas": return d(field(`<label for="w_gp">Price per litre</label><div class="om-money"><input class="om-input" id="w_gp" inputmode="decimal" autocomplete="off" value="${inp.gasPrice.toFixed(2)}" /></div><label for="w_lt" style="margin-top:6px">Litres a month, per car</label><input class="om-input" id="w_lt" inputmode="numeric" autocomplete="off" value="${inp.litres}" /><span class="om-help">${inp.vehicles} car${inp.vehicles > 1 ? "s" : ""} × ${inp.litres} L × $${inp.gasPrice.toFixed(2)} = <span id="w_gas">${money(inp.gasPrice * inp.litres * inp.vehicles)}</span></span>`));
    case "heat": return d(`<p class="om-help" style="margin-top:6px">${e.work.heat}</p>`);
    case "electricity": return d(`<p class="om-help" style="margin-top:6px">${e.work.electricity}</p>`);
    case "water": return d(`<p class="om-help" style="margin-top:6px">${e.work.water}</p>`);
    case "condo": return d(`<p class="om-help" style="margin-top:6px">${e.work.condo}</p>`);
    case "maintenance": return d(`<p class="om-help" style="margin-top:6px">${(e.maintPct * 100).toFixed(1)}% of the price a year for ${dwellingTypes[dtype()].label.toLowerCase()}s: ${money(inp.homePrice)} × ${(e.maintPct * 100).toFixed(1)}% ÷ 12.</p>`);
    default: return "";
  }
}

let built = "";
function build() {
  const { shown, inp } = lines();
  const key = shown.map((l) => l.id).join(",") + S.hh + dtype() + sqft();
  if (key === built) return;
  built = key;
  const groups: GroupId[] = ["housing", "utilities", "food", "transport", "childcare"];
  $("lines").innerHTML = groups.map((g) => {
    const rows = shown.filter((l) => l.group === g);
    if (!rows.length) return "";
    return `<div class="col-group"><span>${GROUP_LABELS[g]}</span><span data-gt="${g}"></span></div>` + rows.map((l) => {
      const m = D.meta[l.id] ?? { kind: "estimate", source: "", asOf: "" };
      const tag = m.kind === "published" ? "Published" : m.kind === "data" ? "Data" : "Estimate";
      const blank = (l.id === "rent" && !inp.rent) || (l.id === "mortgage" && !inp.homePrice);
      return `<div class="col-row" data-id="${l.id}"><label class="nm" for="a_${l.id}">${l.label}</label><div class="om-money"><input class="om-input" id="a_${l.id}" data-line="${l.id}" inputmode="numeric" autocomplete="off" value="${blank ? "" : fmt(l.month)}" placeholder="${blank ? "enter" : ""}" /></div><div class="src"><span class="tag ${m.kind}">${tag}</span>${m.source}${m.asOf ? ` (${m.asOf})` : ""}</div>${working(l.id, inp)}</div>`;
    }).join("");
  }).join("");
}

function render() {
  build();
  const { shown, base, inp } = lines();
  const r = summarize(shown);
  const active = document.activeElement;
  shown.forEach((l, k) => {
    const el = document.getElementById("a_" + l.id) as HTMLInputElement | null;
    if (el && active !== el && S.edits[l.id] == null && !(el.value === "" && base[k].month === 0)) el.value = fmt(l.month);
  });
  const w = document.getElementById("w_asmt") as HTMLInputElement | null; if (w && active !== w) w.value = fmt(inp.assessedValue);
  const wp = document.getElementById("w_price") as HTMLInputElement | null; if (wp && active !== wp) wp.value = inp.homePrice ? fmt(inp.homePrice) : "";
  document.querySelectorAll<HTMLElement>("[data-gt]").forEach((el) => { const g = r.groups.find((x) => x.id === el.dataset.gt); el.textContent = g ? money(g.month) : ""; });
  $("heroMonth").textContent = money(r.month);
  $("pinVal").textContent = money(r.month);
  const who = S.hh === "single" ? "a single person" : S.hh === "couple" ? "a couple" : "a family of four";
  const home = dwellingTypes[dtype()].label.toLowerCase();
  $("heroSub").textContent = `that's ${money(r.year)} a year, for ${who} ${S.ten === "rent" ? "renting" : "owning"} ${/^[aeiou]/.test(home) ? "an" : "a"} ${home} of about ${fmt(sqft())} sq ft${S.ga === "car" ? " and driving" : " and taking transit"}.`;
  $("hhHelp").textContent = HH_HELP[S.hh];
  donut(r.groups, r.month);
  const wh = document.getElementById("w_how"); if (wh) wh.textContent = how(inp);
  const w1 = document.getElementById("w_ptax"); if (w1) w1.textContent = money(propertyTaxYear(inp.taxRate, inp.assessedValue) / 12);
  const w2 = document.getElementById("w_gas"); if (w2) w2.textContent = money(inp.gasPrice * inp.litres * inp.vehicles);
  $("asmtField").hidden = S.ten !== "own";
  $("asHelp").textContent = S.as === "typical"
    ? `Worked out for this home from ${D.muni.name}'s own filing: ${money(inp.assessedValue)}, on the 2016 base. Not today's price.`
    : S.as === "standard" ? `A set ${money(D.muni.standard)} on the 2016 base, the same in every city, for comparing.` : "Type the assessed value from your tax bill, under Property tax.";
  $("ptWork").textContent = `Working: ${(D.muni.rate * 100).toFixed(3)}% × ${money(inp.assessedValue)} = ${money(D.muni.rate * inp.assessedValue)} a year.`;
  takeHome(r.month);
  save();
}

function donut(groups: { id: GroupId; label: string; month: number; share: number }[], total: number) {
  const R = 54, C = 2 * Math.PI * R;
  let off = 0;
  const arcs = groups.map((g) => {
    const len = Math.max(0, g.share * C - (groups.length > 1 ? 1.5 : 0));
    const a = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${COLORS[g.id]}" stroke-width="24" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"><title>${g.label}: ${money(g.month)} a month (${Math.round(g.share * 100)}%)</title></circle>`;
    off += g.share * C;
    return a;
  }).join("");
  $("donut").innerHTML = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="var(--surface-2)" stroke-width="24"/>${arcs}<text x="70" y="68" text-anchor="middle" class="d-big">${money(total)}</text><text x="70" y="84" text-anchor="middle" class="d-sub">a month</text>`;
  $("legend").innerHTML = groups.map((g) => `<li><i style="background:${COLORS[g.id]}"></i><span>${g.label}</span><b>${money(g.month)}</b><em>${Math.round(g.share * 100)}%</em></li>`).join("");
}

function takeHome(monthly: number) {
  const el = $("takehome");
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (p && p.salary > 0) {
      const t = salaryAfterTax({ salary: p.salary }, rates as unknown as RatesYear).takeHome / 12;
      el.hidden = false;
      el.innerHTML = `On your saved ${money(p.salary)} salary you take home about <strong>${money(t)}</strong> a month. This lifestyle uses <strong>${Math.round((monthly / t) * 100)}%</strong> of it${monthly > t ? ", more than you take home" : ""}.`;
      return;
    }
  } catch { /* storage blocked */ }
  el.hidden = true;
}

function save() {
  try {
    const q = new URLSearchParams({ hh: S.hh, ten: S.ten, ga: S.ga, dt: dtype(), sq: String(Math.round(sqft())) });
    if (S.ten === "own") q.set("as", S.as);
    if (S.as === "custom") q.set("av", String(Math.round(S.assessed)));
    for (const [k, v] of Object.entries(S.edits)) q.set("e_" + k, String(Math.round(v)));
    history.replaceState(null, "", location.pathname + "?" + q.toString());
  } catch { /* ignore */ }
}
function syncControls() {
  radio({ single: "hhS", couple: "hhC", family: "hhF" }[S.hh]);
  radio(S.ten === "rent" ? "tRent" : "tOwn"); radio(S.ga === "car" ? "gCar" : "gTr");
  radio({ typical: "asT", standard: "asS", custom: "asC" }[S.as]);
  radio({ apartment: "dtA", townhouse: "dtT", house: "dtH" }[dtype()]);
  const t = dtype();
  const match = (Object.keys(dwellingTypes[t].sqft) as DwellingSize[]).find((k) => dwellingTypes[t].sqft[k] === sqft());
  (["dsS", "dsA", "dsL"] as const).forEach((id) => radio(id, false));
  if (match) radio({ small: "dsS", average: "dsA", large: "dsL" }[match]);
  const sq = $("sqft") as HTMLInputElement; if (document.activeElement !== sq) sq.value = fmt(sqft());
}
function fromUrl() {
  const q = new URLSearchParams(location.search);
  const hh = q.get("hh"); if (hh === "single" || hh === "couple" || hh === "family") S.hh = hh;
  const ten = q.get("ten"); if (ten === "rent" || ten === "own") S.ten = ten;
  const ga = q.get("ga"); if (ga === "car" || ga === "transit") S.ga = ga;
  const dt = q.get("dt"); if (dt === "apartment" || dt === "townhouse" || dt === "house") S.type = dt;
  if (q.has("sq") && num(q.get("sq")) > 0) S.sqft = num(q.get("sq"));
  const as = q.get("as"); if (as === "typical" || as === "standard" || as === "custom") S.as = as;
  if (q.has("av")) S.assessed = num(q.get("av"));
  q.forEach((v, k) => { if (k.startsWith("e_")) S.edits[k.slice(2)] = num(v); });
}

export function initColPage() {
  fromUrl();
  const reset = () => { S.edits = {}; };
  document.querySelectorAll<HTMLInputElement>('input[name="hh"]').forEach((e) => e.addEventListener("change", () => {
    S.hh = e.value as HouseholdKind; reset();
    if (S.type == null) S.sqft = null;
    syncControls(); render();
  }));
  document.querySelectorAll<HTMLInputElement>('input[name="dt"]').forEach((e) => e.addEventListener("change", () => { S.type = e.value as DwellingType; S.sqft = null; reset(); syncControls(); render(); }));
  document.querySelectorAll<HTMLInputElement>('input[name="ds"]').forEach((e) => e.addEventListener("change", () => { S.size = e.value as DwellingSize; S.sqft = null; reset(); syncControls(); render(); }));
  $("sqft").addEventListener("input", () => { const el = $("sqft") as HTMLInputElement; reformat(el); const v = num(el.value); if (v > 0) { S.sqft = v; reset(); syncControls(); render(); } });
  document.querySelectorAll<HTMLInputElement>('input[name="ten"]').forEach((e) => e.addEventListener("change", () => { S.ten = e.value as "rent" | "own"; render(); }));
  document.querySelectorAll<HTMLInputElement>('input[name="ga"]').forEach((e) => e.addEventListener("change", () => { S.ga = e.value as "car" | "transit"; render(); }));
  document.querySelectorAll<HTMLInputElement>('input[name="as"]').forEach((e) => e.addEventListener("change", () => {
    S.as = e.value as State["as"];
    if (S.as === "custom" && !S.assessed) S.assessed = Math.round(input().assessedValue);
    delete S.edits.propertyTax; built = ""; render();
    if (S.as === "custom") document.getElementById("w_asmt")?.closest("details")?.setAttribute("open", "");
  }));
  $("lines").addEventListener("input", (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t.dataset.line) { reformat(t); if (t.value.trim() === "") delete S.edits[t.dataset.line]; else S.edits[t.dataset.line] = num(t.value); }
    else if (t.id === "w_asmt") { reformat(t); S.assessed = num(t.value); S.as = "custom"; radio("asC"); delete S.edits.propertyTax; }
    else if (t.id === "w_price") { reformat(t); S.price = num(t.value); delete S.edits.mortgage; delete S.edits.maintenance; }
    else if (t.id === "w_gp") { S.gasPrice = num(t.value); delete S.edits.gas; }
    else if (t.id === "w_lt") { S.litres = num(t.value); delete S.edits.gas; }
    render();
  });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("reset").addEventListener("click", () => { S = fresh(); built = ""; syncControls(); render(); });
  $("share").addEventListener("click", async () => {
    const msg = $("shareMsg");
    try { await navigator.clipboard.writeText(location.href); msg.textContent = "Link copied."; msg.dataset.state = "ok"; } catch { msg.textContent = location.href; msg.dataset.state = ""; }
  });
  let ticking = false;
  const checkPin = () => { ticking = false; $("pin").classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(checkPin); } }, { passive: true });
  syncControls();
  render();
}
