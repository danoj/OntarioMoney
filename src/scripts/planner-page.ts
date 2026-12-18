import rates from "../../data/rates-2026.json";
import { simulatePlan, BANDS, planAnswer, sensitivities, totalOf, type PlanInput, type PlanResult, type PlanAnswer, type Sensitivity } from "../lib/calc/retirement-plan";
import type { RetirementRules } from "../lib/calc/retirement";
import type { RatesYear } from "../lib/calc/salary";
import { money, percent } from "../lib/site";
import { reformat } from "./money-input";
import { $, inp, num, fmt, clamp, short, niceStep, setPct, loadSlice, saveSlice, clearSlice, wireShare, wirePin, onResizeRedraw, chartWidth, esc } from "./retire-common";

const R = rates as unknown as RatesYear;
const RT = rates.retirement as unknown as RetirementRules;
const T = rates.retirement;
const P = T.planner;
const KEY = "planner";
const LINES = P.spend.lines;
type Kind = "single" | "couple";
type SpendMode = "auto" | "single" | "breakdown";

interface State {
  couple: boolean; age: number; retire: number; life: number;
  rrsp: number; tfsa: number; nonreg: number; gain: number;
  addRrsp: number; addTfsa: number; addNonreg: number;
  spending: number; spendMode: SpendMode; lines: Record<string, number>;
  cpp65: number; cppStart: number; oasStart: number; pension: number; pCpp65: number; pPension: number; split: boolean; bands: boolean;
  years: number; growth: number; infl: number; order: "smooth" | "simple";
}
const defaultLines = (k: Kind) => Object.fromEntries(LINES.map((l) => [l.id, l[k]])) as Record<string, number>;
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
const DEFAULTS: State = {
  couple: false, age: 45, retire: 65, life: P.lifeExpectancy, rrsp: 90000, tfsa: 40000, nonreg: 10000, gain: 0.3,
  addRrsp: 6000, addTfsa: 3000, addNonreg: 0, spending: sum(defaultLines("single")), spendMode: "auto", lines: defaultLines("single"),
  cpp65: T.cpp.avgNew65, cppStart: 65, oasStart: 65, pension: 0, pCpp65: T.cpp.avgNew65, pPension: 0, split: true, bands: false,
  years: 40, growth: P.defaultReturn, infl: T.inflation, order: "smooth",
};

// ---------------------------------------------------------------- form
function read(): State {
  const lines: Record<string, number> = {};
  for (const l of LINES) lines[l.id] = num(inp("sp_" + l.id).value);
  return {
    couple: inp("hCouple").checked, age: +inp("age").value, retire: +inp("retire").value, life: +inp("life").value,
    rrsp: num(inp("rrsp").value), tfsa: num(inp("tfsa").value), nonreg: num(inp("nonreg").value), gain: +inp("gain").value,
    addRrsp: num(inp("addRrsp").value), addTfsa: num(inp("addTfsa").value), addNonreg: num(inp("addNonreg").value),
    spending: num(inp("spending").value), spendMode: mode, lines,
    cpp65: +inp("cpp65").value, cppStart: +inp("cppStart").value, oasStart: +inp("oasStart").value, pension: num(inp("pension").value),
    pCpp65: +inp("pCpp65").value, pPension: num(inp("pPension").value), split: inp("split").checked, bands: inp("bands").checked,
    years: +inp("years").value, growth: clamp(num(inp("growthIn").value) / 100, 0, 0.15), infl: clamp(num(inp("inflIn").value) / 100, 0, 0.1),
    order: inp("oSimple").checked ? "simple" : "smooth",
  };
}
let mode: SpendMode = "auto";
/** The breakdown's proportions, kept intact while you type a new total so a half-typed number never wipes them. */
let baseLines: Record<string, number> = defaultLines("single");
function write(s: Partial<State>) {
  const m = (id: string, v: number | undefined) => { if (v != null) inp(id).value = v ? fmt(v) : ""; };
  const r = (id: string, v: number | undefined, lo: number, hi: number) => { if (v != null) inp(id).value = String(clamp(v, lo, hi)); };
  if (s.couple != null) inp(s.couple ? "hCouple" : "hSingle").checked = true;
  r("age", s.age, 25, 80); r("retire", s.retire, 50, 75); r("life", s.life, 80, 100);
  m("rrsp", s.rrsp); m("tfsa", s.tfsa); m("nonreg", s.nonreg); r("gain", s.gain, 0, 1);
  m("addRrsp", s.addRrsp); m("addTfsa", s.addTfsa); m("addNonreg", s.addNonreg);
  if (s.spendMode) mode = s.spendMode;
  if (s.lines) { for (const l of LINES) if (s.lines[l.id] != null) inp("sp_" + l.id).value = fmt(s.lines[l.id]) || "0"; if (Object.values(s.lines).some((v) => v > 0)) baseLines = { ...s.lines }; }
  m("spending", s.spending);
  r("cpp65", s.cpp65, 0, T.cpp.max65); r("cppStart", s.cppStart, 60, 70); r("oasStart", s.oasStart, 65, 70); m("pension", s.pension);
  r("pCpp65", s.pCpp65, 0, T.cpp.max65); m("pPension", s.pPension);
  if (s.split != null) inp("split").checked = s.split;
  if (s.bands != null) inp("bands").checked = s.bands;
  r("years", s.years, 0, 40);
  if (s.growth != null) inp("growthIn").value = (s.growth * 100).toFixed(1);
  if (s.infl != null) inp("inflIn").value = (s.infl * 100).toFixed(1);
  if (s.order) inp(s.order === "simple" ? "oSimple" : "oSmooth").checked = true;
  if (s.spendMode === "breakdown") ($("breakdown") as HTMLDetailsElement).open = true;
  if ((s.years != null && s.years < 40) || s.order === "simple") ($("more") as HTMLDetailsElement).open = true;
}

