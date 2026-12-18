import b from "../../data/benefits-2026.json";
import { eiLeave, eiWeekly, ccbYear, ocbYear, leavePlanner, childcareCost, parentalLimits, type LeaveMode, type CostRow, rowYear } from "../lib/calc/baby";
import { money } from "../lib/site";
import { reformat } from "./money-input";

const E = b.ei, C = b.ccb, O = b.ocb, K = b.childcare;
const PROFILE_KEY = "ontario-money-profile-v1";
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const radio = (name: string) => (document.querySelector(`input[name="${name}"]:checked`) as HTMLInputElement | null)?.value ?? "";
const pct = (v: number, lo: number, hi: number) => `${(((v - lo) / (hi - lo)) * 100).toFixed(2)}%`;
const money0 = (n: number) => money(Math.round(n));
const pl = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const setRange = (id: string, v: number) => { const el = inp(id); if (+el.value !== v) el.value = String(v); };
const comma = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");

/** Read every field with an id inside the form; ranges and money boxes as numbers. */
function readFields(form: HTMLElement): Record<string, string> {
  const out: Record<string, string> = {};
  form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input[id], select[id]").forEach((el) => {
    out[el.id] = el instanceof HTMLInputElement && el.type === "checkbox" ? (el.checked ? "1" : "0") : el.value;
  });
  form.querySelectorAll<HTMLInputElement>("input[type=radio]:checked").forEach((el) => { out[`r:${el.name}`] = el.value; });
  return out;
}
function writeFields(form: HTMLElement, q: URLSearchParams) {
  q.forEach((v, k) => {
    if (k.startsWith("r:")) { const r = form.querySelector<HTMLInputElement>(`input[type=radio][name="${k.slice(2)}"][value="${CSS.escape(v)}"]`); if (r) r.checked = true; return; }
    const el = form.querySelector<HTMLInputElement>(`#${CSS.escape(k)}`);
    if (!el) return;
    if (el.type === "checkbox") el.checked = v === "1"; else el.value = v;
  });
}
const syncRanges = (form: HTMLElement) => form.querySelectorAll<HTMLInputElement>("input.om-range").forEach((r) => {
  r.style.setProperty("--pct", pct(+r.value, +r.min, +r.max));
  const out = document.getElementById(r.id + "Out"); if (out) out.textContent = (r.dataset.fmt === "money" ? money0(+r.value) : r.value);
});

/** Common wiring: URL state, saved salary, share button, privacy clear, sticky pin. */
function wire(render: () => void, opts: { salaryFields?: string[] } = {}) {
  const form = $("inputs");
  const q = new URLSearchParams(location.search);
  const hasUrl = [...q.keys()].some((k) => document.getElementById(k) || k.startsWith("r:"));
  if (hasUrl) writeFields(form, q);
  else if (opts.salaryFields) {
    try { const s = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}").salary; if (s > 0) { const el = inp(opts.salaryFields[0]); if (el) el.value = comma(s); } } catch { /* storage blocked */ }
  }
  form.querySelectorAll<HTMLInputElement>("input.om-input").forEach((el) => { if (el.value) reformat(el); });
  form.addEventListener("submit", (e) => e.preventDefault());
  const run = () => {
    syncRanges(form); render();
    try { history.replaceState(null, "", location.pathname + "?" + new URLSearchParams(readFields(form)).toString()); } catch { /* ignore */ }
  };
  form.addEventListener("input", (e) => { lastKind = "input"; const t = e.target as HTMLInputElement; if (t.classList.contains("om-input")) reformat(t); run(); });
  form.addEventListener("change", () => { lastKind = "change"; run(); });
  $("share")?.addEventListener("click", async () => {
    const url = location.origin + location.pathname + "?" + new URLSearchParams(readFields(form)).toString(), msg = $("shareMsg");
    try { await navigator.clipboard.writeText(url); msg.textContent = "Link copied."; } catch { msg.textContent = url; }
  });
  $("clear")?.addEventListener("click", () => { location.href = location.pathname; });
  let ticking = false;
  const checkPin = () => { ticking = false; $("pin")?.classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(checkPin); } }, { passive: true });
  run();
}
/** Which event caused this render. A trim notice stays up after a "change" (slider released) and clears on the next real edit. */
let lastKind: "init" | "input" | "change" = "init";
const keepNote = (id: string, msg: string) => {
  const el = $(id), span = el.querySelector("span:last-child")!;
  if (msg) { span.textContent = msg; el.hidden = false; }
  else if (lastKind !== "change") el.hidden = true;
};
const set = (id: string, html: string) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
const text = (id: string, t: string) => { const el = document.getElementById(id); if (el) el.textContent = t; };
const rows = (data: [string, string, boolean?][]) => data.map(([k, v, on]) => `<tr${on ? ' class="is-total"' : ""}><th scope="row">${k}</th><td class="r">${v}</td></tr>`).join("");

