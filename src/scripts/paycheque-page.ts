import rates from "../../data/rates-2027.json";
import { paycheque, PAYS_PER_YEAR, type PayInput } from "../lib/calc/paycheque";
import type { RatesYear } from "../lib/calc/salary";
import { money } from "../lib/site";

const R = rates as unknown as RatesYear;
const MW = (rates as any).minimumWage.ontario as { general: number; student: number };
const KEY = "ontario-money-kids-v1";
type View = "kid" | "grown";
const DEFAULTS: PayInput = { wage: MW.student, hoursPerWeek: 12, age: 16 };
const m2 = (n: number) => money(n, 2);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");

function read(): PayInput { return { wage: Math.min(200, num(inp("wage").value)), hoursPerWeek: +inp("hours").value, age: +inp("age").value }; }
function write(s: Partial<PayInput>) {
  if (s.wage != null) inp("wage").value = s.wage.toFixed(2);
  if (s.hoursPerWeek != null) inp("hours").value = String(Math.max(2, Math.min(40, Math.round(s.hoursPerWeek))));
  if (s.age != null) inp("age").value = String(Math.max(14, Math.min(21, Math.round(s.age))));
}
function save(patch: Record<string, unknown>) { try { const prev = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ ...prev, version: 1, ...patch })); } catch { /* blocked */ } }
function load(): { s?: Partial<PayInput>; view?: View } { try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && p.version === 1 ? { s: p.pay, view: p.payView } : {}; } catch { return {}; } }

