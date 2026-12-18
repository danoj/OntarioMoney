import rates from "../../data/rates-2026.json";
import { cppAt, oasAt, yearAt, drawdown, breakEvenAge, lifetimeCpp, type RetirementRules, type Household, type YearPicture, type Drawdown } from "../lib/calc/retirement";
import type { RatesYear } from "../lib/calc/salary";
import { money, percent } from "../lib/site";
import { reformat } from "./money-input";

const R = rates as unknown as RatesYear;
const RT = rates.retirement as unknown as RetirementRules;
const T = rates.retirement;
const PROFILE_KEY = "ontario-money-profile-v1";
/** Growth after inflation: everything on the page is in today's dollars. */
const real = (g: number) => (1 + g) / (1 + T.inflation) - 1;

interface State {
  couple: boolean; cpp65: number; cppStart: number; oasStart: number; pension: number; balance: number; spending: number;
  pCpp65: number; pPension: number; split: boolean; work: number; years: number; growth: number;
}
const DEFAULTS: State = { couple: false, cpp65: T.cpp.avgNew65, cppStart: 65, oasStart: 65, pension: 0, balance: 200000, spending: 40000, pCpp65: T.cpp.avgNew65, pPension: 0, split: true, work: 0, years: 40, growth: 0.05 };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const fmt = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function readForm(): State {
  return {
    couple: inp("hCouple").checked,
    cpp65: +inp("cpp65").value, cppStart: +inp("cppStart").value, oasStart: +inp("oasStart").value,
    pension: num(inp("pension").value), balance: num(inp("balance").value), spending: num(inp("spending").value),
    pCpp65: +inp("pCpp65").value, pPension: num(inp("pPension").value), split: inp("split").checked,
    work: num(inp("work").value), years: +inp("years").value, growth: +inp("growth").value,
  };
}
function writeForm(s: Partial<State>) {
  if (s.couple != null) inp(s.couple ? "hCouple" : "hSingle").checked = true;
  if (s.cpp65 != null) inp("cpp65").value = String(clamp(s.cpp65, 0, T.cpp.max65));
  if (s.cppStart) inp("cppStart").value = String(clamp(s.cppStart, 60, 70));
  if (s.oasStart) inp("oasStart").value = String(clamp(s.oasStart, 65, 70));
  if (s.pension != null) inp("pension").value = fmt(s.pension);
  if (s.balance != null) inp("balance").value = s.balance ? fmt(s.balance) : "0";
  if (s.spending != null) inp("spending").value = fmt(s.spending);
  if (s.pCpp65 != null) inp("pCpp65").value = String(clamp(s.pCpp65, 0, T.cpp.max65));
  if (s.pPension != null) inp("pPension").value = fmt(s.pPension);
  if (s.split != null) inp("split").checked = s.split;
  if (s.work != null) inp("work").value = fmt(s.work);
  if (s.years != null) inp("years").value = String(clamp(s.years, 0, 40));
  if (s.growth != null) inp("growth").value = String(s.growth);
  if (s.work || (s.years != null && s.years < 40)) ($("more") as HTMLDetailsElement).open = true;
}

// ---------- share link + profile ----------
const KEYS: [keyof State, string][] = [["cpp65", "cpp"], ["cppStart", "cppage"], ["oasStart", "oasage"], ["pension", "pension"], ["balance", "rrsp"], ["spending", "spend"], ["pCpp65", "pcpp"], ["pPension", "ppension"], ["work", "work"], ["years", "years"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!KEYS.some(([, k]) => q.has(k)) && !q.has("couple")) return null;
  const s: Partial<State> = {};
  for (const [f, k] of KEYS) if (q.has(k)) (s as Record<string, number>)[f] = num(q.get(k));
  if (q.has("couple")) s.couple = q.get("couple") === "1";
  if (q.has("split")) s.split = q.get("split") !== "0";
  if (q.has("growth")) s.growth = clamp(num(q.get("growth")) / 100, 0, 0.1);
  return s;
}
function shareQuery(s: State) {
  const q = new URLSearchParams();
  if (s.couple) q.set("couple", "1");
  for (const [f, k] of KEYS) {
    if ((f === "pCpp65" || f === "pPension") && !s.couple) continue;
    const v = s[f] as number;
    if (v !== DEFAULTS[f] || ["cpp65", "cppStart", "oasStart", "balance", "spending"].includes(f)) q.set(k, f === "cpp65" || f === "pCpp65" ? v.toFixed(2) : String(Math.round(v)));
  }
  if (s.couple && !s.split) q.set("split", "0");
  if (s.growth !== DEFAULTS.growth) q.set("growth", String(+(s.growth * 100).toFixed(2)));
  return "?" + q.toString();
}
function loadProfile(): Partial<State> | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!p || p.version !== 1 || !p.retirement) return null;
    return p.retirement as Partial<State>;
  } catch { return null; }
}
function saveProfile(s: State) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...prev, version: 1, retirement: s }));
  } catch { /* storage blocked: the page still works */ }
}