// ===================== EI =====================
export function initEi() {
  const render = () => {
    const mode = radio("mode") as LeaveMode;
    const two = inp("two").checked;
    $("partnerBox").hidden = !two;
    const sA = num(inp("salaryA").value), sB = two ? num(inp("salaryB").value) : 0;
    const mat = +inp("mat").value, pA = +inp("parA").value, pB = two ? +inp("parB").value : 0;
    const plan = { mode, salaryA: sA, salaryB: sB, maternityWeeks: mat, parentalA: pA, parentalB: pB };
    const r = eiLeave(plan, E);
    const lim = parentalLimits(mode, two && pA > 0 && pB > 0, E);
    inp("parA").max = String(lim.perParent); inp("parB").max = String(lim.perParent);
    const missing = inp("salaryA").value.trim() === "" || sA <= 0;
    const need = $("needNote"); need.hidden = !missing;
    const matW = eiWeekly(sA, "standard", E);
    // Show the weeks the rules actually allow: if we trimmed, the sliders move to the real values.
    setRange("parA", r.weeksA - Math.min(mat, E.maternityWeeks)); if (two) setRange("parB", r.weeksB);
    syncRanges($("inputs"));
    if (missing) {
      text("heroVal", "—"); text("pinVal", "—"); text("heroSub", "");
      set("compareBody", ""); text("comparePlain", ""); set("sheetBody", "");
      $("trimNote").hidden = true;
      return;
    } else {
      text("heroVal", money0(r.total)); text("pinVal", money0(r.total));
      const wk = Math.min(mat, E.maternityWeeks) > 0 && mode === "extended"
        ? `${money0(matW)} a week on maternity, then ${money0(r.weeklyA)} a week on parental leave`
        : `${money0(r.weeklyA)} a week`;
      text("heroSub", `over ${pl(r.weeksA + r.weeksB, "paid week")}, before tax. About ${wk}${two && sB > 0 ? `; your partner gets ${money0(r.weeklyB)} a week` : ""}.`);
    }
    const n = [];
    if (r.trimmed) n.push(`The rules cap parental weeks at ${lim.together} between you${lim.together === lim.perParent ? "" : " when you share"}, so we trimmed the weeks to fit.`);
    if (sA > E.maxInsurableEarnings) n.push(`EI only counts the first ${money0(E.maxInsurableEarnings)} of earnings, so the weekly amount stops at ${money0(mode === "standard" ? E.maxWeeklyStandard : E.maxWeeklyExtended)}.`);
    keepNote("trimNote", n.join(" "));
    // Standard against extended: same pay, same split between you and your partner, every week each option allows.
    const cmp = (m: LeaveMode) => {
      const l = parentalLimits(m, two && pB > 0, E);
      const share = two && pB > 0 && pA + pB > 0 ? pA / (pA + pB) : 1;
      const a = two && pB > 0 ? Math.round(l.together * share) : l.perParent;
      const bW = two && pB > 0 ? l.together - a : 0;
      return eiLeave({ ...plan, mode: m, parentalA: Math.min(a, l.perParent), parentalB: Math.min(bW, l.perParent) }, E);
    };
    const s1 = cmp("standard"), x1 = cmp("extended");
    const row = (label: string, c: ReturnType<typeof eiLeave>, m: LeaveMode) => `<tr><th scope="row">${label}</th><td class="r">${c.weeksA + c.weeksB}</td><td class="r">${money0(c.total)}</td><td class="r">${money0(c.weeklyA)}</td></tr>`;
    set("compareBody", row("Standard: 55% of pay", s1, "standard") + row("Extended: 33% of pay", x1, "extended"));
    text("comparePlain", missing ? "" : x1.total > s1.total
      ? `Extended pays ${money0(x1.total - s1.total)} more in total, but about ${money0(s1.weeklyA - x1.weeklyA)} less a week on parental leave, stretched over ${x1.weeksA + x1.weeksB - (s1.weeksA + s1.weeksB)} more weeks.`
      : `Standard pays ${money0(s1.total - x1.total)} more in total, and more each week.`);
    const matN = Math.min(mat, E.maternityWeeks), parA = r.weeksA - matN;
    set("sheetBody", rows([
      ["Insurable earnings (yours, capped)", money0(Math.min(sA, E.maxInsurableEarnings))],
      [`Maternity: ${matN} weeks × ${money(matW, 2)} (55%)`, money0(matN * matW)],
      [`Your parental weeks: ${parA} × ${money(r.weeklyA, 2)} (${mode === "standard" ? "55%" : "33%"})`, money0(r.totalA - matN * matW)],
      ...(two ? [[`Partner: ${r.weeksB} weeks × ${money(r.weeklyB, 2)}`, money0(r.totalB)] as [string, string]] : []),
      ["Total EI, before tax", money0(r.total), true],
    ]));
  };
  wire(render, { salaryFields: ["salaryA"] });
}