// ---------------------------------------------------------------- share link
const NUM_KEYS: [keyof State, string][] = [["age", "age"], ["retire", "ret"], ["life", "life"], ["rrsp", "rrsp"], ["tfsa", "tfsa"], ["nonreg", "nr"], ["addRrsp", "aR"], ["addTfsa", "aT"], ["addNonreg", "aN"], ["spending", "spend"], ["cpp65", "cpp"], ["cppStart", "cppage"], ["oasStart", "oasage"], ["pension", "pen"], ["pCpp65", "pcpp"], ["pPension", "ppen"], ["years", "years"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!NUM_KEYS.some(([, k]) => q.has(k))) return null;
  const s: Partial<State> = {};
  for (const [f, k] of NUM_KEYS) if (q.has(k)) (s as Record<string, number>)[f] = num(q.get(k));
  if (q.has("gain")) s.gain = clamp(num(q.get("gain")) / 100, 0, 1);
  if (q.has("growth")) s.growth = clamp(num(q.get("growth")) / 100, 0, 0.15);
  if (q.has("infl")) s.infl = clamp(num(q.get("infl")) / 100, 0, 0.1);
  s.couple = q.get("couple") === "1"; s.split = q.get("split") !== "0"; s.bands = q.get("bands") === "1";
  if (q.get("order") === "simple") s.order = "simple";
  if (q.has("spend")) { s.spendMode = "single"; const f = num(q.get("spend")) / sum(defaultLines(s.couple ? "couple" : "single")); s.lines = Object.fromEntries(LINES.map((l) => [l.id, Math.round(l[s.couple ? "couple" : "single"] * f)])); }
  return s;
}
function shareQuery(s: State) {
  const q = new URLSearchParams();
  for (const [f, k] of NUM_KEYS) { const v = s[f] as number; if (f === "pCpp65" || f === "pPension") { if (!s.couple) continue; } q.set(k, f === "cpp65" || f === "pCpp65" ? v.toFixed(2) : String(Math.round(v))); }
  q.set("gain", String(Math.round(s.gain * 100)));
  if (s.couple) q.set("couple", "1");
  if (s.couple && !s.split) q.set("split", "0");
  if (s.bands) q.set("bands", "1");
  if (s.growth !== DEFAULTS.growth) q.set("growth", String(+(s.growth * 100).toFixed(2)));
  if (s.infl !== DEFAULTS.infl) q.set("infl", String(+(s.infl * 100).toFixed(2)));
  if (s.order === "simple") q.set("order", "simple");
  return "?" + q.toString();
}

