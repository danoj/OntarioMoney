import { interestRace, ruleOf72, type InterestInput, type InterestResult } from "../lib/calc/interest";
import { money, percent } from "../lib/site";

// Kids pages keep their own device-only key; never the adult profile.
const KEY = "ontario-money-kids-v1";
type Mode = "save" | "borrow";
type View = "kid" | "grown";
const SAVE: InterestInput = { principal: 1000, rate: 0.06, years: 20, perYear: 1 };
const BORROW: InterestInput = { principal: 500, rate: 0.1999, years: 5, perYear: 12 };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");
const pctTxt = (r: number) => parseFloat((r * 100).toFixed(2)) + "%";

function mode(): Mode { return (document.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value as Mode) || "save"; }
function read(): InterestInput {
  const f = document.querySelector<HTMLInputElement>('input[name="freq"]:checked')?.value === "12" ? 12 : 1;
  return { principal: Math.min(1_000_000, num(inp("principal").value)), rate: +inp("rate").value, years: +inp("years").value, perYear: f };
}
function write(s: Partial<InterestInput> & { mode?: Mode }) {
  if (s.mode) inp(s.mode === "borrow" ? "mBorrow" : "mSave").checked = true;
  if (s.principal != null) inp("principal").value = String(s.principal);
  if (s.rate != null) inp("rate").value = String(Math.max(0, Math.min(0.3, s.rate)));
  if (s.years != null) inp("years").value = String(Math.max(1, Math.min(40, Math.round(s.years))));
  if (s.perYear != null) inp(s.perYear === 12 ? "f12" : "f1").checked = true;
}
function save(patch: Record<string, unknown>) {
  try { const prev = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ ...prev, version: 1, ...patch })); } catch { /* storage blocked */ }
}
function load(): { s?: Partial<InterestInput> & { mode?: Mode }; view?: View } {
  try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && p.version === 1 ? { s: p.interest, view: p.interestView } : {}; } catch { return {}; }
}

