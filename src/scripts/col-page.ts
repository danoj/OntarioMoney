import { costOfLiving, summarize, GROUP_LABELS, propertyTaxYear, type ColInput, type HouseholdKind, type Line, type GroupId } from "../lib/calc/cost-of-living";
import { salaryAfterTax, type RatesYear } from "../lib/calc/salary";
import rates from "../../data/rates-2026.json";
import { money } from "../lib/site";
import { reformat } from "./money-input";

const PROFILE_KEY = "ontario-money-profile-v1";
const COLORS: Record<GroupId, string> = { housing: "var(--s2)", utilities: "var(--s3)", food: "var(--s1)", transport: "var(--s4)", childcare: "var(--s5)" };
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
const fmt = (n: number) => Math.round(n).toLocaleString("en-CA");

interface Meta { kind: string; source: string; asOf: string }
interface Data { muni: { name: string; slug: string; rate: number; year: number; typical: number; standard: number }; meta: Record<string, Meta>; start: Record<HouseholdKind, ColInput>; hasPrice: boolean }
const D: Data = JSON.parse($("colData").textContent!);

interface State { hh: HouseholdKind; ten: "rent" | "own"; ga: "car" | "transit"; as: "typical" | "standard" | "custom"; assessed: number; price: number | null; gasPrice: number | null; litres: number | null; edits: Record<string, number> }
const fresh = (): State => ({ hh: "couple", ten: "rent", ga: "car", as: "typical", assessed: D.muni.typical, price: null, gasPrice: null, litres: null, edits: {} });
let S = fresh();
const HH_HELP: Record<HouseholdKind, string> = { single: "One adult, one car.", couple: "Two adults, two cars.", family: "Two adults and two kids, two cars, one child in licensed child care." };