// ---------- charts ----------
const short = (v: number) => (v >= 1e6 ? "$" + (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : v >= 1000 ? "$" + (Math.round(v / 100) / 10).toString().replace(/\.0$/, "") + "k" : money(v));
function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }

function ageBars(s: State) {
  const svg = $("ageBars");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = 250, pl = 44, pr = 8, pt = 26, pb = 48;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const ages = [60, 65, 70];
  const data = ages.map((a) => ({ a, cpp: cppAt(s.cpp65, a, RT), oas: a >= 65 ? oasAt(a, s.years, RT) : 0 }));
  const top = Math.max(1, ...data.map((d) => d.cpp + d.oas)), step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  const slot = (W - pl - pr) / 3, bw = Math.min(92, slot * 0.5);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  data.forEach((d, i) => {
    const cx = pl + slot * (i + 0.5), x0 = cx - bw / 2, me = d.a === s.cppStart;
    g += `<g class="${me ? "me" : ""}">`;
    if (d.cpp > 0) g += `<rect class="cpp" x="${x0}" y="${y(d.cpp)}" width="${bw}" height="${y(0) - y(d.cpp)}" rx="3"/>`;
    if (d.oas > 0) g += `<rect class="oas" x="${x0}" y="${y(d.cpp + d.oas)}" width="${bw}" height="${y(d.cpp) - y(d.cpp + d.oas)}" rx="3"/>`;
    g += `</g><text class="v" x="${cx}" y="${y(d.cpp + d.oas) - 8}" text-anchor="middle">${money(d.cpp + d.oas)}</text>`;
    const small = W < 480;
    g += `<text class="k${me ? " on" : ""}" x="${cx}" y="${H - pb + 18}" text-anchor="middle">${small ? "" : "Start at "}${d.a}${me ? " (you)" : ""}</text>`;
    g += `<text class="s" x="${cx}" y="${H - pb + 34}" text-anchor="middle">${d.a < 65 ? "OAS from 65" : `${small ? "" : "to 90: "}${short((lifetimeCpp(s.cpp65, d.a, 90, RT) + d.oas * 12 * (90 - d.a)))}${small ? " to 90" : ""}`}</text>`;
  });
  svg.innerHTML = `<desc id="ageDesc">${data.map((d) => `Start at ${d.a}: CPP ${money(d.cpp)} and OAS ${money(d.oas)} a month`).join(". ")}.</desc>` + g;
  const be = breakEvenAge(1, 65, 70, RT);
  $("agePlain").innerHTML = `<span>${s.cpp65 > 0 ? `Starting CPP at 70 instead of 65 pays <strong>${money(cppAt(s.cpp65, 70, RT) - cppAt(s.cpp65, 65, RT))} more a month</strong> for life, and catches up on the total by about age ${Math.round(be)}. Starting at 60 gets you ${money(cppAt(s.cpp65, 60, RT))} a month five years sooner.` : "Add your CPP at 65 to compare start ages."} OAS bars use full OAS at 65 and at 70 (+36%).</span>`;
}

