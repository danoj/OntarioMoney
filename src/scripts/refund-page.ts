import rates from "../../data/rates-2026.json";
import type { RatesYear } from "../lib/calc/salary";
import { salaryAfterTax } from "../lib/calc/salary";
import { rrspRefundCalc, contributionForRefund, maxDeduction, carryForward, roomCheck, taxFor } from "../lib/calc/rrsp-refund";
import { money, percent } from "../lib/site";
import { reformat } from "./money-input";
import { $, inp, num, fmt, loadSlice, saveSlice, clearSlice, wireShare, wirePin, esc } from "./retire-common";

const R = rates as unknown as RatesYear;
const KEY = "rrspRefund";
const L = rates.registered;
interface State { salary: number; rrsp: number; mode: "fwd" | "rev"; want: number; other: number; fhsa: number; withheld: number; noa: number }
const IDS: [keyof State, string][] = [["salary", "salary"], ["rrsp", "rrsp"], ["want", "want"], ["other", "other"], ["fhsa", "fhsaDed"], ["withheld", "withheld"], ["noa", "noa"]];
const COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];

function read(): State {
  return {
    salary: num(inp("salary").value), rrsp: num(inp("rrsp").value), mode: inp("mRev").checked ? "rev" : "fwd", want: num(inp("want").value),
    other: num(inp("other").value), fhsa: num(inp("fhsaDed").value), withheld: num(inp("withheld").value), noa: num(inp("noa").value),
  };
}
function write(s: Partial<State>) {
  for (const [k, id] of IDS) if (s[k] != null && typeof s[k] === "number") inp(id).value = (s[k] as number) ? fmt(s[k] as number) : "";
  if (s.mode) { inp(s.mode === "rev" ? "mRev" : "mFwd").checked = true; }
}
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("salary")) return null;
  const o: Partial<State> = {};
  for (const [k] of IDS) if (q.has(k)) (o as Record<string, number>)[k] = num(q.get(k));
  if (q.get("mode") === "rev") o.mode = "rev";
  return o;
}
function shareQuery(s: State) {
  const q = new URLSearchParams();
  for (const [k] of IDS) { const v = s[k] as number; if (v) q.set(k, String(Math.round(v))); }
  if (s.mode === "rev") q.set("mode", "rev");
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

function render(opts: { save?: boolean } = {}) {
  const s = read();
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
    ? `<span>You put in ${money(contribution)} and get back ${dollars2(rrspRefund)}, so the contribution really costs ${dollars2(realCost)}. The refund isn't free: the money is taxed again when you take it out.</span>`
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

  // carry forward
  const cf = carryForward({ ...fhsaOnly, fhsa: 0 }, R, contribution);
  if (cf && contribution > 0) {
    $("cf").innerHTML = `<div class="is-on"><span class="k">Deduct this year</span><span class="v">${dollars2(rrspRefund)}</span></div><div><span class="k">Carry it to a ${money(cf.income)} year</span><span class="v">${dollars2(cf.saved)}</span></div>`;
    $("cfPlain").innerHTML = cf.saved > rrspRefund + 1
      ? `<span>If next year you'll earn about ${money(cf.income)} (the next bracket up), the same deduction saves <strong>${dollars2(cf.saved - rrspRefund)} more</strong>. That's only worth waiting for if you really expect the raise, since you'll wait a year for the refund.</span>`
      : `<span>Waiting wouldn't help here. In a year when you earn about ${money(cf.income)}, the same deduction saves ${dollars2(cf.saved)}, which is not more than the ${dollars2(rrspRefund)} you get now. Claiming it now is simplest.</span>`;
  } else { $("cf").innerHTML = ""; $("cfPlain").textContent = contribution > 0 ? "You're already in the top bracket, so there's no higher bracket to wait for." : "Enter a contribution to compare."; }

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
  const trs = Array.from(document.querySelectorAll<HTMLTableRowElement>("#bySalary tbody tr"));
  let best: HTMLTableRowElement | null = null, bd = Infinity;
  for (const tr of trs) { tr.classList.remove("is-me"); const dd = Math.abs(+tr.dataset.salary! - s.salary); if (dd < bd) { bd = dd; best = tr; } }
  if (best && s.salary > 0) best.classList.add("is-me");

  if (opts.save !== false) {
    saveSlice(KEY, s);
    try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ }
  }
  void taxFor; void usable; void percent;
}

function deadline() {
  const w = (window as unknown as { __RRSP_REFUND?: { deadline: string; year: number } }).__RRSP_REFUND;
  if (!w) return;
  const [y, m, d] = w.deadline.split("-").map(Number);
  const today = new Date(), t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((Date.UTC(y, m - 1, d) - t0) / 86400000);
  $("dlDays").textContent = days >= 0 ? `${days} day${days === 1 ? "" : "s"}` : "Passed";
  if (days < 0) $("dlTxt").textContent = `The ${w.year} deadline has passed. Contributions made now count for ${w.year + 1}.`;
  else $("dlTxt").textContent = `left to contribute for ${w.year} (until ${new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })}).`;
}

export function initRefundPage() {
  const start = fromUrl() ?? loadSlice<State>(KEY);
  if (start) { write(start); if ((start as State).salary == null) fromProfile(); }
  else fromProfile();
  for (const [, id] of IDS) inp(id).addEventListener("input", () => { reformat(inp(id)); render(); });
  for (const id of ["mFwd", "mRev"]) inp(id).addEventListener("change", () => render());
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  deadline();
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