// ---------------------------------------------------------------- spending (single number <-> breakdown)
function setLines(lines: Record<string, number>) { for (const l of LINES) inp("sp_" + l.id).value = fmt(lines[l.id]) || "0"; }
function syncSpend(source: "single" | "line" | "kind") {
  const kind: Kind = inp("hCouple").checked ? "couple" : "single";
  if (source === "kind") { if (mode === "auto") { const d = defaultLines(kind); baseLines = d; setLines(d); inp("spending").value = fmt(sum(d)); } }
  else if (source === "single") {
    mode = "single";
    const target = num(inp("spending").value);
    if (target <= 0) return; // blank or zero: leave the breakdown alone until a real number is typed
    const b = sum(baseLines) > 0 ? baseLines : defaultLines(kind);
    const f = target / sum(b);
    const next: Record<string, number> = {}; for (const l of LINES) next[l.id] = Math.round(b[l.id] * f);
    setLines(next);
  } else { mode = "breakdown"; const cur: Record<string, number> = {}; for (const l of LINES) cur[l.id] = num(inp("sp_" + l.id).value); baseLines = cur; inp("spending").value = fmt(sum(cur)); }
}

// ---------------------------------------------------------------- engine input
function toPlan(s: State): PlanInput {
  const retire = Math.max(s.retire, s.age);
  return {
    age: s.age, retireAge: retire, lifeExp: Math.max(s.life, retire + 1),
    rrsp: s.rrsp, tfsa: s.tfsa, nonreg: s.nonreg, gainShare: s.gain,
    addRrsp: s.addRrsp, addTfsa: s.addTfsa, addNonreg: s.addNonreg, spending: s.spending,
    cpp65: s.cpp65, cppStart: s.cppStart, oasStart: s.oasStart, yearsInCanada: s.years, pension: s.pension,
    couple: s.couple, pCpp65: s.pCpp65, pPension: s.pPension, split: s.split, growth: s.growth, inflation: s.infl, order: s.order, bands: s.bands,
  };
}

// ---------------------------------------------------------------- charts
function balChart(sim: PlanResult, i: PlanInput) {
  const svg = $("bal");
  const W = chartWidth("bal"), H = W < 480 ? 250 : 280, pl = 50, pr = 14, pt = 22, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const rows = sim.rows, n = rows.length - 1;
  const tops = rows.map(totalOf);
  const top = Math.max(1, ...tops);
  const step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const x = (k: number) => pl + (n ? (k / n) * (W - pl - pr) : 0);
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  const tick = rows.length > 40 ? 10 : 5;
  rows.forEach((r, k) => { if (r.age % tick === 0) g += `<text class="ax" x="${x(k)}" y="${H - 10}" text-anchor="middle">${r.age}</text>`; });
  const band = (lo: (r: typeof rows[0]) => number, hi: (r: typeof rows[0]) => number, cls: string) => {
    const up = rows.map((r, k) => `${x(k).toFixed(1)} ${y(hi(r)).toFixed(1)}`);
    const dn = rows.map((r, k) => `${x(k).toFixed(1)} ${y(lo(r)).toFixed(1)}`).reverse();
    g += `<path class="${cls}" d="M${up.join("L")}L${dn.join("L")}Z"/>`;
  };
  band(() => 0, (r) => r.rrsp, "a-rrsp");
  band((r) => r.rrsp, (r) => r.rrsp + r.tfsa, "a-tfsa");
  band((r) => r.rrsp + r.tfsa, (r) => r.rrsp + r.tfsa + r.nonreg, "a-nr");
  const rk = rows.findIndex((r) => r.age === i.retireAge);
  if (rk > 0) g += `<line class="mark" x1="${x(rk)}" x2="${x(rk)}" y1="${pt}" y2="${y(0)}"/><text class="markt" x="${x(rk)}" y="${pt - 7}" text-anchor="middle">Retire ${i.retireAge}</text>`;
  if (sim.runOutAge !== null) {
    const k = rows.findIndex((r) => r.age === sim.runOutAge);
    g += `<line class="run" x1="${x(k)}" x2="${x(k)}" y1="${pt}" y2="${y(0)}"/><text class="runt" x="${Math.min(x(k) + 5, W - 150)}" y="${pt + 12}">Money runs out at ${sim.runOutAge}</text>`;
  }
  svg.innerHTML = `<desc id="balDesc">Savings by account from age ${rows[0].age} to ${rows[n].age}. ${rk > 0 ? `You retire at ${i.retireAge} with ${money(sim.atRetire)}. ` : ""}${sim.runOutAge !== null ? `The money runs out at ${sim.runOutAge}.` : `You still have ${money(sim.leftAtEnd)} at ${rows[n].age}.`}</desc>` + g;
}

