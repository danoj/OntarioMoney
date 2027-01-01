import type { RatesYear } from "../lib/calc/salary";
import { REFUND_YEARS, defaultRefundYear, isoDay, type RefundYear } from "../lib/refund-years";
import { salaryAfterTax } from "../lib/calc/salary";
import { rrspRefundCalc, contributionForRefund, maxDeduction, carryOptions, coverContribution, reinvestOnce, savedBy, roomCheck, taxFor } from "../lib/calc/rrsp-refund";
import { money, percent } from "../lib/site";
import { reformat } from "./money-input";
import { $, inp, num, fmt, loadSlice, saveSlice, clearSlice, wireShare, wirePin, esc } from "./retire-common";

let year: RefundYear = defaultRefundYear(new Date());
let R: RatesYear = REFUND_YEARS[year].rates;
const KEY = "rrspRefund";
let L = REFUND_YEARS[year].reg;
interface State { year: RefundYear; salary: number; rrsp: number; mode: "fwd" | "rev"; want: number; other: number; fhsa: number; withheld: number; noa: number; cfSalary: number; loanRate: number; loanMonths: number }
const IDS: [keyof State, string][] = [["salary", "salary"], ["rrsp", "rrsp"], ["want", "want"], ["other", "other"], ["fhsa", "fhsaDed"], ["withheld", "withheld"], ["noa", "noa"], ["cfSalary", "cfSalary"], ["loanRate", "loanRate"], ["loanMonths", "loanMonths"]];
let borrowTouched = false, borrowVal = 0;
const COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];

function read(): State {
  return {
    year: inp("ty27").checked ? 2027 : 2026, salary: num(inp("salary").value), rrsp: num(inp("rrsp").value), mode: inp("mRev").checked ? "rev" : "fwd", want: num(inp("want").value),
    other: num(inp("other").value), fhsa: num(inp("fhsaDed").value), withheld: num(inp("withheld").value), noa: num(inp("noa").value),
    cfSalary: num(inp("cfSalary").value), loanRate: inp("loanRate").value.trim() === "" ? 0 : num(inp("loanRate").value), loanMonths: num(inp("loanMonths").value),
  };
}
function write(s: Partial<State>) {
  for (const [k, id] of IDS) if (s[k] != null && typeof s[k] === "number") inp(id).value = k === "loanRate" ? String(s[k]) : (s[k] as number) ? fmt(s[k] as number) : "";
  if (s.mode) { inp(s.mode === "rev" ? "mRev" : "mFwd").checked = true; }
  if (s.year) inp(s.year === 2027 ? "ty27" : "ty26").checked = true;
}
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("salary")) return null;
  const o: Partial<State> = {};
  for (const [k] of IDS) if (q.has(k)) (o as Record<string, number>)[k] = num(q.get(k));
  if (q.get("mode") === "rev") o.mode = "rev";
  if (q.get("year") === "2026" || q.get("year") === "2027") o.year = +q.get("year")! as RefundYear;
  return o;
}
function shareQuery(s: State) {
  const q = new URLSearchParams();
  for (const [k] of IDS) { const v = s[k] as number; if (v) q.set(k, String(Math.round(v))); }
  if (s.mode === "rev") q.set("mode", "rev");
  q.set("year", String(s.year));
  return "?" + q.toString();
}

const pct = (v: number, d = 2) => (v * 100).toFixed(d) + "%";
const dollars2 = (v: number) => money(v, 2);