function stack(y: YearPicture, s: State) {
  const pen = s.pension + (s.couple ? s.pPension : 0), work = s.work;
  const before: [string, number][] = [["cpp", y.cpp + y.partnerCpp], ["oas", y.oas + y.partnerOas], ["gis", y.gis + y.partnerGis], ["pen", pen], ["rrif", y.rrif], ["work", work]];
  const gross = before.reduce((a, [, v]) => a + v, 0);
  const segs = (list: [string, number][]) => list.filter(([, v]) => v > 0.5).map(([c, v]) => `<i class="${c}" style="flex-grow:${v.toFixed(0)}" title="${label(c)} ${money(v)}"></i>`).join("");
  const kept = y.afterTax;
  $("stack").innerHTML =
    `<div class="om-stackrow"><span class="k">Before tax</span><span class="om-stackbar" role="img" aria-label="${before.filter(([, v]) => v > 0.5).map(([c, v]) => `${label(c)} ${money(v)}`).join(", ")}">${segs(before)}</span><span class="v">${money(gross)}</span></div>` +
    `<div class="om-stackrow"><span class="k">After tax</span><span class="om-stackbar" role="img" aria-label="Kept ${money(kept)}, tax ${money(y.tax)}, OAS clawback ${money(y.clawback)}">${segs([["keep", kept], ["tax", y.tax], ["claw", y.clawback]])}</span><span class="v">${money(kept)} kept</span></div>`;
  $("stackSub").textContent = `A year, at ${y.age}`;
}
const label = (c: string) => ({ cpp: "CPP", oas: "OAS", gis: "GIS", pen: "Pension", rrif: "RRSP/RRIF", work: "Work", keep: "Kept", tax: "Tax", claw: "OAS clawback" }[c] ?? c);

function ddChart(d: Drawdown, s: State) {
  const svg = $("dd");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 220 : 250, pl = 48, pr = 12, pt = 18, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const rows = d.rows, n = rows.length - 1;
  const top = Math.max(1, ...rows.map((r) => r.start)), step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const x = (i: number) => pl + (n ? (i / n) * (W - pl - pr) : 0);
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  rows.forEach((r, i) => { if (r.age % 5 === 0) g += `<text class="ax" x="${x(i)}" y="${H - 10}" text-anchor="middle">${r.age}</text>`; });
  const pts = rows.map((r, i) => `${x(i).toFixed(1)} ${y(r.start).toFixed(1)}`);
  g += `<path class="area" d="M${x(0)} ${y(0)}L${pts.join("L")}L${x(n)} ${y(0)}Z"/><path class="ln l1 is-on" d="M${pts.join("L")}"/>`;
  if (d.runOutAge !== null) {
    const i = rows.findIndex((r) => r.age === d.runOutAge);
    g += `<line class="run" x1="${x(i)}" x2="${x(i)}" y1="${pt}" y2="${y(0)}"/><text class="runt" x="${Math.min(x(i) + 6, W - 120)}" y="${pt + 12}">Short from ${d.runOutAge}</text>`;
  }
  svg.innerHTML = `<desc id="ddDesc">Savings by age from ${rows[0].age} to ${rows[n].age}${d.runOutAge !== null ? `; you start running short at ${d.runOutAge}` : "; they last past 100"}.</desc>` + g;
  ($("ddTable") as HTMLTableElement).tBodies[0].innerHTML = rows.filter((r) => r.age <= 100).map((r) => `<tr class="${r.short > 0.5 ? "neg" : ""}"><td>${r.age}</td><td class="r">${money(r.start)}</td><td class="r">${money(r.withdrawal)}</td><td class="r">${r.minimum ? money(r.minimum) : "–"}</td><td class="r">${money(r.afterTax)}</td><td class="r">${r.short > 0.5 ? money(r.short) : "–"}</td></tr>`).join("");
}