// ===================== CCB =====================
export function initCcb() {
  const render = () => {
    const afni = num(inp("afni").value), u = +inp("under6").value, o = +inp("older").value;
    const c = ccbYear(afni, u, o, C), oc = ocbYear(afni, u + o, O);
    const month = (c.payment + oc.payment) / 12;
    const blank = inp("afni").value.trim() === "";
    $("needNote").hidden = !blank;
    if (blank) { text("heroVal", "—"); text("pinVal", "—"); text("heroSub", "Enter your family net income to see your benefit."); set("periods", ""); text("marginal", ""); set("incomeBody", ""); set("sheetBody", ""); return; }
    text("heroVal", money0(month)); text("pinVal", money0(month));
    text("heroSub", u + o ? `a month, tax-free. That's ${money0(c.payment / 12)} of Canada Child Benefit and ${money0(oc.payment / 12)} of Ontario Child Benefit.` : "a month. Add a child to see it.");
    set("periods", `<div><span class="k">CCB a month</span><span class="v">${money0(c.payment / 12)}</span></div>
      <div><span class="k">OCB a month</span><span class="v">${money0(oc.payment / 12)}</span></div>
      <div><span class="k">Together a year</span><span class="v">${money0(c.payment + oc.payment)}</span></div>
      <div class="is-on"><span class="k">Reduced by income</span><span class="v">${money0(c.reduction + oc.reduction)}</span></div>`);
    const step = (extra: number) => { const a = afni + extra; return ccbYear(a, u, o, C).payment + ocbYear(a, u + o, O).payment; };
    const base = step(0);
    set("incomeBody", [10000, 20000, 40000].map((d) => `<tr><th scope="row">If family income were ${money0(afni + d)}</th><td class="r">${money0(step(d) / 12)} a month</td><td class="r">${money0((step(d) - base) / 12)}</td></tr>`).join(""));
    const lost = (base - step(10000)) / 10000;
    text("marginal", u + o ? `Each extra $1,000 of income right now lowers your yearly benefit by about ${money0(lost * 1000)}.` : "");
    set("sheetBody", rows([
      [`Maximum CCB: ${u} under 6 × ${money0(C.maxUnder6)} + ${o} aged 6 to 17 × ${money0(C.max6to17)}`, money0(c.max)],
      [`Reduced for income of ${money0(afni)}`, "−" + money0(c.reduction)],
      ["CCB a year", money0(c.payment), true],
      [`Maximum OCB: ${u + o} × ${money(O.perChildMonthly, 2)} × 12`, money0(oc.max)],
      [`Reduced: 8% of income over ${money0(O.threshold)}`, "−" + money0(oc.reduction)],
      ["OCB a year", money0(oc.payment), true],
    ]));
  };
  wire(render);
}