function input(): ColInput {
  const i: ColInput = { ...D.start[S.hh], tenure: S.ten, getAround: S.ga };
  i.assessedValue = S.as === "typical" ? D.muni.typical : S.as === "standard" ? D.muni.standard : S.assessed;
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

const NAMES: Record<string, string> = {};
function working(id: string, inp: ColInput): string {
  switch (id) {
    case "propertyTax": return `<details><summary>Show the working</summary><div class="om-field" style="margin-top:8px"><label for="w_asmt">Assessed value (2016 base)</label><div class="om-money"><input class="om-input" id="w_asmt" inputmode="numeric" autocomplete="off" value="${fmt(inp.assessedValue)}" /></div><span class="om-help">Rate ${(D.muni.rate * 100).toFixed(3)}% × assessed value ÷ 12 = <span id="w_ptax">${money(propertyTaxYear(inp.taxRate, inp.assessedValue) / 12)}</span> a month.</span></div></details>`;
    case "mortgage": return `<details><summary>Show the working</summary><div class="om-field" style="margin-top:8px"><label for="w_price">Home price</label><div class="om-money"><input class="om-input" id="w_price" inputmode="numeric" autocomplete="off" value="${inp.homePrice ? fmt(inp.homePrice) : ""}" /></div><span class="om-help">20% down, ${(inp.mortgageRate * 100).toFixed(2)}%, ${inp.amortYears} years. For other terms use the <a href="/mortgage-payment-calculator/">mortgage calculator</a>.</span></div></details>`;
    case "gas": return `<details><summary>Show the working</summary><div class="om-field" style="margin-top:8px"><label for="w_gp">Price per litre</label><div class="om-money"><input class="om-input" id="w_gp" inputmode="decimal" autocomplete="off" value="${inp.gasPrice.toFixed(2)}" /></div><label for="w_lt" style="margin-top:6px">Litres a month, per car</label><input class="om-input" id="w_lt" inputmode="numeric" autocomplete="off" value="${inp.litres}" /><span class="om-help">${inp.vehicles} car${inp.vehicles > 1 ? "s" : ""} × ${inp.litres} L × $${inp.gasPrice.toFixed(2)} = <span id="w_gas">${money(inp.gasPrice * inp.litres * inp.vehicles)}</span></span></div></details>`;
    default: return "";
  }
}

let built = "";
function build() {
  const { shown, inp } = lines();
  const key = shown.map((l) => l.id).join(",") + S.hh;
  const groups: GroupId[] = ["housing", "utilities", "food", "transport", "childcare"];
  const html = groups.map((g) => {
    const rows = shown.filter((l) => l.group === g);
    if (!rows.length) return "";
    return `<div class="col-group"><span>${GROUP_LABELS[g]}</span><span data-gt="${g}"></span></div>` + rows.map((l) => {
      const m = D.meta[l.id] ?? { kind: "estimate", source: "", asOf: "" };
      const tag = m.kind === "published" ? "Published" : m.kind === "data" ? "Data" : "Estimate";
      const blank = l.id === "rent" && !inp.rent || l.id === "mortgage" && !inp.homePrice;
      return `<div class="col-row" data-id="${l.id}"><label class="nm" for="a_${l.id}">${l.label}</label><div class="om-money"><input class="om-input" id="a_${l.id}" data-line="${l.id}" inputmode="numeric" autocomplete="off" value="${blank ? "" : fmt(l.month)}" placeholder="${blank ? "enter" : ""}" /></div><div class="src"><span class="tag ${m.kind}">${tag}</span>${m.source}${m.asOf ? ` (${m.asOf})` : ""}</div>${working(l.id, inp)}</div>`;
    }).join("");
  }).join("");
  if (key !== built) { $("lines").innerHTML = html; built = key; }
}

function render() {
  build();
  const { shown, base, inp } = lines();
  const r = summarize(shown);
  // Update amounts in place, except the field being typed in.
  shown.forEach((l, k) => {
    const el = document.getElementById("a_" + l.id) as HTMLInputElement | null;
    if (el && document.activeElement !== el && S.edits[l.id] == null && !(el.value === "" && base[k].month === 0)) el.value = fmt(l.month);
  });
  document.querySelectorAll<HTMLElement>("[data-gt]").forEach((el) => { const g = r.groups.find((x) => x.id === el.dataset.gt); el.textContent = g ? money(g.month) : ""; });
  $("heroMonth").textContent = money(r.month);
  $("pinVal").textContent = money(r.month);
  const who = S.hh === "single" ? "a single person" : S.hh === "couple" ? "a couple" : "a family of four";
  $("heroSub").textContent = `that's ${money(r.year)} a year, for ${who} who ${S.ten === "rent" ? "rent" : "own"} and ${S.ga === "car" ? "drive" : "take transit"}.`;
  $("hhHelp").textContent = HH_HELP[S.hh];
  $("bar").innerHTML = r.groups.map((g) => `<span title="${g.label} ${money(g.month)}" style="flex:${g.month} 1 0;background:${COLORS[g.id]}"></span>`).join("");
  $("legend").innerHTML = r.groups.map((g) => `<li><i style="background:${COLORS[g.id]}"></i>${g.label}<b>${money(g.month)}</b></li>`).join("");
  const w1 = document.getElementById("w_ptax"); if (w1) w1.textContent = money(propertyTaxYear(inp.taxRate, inp.assessedValue) / 12);
  const w2 = document.getElementById("w_gas"); if (w2) w2.textContent = money(inp.gasPrice * inp.litres * inp.vehicles);
  $("asmtField").hidden = S.ten !== "own";
  $("asHelp").textContent = S.as === "typical" ? `City typical is the average assessed value per household in ${D.muni.name} (${money(D.muni.typical)}), on the 2016 base.` : S.as === "standard" ? `A standard ${money(D.muni.standard)} assessed value, so cities compare like for like.` : "Type the assessed value from your tax bill, in the line below.";
  $("ptWork").textContent = `Working: ${(D.muni.rate * 100).toFixed(3)}% × ${money(inp.assessedValue)} = ${money(D.muni.rate * inp.assessedValue)} a year.`;
  takeHome(r.month);
  save();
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
    const q = new URLSearchParams({ hh: S.hh, ten: S.ten, ga: S.ga });
    if (S.ten === "own") q.set("as", S.as);
    if (S.as === "custom") q.set("av", String(Math.round(S.assessed)));
    for (const [k, v] of Object.entries(S.edits)) q.set("e_" + k, String(Math.round(v)));
    history.replaceState(null, "", location.pathname + "?" + q.toString());
  } catch { /* ignore */ }
}
function fromUrl() {
  const q = new URLSearchParams(location.search);
  const hh = q.get("hh"); if (hh === "single" || hh === "couple" || hh === "family") S.hh = hh;
  const ten = q.get("ten"); if (ten === "rent" || ten === "own") S.ten = ten;
  const ga = q.get("ga"); if (ga === "car" || ga === "transit") S.ga = ga;
  const as = q.get("as"); if (as === "typical" || as === "standard" || as === "custom") S.as = as;
  if (q.has("av")) S.assessed = num(q.get("av"));
  q.forEach((v, k) => { if (k.startsWith("e_")) S.edits[k.slice(2)] = num(v); });
  (document.getElementById({ single: "hhS", couple: "hhC", family: "hhF" }[S.hh]) as HTMLInputElement).checked = true;
  (document.getElementById(S.ten === "rent" ? "tRent" : "tOwn") as HTMLInputElement).checked = true;
  (document.getElementById(S.ga === "car" ? "gCar" : "gTr") as HTMLInputElement).checked = true;
  (document.getElementById({ typical: "asT", standard: "asS", custom: "asC" }[S.as]) as HTMLInputElement).checked = true;
}