// ---------- what would change this ----------
let levers: (() => void)[] = [];
function drawLevers(s: State, runOut: number | null, h: Household, start: number) {
  const L: { if: string; then: string; why: string; up: boolean; act: () => void }[] = [];
  if (s.cppStart < 70) {
    const more = cppAt(s.cpp65, 70, RT) - cppAt(s.cpp65, s.cppStart, RT);
    L.push({ if: "Start CPP at 70", then: `+${money(more)} a month`, why: `For life, from 70 instead of ${s.cppStart}. You'd need savings or OAS to cover the years before.`, up: true, act: () => { inp("cppStart").value = "70"; } });
  } else {
    L.push({ if: "Start CPP at 65 instead", then: `${money(cppAt(s.cpp65, 65, RT))} a month`, why: `Five years sooner, but ${money(cppAt(s.cpp65, 70, RT) - cppAt(s.cpp65, 65, RT))} a month less for life.`, up: false, act: () => { inp("cppStart").value = "65"; } });
  }
  if (s.oasStart < 70) {
    const more = oasAt(70, s.years, RT) - oasAt(s.oasStart, s.years, RT);
    L.push({ if: "Delay OAS to 70", then: `+${money(more)} a month`, why: "0.6% more for each month you wait, up to 36% more at 70.", up: true, act: () => { inp("oasStart").value = "70"; } });
  } else {
    L.push({ if: "Take OAS at 65 instead", then: `${money(oasAt(65, s.years, RT))} a month`, why: "Five more years of payments, 36% less each month.", up: false, act: () => { inp("oasStart").value = "65"; } });
  }
  const less = Math.max(0, s.spending - 5000);
  const d2 = drawdown({ household: h, balance: s.balance, startAge: start, spending: less, growth: real(s.growth) }, R, RT);
  const then = d2.neverRunsOut ? (s.balance > 0 ? "Lasts past 100" : "Never runs out") : `Lasts to ${d2.runOutAge}`;
  L.push({ if: "Spend $5,000 less a year", then, why: runOut === null ? `You're already covered past 100 at ${money(s.spending)} a year.` : `Instead of running short at ${runOut}, at ${money(less)} a year after tax.`, up: d2.neverRunsOut || (runOut !== null && (d2.runOutAge ?? 101) > runOut), act: () => { inp("spending").value = less.toLocaleString("en-CA"); } });
  levers = L.map((l) => l.act);
  $("levers").innerHTML = L.map((l, i) => `<div class="om-lever"><span class="if">${l.if}</span><span class="then${l.up ? " up" : ""}">${l.then}</span><span class="why">${l.why}</span><button class="try" type="button" data-l="${i}">Try it</button></div>`).join("");
}