let pay = 1;
function drawKid() {
  const s = read(), p = paycheque(s, R), root = $("stubStage"), q = (sel: string) => root.querySelector(sel) as HTMLElement;
  const c = (k: string, v: number, neg = false) => { q(`[data-c=${k}]`).textContent = (neg && v > 0 ? "−" : "") + m2(v); q(`[data-y=${k}]`).textContent = (neg && v > 0 ? "−" : "") + m2(v * pay); };
  c("gross", p.gross); c("ei", p.ei, true); c("cpp", p.cpp, true); c("tax", p.tax, true); c("net", p.net);
  q("[data-payno]").textContent = `Pay ${pay} of ${PAYS_PER_YEAR}`;
  q("[data-hrs]").textContent = `${+p.hoursPerPay.toFixed(1)} hours × ${m2(s.wage)}`;
  q("[data-cppnote]").textContent = p.cppApplies ? "Canada Pension Plan" : "Starts at 18";
  q("[data-total]").textContent = m2(p.net * pay);
  const msg = q("[data-msg]"); msg.className = "om-jar-msg";
  if (pay === 1) msg.textContent = `You earned ${m2(p.gross)}, but ${m2(p.gross - p.net)} came off before it reached your account. Press the button for your next payday.`;
  else if (pay === PAYS_PER_YEAR) { msg.classList.add("is-done"); msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>A whole year! You earned ${m2(p.yearGross)} and kept ${m2(p.yearNet)}.${p.yearTax > 0 ? ` File a tax return: some of the ${m2(p.yearTax)} tax may come back.` : " No income tax came off: your yearly pay is under the amount where tax starts."}</span>`; }
  else if (pay === 13) { msg.classList.add("is-big"); msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>Half a year: ${m2(p.net * 13)} in your account. Save 25% of each pay and you'd have ${m2(p.net * 13 * 0.25)} put away.</span>`; }
  else msg.textContent = `Payday ${pay}: another ${m2(p.net)} in. That's ${m2(p.net * pay)} so far this year.`;
  const step = q("[data-step]") as HTMLButtonElement; step.disabled = pay >= PAYS_PER_YEAR; step.textContent = pay >= PAYS_PER_YEAR ? "Year done" : "Next payday";
  q("[data-dots]").innerHTML = Array.from({ length: PAYS_PER_YEAR }, (_, i) => `<i class="${i < pay ? "done" : ""}"></i>`).join("");
  document.querySelectorAll<HTMLButtonElement>("[data-hours]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.hours! === s.hoursPerWeek)));
  document.querySelectorAll<HTMLButtonElement>("[data-age]").forEach((b) => b.setAttribute("aria-pressed", String((+b.dataset.age! >= 18) === (s.age >= 18))));
}

function render(opts: { save?: boolean } = {}) {
  const s = read(), p = paycheque(s, R), set = (id: string, t: string) => { const el = $(id); if (el) el.textContent = t; };
  set("hH", String(s.hoursPerWeek)); set("hW", m2(s.wage)); set("hWl", Math.abs(s.wage - MW.student) < 0.005 ? "Ontario's student minimum wage is" : Math.abs(s.wage - MW.general) < 0.005 ? "Ontario's general minimum wage is" : "The job pays"); set("hG", m2(p.gross)); set("hN", m2(p.net));
  set("aN", m2(p.net)); set("aSub", `from ${m2(p.gross)} earned.`);
  $("trio").innerHTML = `<div><span class="k">Earned (gross)</span><span class="v">${m2(p.gross)}</span></div><div><span class="k">Taken off</span><span class="v">${m2(p.gross - p.net)}</span></div><div class="is-on"><span class="k">You keep</span><span class="v">${p.gross ? Math.round(p.net / p.gross * 100) : 0}%</span></div>`;
  $("p1").innerHTML = `<span>${p.tax > 0 ? `Income tax of about <strong>${m2(p.tax)}</strong> comes off each pay, because ${m2(p.yearGross)} a year is above the point where tax starts.` : `No income tax: ${m2(p.yearGross)} a year is below the point where tax starts (the basic personal amount).`} ${s.age < 18 ? "No CPP until 18." : "CPP comes off because you're 18 or older."}</span>`;
  $("p2").innerHTML = `<span>${s.wage < MW.student - 0.005 ? `<strong>Below Ontario's student minimum wage of ${m2(MW.student)}.</strong> Check the rate.` : s.age < 18 && s.hoursPerWeek > 28 ? `Over 28 hours a week during school, the general minimum wage of ${m2(MW.general)} applies.` : s.age >= 18 && s.wage < MW.general - 0.005 ? `At 18 and over, the general minimum wage of ${m2(MW.general)} applies.` : `Paid every two weeks for a year of ${PAYS_PER_YEAR} pays.`}</span>`;
  const row = (k: string, v: number, cls = "") => `<tr${cls}><td>${k}</td><td class="r">${m2(v / 26)}</td><td class="r">${m2(v / 12)}</td><td class="r">${m2(v)}</td></tr>`;
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = row("Earned", p.yearGross) + row(`EI (${(R.payroll.ei.rate * 100).toFixed(2)}%)`, -p.yearEi) + row(`CPP${p.cppApplies ? ` (${((R.payroll.cpp.baseRate + R.payroll.cpp.firstAdditionalRate) * 100).toFixed(2)}% above ${money(R.payroll.cpp.basicExemption)})` : " (none under 18)"}`, -p.yearCpp) + row("Income tax", -p.yearTax) + row("You keep", p.yearNet, ' class="sum"');
  const a = paycheque({ ...s, age: 17 }, R), b = paycheque({ ...s, age: 18 }, R);
  $("ages").innerHTML = `<div class="om-lever"><span class="if">Under 18</span><span class="then up">${m2(a.net)} a pay</span><span class="why">EI ${m2(a.ei)}, no CPP.</span></div><div class="om-lever"><span class="if">18 and over</span><span class="then">${m2(b.net)} a pay</span><span class="why">CPP adds ${m2(b.cpp)} a pay: ${m2(b.yearCpp)} a year toward your pension.</span></div>`;
  const fill = (k: string, t: string) => document.querySelectorAll<HTMLElement>(`[data-l="${k}"]`).forEach((el) => (el.textContent = t));
  fill("wage", m2(s.wage)); fill("hrs", String(s.hoursPerWeek)); fill("hpp", String(+p.hoursPerPay.toFixed(1))); fill("gross", m2(p.gross)); fill("net", m2(p.net));
  fill("ei", m2(p.ei)); fill("cpp", m2(p.cpp)); fill("tax", m2(p.tax)); fill("q", m2(p.net * 0.25));
  set("hoursOut", String(s.hoursPerWeek)); set("ageOut", String(s.age)); setPct(inp("hours")); setPct(inp("age"));
  document.querySelectorAll<HTMLButtonElement>("#wages button").forEach((x) => x.setAttribute("aria-pressed", String(Math.abs(+x.dataset.w! - s.wage) < 0.005)));
  drawKid();
  if (opts.save !== false) save({ pay: s });
}
function setView(v: View, remember = true) {
  $("main").dataset.view = v;
  document.querySelectorAll<HTMLButtonElement>(".om-viewswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  if (remember) save({ payView: v });
}
export function initPaychequePage() {
  const stored = load(), q = new URLSearchParams(location.search);
  if (stored.s) write(stored.s);
  document.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const v = t.closest<HTMLElement>("[data-v]"); if (v) { setView(v.dataset.v as View); return; }
    const h = t.closest<HTMLElement>("[data-hours]"); if (h) { write({ hoursPerWeek: +h.dataset.hours! }); pay = 1; render(); return; }
    const a = t.closest<HTMLElement>("[data-age]"); if (a) { const age = +a.dataset.age!; const s = read(); write({ age, wage: age >= 18 && s.wage < MW.general ? MW.general : age < 18 && Math.abs(s.wage - MW.general) < 0.005 ? MW.student : s.wage }); pay = 1; render(); return; }
    const w = t.closest<HTMLElement>("#wages [data-w]"); if (w) { write({ wage: +w.dataset.w! }); render(); }
  });
  const st = $("stubStage");
  st.querySelector("[data-step]")!.addEventListener("click", () => { if (pay < PAYS_PER_YEAR) { pay++; drawKid(); } });
  st.querySelector("[data-reset]")!.addEventListener("click", () => { pay = 1; drawKid(); });
  ["wage", "hours", "age"].forEach((id) => inp(id).addEventListener("input", () => { pay = 1; render(); }));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { write(DEFAULTS); pay = 1; render(); });
  $("print").addEventListener("click", () => { document.body.classList.add("print-lesson"); window.print(); });
  addEventListener("afterprint", () => document.body.classList.remove("print-lesson"));
  setView(q.get("view") === "grown" ? "grown" : q.get("view") === "kid" ? "kid" : stored.view ?? "kid", false);
  render({ save: false });
}