function incomeRows(sim: PlanResult, i: PlanInput) {
  const ages = [...new Set([i.retireAge, 70, 75, 85].filter((a) => a >= i.retireAge && a <= i.lifeExp))].sort((a, b) => a - b);
  const seg = (c: string, v: number, label: string) => (v > 0.5 ? `<i class="${c}" style="flex-grow:${v.toFixed(0)}" title="${label} ${money(v)}"></i>` : "");
  $("inc").innerHTML = ages.map((a) => {
    const r = sim.rows.find((x) => x.age === a)!;
    const parts: [string, number, string][] = [["cpp", r.cpp, "CPP"], ["oas", r.oas, "OAS"], ["gis", r.gis, "GIS"], ["pen", r.pension, "Pension"], ["rr", r.rrif, "RRSP/RRIF"], ["nr", r.fromNonreg, "Non-registered"], ["tf", r.fromTfsa, "TFSA"]];
    const gross = parts.reduce((t, [, v]) => t + v, 0);
    return `<div class="om-stackrow"><span class="k">At ${a}</span><span class="om-stackbar" role="img" aria-label="${parts.filter(([, v]) => v > 0.5).map(([, v, l]) => `${l} ${money(v)}`).join(", ")}">${parts.map(([c, v, l]) => seg(c, v, l)).join("")}</span><span class="v">${money(gross)}</span></div>`;
  }).join("");
}