function slicesUi(res: ReturnType<typeof rrspRefundCalc>, contribution: number) {
  const bar = $("sliceBar"), rows = $("sliceRows");
  if (!res.slices.length || contribution <= 0) { bar.innerHTML = ""; rows.innerHTML = ""; $("slicePlain").textContent = "Enter a contribution to see which brackets it comes from."; return; }
  bar.innerHTML = res.slices.map((sl, i) => `<i style="flex-grow:${sl.to - sl.from};background:${COLORS[i % COLORS.length]}" title="${money(sl.from)} to ${money(sl.to)}: ${pct(sl.rate)}"></i>`).join("");
  rows.innerHTML = res.slices.map((sl, i) => {
    const hp = res.slices.length > 1 && sl.to - sl.from <= 1500 && ((i > 0 && sl.rate > res.slices[i - 1].rate + 0.1) || (i < res.slices.length - 1 && sl.rate > res.slices[i + 1].rate + 0.1)) ? " (includes the Ontario Health Premium step)" : "";
    const col = COLORS[i % COLORS.length];
    return `<div class="om-slicerow"><span class="k"><i style="background:${col}"></i>${money(sl.from)} to ${money(sl.to)}</span><span class="v"><strong>${dollars2(sl.saved)}</strong> at ${pct(sl.rate)}${hp}</span><span class="om-stackbar"><i style="flex-grow:${sl.from};background:transparent"></i><i style="flex-grow:${sl.to - sl.from};background:${col};min-width:3px"></i><i style="flex-grow:${Math.max(0, contribution - sl.to)};background:transparent"></i></span></div>`;
  }).join("");
  const first = res.slices[0], last = res.slices[res.slices.length - 1];
  $("slicePlain").innerHTML = res.slices.length === 1
    ? `<span>All ${money(contribution)} comes off one tax rate, ${pct(first.rate)}, so it saves ${dollars2(first.saved)}.</span>`
    : `<span>The first ${money(first.to)} saves ${pct(first.rate)}; the last slice saves ${pct(last.rate)}. Together they make ${dollars2(res.rrspRefund)}, an average of ${pct(res.refundRate)}.</span>`;
}

const fmtLong = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
const fmtShort = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

/** Switch the page to a tax year: rates, limits, stamp, table, countdown. */
function setYear(y: RefundYear) {
  year = y; R = REFUND_YEARS[y].rates; L = REFUND_YEARS[y].reg;
  $("stampYear").textContent = String(y);
  $("stampChecked").textContent = fmtShort(REFUND_YEARS[y].checked);
  $("tblYear").textContent = String(y);
  document.querySelectorAll<HTMLElement>("[data-year]").forEach((el) => { el.hidden = +el.dataset.year! !== y; });
  const dl = fmtLong(L.rrspDeadline);
  $("fwdHelp").textContent = `Contributions up to ${dl} count for ${y}.`;
  $("tyHelp").textContent = y === 2026
    ? `Contributions made up to ${dl} (the first 60 days of 2027 included) can go on your 2026 return, worked out at 2026 rates.`
    : `Contributions made during 2027, up to ${dl}, can go on your 2027 return, worked out at 2027 rates. If you're contributing in the first 60 days of 2027 and claiming it on your 2026 return, choose 2026.`;
  deadline();
}