// ===================== first-year costs =====================
const ROWS: CostRow[] = [
  { id: "gear", label: "Gear: crib, car seat, stroller, bottles", amount: 2500, kind: "once", note: "One time. Buying second-hand can cut this a lot.", estimate: true },
  { id: "diapers", label: "Diapers and wipes", amount: 80, kind: "month", note: "About 6 to 8 a day at first.", estimate: true },
  { id: "formula", label: "Formula or feeding supplies", amount: 150, kind: "month", note: "Set to 0 if you breastfeed.", estimate: true },
  { id: "clothes", label: "Clothes", amount: 50, kind: "month", note: "They outgrow sizes fast.", estimate: true },
  { id: "health", label: "Health, baby care and other", amount: 40, kind: "month", note: "Medicine, creams and a few extras.", estimate: true },
];
export function initCosts() {
  const list = $("rows");
  list.innerHTML = ROWS.map((r) => `<div class="om-field"><label for="c_${r.id}">${r.label} <span class="om-help">${r.kind === "once" ? "total" : "a month"}${r.estimate ? ", estimate" : ""}</span></label>
      <div class="om-money"><input class="om-input" id="c_${r.id}" inputmode="numeric" value="${r.amount}" autocomplete="off" /></div><span class="om-help">${r.note}</span></div>`).join("");
  const render = () => {
    const care = radio("care");
    const months = +inp("months").value;
    const blankFields = [...ROWS.map((r) => "c_" + r.id), ...(care === "licensed" ? ["daily"] : care === "private" ? ["privateMonth"] : [])].filter((id) => inp(id).value.trim() === "");
    $("needNote").hidden = !blankFields.length;
    ROWS.forEach((r) => inp("c_" + r.id).setAttribute("aria-invalid", String(inp("c_" + r.id).value.trim() === "")));
    const out: { label: string; year: number }[] = [];
    for (const r of ROWS) { const v = num(inp("c_" + r.id).value); out.push({ label: r.label, year: rowYear({ ...r, amount: v }) }); }
    let careCost = 0, careLabel = "Child care";
    if (care === "licensed") { const fee = Math.min(num(inp("daily").value) || K.cwelccDailyCap, K.cwelccDailyCap); careCost = childcareCost(fee, months, K.daysPerMonth); careLabel = `Licensed child care, ${pl(months, "month")} at ${money0(fee)} a day`; }
    else if (care === "private") { careCost = num(inp("privateMonth").value) * months; careLabel = `Private child care, ${pl(months, "month")}`; }
    const dly = num(inp("daily").value);
    $("capNote").hidden = !(care === "licensed" && dly > K.cwelccDailyCap);
    const leaveM = (+inp("weeks").value * 12) / 52, room = Math.max(12 - leaveM, 0);
    text("monthsHelp", `${pl(+inp("weeks").value, "week")} of leave takes about ${leaveM.toFixed(1)} of the 12 months, leaving about ${room.toFixed(1)} months after it.`);
    $("overlapNote").hidden = !(care !== "none" && months > Math.ceil(room));
    $("dailyBox").hidden = care !== "licensed"; $("privBox").hidden = care !== "private"; $("monthsBox").hidden = care === "none";
    if (care !== "none") out.push({ label: careLabel, year: careCost });
    // income dip while on leave
    const sal = num(inp("salary").value), wk = +inp("weeks").value;
    const leave = eiLeave({ mode: "standard", salaryA: sal, salaryB: 0, maternityWeeks: Math.min(E.maternityWeeks, wk), parentalA: Math.max(wk - E.maternityWeeks, 0), parentalB: 0 }, E);
    const dip = Math.max((sal / 52) * leave.weeksA - leave.total, 0);
    if (sal > 0 && wk > 0) out.push({ label: `Pay lost while on leave: ${leave.weeksA} weeks, less EI`, year: dip });
    const total = out.reduce((t, x) => t + x.year, 0);
    if (blankFields.length) {
      text("heroVal", "—"); text("pinVal", "—"); text("heroSub", ""); set("periods", ""); set("sheetBody", ""); set("bars", ""); return;
    }
    const spend = total - (sal > 0 && wk > 0 ? dip : 0);
    text("heroVal", money0(total)); text("pinVal", money0(total));
    text("heroSub", `in the first year, about ${money0(total / 12)} a month. ${sal > 0 && wk > 0 ? `That includes ${money0(dip)} of pay you won't get while on leave.` : "Add your pay and leave weeks to include the income dip."}`);
    const afniBlank = inp("afni").value.trim() === "";
    const kids = 1, ccb = afniBlank ? 0 : ccbYear(num(inp("afni").value), kids, 0, C).payment + ocbYear(num(inp("afni").value), kids, O).payment;
    set("periods", `<div><span class="k">Baby costs</span><span class="v">${money0(spend)}</span></div>
      <div><span class="k">Income dip</span><span class="v">${money0(sal > 0 && wk > 0 ? dip : 0)}</span></div>
      <div><span class="k">CCB + OCB back</span><span class="v">${afniBlank ? "Add income" : money0(ccb)}</span></div>
      <div class="is-on"><span class="k">Net cost</span><span class="v">${money0(total - ccb)}</span></div>`);
    set("sheetBody", rows([...out.map((x) => [x.label, money0(x.year)] as [string, string]), ["First-year total", money0(total), true]]));
    const mx = Math.max(...out.map((x) => x.year), 1);
    set("bars", out.map((x) => `<div class="om-barrow"><span>${x.label}</span><span class="track"><i style="width:${((x.year / mx) * 100).toFixed(1)}%"></i></span><b>${money0(x.year)}</b></div>`).join(""));
  };
  wire(render, { salaryFields: ["salary"] });
}

// ===================== parental-leave planner =====================
export function initPlanner() {
  const render = () => {
    const mode = radio("mode") as LeaveMode;
    const sA = num(inp("salaryA").value), sB = num(inp("salaryB").value);
    const lim = parentalLimits(mode, true, E);
    inp("parA").max = String(lim.perParent); inp("parB").max = String(lim.perParent);
    const afniEl = inp("afni");
    const afniBlank = afniEl.value.trim() === "";
    const afni = afniBlank ? sA + sB : num(afniEl.value);
    text("afniHelp", afniBlank ? `Using ${money0(sA + sB)}: both pays added together.` : "Leave blank to use both pays added together.");
    const missing = inp("salaryA").value.trim() === "" || sA <= 0;
    $("needNote").hidden = !missing;
    const months = +inp("months").value;
    const extra = num(inp("extra").value);
    const p = leavePlanner({ mode, salaryA: sA, salaryB: sB, maternityWeeks: +inp("mat").value, parentalA: +inp("parA").value, parentalB: +inp("parB").value,
      afni, under6: 1, age6to17: 0, months, topUpA: num(inp("topUp").value), topUpAWeeks: +inp("topWeeks").value, extraMonthly: extra }, E, C, O);
    // Show the weeks the rules actually allow: if we trimmed, the sliders move to the real values.
    setRange("parA", p.leave.weeksA - p.mat); setRange("parB", p.leave.weeksB);
    syncRanges($("inputs"));
    if (missing) {
      text("heroVal", "—"); text("pinVal", "—"); text("heroSub", "");
      set("periods", ""); text("plain", ""); text("weeksTxt", ""); set("chart", ""); set("tableBody", ""); set("sheetBody", "");
      $("topNote").hidden = true; $("trimNote").hidden = true; return;
    }
    text("heroVal", money0(p.lowest.total)); text("pinVal", money0(p.lowest.total));
    text("heroSub", `is your household's lowest month (month ${p.lowest.month}), before tax, with child benefits included. Your pay alone is normally ${money0(p.normal)} a month.`);
    set("periods", `<div><span class="k">Pay before the baby</span><span class="v">${money0(p.normal)}</span></div>
      <div><span class="k">Lowest month</span><span class="v">${money0(p.lowest.total)}</span></div>
      <div><span class="k">Child benefits a month</span><span class="v">${money0(p.kidBenefit)}</span></div>
      <div class="is-on"><span class="k">Lowest, after extra costs</span><span class="v">${money0(p.lowest.total - extra)}</span></div>`);
    const gap = p.gapVsNormal;
    text("plain", `Over ${pl(months, "month")}, your pay and EI come to ${money0(p.pay)}, ${gap >= 0 ? `${money0(gap)} less in pay than working all through` : `${money0(-gap)} more in pay than working all through, because of the top-up`}. Child benefits add ${money0(p.kidBenefit * months)}, tax-free. Pay and EI are before tax.`);
    const tn = $("topNote");
    tn.hidden = !p.topUpCapped;
    tn.querySelector("span:last-child")!.textContent = `An employer top-up can't go past full pay, so we capped it at the gap: about ${money0(p.topMat)} a week on maternity and ${money0(p.topPar)} a week on parental leave.`;
    const W = 640, H = 240, pad = { l: 8, r: 8, t: 14, b: 26 };
    const maxV = Math.max(p.normal, ...p.rows.map((r) => r.total)) * 1.08, bw = (W - pad.l - pad.r) / months;
    const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / maxV);
    let g = "";
    p.rows.forEach((r, i) => {
      const x = pad.l + i * bw + bw * 0.12, w = bw * 0.76; let base = 0;
      for (const [v, cls] of [[r.incomeA, "a"], [r.incomeB, "b"], [r.benefits, "k"]] as [number, string][]) {
        g += `<rect class="${cls}" x="${x.toFixed(1)}" y="${y(base + v).toFixed(1)}" width="${w.toFixed(1)}" height="${(y(base) - y(base + v)).toFixed(1)}"></rect>`; base += v;
      }
      if (months <= 24 && (i % (months > 14 ? 2 : 1) === 0)) g += `<text class="ax" x="${(x + w / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${r.month}</text>`;
    });
    g += `<line class="norm" x1="${pad.l}" x2="${W - pad.r}" y1="${y(p.normal).toFixed(1)}" y2="${y(p.normal).toFixed(1)}"></line>`;
    set("chart", g);
    set("tableBody", p.rows.map((r) => `<tr><th scope="row">${r.month}</th><td class="r">${money0(r.incomeA)}${r.onLeaveA ? " (leave)" : ""}</td><td class="r">${money0(r.incomeB)}${r.onLeaveB ? " (leave)" : ""}</td><td class="r">${money0(r.benefits)}</td><td class="r"><b>${money0(r.total)}</b></td></tr>`).join(""));
    keepNote("trimNote", p.leave.trimmed ? `The rules limit parental weeks (${p.leave.parentalMax} between you), so we moved the other parent's slider to the weeks that fit.` : "");
    text("weeksTxt", `Birth parent: ${pl(p.leave.weeksA, "paid week")}. Other parent: ${pl(p.leave.weeksB, "paid week")}.`);
    const L = p.leave, parW = L.weeksA - p.mat;
    set("sheetBody", rows([
      [`Birth parent: maternity ${p.mat} weeks × ${money(p.matWeekly, 2)}`, money0(p.mat * p.matWeekly)],
      [`Birth parent: parental ${parW} weeks × ${money(L.weeklyA, 2)}`, money0(parW * L.weeklyA)],
      ...(p.topUpTotal > 0 ? [["Employer top-up (capped at full pay)", money0(p.topUpTotal)] as [string, string]] : []),
      [`Other parent: ${L.weeksB} weeks × ${money(L.weeklyB, 2)}`, money0(L.weeksB * L.weeklyB)],
      [`Pay while working (both parents, ${pl(months, "month")})`, money0(p.pay - p.mat * p.matWeekly - parW * L.weeklyA - p.topUpTotal - L.weeksB * L.weeklyB)],
      ["Pay and EI, before tax", money0(p.pay), true],
      [`Child benefits: ${money(p.kidBenefit, 2)} × ${pl(months, "month")}`, money0(p.kidBenefit * months)],
      ["Household total", money0(p.sum), true],
      [`Pay before the baby: ${money0(p.normal)} × ${pl(months, "month")}`, money0(p.normal * months)],
    ]));
  };
  wire(render, { salaryFields: ["salaryA"] });
}
