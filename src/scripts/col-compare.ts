import { pickCity } from "../lib/where";
import {
  costOfLiving, inputFor, defaultType, defaultCars, defaultInCare, sqftFor, households, dwellingTypes, compareCosts, incomeToMatch, GROUP_LABELS,
  type HouseholdKind, type DwellingType, type People, type Ctx, type GroupId,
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
const radio = (id: string, on = true) => { ($(id) as HTMLInputElement).checked = on; };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

interface City { slug: string; name: string; ctx: Ctx; live: boolean; hasTransit: boolean; basis: string; year: number; rate: number; note: string }
const D: { cities: City[]; standard: number } = JSON.parse($("cmpData").textContent!);
const city = (slug: string) => D.cities.find((c) => c.slug === slug) ?? D.cities[0];

interface State { a: string; b: string; adults: number; kids: number; others: number; cars: number | null; care: number | null; type: DwellingType | null; sqft: number | null; ten: "rent" | "own"; ga: "car" | "transit"; pt: "same" | "typical"; inc: number }
const S: State = { a: "kitchener", b: D.cities.find((c) => c.slug === "toronto") ? "toronto" : D.cities[1].slug, adults: 2, kids: 0, others: 0, cars: null, care: null, type: null, sqft: null, ten: "rent", ga: "car", pt: "same", inc: 0 };
const OPEN = new Set<string>();

const people = (): People => ({ adults: S.adults, kids: S.kids, others: S.others, cars: S.cars ?? defaultCars(S.adults), kidsInCare: Math.min(S.care ?? defaultInCare(S.kids), S.kids) });
const preset = (): HouseholdKind | null => (["single", "couple", "family"] as HouseholdKind[]).find((k) => { const h = households[k]; return h.adults === S.adults && h.kids === S.kids && h.others === S.others; }) ?? null;
const dtype = (): DwellingType => S.type ?? defaultType(S.adults + S.others + S.kids > 1 ? "couple" : "single");
const sqft = (): number => S.sqft ?? sqftFor(dtype(), "average");

function resultFor(c: City) {
  return costOfLiving(inputFor(c.ctx, { people: people(), type: dtype(), sqft: sqft(), tenure: S.ten, getAround: S.ga, mode: S.ten === "own" && S.pt === "same" ? "standard" : "typical" }));
}
const takeHome = (gross: number) => salaryAfterTax({ salary: gross }, rates as unknown as RatesYear).takeHome;
const sign = (n: number) => (n >= 0 ? "+" : "−") + money(Math.abs(n));

function render() {
  const A = city(S.a), B = city(S.b);
  const ra = resultFor(A), rb = resultFor(B);
  const cmp = compareCosts(ra, rb);
  const same = A.slug === B.slug;
  const absd = Math.abs(cmp.diff);
  const near = absd < 25;
  $("pinVal").textContent = near ? "about the same" : sign(cmp.diff);
  $("heroSentence").innerHTML = same
    ? `Pick two different cities to compare.`
    : near
      ? `Living in ${esc(B.name)} costs about <span class="big">the same</span> <span>as in ${esc(A.name)}, within $25 a month.</span>`
      : `Living in ${esc(B.name)} costs about <span class="big">${money(absd)} ${cmp.diff > 0 ? "more" : "less"} <span class="unit">a month</span></span> <span>than in ${esc(A.name)}: ${money(absd * 12)} a year${cmp.pct != null ? `, ${Math.abs(Math.round(cmp.pct * 100))}% ${cmp.diff > 0 ? "higher" : "lower"}` : ""}.</span>`;

  const max = Math.max(ra.month, rb.month, 1);
  const bar = (name: string, r: typeof ra) => `<div class="cmp-bar"><span class="nm">${esc(name)}</span><div class="track" style="width:${(r.month / max) * 100}%">${r.groups.map((g) => `<span title="${g.label} ${money(g.month)}" style="flex:${g.month} 1 0;background:${COLORS[g.id]}"></span>`).join("")}</div><b>${money(r.month)}</b></div>`;
  $("bars").innerHTML = bar(A.name, ra) + bar(B.name, rb) + `<ul class="col-legend" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));display:grid;gap:4px 12px;margin-top:4px">${(Object.keys(COLORS) as GroupId[]).filter((g) => cmp.groups.some((x) => x.id === g)).map((g) => `<li style="display:flex;gap:6px;align-items:center;font-size:var(--t-xs);color:var(--ink-3)"><i style="width:10px;height:10px;border-radius:3px;background:${COLORS[g]};display:inline-block"></i>${GROUP_LABELS[g]}</li>`).join("")}</ul>`;

  // Income needed
  const inc = $("income");
  if (S.inc > 0 && !same) {
    const need = incomeToMatch(S.inc, ra.month, rb.month, takeHome);
    inc.hidden = false;
    inc.innerHTML = "<span>" + (need == null
      ? `On ${money(S.inc)} a year before tax, no income in ${esc(B.name)} would leave you the same money after the costs above.`
      : near ? `Your ${money(S.inc)} a year goes about as far in ${esc(B.name)} as in ${esc(A.name)}.`
      : `To keep the same money left over each month, you'd need about <strong>${money(need)}</strong> a year before tax in ${esc(B.name)}, ${need >= S.inc ? "" : ""}<strong>${sign(need - S.inc)}</strong> compared with your ${money(S.inc)} in ${esc(A.name)}.`) + "</span>";
  } else inc.hidden = true;

  // Transit gaps
  const tn = $("transitNote");
  const missing = S.ga === "transit" ? [A, B].filter((c) => !c.hasTransit).map((c) => c.name) : [];
  tn.hidden = !missing.length;
  if (missing.length) tn.querySelector("span:last-child")!.textContent = `We don't have a transit pass price for ${missing.join(" and ")} yet, so its transit line is $0 and the total is too low. Choose Car for a fair comparison.`;

  // Categories
  const rows = cmp.groups.map((g) => {
    const d = g.b - g.a, pc = g.a > 0 ? Math.round((d / g.a) * 100) : null;
    const dcell = (v: number, p: number | null, cls = "") => `<span class="d ${Math.abs(v) < 1 ? "" : v > 0 ? "up" : "down"} ${cls}"><b>${Math.abs(v) < 1 ? "—" : sign(v)}</b>${p != null && Math.abs(v) >= 1 ? `<small>${p > 0 ? "+" : "−"}${Math.abs(p)}%</small>` : ""}</span>`;
    const lines = g.lines.map((l) => { const dl = l.b - l.a; return `<div class="cmp-line"><span>${l.label}</span><span class="a">${money(l.a)}</span><span class="b">${money(l.b)}</span>${dcell(dl, l.a > 0 ? Math.round((dl / l.a) * 100) : null)}</div>`; }).join("");
    return `<details class="cmp-cat" data-g="${g.id}"${OPEN.has(g.id) ? " open" : ""}><summary><span class="nm"><i style="background:${COLORS[g.id]}"></i>${g.label}</span><span class="a">${money(g.a)}</span><span class="b">${money(g.b)}</span>${dcell(d, pc)}</summary>${lines}</details>`;
  }).join("");
  const total = `<div class="cmp-line" style="padding-left:0;border-top:2px solid var(--ink);font-weight:700;color:var(--ink)"><span>Total a month</span><span class="a">${money(ra.month)}</span><span class="b">${money(rb.month)}</span><span class="d ${Math.abs(cmp.diff) < 1 ? "" : cmp.diff > 0 ? "up" : "down"}"><b>${Math.abs(cmp.diff) < 1 ? "—" : sign(cmp.diff)}</b></span></div>`;
  $("cmpRows").innerHTML = `<div class="cmp-head"><span></span><span>${esc(A.name)}</span><span>${esc(B.name)}</span><span>Difference</span></div>${rows}${total}`;
  const cats = [...document.querySelectorAll<HTMLDetailsElement>("details.cmp-cat")];
  $("expAll").textContent = cats.length && cats.every((c) => c.open) ? "Collapse all" : "Expand all";

  // Notes and links
  $("notes").innerHTML = [A, B].map((c) => `<li><span><strong>${esc(c.name)}</strong> property tax rate ${(c.rate * 100).toFixed(3)}% (FIR ${c.year}). ${esc(c.note)}</span></li>`).join("") + `<li><span>Gasoline: Ontario weekly fuel survey. Food: public health unit food prices. Electricity, heating, water, insurance and internet are the same Ontario-wide figures in both cities for now.</span></li>`;
  const q = qsParams();
  $("goLinks").innerHTML = [A, B].filter((c) => c.live).map((c) => { const p = new URLSearchParams(q); p.delete("a"); p.delete("b"); p.delete("inc"); p.delete("pt"); return `<a href="/cost-of-living/${c.slug}/?${p.toString()}">${esc(c.name)} in full, with every line editable</a>`; }).join(" · ");
  save();
}

function qsParams(): URLSearchParams {
  const q = new URLSearchParams({ a: S.a, b: S.b, ad: String(S.adults), ch: String(S.kids), ot: String(S.others), ten: S.ten, ga: S.ga, dt: dtype(), sq: String(Math.round(sqft())), pt: S.pt });
  if (S.cars != null) q.set("cr", String(S.cars));
  if (S.care != null) q.set("cc", String(S.care));
  if (S.inc > 0) q.set("inc", String(Math.round(S.inc)));
  return q;
}
function save() {
  try { history.replaceState(null, "", location.pathname + "?" + qsParams().toString()); } catch { /* ignore */ }
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    if (S.inc > 0) localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...prev, version: 1, salary: S.inc }));
  } catch { /* storage blocked */ }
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
  const pt = q.get("pt"); if (pt === "same" || pt === "typical") S.pt = pt;
  const a = q.get("a"), b = q.get("b");
  if (a && D.cities.some((c) => c.slug === a)) S.a = a;
  if (b && D.cities.some((c) => c.slug === b)) S.b = b;
  if (q.has("inc")) S.inc = num(q.get("inc"));
  else { try { const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null"); if (p && p.salary > 0) S.inc = p.salary; } catch { /* storage blocked */ } }
}
function sync() {
  ($("cA") as HTMLSelectElement).value = S.a; ($("cB") as HTMLSelectElement).value = S.b;
  const pr = preset();
  (["hhS", "hhC", "hhF"] as const).forEach((id) => radio(id, false));
  if (pr) radio({ single: "hhS", couple: "hhC", family: "hhF" }[pr]);
  const setNum = (id: string, v: number) => { const el = $(id) as HTMLInputElement; if (document.activeElement !== el) el.value = String(v); };
  setNum("nAd", S.adults); setNum("nKid", S.kids); setNum("nOth", S.others); setNum("nCar", people().cars); setNum("nCare", people().kidsInCare);
  radio({ apartment: "dtA", townhouse: "dtT", house: "dtH" }[dtype()]);
  const sq = $("sqft") as HTMLInputElement; if (document.activeElement !== sq) sq.value = fmt(sqft());
  radio(S.ten === "rent" ? "tRent" : "tOwn"); radio(S.ga === "car" ? "gCar" : "gTr"); radio(S.pt === "same" ? "ptS" : "ptT");
  const inc = $("inc") as HTMLInputElement; if (document.activeElement !== inc) inc.value = S.inc > 0 ? fmt(S.inc) : "";
  $("ptField").hidden = S.ten !== "own"; $("carsBox").hidden = S.ga !== "car"; $("careField").hidden = S.kids === 0;
}
const go = () => { sync(); render(); };

export function initComparePage() {
  fromUrl();
  // With no cities in the link, start from the nearest city to the visitor (approximate location, nothing stored); the menu still changes it.
  const q0 = new URLSearchParams(location.search);
  if (!q0.get("a")) {
    let touched = false;
    ($("cA") as HTMLSelectElement).addEventListener("change", () => { touched = true; });
    (async () => {
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500);
        const r = await fetch("/api/where", { cache: "no-store", signal: ctl.signal }); clearTimeout(t);
        if (!r.ok) return;
        const slug = pickCity(await r.json(), D.cities.map((c) => ({ slug: c.slug, name: c.name })));
        if (slug && !touched) {
          S.a = slug; if (S.b === S.a) S.b = (slug === "toronto" ? "ottawa" : "toronto");
          go();
        }
      } catch { /* Kitchener stays */ }
    })();
  }
  $("cA").addEventListener("change", () => { S.a = ($("cA") as HTMLSelectElement).value; go(); });
  $("cB").addEventListener("change", () => { S.b = ($("cB") as HTMLSelectElement).value; go(); });
  $("swap").addEventListener("click", () => { [S.a, S.b] = [S.b, S.a]; go(); });
  document.querySelectorAll<HTMLInputElement>('input[name="hh"]').forEach((e) => e.addEventListener("change", () => {
    const h = households[e.value as HouseholdKind]; S.adults = h.adults; S.kids = h.kids; S.others = h.others; S.cars = null; S.care = null; if (S.type == null) S.sqft = null; go();
  }));
  const counts: [string, (v: number) => void, number, number][] = [
    ["nAd", (v) => { S.adults = v; }, 1, 6], ["nKid", (v) => { S.kids = v; if (S.care != null && S.care > v) S.care = v; }, 0, 8], ["nOth", (v) => { S.others = v; }, 0, 6],
    ["nCar", (v) => { S.cars = v; }, 0, 6], ["nCare", (v) => { S.care = v; }, 0, 8],
  ];
  for (const [id, set, lo, hi] of counts) $(id).addEventListener("input", () => {
    const raw = ($(id) as HTMLInputElement).value; if (raw.trim() === "") return;
    set(Math.max(lo, Math.min(hi, Math.round(num(raw))))); if (S.type == null) S.sqft = null; go();
  });
  document.querySelectorAll<HTMLInputElement>('input[name="dt"]').forEach((e) => e.addEventListener("change", () => { S.type = e.value as DwellingType; S.sqft = null; go(); }));
  $("sqft").addEventListener("input", () => { const el = $("sqft") as HTMLInputElement; reformat(el); const v = num(el.value); if (v > 0) { S.sqft = v; go(); } });
  document.querySelectorAll<HTMLInputElement>('input[name="ten"]').forEach((e) => e.addEventListener("change", () => { S.ten = e.value as "rent" | "own"; go(); }));
  document.querySelectorAll<HTMLInputElement>('input[name="ga"]').forEach((e) => e.addEventListener("change", () => { S.ga = e.value as "car" | "transit"; go(); }));
  document.querySelectorAll<HTMLInputElement>('input[name="pt"]').forEach((e) => e.addEventListener("change", () => { S.pt = e.value as "same" | "typical"; go(); }));
  $("inc").addEventListener("input", () => { const el = $("inc") as HTMLInputElement; reformat(el); S.inc = num(el.value); render(); });
  $("cmpRows").addEventListener("toggle", (ev) => {
    const t = ev.target as HTMLDetailsElement; if (!t.classList.contains("cmp-cat")) return;
    if (t.open) OPEN.add(t.dataset.g!); else OPEN.delete(t.dataset.g!);
    const cats = [...document.querySelectorAll<HTMLDetailsElement>("details.cmp-cat")];
    $("expAll").textContent = cats.every((c) => c.open) ? "Collapse all" : "Expand all";
  }, true);
  $("expAll").addEventListener("click", () => {
    const cats = [...document.querySelectorAll<HTMLDetailsElement>("details.cmp-cat")];
    const open = !cats.every((c) => c.open);
    cats.forEach((c) => { c.open = open; if (open) OPEN.add(c.dataset.g!); else OPEN.delete(c.dataset.g!); });
    $("expAll").textContent = open ? "Collapse all" : "Expand all";
  });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("share").addEventListener("click", async () => {
    const msg = $("shareMsg");
    try { await navigator.clipboard.writeText(location.href); msg.textContent = "Link copied."; msg.dataset.state = "ok"; } catch { msg.textContent = location.href; msg.dataset.state = ""; }
  });
  let ticking = false;
  const checkPin = () => { ticking = false; $("pin").classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(checkPin); } }, { passive: true });
  go();
}
