import {
  costOfLiving, summarize, inputFor, estimates, defaultType, sqftFor, households, dwellingTypes, GROUP_LABELS, propertyTaxYear,
  defaultCars, defaultInCare, peopleCount, foodUnits, bedrooms,
  type ColInput, type HouseholdKind, type Line, type GroupId, type Ctx, type DwellingType, type DwellingSize, type People,
} from "../lib/calc/cost-of-living";
import { salaryAfterTax, type RatesYear } from "../lib/calc/salary";
import rates from "../../data/rates-2027.json";
import { money } from "../lib/site";
import { reformat } from "./money-input";

const PROFILE_KEY = "ontario-money-profile-v1";
const COLORS: Record<GroupId, string> = { housing: "var(--s2)", utilities: "var(--s3)", food: "var(--s1)", transport: "var(--s4)", children: "var(--s5)", other: "var(--ink-3)" };
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
const fmt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const moneyC = (n: number) => (Number.isInteger(n) ? money(n) : "$" + n.toFixed(2));
const radio = (id: string, on = true) => { ($(id) as HTMLInputElement).checked = on; };

interface Meta { kind: string; source: string; asOf: string }
interface Data { cmpCities: { slug: string; name: string }[]; food: { perUnit: number }; net: { home: number; phone: number }; kidCost: { clothing: number; school: number; care: number }; muni: { name: string; slug: string; rate: number; year: number; avgDwelling: number; standard: number }; ctx: Ctx; meta: Record<string, Meta> }
const D: Data = JSON.parse($("colData").textContent!);

interface State {
  extra: { n: string; v: number }[];
  adults: number; kids: number; others: number; cars: number | null; care: number | null; ten: "rent" | "own"; ga: "car" | "transit"; as: "typical" | "standard" | "custom"; assessed: number;
  type: DwellingType | null; size: DwellingSize; sqft: number | null;
  price: number | null; gasPrice: number | null; litres: number | null; edits: Record<string, number>;
}
const fresh = (): State => ({ adults: 2, kids: 0, others: 0, cars: null, care: null, ten: "rent", ga: "car", as: "typical", assessed: 0, type: null, size: "average", sqft: null, price: null, gasPrice: null, litres: null, edits: {}, extra: [] });
let S = fresh();
const people = (): People => ({ adults: S.adults, kids: S.kids, others: S.others, cars: S.cars ?? defaultCars(S.adults), kidsInCare: Math.min(S.care ?? defaultInCare(S.kids), S.kids) });
const preset = (): HouseholdKind | null => (["single", "couple", "family"] as HouseholdKind[]).find((k) => { const h = households[k]; return h.adults === S.adults && h.kids === S.kids && h.others === S.others; }) ?? null;

const dtype = (): DwellingType => S.type ?? defaultType(S.adults + S.others + S.kids > 1 ? "couple" : "single");
const sqft = (): number => S.sqft ?? sqftFor(dtype(), S.size);
const persons = () => peopleCount({ adults: S.adults, kids: S.kids, others: S.others });

function input(): ColInput {
  const i = inputFor(D.ctx, { people: people(), type: dtype(), sqft: sqft(), tenure: S.ten, getAround: S.ga, mode: S.as === "standard" ? "standard" : "typical" });
  if (S.as === "custom") i.assessedValue = S.assessed;
  if (S.price != null) i.homePrice = S.price;
  if (S.gasPrice != null) i.gasPrice = S.gasPrice;
  if (S.litres != null) i.litres = S.litres;
  return i;
}
function lines(): { base: Line[]; shown: Line[]; inp: ColInput } {
  const inp = input();
  const base = [...costOfLiving(inp).lines, ...S.extra.map((x, i): Line => ({ id: "x" + i, label: x.n, group: "other", month: Math.round(x.v) }))];
  const shown = base.map((l) => (S.edits[l.id] != null ? { ...l, month: S.edits[l.id] } : l));
  return { base, shown, inp };
}