function render(opts: { save?: boolean } = {}) {
  const s = read();
  if (s.year !== year) setYear(s.year);
  $("fFwd").hidden = s.mode === "rev"; $("fRev").hidden = s.mode !== "rev";
  const base = { salary: s.salary, otherIncome: s.other, rrsp: 0, fhsa: s.fhsa };
  const fhsaOnly = { ...base, rrsp: 0 };
  let contribution = s.rrsp;
  if (s.mode === "rev") {
    const c = contributionForRefund({ ...fhsaOnly, fhsa: 0 }, R, s.want);
    if (c == null) { contribution = maxDeduction({ ...fhsaOnly, fhsa: 0 }, R); $("wantTxt").textContent = `A ${money(s.want)} refund is more than this income can get back. The most is about ${money(rrspRefundCalc({ ...fhsaOnly, rrsp: contribution }, R).rrspRefund)}.`; }
    else { contribution = c; $("wantTxt").innerHTML = `To get ${money(s.want)} back, contribute <strong>${money(c)}</strong>. That costs you ${money(c - rrspRefundCalc({ ...fhsaOnly, rrsp: c }, R).rrspRefund)} after the refund.`; }
  }
  const res = rrspRefundCalc({ ...fhsaOnly, rrsp: contribution, withheld: s.withheld }, R);
  const usable = Math.round(res.deduction - Math.min(s.fhsa, res.deduction));
  const cap = maxDeduction({ ...fhsaOnly, fhsa: 0 }, R);

  // hero
  const refundShown = s.fhsa > 0 ? res.refund : res.rrspRefund;
  const hasAny = contribution > 0 || s.fhsa > 0;
  $("heroLead").textContent = s.mode === "rev" ? `To get ${money(s.want)} back, put in ${money(contribution)} and you'll get` : (s.fhsa > 0 ? "Your RRSP and FHSA deductions get you back" : "Your RRSP contribution gets you back");
  $("heroVal").textContent = hasAny ? dollars2(refundShown) : "$0.00";
  $("heroSub").textContent = hasAny ? `in tax. That's ${pct(res.refundRate, 1)} of your ${money(contribution)} contribution.` : "in tax. Enter a contribution to start.";
  $("pinVal").textContent = dollars2(refundShown);

  // split bar: contribution = refund slice + real cost slice
  const rrspRefund = res.rrspRefund, realCost = res.realCost;
  $("splitBar").innerHTML = contribution > 0 ? `<i style="flex-grow:${Math.max(0.001, rrspRefund)};background:var(--keep)"></i><i style="flex-grow:${Math.max(0.001, realCost)};background:var(--s2)"></i>` : "";
  $("splitKey").innerHTML = contribution > 0 ? `<span><i style="background:var(--keep)"></i>Refund ${dollars2(rrspRefund)}</span><span><i style="background:var(--s2)"></i>Real cost ${dollars2(realCost)}</span>` : "";
  $("duo").innerHTML = `<div class="is-on"><span class="k">The refund</span><span class="v">${dollars2(refundShown)}</span></div><div><span class="k">Real cost after refund</span><span class="v">${dollars2(realCost)}</span></div>`;
  $("plain").innerHTML = contribution > 0
    ? `<span>You put in ${money(contribution)} and get back ${dollars2(rrspRefund)}, so the contribution really costs ${dollars2(realCost)}. The refund is yours to keep and isn't taxed again; it's the money inside the RRSP that's taxed when you take it out.</span>`
    : `<span>The refund is the tax on your income without the deduction, minus the tax with it.</span>`;

  // stats
  $("stRate").textContent = contribution > 0 ? pct(res.refundRate, 1) : "–";
  $("stRateP").textContent = contribution > 0 ? `${dollars2(rrspRefund)} on ${money(contribution)}` : "of what you put in";
  $("stMarg").textContent = `${pct(res.marginalBefore, 2)} → ${pct(res.marginalAfter, 2)}`;
  $("stMargP").textContent = "on your next dollar, before → after";
  $("stTotal").textContent = dollars2(Math.abs(res.totalRefund));
  $("stTotalP").textContent = (res.totalRefund >= 0 ? "refund on your return" : "you'd owe") + (s.withheld ? ` (tax withheld ${money(s.withheld)})` : " if your employer withheld as if no contribution");

  // room + cap notes
  const rn = $("roomNote"), rcheck = s.noa > 0 ? roomCheck(contribution, s.noa) : null;
  if (rcheck && rcheck.level !== "ok") {
    rn.hidden = false;
    (rn.lastElementChild as HTMLElement).innerHTML = rcheck.level === "buffer"
      ? `You're ${money(contribution - s.noa)} over your limit. CRA allows a $2,000 lifetime buffer, so there's no penalty yet, but you can't deduct that part.`
      : `You're ${money(contribution - s.noa)} over your limit, ${money(rcheck.over)} past the $2,000 buffer. CRA charges 1% a month on that, about <strong>${money(rcheck.penaltyPerMonth, 2)} a month</strong>, until you withdraw it or earn room.`;
  } else if (!s.noa && contribution > L.rrspDollarLimit) {
    rn.hidden = false;
    (rn.lastElementChild as HTMLElement).innerHTML = `The most new room anyone gets for ${R.taxYear} is ${money(L.rrspDollarLimit)}. If you have unused room from earlier years you may be fine; check your Notice of Assessment.`;
  } else rn.hidden = true;
  const cn = $("capNote");
  if (s.mode !== "rev" && s.rrsp > cap) { cn.hidden = false; (cn.lastElementChild as HTMLElement).textContent = `Only ${money(cap)} of this can be deducted: your taxable income would go to zero.`; }
  else cn.hidden = true;

  slicesUi(res, Math.min(contribution, cap));

  // put the refund to work: reinvest, or borrow so the refund covers the extra
  const wi = { ...fhsaOnly, fhsa: 0 };
  const own = Math.min(contribution, cap);
  if (own > 0) {
    const re = reinvestOnce(wi, R, own), cov = coverContribution(wi, R, own);
    $("workIntro").innerHTML = `<span>If you don't need your ${dollars2(res.rrspRefund)} refund, put it in the RRSP too. That makes the contribution ${money(re.contribution)}, which earns a further ${dollars2(re.extraRefund)} refund. Or borrow against the refund and put even more in now. Slide to choose how much.</span>`;
    $("workCards").innerHTML = `<div class="is-on"><span class="k">Add the refund once</span><span class="v">${money(re.contribution)}</span><span class="s">${money(own)} + ${dollars2(re.firstRefund)}</span></div>`;
    // borrow slider: 0 up to the most the refund pays back; partial borrowing leaves cash in hand
    const slider = inp("borrow"), maxLoan = Math.max(0, cov.loan);
    slider.min = "0"; slider.max = String(Math.max(maxLoan, 1)); slider.step = "100";
    let loan = borrowTouched ? Math.min(Math.max(0, borrowVal), maxLoan) : maxLoan;
    if (maxLoan > 0 && loan !== maxLoan) loan = Math.round(loan / 100) * 100 > maxLoan ? maxLoan : Math.round(loan / 100) * 100;
    slider.value = String(loan);
    slider.style.setProperty("--pct", `${maxLoan ? ((loan / maxLoan) * 100).toFixed(2) : 0}%`);
    $("borrowEnd").textContent = `${money(maxLoan)} (the refund covers it all)`;
    $("borrowLbl").textContent = `Borrow ${money(loan)}`;
    const total = Math.min(cap, own + loan), refundOn = savedBy(wi, R, total), left = refundOn - loan;
    const interest = loan * (s.loanRate / 100) * (s.loanMonths / 12);
    $("borrowCards").innerHTML = `<div><span class="k">You contribute</span><span class="v">${money(total)}</span><span class="s">${money(own)} yours + ${money(loan)} loan</span></div><div><span class="k">Refund you get</span><span class="v">${dollars2(refundOn)}</span><span class="s">on the bigger contribution</span></div><div class="is-on"><span class="k">${left >= 0 ? "Cash left in hand" : "Loan still owing"}</span><span class="v">${dollars2(Math.abs(left))}</span><span class="s">${left >= 0 ? "refund after repaying the loan" : "you'd pay this yourself"}</span></div>`;
    const room = s.noa > 0 ? roomCheck(total, s.noa) : null;
    $("workPlain").innerHTML = `<span>${loan === 0 ? "No borrowing: you put in only your own money." : loan >= maxLoan ? `Borrowing ${money(loan)} lets you contribute ${money(total)} for the same ${money(own)} out of your pocket. The refund pays the loan off.` : `Borrowing ${money(loan)} puts ${money(total)} in the RRSP. The ${dollars2(refundOn)} refund pays the loan off and leaves you ${dollars2(left)} in your pocket.`} About ${money(interest, 2)} of interest if you repay it in ${s.loanMonths || 0} month${s.loanMonths === 1 ? "" : "s"}.${cov.capped ? " That's all this income can deduct." : ""}${room && room.level !== "ok" ? ` <strong>That's ${money(total - s.noa)} over your limit, so check your room first.</strong>` : ""}</span>`;
    $("loanInputs").hidden = false; $("borrowBox").hidden = false;
  } else { $("workIntro").textContent = "Enter a contribution to see how much more the refund could add."; $("workCards").innerHTML = ""; $("workPlain").textContent = ""; $("loanInputs").hidden = true; $("borrowBox").hidden = true; $("borrowCards").innerHTML = ""; }

  // carry forward: only higher-bracket years make sense
  const co = carryOptions(wi, R, own);
  if (own > 0 && co.options.length) {
    $("cfIntro").innerHTML = `<span>You don't have to claim it this year. An unused RRSP deduction carries forward with <strong>no time limit</strong>, so you can hold it for a year when you earn more and the same deduction saves more. Waiting only pays if you're confident you'll reach that pay, and your refund comes later.</span>`;
    const pick = s.cfSalary > s.salary ? s.cfSalary : 0;
    $("cfRows").innerHTML = `<div class="om-cfrow is-now"><span class="k">This year, at ${money(s.salary)}</span><span class="v">${dollars2(co.now)}</span><span class="p">${pct(co.nowRate, 1)}</span></div>` + co.options.map((o) => `<button type="button" class="om-cfrow" data-sal="${o.salary}"><span class="k">If you claim it at ${money(o.salary)}</span><span class="v">${dollars2(o.saved)}</span><span class="p">${pct(o.rate, 1)} · <strong>${money(o.extra)} more</strong></span></button>`).join("");
    $("cfRows").querySelectorAll<HTMLButtonElement>("button").forEach((btn) => btn.addEventListener("click", () => { inp("cfSalary").value = fmt(+btn.dataset.sal!); render(); }));
    if (pick) {
      const sv = savedBy({ ...wi, salary: pick }, R, own);
      $("cfPlain").innerHTML = sv > co.now ? `<span>At ${money(pick)} the same ${money(own)} deduction saves <strong>${dollars2(sv)}</strong>, ${money(sv - co.now)} more than now (${pct(sv / own, 1)} vs ${pct(co.nowRate, 1)}). Ask yourself how likely it is that you'll earn that, and when.</span>` : `<span>At ${money(pick)} the deduction would save ${dollars2(sv)}, which is not more than the ${dollars2(co.now)} you get now, so there's nothing to gain by waiting for that pay.</span>`;
    } else $("cfPlain").innerHTML = `<span>Tap a row, or type a salary, to see the comparison.</span>`;
  } else {
    $("cfIntro").textContent = own > 0 ? "There's no higher tax bracket above your income to wait for, so claiming it now is the best use." : "Enter a contribution to compare claiming it now with a later, higher-earning year.";
    $("cfRows").innerHTML = ""; $("cfPlain").textContent = "";
  }

  // working
  const a = salaryAfterTax({ salary: s.salary, otherIncome: s.other }, R), b = salaryAfterTax({ salary: s.salary, otherIncome: s.other, rrsp: Math.min(contribution, cap), fhsa: s.fhsa }, R);
  const rows: [string, number, number, boolean?][] = [
    ["Income (employment + other)", a.gross + s.other, b.gross + s.other],
    ["Less RRSP and FHSA deductions", 0, Math.min(contribution, cap) + s.fhsa],
    ["Less CPP enhancement and CPP2", a.cppFirstAdditional + a.cpp2, b.cppFirstAdditional + b.cpp2],
    ["Taxable income", a.taxableIncome, b.taxableIncome, true],
    ["Federal tax after credits", a.federal.tax, b.federal.tax],
    ["Ontario tax after credits, surtax, reduction", a.provincial.tax - a.provincial.healthPremium, b.provincial.tax - b.provincial.healthPremium],
    ["Ontario Health Premium", a.provincial.healthPremium, b.provincial.healthPremium],
    ["Total income tax", a.incomeTax, b.incomeTax, true],
  ];
  const diff = a.incomeTax - b.incomeTax;
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([k, x, y, sum], i) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${i + 1}</td><td>${esc(k)}</td><td class="r">${dollars2(x)}</td><td class="r">${dollars2(y)}</td></tr>`).join("")
    + `<tr class="sum"><td class="ln"></td><td>Refund (tax without − tax with)</td><td class="r"></td><td class="r">${dollars2(diff)}</td></tr>`;

  // table highlight: nearest salary row
  const trs = Array.from(document.querySelectorAll<HTMLTableRowElement>(".bySalary tbody tr"));
  let best: HTMLTableRowElement | null = null, bd = Infinity;
  for (const tr of trs) { tr.classList.remove("is-me"); const dd = Math.abs(+tr.dataset.salary! - s.salary); if (dd < bd) { bd = dd; best = tr; } }
  if (best && s.salary > 0) best.classList.add("is-me");

  if (opts.save !== false) {
    saveSlice(KEY, s);
    try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ }
  }
  void taxFor; void usable; void percent;
}

/** Time left in the units that fit, counted on the calendar and rounded down so it never overstates. */
export function timeLeft(today: Date, end: Date): string {
  const pl = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const days = Math.round((end.getTime() - today.getTime()) / 86400000);
  let months = (end.getUTCFullYear() - today.getUTCFullYear()) * 12 + end.getUTCMonth() - today.getUTCMonth();
  const addMonths = (n: number) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + n, Math.min(today.getUTCDate(), new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + n + 1, 0)).getUTCDate())));
  if (addMonths(months) > end) months--;
  const rest = Math.round((end.getTime() - addMonths(months).getTime()) / 86400000);
  if (days >= 365) { const y = Math.floor(months / 12), m = months - y * 12; return m ? `${pl(y, "year")} and ${pl(m, "month")}` : pl(y, "year"); }
  if (months >= 2) { const w = Math.floor(rest / 7); return w ? `${pl(months, "month")} and ${pl(w, "week")}` : rest ? `${pl(months, "month")} and ${pl(rest, "day")}` : pl(months, "month"); }
  if (days >= 14) { const w = Math.floor(days / 7), d = days - w * 7; return d ? `${pl(w, "week")} and ${pl(d, "day")}` : pl(w, "week"); }
  return pl(days, "day");
}

function deadline() {
  const [y, m, d] = L.rrspDeadline.split("-").map(Number), ty = R.taxYear;
  const today = new Date(), t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const end = Date.UTC(y, m - 1, d), days = Math.round((end - t0) / 86400000);
  $("dlDays").textContent = days > 0 ? timeLeft(new Date(t0), new Date(end)) : days === 0 ? "Today" : "Passed";
  const nice = new Date(end).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  $("dlTxt").textContent = days > 0 ? `left to contribute for ${ty} (until ${nice}).` : days === 0 ? `is the last day to contribute for ${ty}.` : `The ${ty} deadline (${nice}) has passed. Contributions made now count for ${ty + 1}.`;
  // timeline: Jan 1 of the tax year to the deadline; the last 60 days is the "first 60 days" window
  const start = Date.UTC(ty, 0, 1), yearEnd = Date.UTC(ty, 11, 31), span = end - start;
  const pos = (t: number) => Math.max(0, Math.min(100, ((t - start) / span) * 100));
  const ye = pos(yearEnd), now = pos(t0);
  $("timeline").innerHTML = `<div class="tl-bar"><i class="tl-year" style="width:${ye}%"></i><i class="tl-60" style="width:${100 - ye}%"></i>${days >= 0 ? `<b class="tl-now" style="left:${now}%"><span>Today</span></b>` : ""}</div><div class="tl-lab"><span>Jan 1, ${ty}</span><span>${fmtShort(L.rrspDeadline)}</span></div><div class="om-key"><span><i style="background:var(--s1)"></i>The ${ty} tax year</span><span><i style="background:var(--s2)"></i>First 60 days of ${ty + 1}: still counts for ${ty}</span></div>`;
}

export function initRefundPage() {
  const start = fromUrl() ?? loadSlice<State>(KEY);
  // a saved year whose deadline has passed gives way to today's default
  const dflt = defaultRefundYear(new Date());
  if (start && start.year && isoDay(new Date()) > REFUND_YEARS[start.year].reg.rrspDeadline && start.year !== dflt && !new URLSearchParams(location.search).has("year")) start.year = dflt;
  if (start && !start.year) start.year = dflt;
  if (!start) inp(dflt === 2027 ? "ty27" : "ty26").checked = true;
  if (start) { write(start); if ((start as State).salary == null) fromProfile(); }
  else fromProfile();
  for (const [, id] of IDS) inp(id).addEventListener("input", () => { reformat(inp(id)); render(); });
  inp("borrow").addEventListener("input", () => { borrowTouched = true; borrowVal = +inp("borrow").value; render({ save: false }); });
  $("borrowMax").addEventListener("click", () => { borrowTouched = false; render({ save: false }); });
  for (const id of ["mFwd", "mRev", "ty26", "ty27"]) inp(id).addEventListener("change", () => render());
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  setYear(read().year);
  const more = document.getElementById("more") as HTMLDetailsElement | null;
  if (more && (inp("other").value || inp("fhsaDed").value || inp("withheld").value || inp("noa").value)) more.open = true;
  render({ save: !!start });
}

/** First visit: pick up the salary and RRSP amount from the salary page if you used it there. */
function fromProfile() {
  try {
    const p = JSON.parse(localStorage.getItem("ontario-money-profile-v1") || "null");
    if (p && p.version === 1) { if (p.salary) inp("salary").value = fmt(p.salary + (p.bonus || 0)); if (p.rrspThisYear) inp("rrsp").value = fmt(p.rrspThisYear); }
  } catch { /* ignore */ }
}