// ---------------------------------------------------------------- render
let token = 0, levers: (() => void)[] = [];
function render(opts: { save?: boolean; fast?: boolean } = {}) {
  const s = read();
  const sl = (id: string, lo: number, hi: number) => setPct(id, lo, hi);
  sl("age", 25, 80); sl("retire", 50, 75); sl("life", 80, 100); sl("gain", 0, 1); sl("cpp65", 0, T.cpp.max65); sl("pCpp65", 0, T.cpp.max65); sl("cppStart", 60, 70); sl("oasStart", 65, 70); sl("years", 0, 40);
  $("ageOut").textContent = String(s.age); $("retireOut").textContent = String(s.retire); $("lifeOut").textContent = String(s.life);
  $("gainOut").textContent = percent(s.gain, 0); $("cpp65Out").textContent = money(s.cpp65, 2); $("pCpp65Out").textContent = money(s.pCpp65, 2);
  $("cppStartOut").textContent = String(s.cppStart); $("oasStartOut").textContent = String(s.oasStart); $("yearsOut").textContent = String(s.years);
  $("partnerBox").hidden = !s.couple; $("coupleNote").hidden = !s.couple;
  $("spendSum").textContent = money(sum(s.lines));
  $("spendKind").textContent = mode === "auto" ? "Starting estimate" : mode === "single" ? "Your number" : "From your breakdown";
  $("ordHelp").textContent = s.order === "smooth" ? "Take the RRSP/RRIF down evenly to your plan age (never below the minimum), then non-registered, then TFSA." : "Spend non-registered savings first, then the RRSP/RRIF, and the TFSA last.";

  // Validation: say what is wrong instead of showing nonsense
  const problems: string[] = [];
  const spendBad = s.spending <= 0;
  $("spendMsg").hidden = !spendBad;
  $("spendMsg").textContent = spendBad ? "Enter what you plan to spend each year to see your result." : "";
  if (s.retire <= s.age) problems.push(`You're ${s.age} now and plan to retire at ${s.retire}, so we start spending from today. Move "Retire at" up if you're still working.`);
  if (s.life <= s.retire) problems.push(`Your plan age (${s.life}) is the same as your retirement age, so there is only one year to plan. Raise "Plan to age".`);
  const msg = $("msg");
  msg.hidden = problems.length === 0;
  (msg.lastElementChild as HTMLElement).textContent = problems.join(" ");
  $("body").style.display = spendBad ? "none" : "contents";
  if (spendBad) {
    $("heroLead").textContent = "Your plan is"; $("heroVal").textContent = "–"; $("heroSub").textContent = "Enter what you plan to spend each year to see if your savings last.";
    $("fix").innerHTML = ""; $("cards").innerHTML = ""; $("plain").innerHTML = ""; $("levers").innerHTML = ""; $("pinVal").textContent = "–";
    token++;
    return;
  }

  const i = toPlan(s);
  const sim = simulatePlan(i, R, RT);
  const first = sim.rows.find((r) => r.age === i.retireAge)!;
  const fullAge = Math.max(i.retireAge, s.cppStart, s.oasStart);
  const gov = sim.rows.find((r) => r.age === fullAge) ?? first;

  // Hero (instant part)
  const on = sim.runOutAge === null;
  $("heroLead").textContent = s.couple ? "Your plan as a couple is" : "Your plan is";
  $("heroVal").textContent = on ? "On track" : "Short";
  $("heroSub").textContent = on
    ? `Your savings last to ${i.lifeExp}${sim.leftAtEnd > 1 ? `, with about ${money(sim.leftAtEnd)} left` : ""}.`
    : `Your money runs out at ${sim.runOutAge}, ${i.lifeExp - sim.runOutAge! + 1} years before ${i.lifeExp}.`;
  $("pinLbl").textContent = on ? "On track to " + i.lifeExp : "Runs out at";
  $("pinVal").textContent = on ? "✓" : String(sim.runOutAge);
  $("fix").innerHTML = "<span class=\"om-help\">Working out what would close the gap…</span>";
  $("cards").innerHTML =
    `<div><span class="k">Saved by ${i.retireAge}</span><span class="v">${money(sim.atRetire)}</span><span class="s">All accounts, today's dollars</span></div>` +
    `<div><span class="k">CPP + OAS${gov.gis > 1 ? " + GIS" : ""} at ${fullAge}</span><span class="v">${money((gov.cpp + gov.oas + gov.gis) / 12)}<small> a month</small></span><span class="s">${gov.gis > 1 ? `Includes ${money(gov.gis / 12)} of tax-free GIS. ` : ""}Before tax${s.couple ? ", both of you" : ""}</span></div>` +
    `<div><span class="k">You'll spend</span><span class="v">${money(s.spending / 12)}<small> a month</small></span><span class="s">After tax, ${money(s.spending)} a year${s.bands ? `, then ${money(s.spending * BANDS.slow)} from ${BANDS.slowAge} and ${money(s.spending * BANDS.no)} from ${BANDS.noAge}` : ""}</span></div>`;
  const avgTax = first.tax + first.clawback;
  $("plain").innerHTML = `<span>At ${i.retireAge}, ${money(first.cash)} of your ${money(s.spending)} comes from ${[first.cpp + first.oas + first.gis + first.pension > 0 ? "pensions" : "", first.rrif + first.fromNonreg + first.fromTfsa > 0 ? "savings" : ""].filter(Boolean).join(" and ") || "nowhere"}, after ${money(avgTax)} of tax${first.clawback > 0.5 ? " and OAS clawback" : ""}. ${first.fromTfsa + first.fromNonreg + first.rrif > 0 ? `You take ${money(first.rrif + first.fromNonreg + first.fromTfsa)} out of savings that first year.` : ""}</span>`;

  balChart(sim, i);
  const left = sim.rows[sim.rows.length - 1];
  $("balPlain").innerHTML = `<span>${i.retireAge > i.age ? `Saving ${money(s.addRrsp + s.addTfsa + s.addNonreg)} a year for ${i.retireAge - i.age} years takes ${money(s.rrsp + s.tfsa + s.nonreg)} to <strong>${money(sim.atRetire)}</strong> (today's dollars, ${percent(s.growth, 1)} less ${percent(s.infl, 1)} inflation). ` : ""}${on ? `By ${left.age} you still have ${money(totalOf(left))}.` : `The money runs out at <strong>${sim.runOutAge}</strong>.`}</span>`;
  incomeRows(sim, i);
  $("incPlain").innerHTML = `<span>Each bar is where that year's money comes from, before tax. Government pensions do the heavy lifting early; savings fill the rest. Taxes and any OAS clawback come out of it.</span>`;
  ($("yrTable") as HTMLTableElement).tBodies[0].innerHTML = sim.rows.map((r) => `<tr class="${r.short > 0.5 ? "neg" : ""}"><td>${r.age}${r.age === i.retireAge ? " ★" : ""}</td><td class="r">${money(r.rrsp)}</td><td class="r">${money(r.tfsa)}</td><td class="r">${money(r.nonreg)}</td><td class="r">${r.retired ? money(r.rrif + r.fromNonreg + r.fromTfsa) : "–"}</td><td class="r">${r.retired ? money(r.tax + r.clawback) : "–"}</td><td class="r">${r.short > 0.5 ? money(r.short) : "–"}</td></tr>`).join("");

  const wk: [string, string, string, boolean?][] = [
    ["1", `Savings now: RRSP ${money(s.rrsp)}, TFSA ${money(s.tfsa)}, non-registered ${money(s.nonreg)}`, money(s.rrsp + s.tfsa + s.nonreg)],
    ["2", `Add ${money(s.addRrsp + s.addTfsa + s.addNonreg)} a year for ${i.retireAge - i.age} years, growing at ${percent(s.growth, 1)} − ${percent(s.infl, 1)} inflation = ${percent((1 + s.growth) / (1 + s.infl) - 1, 2)} real`, ""],
    ["", `Saved by ${i.retireAge}`, money(sim.atRetire), true],
    ["3", `CPP ${money(s.cpp65, 0)} at 65, started at ${s.cppStart}: ${money(gov.cpp / (s.couple ? 2 : 1) / 12)} a month${s.couple ? " (yours)" : ""}`, money(gov.cpp)],
    ["4", `OAS started at ${s.oasStart}, ${Math.min(40, s.years)}/40 years`, money(gov.oas)],
    ["5", "GIS (tax-free), if your income is low enough", money(gov.gis)],
    ["", `Workplace pension${s.couple ? "s" : ""}`, money(gov.pension)],
    ["6", `Spending you want, after tax`, money(s.spending)],
    ["7", `First year of retirement: from savings ${money(first.rrif + first.fromNonreg + first.fromTfsa)}, tax and clawback ${money(first.tax + first.clawback)}`, money(first.cash), true],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = wk.map(([n, k, v, sm]) => `<tr class="${sm ? "sum" : ""}"><td class="ln">${n}</td><td>${esc(k)}</td><td class="r">${v}</td></tr>`).join("");

  // Heavy part, after the page has painted
  const my = ++token;
  $("levers").innerHTML = `<p class="om-help">Working it out…</p>`;
  setTimeout(() => { if (my === token) heavy(s, i, sim); }, opts.fast ? 0 : 60);

  if (opts.save !== false) {
    saveSlice(KEY, s);
    try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ }
  }
}

function heavy(s: State, i: PlanInput, sim: PlanResult) {
  const ans: PlanAnswer = planAnswer(i, R, RT, sim, { splitSteps: 8 });
  const sens: Sensitivity[] = sensitivities(i, sim, R, RT, { splitSteps: 8 });
  if (ans.onTrack) {
    $("heroSub").textContent = `Your savings last to ${i.lifeExp}.`;
    $("fix").innerHTML = `<strong class="good">On track with about ${money(ans.gapMonthly)} a month to spare.</strong> That's ${money(ans.sustainableMonthly)} a month you could spend after tax instead of ${money(s.spending / 12)}.`;
  } else {
    $("heroSub").textContent = `Your money runs out at ${ans.runOutAge}, about ${money(ans.gapMonthly)} a month short.`;
    $("fix").innerHTML = `<strong class="bad">Short by about ${money(ans.gapMonthly)} a month.</strong> To close it: spend ${money(ans.gapMonthly)} a month less (${money(ans.sustainableMonthly)} instead of ${money(s.spending / 12)})${ans.extraSaving !== null ? `, or save about ${money(ans.extraSaving)} more a year until you retire` : ""}.`;
  }
  const act = [
    () => { inp("retire").value = String(Math.min(75, s.retire + 2)); },
    () => { inp("spending").value = fmt(Math.round(s.spending * 0.9)); syncSpend("single"); },
    () => { inp("growthIn").value = Math.max(0, (s.growth - 0.01) * 100).toFixed(1); },
  ];
  levers = act;
  $("levers").innerHTML = sens.map((v, k) => {
    const better = v.deltaLeft > 0;
    const then = v.runOutAge === null ? (sim.runOutAge !== null ? `Lasts to ${i.lifeExp}` : `${better ? "+" : "−"}${money(Math.abs(v.deltaLeft))} left`) : `Runs out at ${v.runOutAge}`;
    const why = sim.runOutAge !== null
      ? (v.fixesIt ? `Closes the gap: your money lasts to ${i.lifeExp}.` : v.runOutAge !== null && v.runOutAge > sim.runOutAge ? `Money lasts ${v.runOutAge - sim.runOutAge} more years, to ${v.runOutAge}.` : v.runOutAge !== null && v.runOutAge < sim.runOutAge ? `Money runs out ${sim.runOutAge - v.runOutAge} years sooner.` : "Not enough on its own.")
      : `Compared with ${money(sim.leftAtEnd)} left at ${i.lifeExp} now.`;
    return `<div class="om-lever"><span class="if">${v.label}</span><span class="then${better || v.fixesIt ? " up" : ""}">${then}</span><span class="why">${why}</span><button class="try" type="button" data-l="${k}">Try it</button></div>`;
  }).join("");
}

export function initPlannerPage() {
  const url = fromUrl();
  const prof = url ? null : loadSlice<State>(KEY);
  const start = url ?? prof;
  if (start) write(start);
  else {
    const p = loadSlice<{ cpp65: number; cppStart: number; oasStart: number; pension: number; couple: boolean; pCpp65: number; pPension: number; years: number }>("retirement");
    if (p) { write({ cpp65: p.cpp65, cppStart: p.cppStart, oasStart: p.oasStart, pension: p.pension, couple: p.couple, pCpp65: p.pCpp65, pPension: p.pPension, years: p.years }); }
  }
  if (!start || start.spendMode === "auto" || !start.spendMode) { mode = "auto"; syncSpend("kind"); }
  const money1 = ["rrsp", "tfsa", "nonreg", "addRrsp", "addTfsa", "addNonreg", "pension", "pPension"];
  money1.forEach((id) => inp(id).addEventListener("input", () => { reformat(inp(id)); render(); }));
  ["age", "retire", "life", "gain", "cpp65", "cppStart", "oasStart", "pCpp65", "years"].forEach((id) => inp(id).addEventListener("input", () => render()));
  ["growthIn", "inflIn"].forEach((id) => inp(id).addEventListener("input", () => render()));
  inp("spending").addEventListener("input", () => { reformat(inp("spending")); syncSpend("single"); render(); });
  LINES.forEach((l) => inp("sp_" + l.id).addEventListener("input", () => { reformat(inp("sp_" + l.id)); syncSpend("line"); render(); }));
  inp("split").addEventListener("change", () => render());
  inp("bands").addEventListener("change", () => render());
  document.querySelectorAll('input[name="hh"]').forEach((el) => el.addEventListener("change", () => { syncSpend("kind"); render(); }));
  document.querySelectorAll('input[name="ord"]').forEach((el) => el.addEventListener("change", () => render()));
  document.querySelectorAll<HTMLButtonElement>("[data-cpp]").forEach((b) => b.addEventListener("click", () => { inp("cpp65").value = b.dataset.cpp!; render(); }));
  $("levers").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-l]");
    if (!b) return;
    levers[+b.dataset.l!]?.(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  onResizeRedraw("bal", () => render({ save: false }));
  render({ save: !!start, fast: true });
}