export function initColPage() {
  fromUrl();
  document.querySelectorAll<HTMLInputElement>('input[name="hh"]').forEach((e) => e.addEventListener("change", () => { S.hh = e.value as HouseholdKind; S.edits = {}; render(); }));
  document.querySelectorAll<HTMLInputElement>('input[name="ten"]').forEach((e) => e.addEventListener("change", () => { S.ten = e.value as "rent" | "own"; render(); }));
  document.querySelectorAll<HTMLInputElement>('input[name="ga"]').forEach((e) => e.addEventListener("change", () => { S.ga = e.value as "car" | "transit"; render(); }));
  document.querySelectorAll<HTMLInputElement>('input[name="as"]').forEach((e) => e.addEventListener("change", () => {
    S.as = e.value as State["as"];
    if (S.as === "custom" && S.assessed === D.muni.typical) S.assessed = D.muni.standard;
    delete S.edits.propertyTax; render();
    if (S.as === "custom") (document.getElementById("w_asmt") as HTMLInputElement | null)?.closest("details")?.setAttribute("open", "");
  }));
  $("lines").addEventListener("input", (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t.dataset.line) { reformat(t); const v = num(t.value); if (t.value.trim() === "") delete S.edits[t.dataset.line]; else S.edits[t.dataset.line] = v; if (t.dataset.line === "propertyTax") { /* a typed monthly amount overrides the working */ } }
    else if (t.id === "w_asmt") { reformat(t); S.assessed = num(t.value); S.as = "custom"; (document.getElementById("asC") as HTMLInputElement).checked = true; delete S.edits.propertyTax; }
    else if (t.id === "w_price") { reformat(t); S.price = num(t.value); delete S.edits.mortgage; delete S.edits.maintenance; }
    else if (t.id === "w_gp") { S.gasPrice = num(t.value); delete S.edits.gas; }
    else if (t.id === "w_lt") { S.litres = num(t.value); delete S.edits.gas; }
    render();
  });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("reset").addEventListener("click", () => {
    S = fresh(); built = "";
    (document.getElementById("hhC") as HTMLInputElement).checked = true; (document.getElementById("tRent") as HTMLInputElement).checked = true;
    (document.getElementById("gCar") as HTMLInputElement).checked = true; (document.getElementById("asT") as HTMLInputElement).checked = true;
    render();
  });
  $("share").addEventListener("click", async () => {
    const msg = $("shareMsg");
    try { await navigator.clipboard.writeText(location.href); msg.textContent = "Link copied."; msg.dataset.state = "ok"; } catch { msg.textContent = location.href; msg.dataset.state = ""; }
  });
  let ticking = false;
  const checkPin = () => { ticking = false; $("pin").classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(checkPin); } }, { passive: true });
  render();
}