function how(inp: ColInput): string {
  const e = estimates(dtype(), sqft(), persons());
  return S.as === "typical"
    ? `${money(D.muni.avgDwelling)} for an average home in ${D.muni.name} × ${(e.valueFactor * e.sizeFactor).toFixed(2)} (${e.work.value}) = ${money(inp.assessedValue)} assessed`
    : S.as === "standard" ? `A set ${money(D.muni.standard)} assessed value, the same in every city, so cities compare like for like` : `Your own assessed value`;
}
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const field = (inner: string) => `<div class="om-field" style="margin-top:8px">${inner}</div>`;
function working(id: string, inp: ColInput): string {
  const e = estimates(dtype(), sqft(), persons());
  const d = (inner: string) => `<details><summary>Show the working</summary>${inner}</details>`;
  switch (id) {
    case "propertyTax": {
      return d(field(`<label for="w_asmt">Assessed value (2016 base, not today's price)</label><div class="om-money"><input class="om-input" id="w_asmt" inputmode="numeric" autocomplete="off" value="${fmt(inp.assessedValue)}" /></div><span class="om-help"><span id="w_how">${how(inp)}</span>.<br>Tax: ${(D.muni.rate * 100).toFixed(4)}% × <span id="w_ptaxA">${money(inp.assessedValue)}</span> ÷ 12 = <span id="w_ptax">${money(propertyTaxYear(inp.taxRate, inp.assessedValue) / 12)}</span> a month.</span>`));
    }
    case "mortgage": return d(field(`<label for="w_price">Home price</label><div class="om-money"><input class="om-input" id="w_price" inputmode="numeric" autocomplete="off" value="${inp.homePrice ? fmt(inp.homePrice) : ""}" /></div><span class="om-help">${D.ctx.market ? `Average sold price for a ${dwellingTypes[dtype()].label.toLowerCase()}: ${money(D.ctx.market.pricesByType[dtype()])} (Nov 2026, see Methodology), × ${e.sizeFactor.toFixed(2)} for ${fmt(sqft())} sq ft against ${fmt(dwellingTypes[dtype()].sqft.average)} typical, rounded to the nearest $1,000. ` : "Enter a price. "}20% down, ${(inp.mortgageRate * 100).toFixed(2)}%, ${inp.amortYears} years. For other terms use the <a href="/mortgage-payment-calculator/">mortgage calculator</a>.</span>`));
    case "gas": return d(field(`<label for="w_gp">Price per litre</label><div class="om-money"><input class="om-input" id="w_gp" inputmode="decimal" autocomplete="off" value="${inp.gasPrice.toFixed(2)}" /></div><label for="w_lt" style="margin-top:6px">Litres a month, per car</label><input class="om-input" id="w_lt" inputmode="numeric" autocomplete="off" value="${inp.litres}" /><span class="om-help">${inp.vehicles} car${inp.vehicles > 1 ? "s" : ""} × ${inp.litres} L × $${inp.gasPrice.toFixed(2)} = <span id="w_gas">${money(inp.gasPrice * inp.litres * inp.vehicles)}</span></span>`));
    case "food": { const u = foodUnits(people()); return d(`<p class="om-help" style="margin-top:6px">$${D.food.perUnit} × ${u.toFixed(2)} adult equivalents (first adult 1, ${S.adults > 1 || S.others ? `${S.adults - 1 + S.others} more adult${S.adults - 1 + S.others === 1 ? "" : "s"} or relative${S.adults - 1 + S.others === 1 ? "" : "s"} at 0.5, ` : ""}${S.kids ? `${S.kids} child${S.kids === 1 ? "" : "ren"} at 0.3` : "no children"}) = ${money(inp.food)} a month.</p>`); }
    case "internet": return d(`<p class="om-help" style="margin-top:6px">$${D.net.home} home internet + $${D.net.phone} × ${S.adults + S.others} adult${S.adults + S.others === 1 ? "" : "s"} or relative${S.adults + S.others === 1 ? "" : "s"} for a phone = ${money(D.net.home + D.net.phone * (S.adults + S.others))} a month.</p>`);
    case "kidsClothing": case "kidsSchool": case "kidsCare": { const per = id === "kidsClothing" ? D.kidCost.clothing : id === "kidsSchool" ? D.kidCost.school : D.kidCost.care; return d(`<p class="om-help" style="margin-top:6px">${S.kids} child${S.kids === 1 ? "" : "ren"} × ${moneyC(per)} a month = ${money(per * S.kids)}. Typical middle-income family, 2023 dollars, averaged over ages 0 to 17. Your children's ages and activities will move it.</p>`); }
    case "childcare": return d(`<p class="om-help" style="margin-top:6px">${people().kidsInCare} child${people().kidsInCare === 1 ? "" : "ren"} × $${inp.childcareDay} a day × ${inp.childcareDays} days = ${money(inp.childcareDay * inp.childcareDays * people().kidsInCare)} a month. The $22 a day cap applies to licensed care for children under 6. Older children in before and after school care pay more.</p>`);
    case "autoIns": return d(`<p class="om-help" style="margin-top:6px">${inp.vehicles} car${inp.vehicles === 1 ? "" : "s"} × ${money(inp.autoInsuranceYear)} a year ÷ 12 = ${money((inp.autoInsuranceYear * inp.vehicles) / 12)} a month.</p>`);
    case "transit": return d(`<p class="om-help" style="margin-top:6px">${inp.adults} pass${inp.adults === 1 ? "" : "es"} (adults and relatives) × ${money(inp.transitPass)}. Children's fares are left out.</p>`);
    case "rent": return d(`<p class="om-help" style="margin-top:6px">${bedrooms({ adults: S.adults, kids: S.kids, others: S.others })} bedroom${bedrooms({ adults: S.adults, kids: S.kids, others: S.others }) === "1" ? "" : "s"} for ${persons()} ${persons() === 1 ? "person" : "people"}. Change the amount if you rent a bigger or smaller place.</p>`);
    case "heat": return d(`<p class="om-help" style="margin-top:6px">${e.work.heat}</p>`);
    case "electricity": return d(`<p class="om-help" style="margin-top:6px">${e.work.electricity}</p>`);
    case "water": return d(`<p class="om-help" style="margin-top:6px">${e.work.water}</p>`);
    case "condo": return d(`<p class="om-help" style="margin-top:6px">${e.work.condo}</p>`);
    case "maintenance": return d(`<p class="om-help" style="margin-top:6px">${(e.maintPct * 100).toFixed(1)}% of the price a year for ${dwellingTypes[dtype()].label.toLowerCase()}s: ${money(inp.homePrice)} × ${(e.maintPct * 100).toFixed(1)}% ÷ 12.</p>`);
    default: return "";
  }
}