function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
function short(v: number) { return v >= 1000 ? "$" + (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : money(v); }

/* ---------- Kid view: two jars racing ---------- */
let kidMode: Mode = "save", year = 0, kr: InterestResult = interestRace(SAVE);
function kidInput(): InterestInput { return kidMode === "borrow" ? BORROW : SAVE; }
function drawRace() {
  const root = $("race"), q = (s: string) => root.querySelector(s) as HTMLElement;
  const i = kidInput(), n = kr.rows.length, row = year ? kr.rows[year - 1] : null;
  const s = row?.simple ?? i.principal, c = row?.compound ?? i.principal, cap = kr.compound * 1.06;
  const borrow = kidMode === "borrow";
  root.classList.toggle("is-borrow", borrow);
  const h = (v: number) => (v / cap * 100).toFixed(2) + "%";
  q("[data-fill=sIn]").style.height = h(i.principal); q("[data-fill=cIn]").style.height = h(i.principal);
  const sg = q("[data-fill=sGrew]"), cg = q("[data-fill=cGrew]");
  sg.style.height = h(s - i.principal); cg.style.height = h(c - i.principal);
  sg.classList.toggle("has", s - i.principal > 0.5); cg.classList.toggle("has", c - i.principal > 0.5);
  q("[data-total=s]").textContent = money(s); q("[data-total=c]").textContent = money(c);
  q("[data-yr]").textContent = year === 0 ? "Start" : `Year ${year} of ${n}`;
  q("[data-gap]").textContent = year === 0 ? "Both jars are the same" : borrow ? `Compound costs ${money(c - s)} more` : `Compound is ahead by ${money(c - s)}`;
  q("[data-keyin]").textContent = borrow ? `What you borrowed (${money(i.principal)})` : `The money you start with (${money(i.principal)})`;
  q("[data-keygrew]").textContent = borrow ? "Interest you owe" : "Interest you earned";
  q("[data-sub=c]").textContent = borrow ? "Credit card: interest on the interest" : "Interest on the interest too";
  const msg = q("[data-msg]"); msg.className = "om-jar-msg";
  const thing = borrow ? "you owe" : "you have";
  if (year === 0) msg.textContent = borrow
    ? `You put ${money(i.principal)} on a credit card at ${pctTxt(i.rate)} and pay nothing back. Press the button to jump ahead one year.`
    : `Both jars start with ${money(i.principal)} at ${pctTxt(i.rate)} a year. Press the button to jump ahead one year.`;
  else if (year === n) {
    msg.classList.add("is-done");
    msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>${n} years later: simple interest says ${thing} ${money(s)}, compound says ${money(c)}. ${borrow ? "That's why credit card debt grows so fast if you don't pay it." : `Compound earned ${money(c - i.principal)} in interest, simple only ${money(s - i.principal)}.`}</span>`;
  } else if (kr.starYear === year) {
    msg.classList.add("is-big");
    msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>Big moment! Compound is now ahead by ${money(c - s)}. That's more than a whole year of simple interest (${money(kr.yearly)}).</span>`;
  } else if (!borrow && kr.doubleCompound === year) {
    msg.classList.add("is-big");
    msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>The compound jar just doubled! ${money(i.principal)} became ${money(c)}.${kr.doubleSimple ? ` Simple needs until year ${kr.doubleSimple}.` : ""}</span>`;
  } else {
    msg.textContent = `This year simple ${borrow ? "added" : "earned"} ${money(row!.simpleThisYear)}. Compound ${borrow ? "added" : "earned"} ${money(row!.compoundThisYear)}${year > 1 ? ", even more than last year" : ""}.`;
  }
  const step = q("[data-step]") as HTMLButtonElement;
  step.disabled = year >= n; step.textContent = year >= n ? "Race over" : "Wait another year";
  q("[data-years]").innerHTML = kr.rows.map((_, k) => `<i class="${k < year ? (kr.starYear != null && k + 1 >= kr.starYear ? "big" : "done") : ""}"></i>`).join("");
}
function setKidMode(m: Mode) {
  kidMode = m; year = 0; kr = interestRace(kidInput());
  document.querySelectorAll<HTMLButtonElement>(".om-modeswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === m)));
  $("guess").innerHTML = m === "borrow"
    ? `<span aria-hidden="true">✋</span><span><b>Guess first:</b> if you never pay it back, how much will the card say you owe after ${BORROW.years} years?</span>`
    : `<span aria-hidden="true">✋</span><span><b>Guess first:</b> after ${SAVE.years} years, how much more will the compound jar have? Then press the button.</span>`;
  drawRace();
}

/* ---------- Grown-up view ---------- */
function chart(r: InterestResult, s: InterestInput, borrow: boolean) {
  const svg = $("chart");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 240 : 300, pl = 48, pr = 12, pt = 24, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const top = Math.max(1, r.compound), step = niceStep(top / 4), yMax = Math.ceil(top / step) * step, n = r.rows.length;
  const x = (yr: number) => pl + (W - pl - pr) * (yr / Math.max(1, n)), y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  if (r.starYear != null) { const sx = x(r.starYear); g += `<rect class="wait" x="${sx.toFixed(1)}" y="${pt}" width="${(W - pr - sx).toFixed(1)}" height="${H - pt - pb}"/>`; }
  const every = n > 20 ? 5 : n > 10 ? 2 : 1;
  for (let k = 0; k <= n; k++) if (k % every === 0 || k === n) g += `<text class="ax" x="${x(k).toFixed(1)}" y="${H - 10}" text-anchor="middle">${k}</text>`;
  const pts = (f: (k: number) => number) => Array.from({ length: n + 1 }, (_, k) => `${k ? "L" : "M"}${x(k).toFixed(1)},${y(f(k)).toFixed(1)}`).join("");
  const P = s.principal;
  g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(P)}" y2="${y(P)}" style="stroke-dasharray:4 4"/>`;
  g += `<path class="ln is-on rs" d="${pts((k) => (k ? r.rows[k - 1].simple : P))}"/>`;
  g += `<path class="ln is-on rc" d="${pts((k) => (k ? r.rows[k - 1].compound : P))}"/>`;
  if (r.starYear != null) { const row = r.rows[r.starYear - 1]; g += `<text class="star" x="${x(r.starYear).toFixed(1)}" y="${(y(row.compound) - 10).toFixed(1)}" text-anchor="middle">★</text>`; }
  g += `<text class="tot" x="${x(n).toFixed(1)}" y="${(y(r.compound) - 8).toFixed(1)}" text-anchor="end">${money(r.compound)}</text>`;
  g += `<text class="tot sub" x="${x(n).toFixed(1)}" y="${(y(r.simple) + 18).toFixed(1)}" text-anchor="end">${money(r.simple)}</text>`;
  svg.innerHTML = `<desc id="chDesc">${borrow ? "Amount owed" : "Balance"} each year for ${n} years. Simple ends at ${money(r.simple)}, compound at ${money(r.compound)}.</desc>` + g;
}

function render(opts: { save?: boolean } = {}) {
  const s = read(), m = mode(), borrow = m === "borrow", r = interestRace(s);
  const set = (id: string, t: string) => { const el = $(id); if (el) el.textContent = t; };
  const gap = r.compound - r.simple;
  set("aGap", money(gap)); set("aSub", `${borrow ? "more owed" : "ahead"} after ${s.years} year${s.years === 1 ? "" : "s"}.`);
  $("aLead").firstChild!.textContent = borrow ? "Compound interest costs " : "Compound interest ends ";
  set("pLbl", borrow ? "Amount borrowed" : "Starting amount");
  $("trio").innerHTML =
    `<div><span class="k"><span class="sw" style="background:var(--s2)"></span>Simple</span><span class="v">${money(r.simple)}</span></div>` +
    `<div><span class="k"><span class="sw b3"></span>Compound</span><span class="v">${money(r.compound)}</span></div>` +
    `<div class="is-on"><span class="k">${borrow ? "Interest owed (compound)" : "Interest earned (compound)"}</span><span class="v">${money(r.compoundInterest)}</span></div>`;
  $("p1").innerHTML = "<span>" + (s.rate === 0 ? "At 0% nothing grows. Both lines stay flat."
    : `Simple interest adds the same <strong>${money(r.yearly)}</strong> every year. Compound adds ${money(r.rows[0].compoundThisYear)} in year 1 and <strong>${money(r.rows.at(-1)!.compoundThisYear)}</strong> in year ${s.years}.${r.starYear ? ` From year ${r.starYear} the gap is more than a whole year of interest.` : ""}`) + "</span>";
  $("p2").innerHTML = "<span>" + (borrow
    ? `This assumes nothing is paid back. Real credit cards need a minimum payment every month, and missing it adds fees. Paying the full balance each month means no interest at all.`
    : r.doubleCompound ? `Compound doubles the money in <strong>${r.doubleCompound} years</strong>.${r.doubleSimple ? ` Simple takes ${r.doubleSimple}.` : ` Simple doesn't double within ${s.years} years.`}` : `Neither doubles within ${s.years} years at this rate. Try more years.`) + "</span>";
  chart(r, s, borrow);

  const r72 = ruleOf72(s.rate);
  $("r72").innerHTML = s.rate > 0 ? `Divide 72 by the rate to guess how long compound interest takes to double: 72 ÷ ${parseFloat((s.rate * 100).toFixed(2))} ≈ <strong>${r72.toFixed(1)} years</strong>. ${borrow ? "For a debt, that's how fast what you owe doubles if you pay nothing." : "Check it against the chart."}` : "At 0% money never doubles.";
  $("rates72").innerHTML = [0.025, 0.06, 0.1, 0.1999].map((rt) => `<div class="om-lever"><span class="if">${pctTxt(rt)} ${rt === 0.1999 ? "credit card" : rt === 0.025 ? "savings account" : rt === 0.06 ? "invested" : "a great year"}</span><span class="then">≈ ${ruleOf72(rt).toFixed(1)} yrs to double</span><span class="why">Exact: ${(Math.log(2) / Math.log(1 + rt)).toFixed(1)} years, interest added yearly.</span><button class="try" type="button" data-r="${rt}">Try it</button></div>`).join("");

  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = r.rows.map((y) =>
    `<tr${r.starYear === y.year ? ' style="font-weight:600"' : ""}><td>${y.year}${r.starYear === y.year ? " ★" : ""}</td><td class="r">${money(y.simple, 2)}</td><td class="r">${money(y.compound, 2)}</td><td class="r">${money(y.gap, 2)}</td></tr>`).join("");
  set("wNote", `Simple: ${money(s.principal)} × (1 + ${s.rate.toFixed(4).replace(/0+$/, "")} × years). Compound: ${money(s.principal)} × (1 + ${s.rate.toFixed(4).replace(/0+$/, "")}${s.perYear === 12 ? " ÷ 12" : ""})^(${s.perYear === 12 ? "12 × " : ""}years).`);

  const fill = (k: string, t: string) => document.querySelectorAll<HTMLElement>(`[data-l="${k}"]`).forEach((el) => (el.textContent = t));
  fill("p", money(s.principal)); fill("r", pctTxt(s.rate)); fill("y", String(s.years)); fill("yearly", money(r.yearly));
  fill("s", money(r.simple, 2)); fill("c", money(r.compound, 2)); fill("rd", String(+s.rate.toFixed(4)));
  fill("cf", s.perYear === 12 ? `(1 + ${+s.rate.toFixed(4)} ÷ 12)` : String(+(1 + s.rate).toFixed(4))); fill("exp", s.perYear === 12 ? `12 × ${s.years}` : String(s.years));

  $("rateOut").textContent = percent(s.rate, s.rate * 1000 % 1 ? 2 : 1); $("yearsOut").textContent = String(s.years);
  ["rate", "years"].forEach((id) => setPct(inp(id)));
  document.querySelectorAll<HTMLButtonElement>("#chips button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.p! === s.principal)));
  document.querySelectorAll<HTMLButtonElement>("#rates button").forEach((b) => b.setAttribute("aria-pressed", String(Math.abs(+b.dataset.r! - s.rate) < 1e-9)));
  $("main").dataset.mode = m;
  if (opts.save !== false) save({ interest: { ...s, mode: m } });
}

function setView(v: View, remember = true) {
  $("main").dataset.view = v;
  document.querySelectorAll<HTMLButtonElement>(".om-viewswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  if (remember) save({ interestView: v });
  if (v === "grown") render({ save: false });
}

export function initInterestPage() {
  const q = new URLSearchParams(location.search), stored = load();
  const urlView = q.get("view") === "grown" ? "grown" : q.get("view") === "kid" ? "kid" : null;
  if (stored.s) write(stored.s);
  if (q.get("mode") === "borrow") { write({ ...BORROW, mode: "borrow" }); setKidMode("borrow"); } else setKidMode("save");

  const race = $("race");
  race.querySelector("[data-step]")!.addEventListener("click", () => { if (year < kr.rows.length) { year++; drawRace(); } });
  race.querySelector("[data-reset]")!.addEventListener("click", () => { year = 0; drawRace(); });
  document.querySelectorAll<HTMLButtonElement>(".om-modeswitch button").forEach((b) => b.addEventListener("click", () => setKidMode(b.dataset.m as Mode)));
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-v]"); if (b) setView(b.dataset.v as View); });

  ["principal", "rate", "years"].forEach((id) => inp(id).addEventListener("input", () => render()));
  document.querySelectorAll<HTMLInputElement>('input[name="freq"]').forEach((el) => el.addEventListener("change", () => render()));
  document.querySelectorAll<HTMLInputElement>('input[name="mode"]').forEach((el) => el.addEventListener("change", () => { write(el.value === "borrow" ? BORROW : SAVE); render(); }));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("chips").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return; write({ principal: +b.dataset.p! }); render(); });
  $("rates").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button"); if (!b) return; write({ rate: +b.dataset.r! }); render(); });
  $("rates72").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".try"); if (!b) return; write({ rate: +b.dataset.r! }); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" }); });
  $("clear").addEventListener("click", () => { write({ ...SAVE, mode: "save" }); render(); });
  $("print").addEventListener("click", () => { document.body.classList.add("print-lesson"); window.print(); });
  addEventListener("afterprint", () => document.body.classList.remove("print-lesson"));
  let rt = 0; addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => render({ save: false }), 150); });
  setView(urlView ?? stored.view ?? "kid", false);
  render({ save: false });
}