// ---------- render ----------
function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  const setPct = (id: string, lo: number, hi: number) => inp(id).style.setProperty("--pct", `${(((+inp(id).value - lo) / (hi - lo)) * 100).toFixed(2)}%`);
  setPct("cpp65", 0, T.cpp.max65); setPct("pCpp65", 0, T.cpp.max65); setPct("cppStart", 60, 70); setPct("oasStart", 65, 70); setPct("years", 0, 40); setPct("growth", 0, 0.1);
  $("cpp65Out").textContent = money(s.cpp65, 2);
  $("pCpp65Out").textContent = money(s.pCpp65, 2);
  $("cppStartOut").textContent = String(s.cppStart);
  $("oasStartOut").textContent = String(s.oasStart);
  $("yearsOut").textContent = String(s.years);
  $("growthOut").textContent = percent(s.growth, 1);
  $("partnerBox").hidden = !s.couple;

  const you = { cpp65: s.cpp65, cppStart: s.cppStart, oasStart: s.oasStart, yearsInCanada: s.years, pension: s.pension, work: s.work };
  const partner = { cpp65: s.pCpp65, cppStart: s.cppStart, oasStart: s.oasStart, yearsInCanada: 40, pension: s.pPension, work: 0 };
  const h: Household = { you, couple: s.couple, partner, split: s.split };
  const start = Math.min(s.cppStart, s.oasStart), full = Math.max(s.cppStart, s.oasStart);
  const d = drawdown({ household: h, balance: s.balance, startAge: start, spending: s.spending, growth: real(s.growth) }, R, RT);
  const row = d.rows.find((r) => r.age === full)!;
  const y = row.picture;

  // Hero: government pensions (yours, or both of yours) and their share of the tax
  const gov = (y.cpp + y.oas + y.partnerCpp + y.partnerOas) / 12;
  const net = y.you.netIncome + (y.partner?.netIncome ?? 0);
  const taken = y.tax + y.clawback;
  const govShareTax = net > 0 ? (taken * (gov * 12)) / net : 0; // yearly
  const govAfter = gov - govShareTax / 12;
  $("heroLead").textContent = `At ${full}, ${s.couple ? "your CPP + OAS together" : "CPP + OAS"} =`;
  $("heroVal").textContent = money(gov);
  $("heroSub").textContent = `a month, ${money(govAfter)} after their share of the tax.`;
  $("pinLbl").textContent = s.couple ? "Your CPP + OAS a month" : "CPP + OAS a month";
  $("pinVal").textContent = money(gov);
  $("vCpp").textContent = money((y.cpp + y.partnerCpp) / 12);
  $("kOas").textContent = `OAS after ${money(y.clawback / 12)} clawback`;
  $("vOas").textContent = money((y.oas + y.partnerOas - y.clawback) / 12);
  $("vGis").textContent = money((y.gis + y.partnerGis) / 12);
  $("kAll").textContent = y.rrif > 0 ? "All income after tax, with RRIF" : "All income after tax";
  $("vAll").textContent = money(y.afterTax / 12);
  const rate = y.you.marginal;
  $("plain1").innerHTML = `<span>${y.rrif > 0 ? `That includes <strong>${money(y.rrif)}</strong> a year from your RRSP or RRIF to reach your spending. ` : ""}Tax on your next $100 of income: about <strong>${percent(Math.max(0, rate), 0)}</strong>${y.clawback > 0 ? ", including the OAS clawback" : ""}.${s.cppStart < s.oasStart ? ` From ${s.cppStart} to ${s.oasStart} you live on CPP${s.balance ? " and savings" : ""} only.` : s.oasStart < s.cppStart ? ` From ${s.oasStart} to ${s.cppStart} you live on OAS${s.balance ? " and savings" : ""} only.` : ""}</span>`;

  // GIS
  const gisMonth = (y.gis + y.partnerGis) / 12, gn = $("gisNote");
  if (gisMonth > 0.5) { gn.hidden = false; (gn.lastElementChild as HTMLElement).innerHTML = `You also qualify for about <strong>${money(gisMonth)} a month of GIS</strong>, tax-free${s.couple ? " (both of you together)" : ""}. Every $2 of other income, CPP included, lowers it by about $1, so a TFSA, which doesn't count as income, can be worth more than an RRSP for you.`; }
  else gn.hidden = true;

  // Clawback
  const cn = $("clawNote");
  if (y.clawback > 0) {
    cn.hidden = false;
    (cn.lastElementChild as HTMLElement).innerHTML = `Your income is over ${money(T.oasRecovery.threshold)}, so <strong>${money(y.clawback / 12)} a month</strong> of OAS is clawed back (15% of the extra). It runs a year behind: OAS paid ${T.oasRecovery.collected} is based on ${T.oasRecovery.incomeYear} income (until then, ${T.oasRecovery.prior.incomeYear} income over ${money(T.oasRecovery.prior.threshold)}).${s.couple && !s.split ? " Try pension splitting to lower it." : ""}`;
  } else cn.hidden = true;

  // Run-out line
  const runLine = $("runLine");
  if (s.balance <= 0 && d.rows[0].short > 0.5) runLine.innerHTML = `<strong class="bad">You're short ${money(d.rows[0].short)} a year</strong> from ${start}, at ${money(s.spending)} a year after tax.`;
  else if (d.neverRunsOut) runLine.innerHTML = `<strong class="good">${s.balance > 0 ? "Your savings last past 100" : "Your money never runs out"}</strong> at ${money(s.spending)} a year after tax.`;
  else runLine.innerHTML = `<strong class="bad">The money runs out at ${d.runOutAge}</strong> at ${money(s.spending)} a year after tax.`;
  $("spendTxt").textContent = s.couple ? "Both of you, in today's dollars. We take what's missing from your RRSP or RRIF." : "In today's dollars. We take what's missing from your RRSP or RRIF.";

  drawLevers(s, d.runOutAge, h, start);
  ageBars(s);
  stack(y, s);
  const sp = $("splitPlain");
  if (s.couple) {
    const noSplit = yearAt({ ...h, split: false }, full, y.rrif, R, RT);
    const saved = (noSplit.tax + noSplit.clawback) - (y.tax + y.clawback);
    sp.hidden = false;
    sp.innerHTML = `<span>${s.split
      ? (Math.abs(y.splitAmount) > 1 ? `Splitting <strong>${money(Math.abs(y.splitAmount))}</strong> of pension income ${y.splitAmount > 0 ? "to your partner" : "from your partner to you"} saves <strong>${money(saved)}</strong> a year in tax${noSplit.clawback > y.clawback ? " and clawback" : ""}.` : "Splitting doesn't lower your tax here: your incomes are already low or even enough.")
      : `Pension splitting is off. Turn it on to see what moving up to half of your pension income saves.`}</span>`;
  } else sp.hidden = true;

  ddChart(d, s);
  $("ddPlain").innerHTML = `<span>${s.balance > 0 ? `Starting with ${money(s.balance)} at ${start}, growing ${percent(s.growth, 1)} a year (${percent(real(s.growth), 1)} after ${percent(T.inflation, 0)} inflation), and taking out what's needed for ${money(s.spending)} a year after tax. From 72, at least the RRIF minimum comes out each year.` : "Add your RRSP or RRIF savings to see how long they last."}</span>`;

  // Worksheet
  const rows: [string, string, string, boolean?][] = [
    ["1", `CPP at 65: ${money(s.cpp65, 2)} a month, started at ${s.cppStart} (${s.cppStart < 65 ? "−" : "+"}${percent(Math.abs(cppAt(1, s.cppStart, RT) - 1), 1)})`, money(cppAt(s.cpp65, s.cppStart, RT), 2)],
    ["2", `OAS at ${s.oasStart}, ${Math.min(40, s.years)}/40 years${s.oasStart > 65 ? `, +${percent(oasAt(s.oasStart, 40, RT) / T.oas.max65to74 - 1, 1)}` : ""}`, money(oasAt(s.oasStart, s.years, RT), 2)],
    ...(s.couple ? [["3", "Your partner's CPP + OAS", money((y.partnerCpp + y.partnerOas) / 12, 2)] as [string, string, string]] : []),
    ["", "Government pensions a month", money(gov, 2), true],
    ["", `Net income a year (CPP, OAS, pension, RRIF ${money(y.rrif)}, work)`, money(net)],
    ["", `OAS clawback: 15% over ${money(T.oasRecovery.threshold)}`, "−" + money(y.clawback)],
    ["", "Federal + Ontario tax, after age and pension credits", "−" + money(y.tax)],
    ["", "GIS, tax-free", money(y.gis + y.partnerGis)],
    ["", "Income after tax, a year", money(y.afterTax), true],
    ["", "…a month", money(y.afterTax / 12), true],
    ["", `Of the ${money(taken)} tax + clawback, the CPP + OAS share (${money(gov * 12)} of ${money(net)} income)`, "−" + money(govShareTax)],
    ["", "CPP + OAS after their share of the tax, a month", money(govAfter), true],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([n, k, v, sum]) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${n}</td><td>${esc(k)}</td><td class="r">${v}</td></tr>`).join("");

  if (opts.save !== false) {
    saveProfile(s);
    try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ }
  }
}

export function initCppOasPage() {
  const start = fromUrl() ?? loadProfile();
  if (start) writeForm(start);
  const moneyField = (el: HTMLInputElement) => el.addEventListener("input", () => { reformat(el); render(); });
  ["pension", "balance", "spending", "pPension", "work"].forEach((id) => moneyField(inp(id)));
  ["cpp65", "cppStart", "oasStart", "pCpp65", "years", "growth"].forEach((id) => inp(id).addEventListener("input", () => render()));
  inp("split").addEventListener("change", () => render());
  document.querySelectorAll('input[name="hh"]').forEach((el) => el.addEventListener("change", () => render()));
  document.querySelectorAll<HTMLButtonElement>("[data-cpp]").forEach((b) => b.addEventListener("click", () => { inp("cpp65").value = b.dataset.cpp!; render(); }));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("levers").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-l]");
    if (!b) return;
    levers[+b.dataset.l!]?.(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("clear").addEventListener("click", () => {
    try { const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); delete p.retirement; localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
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
  addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => { const w = $("dd").clientWidth; if (Math.abs(w - lastW) > 20) { lastW = w; render({ save: false }); } }, 150); });
  render({ save: !!start });
}