let built = "";
const OPEN = new Set<string>();
let EXPAND_ALL = false;
function build() {
  const { shown, inp } = lines();
  const key = shown.map((l) => l.id).join(",") + S.adults + S.kids + S.others + dtype() + sqft() + (S.cars ?? "") + (S.care ?? "") + S.extra.map((x) => x.n).join("|");
  if (key === built) return;
  built = key;
  const groups: GroupId[] = ["housing", "utilities", "food", "transport", "children", "other"];
  $("lines").innerHTML = groups.map((g) => {
    const rows = shown.filter((l) => l.group === g);
    if (!rows.length) return "";
    return `<details class="col-cat" data-g="${g}"${OPEN.has(g) || EXPAND_ALL ? " open" : ""}><summary><span class="cat-nm"><i style="background:${COLORS[g]}"></i>${GROUP_LABELS[g]}</span><span class="cat-amt" data-gt="${g}"></span><span class="cat-pc" data-gp="${g}"></span></summary>` + rows.map((l) => {
      const m = l.id.startsWith("x") ? { kind: "yours", source: "You added this line.", asOf: "" } : (l.id === "rent" && bedrooms(people()) === "3" && D.meta.rent3) || D.meta[l.id] || { kind: "estimate", source: "", asOf: "" };
      const tag = m.kind === "yours" ? "Your number" : m.kind === "published" ? "Published" : m.kind === "data" ? "Data" : "Estimate";
      const blank = (l.id === "rent" && !inp.rent) || (l.id === "mortgage" && !inp.homePrice);
      return `<div class="col-row" data-id="${l.id}"><label class="nm" for="a_${l.id}">${esc(l.label)}${l.id.startsWith("x") ? ` <button type="button" class="col-rm" data-rm="${l.id.slice(1)}" aria-label="Remove ${esc(l.label)}">Remove</button>` : ""}</label><div class="om-money"><input class="om-input" id="a_${l.id}" data-line="${l.id}" inputmode="numeric" autocomplete="off" value="${blank ? "" : fmt(l.month)}" placeholder="${blank ? "enter" : ""}" /></div><div class="src" data-kind="${m.kind}" data-tag="${tag}"><span class="tag ${m.kind}">${tag}</span><span class="srctxt">${m.source}${m.asOf ? ` (${m.asOf})` : ""}</span></div>${working(l.id, inp)}</div>`;
    }).join("") + "</details>";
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
  document.querySelectorAll<HTMLElement>("[data-gp]").forEach((el) => { const g = r.groups.find((x) => x.id === el.dataset.gp); el.textContent = g ? g.pct + "%" : ""; });
  const cats = [...document.querySelectorAll<HTMLDetailsElement>("details.col-cat")];
  $("expAll").textContent = cats.length && cats.every((c) => c.open) ? "Collapse all" : "Expand all";
  $("heroMonth").textContent = money(r.month);
  document.title = document.title.replace(/: \$[\d,]+\/month/, `: ${money(r.month)}/month`);
  $("pinVal").textContent = money(r.month);
  const pe = people();
  const bits = [`${S.adults} adult${S.adults === 1 ? "" : "s"}`];
  if (S.kids) bits.push(`${S.kids} child${S.kids === 1 ? "" : "ren"}`);
  if (S.others) bits.push(`${S.others} other relative${S.others === 1 ? "" : "s"}`);
  const who = preset() === "single" ? "a single person" : preset() === "couple" ? "a couple" : bits.length > 1 ? bits.slice(0, -1).join(", ") + " and " + bits[bits.length - 1] : bits[0];
  const home = dwellingTypes[dtype()].label.toLowerCase();
  $("heroSub").textContent = `that's ${money(r.year)} a year, for ${who} ${S.ten === "rent" ? "renting" : "owning"} ${/^[aeiou]/.test(home) ? "an" : "a"} ${home} of about ${fmt(sqft())} sq ft${S.ga === "car" ? ` and driving ${pe.cars} car${pe.cars === 1 ? "" : "s"}` : " and taking transit"}.`;
  donut(r.groups, r.month);
  const wh = document.getElementById("w_how"); if (wh) wh.textContent = how(inp);
  const wa = document.getElementById("w_ptaxA"); if (wa) wa.textContent = money(inp.assessedValue);
  const w1 = document.getElementById("w_ptax"); if (w1) w1.textContent = money(propertyTaxYear(inp.taxRate, inp.assessedValue) / 12);
  const w2 = document.getElementById("w_gas"); if (w2) w2.textContent = money(inp.gasPrice * inp.litres * inp.vehicles);
  $("asmtField").hidden = S.ten !== "own";
  $("carsBox").hidden = S.ga !== "car"; $("carHelp").hidden = S.ga !== "car";
  $("careField").hidden = S.kids === 0;
  $("asHelp").textContent = S.as === "typical"
    ? `Worked out for this home from ${D.muni.name}'s own filing: ${money(inp.assessedValue)}, on the 2016 base. Not today's price.`
    : S.as === "standard" ? `A set ${money(D.muni.standard)} on the 2016 base, the same in every city, for comparing.` : "Type the assessed value from your tax bill: open Housing, then Property tax, then Show the working.";
  $("ptWork").textContent = `Working: ${(D.muni.rate * 100).toFixed(4)}% × ${money(inp.assessedValue)} = ${money(D.muni.rate * inp.assessedValue)} a year.`;
  takeHome(r.month);
  relabel();
  save();
  updateCompareLink();
  nextLinks(r.month, inp);
}

function donut(groups: { id: GroupId; label: string; month: number; share: number; pct: number }[], total: number) {
  const R = 54, C = 2 * Math.PI * R;
  let off = 0;
  const arcs = groups.map((g) => {
    const len = Math.max(0, g.share * C - (groups.length > 1 ? 1.5 : 0));
    const a = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${COLORS[g.id]}" stroke-width="24" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"><title>${g.label}: ${money(g.month)} a month (${g.pct}%)</title></circle>`;
    off += g.share * C;
    return a;
  }).join("");
  $("donut").innerHTML = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="var(--surface-2)" stroke-width="24"/>${arcs}<text x="70" y="68" text-anchor="middle" class="d-big">${money(total)}</text><text x="70" y="84" text-anchor="middle" class="d-sub">a month</text>`;
  $("legend").innerHTML = groups.map((g) => `<li><i style="background:${COLORS[g.id]}"></i><span>${g.label}</span><b>${money(g.month)}</b><em>${g.pct}%</em></li>`).join("");
}

function qs(): string {
  return location.search ? location.search.slice(1) : "";
}
/** The take-home pay a month needs a salary of about this much (same engine as the salary page). */
function grossFor(monthly: number): number {
  const take = (g: number) => salaryAfterTax({ salary: g }, rates as unknown as RatesYear).takeHome / 12;
  let lo = 0, hi = 1_000_000;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (take(mid) < monthly) lo = mid; else hi = mid; }
  return Math.round(hi / 100) * 100;
}
/** "Keep going" links carry this page's numbers into the other tools. */
function nextLinks(monthly: number, inp: ColInput) {
  const base = "https://ontariomoney.ca";
  const set = (id: string, path: string, q: Record<string, number | string>) => {
    const a = document.getElementById(id) as HTMLAnchorElement | null; if (!a) return;
    const p = new URLSearchParams(); for (const [k, v] of Object.entries(q)) if (v !== 0 && v !== "") p.set(k, String(v));
    a.href = base + path + (p.toString() ? "?" + p.toString() : "");
  };
  const gross = monthly > 0 ? grossFor(monthly) : 0;
  const price = S.ten === "own" || inp.homePrice > 0 ? Math.round(inp.homePrice) : 0;
  set("nxSalary", "/salary-after-tax-ontario/", { salary: gross });
  set("nxRent", "/rent-vs-buy/", { price, rent: Math.round(inp.rent) });
  set("nxMort", "/mortgage-payment-calculator/", { price });
  set("nxAfford", "/how-much-mortgage-can-i-afford/", { salary: gross });
}

/** A line the person has typed over is no longer our figure, so its label says so. */
function relabel() {
  document.querySelectorAll<HTMLElement>(".col-row[data-id]").forEach((row) => {
    const src = row.querySelector<HTMLElement>(".src"); if (!src) return;
    const tag = src.querySelector<HTMLElement>(".tag"), txt = src.querySelector<HTMLElement>(".srctxt"); if (!tag || !txt) return;
    if (!txt.dataset.orig) txt.dataset.orig = txt.innerHTML;
    if (src.dataset.kind === "yours") return;
    const mine = S.edits[row.dataset.id!] != null;
    tag.className = "tag " + (mine ? "yours" : src.dataset.kind);
    tag.textContent = mine ? "Your number" : src.dataset.tag!;
    txt.innerHTML = mine ? "You typed this. Clear the box to go back to our figure." : txt.dataset.orig;
  });
}

function note(msg: string) { const el = document.getElementById("valMsg"); if (el) { el.textContent = msg; el.hidden = !msg; } }

function updateCompareLink() {
  const sel = $("cmpSel") as HTMLSelectElement, go = $("cmpGo") as HTMLAnchorElement;
  const q = new URLSearchParams(location.search);
  q.set("a", D.muni.slug); q.set("b", sel.value);
  go.href = "/cost-of-living/compare/?" + q.toString();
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
    const q = new URLSearchParams({ ad: String(S.adults), ch: String(S.kids), ot: String(S.others), ten: S.ten, ga: S.ga, dt: dtype(), sq: String(Math.round(sqft())) });
    if (S.cars != null) q.set("cr", String(S.cars));
    if (S.care != null) q.set("cc", String(S.care));
    if (S.ten === "own") q.set("as", S.as);
    if (S.as === "custom") q.set("av", String(Math.round(S.assessed)));
    for (const [k, v] of Object.entries(S.edits)) q.set("e_" + k, String(Math.round(v)));
    if (S.extra.length) q.set("x", S.extra.map((x) => `${x.n.replace(/[~,]/g, " ")}~${Math.round(x.v)}`).join(","));
    history.replaceState(null, "", location.pathname + "?" + q.toString());
  } catch { /* ignore */ }
}
function syncControls() {
  const pr = preset();
  (["hhS", "hhC", "hhF"] as const).forEach((id) => radio(id, false));
  if (pr) radio({ single: "hhS", couple: "hhC", family: "hhF" }[pr]);
  const setNum = (id: string, v: number) => { const el = $(id) as HTMLInputElement; if (document.activeElement !== el) el.value = String(v); };
  setNum("nAd", S.adults); setNum("nKid", S.kids); setNum("nOth", S.others); setNum("nCar", people().cars); setNum("nCare", people().kidsInCare);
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
  const n = (k: string, lo: number, hi: number) => (q.has(k) ? Math.max(lo, Math.min(hi, Math.round(num(q.get(k))))) : null);
  const ad = n("ad", 1, 6), ch = n("ch", 0, 8), ot = n("ot", 0, 6), cr = n("cr", 0, 6), cc = n("cc", 0, 8);
  if (ad != null) S.adults = ad; if (ch != null) S.kids = ch; if (ot != null) S.others = ot; if (cr != null) S.cars = cr; if (cc != null) S.care = cc;
  const ten = q.get("ten"); if (ten === "rent" || ten === "own") S.ten = ten;
  const ga = q.get("ga"); if (ga === "car" || ga === "transit") S.ga = ga;
  const dt = q.get("dt"); if (dt === "apartment" || dt === "townhouse" || dt === "house") S.type = dt;
  if (q.has("sq") && num(q.get("sq")) > 0) S.sqft = num(q.get("sq"));
  const as = q.get("as"); if (as === "typical" || as === "standard" || as === "custom") S.as = as;
  if (q.has("av")) S.assessed = num(q.get("av"));
  q.forEach((v, k) => { if (k.startsWith("e_")) S.edits[k.slice(2)] = num(v); });
  if (q.has("x")) S.extra = q.get("x")!.split(",").slice(0, 12).map((p) => { const [n, v] = p.split("~"); return { n: (n || "").slice(0, 40), v: num(v) }; }).filter((x) => x.n);
}

export function initColPage() {
  fromUrl();
  const reset = () => { S.edits = {}; };
  document.querySelectorAll<HTMLInputElement>('input[name="hh"]').forEach((e) => e.addEventListener("change", () => {
    const h = households[e.value as HouseholdKind];
    S.adults = h.adults; S.kids = h.kids; S.others = h.others; S.cars = null; S.care = null; reset();
    if (S.type == null) S.sqft = null;
    syncControls(); render();
    note("The household presets also reset the number of cars and the home size to typical for that household.");
  }));
  const counts: [string, (v: number) => void, number, number][] = [
    ["nAd", (v) => { S.adults = v; }, 1, 6], ["nKid", (v) => { S.kids = v; if (S.care != null && S.care > v) S.care = v; }, 0, 8], ["nOth", (v) => { S.others = v; }, 0, 6],
    ["nCar", (v) => { S.cars = v; delete S.edits.gas; delete S.edits.autoIns; if (v === 0 && S.ga === "car") { S.ga = "transit"; note("No cars, so we switched to transit passes. Change it back under How do you get around."); } else note(""); }, 0, 6], ["nCare", (v) => { S.care = v; delete S.edits.childcare; }, 0, 8],
  ];
  for (const [id, set, lo, hi] of counts) {
    $(id).addEventListener("input", () => {
      const raw = ($(id) as HTMLInputElement).value; if (raw.trim() === "") return;
      set(Math.max(lo, Math.min(hi, Math.round(num(raw)))));
      // People changes re-scale everything that depends on them, so earlier typed amounts on those lines are dropped.
      if (id !== "nCar" && id !== "nCare") S.edits = {};
      if (S.type == null) S.sqft = null;
      syncControls(); render();
    });
  }
  document.querySelectorAll<HTMLInputElement>('input[name="dt"]').forEach((e) => e.addEventListener("change", () => { S.type = e.value as DwellingType; S.sqft = null; note(""); reset(); syncControls(); render(); }));
  document.querySelectorAll<HTMLInputElement>('input[name="ds"]').forEach((e) => e.addEventListener("change", () => { S.size = e.value as DwellingSize; S.sqft = null; note(""); reset(); syncControls(); render(); }));
  $("sqft").addEventListener("input", () => { const el = $("sqft") as HTMLInputElement; reformat(el); const v = num(el.value); if (v >= 200) { S.sqft = v; note(""); reset(); syncControls(); render(); } });
  $("sqft").addEventListener("blur", () => { const el = $("sqft") as HTMLInputElement; if (num(el.value) < 200) { note(`Floor area needs to be at least 200 sq ft. We kept ${fmt(sqft())} sq ft.`); el.value = fmt(sqft()); } });
  $("lines").addEventListener("focusout", (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t.dataset?.line && !t.dataset.line.startsWith("x") && t.value.trim() === "") { delete S.edits[t.dataset.line]; const rent = t.dataset.line === "rent" || t.dataset.line === "mortgage"; render(); if (!rent) note("That box was empty, so we went back to our figure."); }
  });
  document.querySelectorAll<HTMLInputElement>('input[name="ten"]').forEach((e) => e.addEventListener("change", () => { S.ten = e.value as "rent" | "own"; note(""); render(); }));
  document.querySelectorAll<HTMLInputElement>('input[name="ga"]').forEach((e) => e.addEventListener("change", () => {
    S.ga = e.value as "car" | "transit";
    if (S.ga === "car" && people().cars === 0) { S.cars = 1; note("Driving needs at least one car, so we set it to 1."); } else note("");
    syncControls(); render();
  }));
  document.querySelectorAll<HTMLInputElement>('input[name="as"]').forEach((e) => e.addEventListener("change", () => {
    if (e.value === "custom" && !S.assessed) { S.as = "typical"; S.assessed = Math.round(input().assessedValue); }
    S.as = e.value as State["as"];
    delete S.edits.propertyTax; built = ""; render();
    if (S.as === "custom") document.getElementById("w_asmt")?.closest("details")?.setAttribute("open", "");
  }));
  $("lines").addEventListener("input", (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t.dataset.line && t.dataset.line.startsWith("x")) { reformat(t); const i = Number(t.dataset.line.slice(1)); if (S.extra[i]) S.extra[i].v = num(t.value); }
    else if (t.dataset.line) { reformat(t); if (t.value.trim() === "") delete S.edits[t.dataset.line]; else S.edits[t.dataset.line] = num(t.value); }
    else if (t.id === "w_asmt") { reformat(t); S.assessed = num(t.value); S.as = "custom"; radio("asC"); delete S.edits.propertyTax; }
    else if (t.id === "w_price") { reformat(t); S.price = num(t.value); delete S.edits.mortgage; delete S.edits.maintenance; }
    else if (t.id === "w_gp") { S.gasPrice = num(t.value); delete S.edits.gas; }
    else if (t.id === "w_lt") { S.litres = num(t.value); delete S.edits.gas; }
    render();
  });
  $("lines").addEventListener("toggle", (ev) => {
    const t = ev.target as HTMLElement;
    if (!t.classList.contains("col-cat")) return;
    const g = t.dataset.g!; if ((t as HTMLDetailsElement).open) OPEN.add(g); else OPEN.delete(g);
    const cats = [...document.querySelectorAll<HTMLDetailsElement>("details.col-cat")];
    EXPAND_ALL = cats.length > 0 && cats.every((c) => c.open);
    $("expAll").textContent = cats.every((c) => c.open) ? "Collapse all" : "Expand all";
  }, true);
  $("expAll").addEventListener("click", () => {
    const cats = [...document.querySelectorAll<HTMLDetailsElement>("details.col-cat")];
    const open = !cats.every((c) => c.open);
    EXPAND_ALL = open; if (!open) OPEN.clear();
    cats.forEach((c) => { c.open = open; if (open) OPEN.add(c.dataset.g!); else OPEN.delete(c.dataset.g!); });
    $("expAll").textContent = open ? "Collapse all" : "Expand all";
  });
  { const sel = $("cmpSel") as HTMLSelectElement; if ([...sel.options].some((o) => o.value === "toronto")) sel.value = "toronto"; }
  $("cmpSel").addEventListener("change", updateCompareLink);
  // A count box left empty goes back to its current value instead of staying blank.
  for (const [id] of counts) $(id).addEventListener("blur", () => { const el = $(id) as HTMLInputElement; if (el.value.trim() === "") { syncControls(); note("That box was empty, so we kept the earlier number."); } });
  // Add a cost of your own.
  const addLine = () => {
    const n = ($("addName") as HTMLInputElement), v = ($("addAmt") as HTMLInputElement);
    const name = n.value.trim().slice(0, 40), amt = num(v.value);
    const am = document.getElementById("addMsg")!; am.hidden = true;
    if (!name || !(amt > 0)) { am.textContent = "Give the cost a name and an amount a month above $0, for example Pets 120."; am.hidden = false; (!name ? n : v).focus(); return; }
    if (S.extra.length >= 12) { am.textContent = "That's the most extra lines we keep (12)."; am.hidden = false; return; }
    S.extra.push({ n: name, v: amt }); n.value = ""; v.value = ""; note("");
    OPEN.add("other"); render();
  };
  $("addBtn").addEventListener("click", addLine);
  ["addName", "addAmt"].forEach((id) => $(id).addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") { e.preventDefault(); addLine(); } }));
  $("addAmt").addEventListener("input", () => reformat($("addAmt") as HTMLInputElement));
  $("lines").addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-rm]"); if (!b) return;
    S.extra.splice(Number(b.dataset.rm), 1); render();
  });
  // Changing city keeps who lives there and the kind of home, but drops amounts typed for the old city.
  $("citySel").addEventListener("change", () => {
    const q = new URLSearchParams(location.search);
    for (const k of [...q.keys()]) if (k.startsWith("e_") || k === "av") q.delete(k);
    if (q.get("as") === "custom") q.delete("as");
    const to = ($("citySel") as HTMLSelectElement).value;
    location.href = `/cost-of-living/${to}/` + (q.toString() ? "?" + q.toString() : "");
  });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("reset").addEventListener("click", () => {
    S = fresh(); built = ""; OPEN.clear(); EXPAND_ALL = false; note("");
    const sel = $("cmpSel") as HTMLSelectElement; sel.value = [...sel.options].some((o) => o.value === "toronto") ? "toronto" : sel.options[0].value;
    syncControls(); render();
  });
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
