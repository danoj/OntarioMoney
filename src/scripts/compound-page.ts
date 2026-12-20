import rates from "../../data/rates-2026.json";
import { compound, yearsToDouble } from "../lib/calc/compound";
import { money } from "../lib/site";
import { $, inp, num, fmt, loadSlice, saveSlice, clearSlice, wireShare, wirePin, reformat, dollars2, stackedAreas, onResizeRedraw, setPct } from "./gap-common";

const KEY = "compound";
const TFSA = rates.registered.tfsaAnnualLimit;
interface State { principal: number; monthly: number; rate: number; years: number; freq: number; infl: number; tax: number }
const DEF: State = { principal: 10000, monthly: 500, rate: 6, years: 20, freq: 12, infl: 2, tax: 29.65 };
const dec = (id: string, fallback: number) => { const v = inp(id).value.trim(); return v === "" ? fallback : num(v); };

function read(): State {
  return { principal: num(inp("principal").value), monthly: num(inp("monthly").value), rate: dec("rate", 0), years: Math.max(1, Math.min(50, Math.round(+inp("years").value))), freq: +$<HTMLSelectElement>("freq").value, infl: dec("infl", 0), tax: dec("tax", 0) };
}
function write(s: Partial<State>) {
  if (s.principal != null) inp("principal").value = fmt(s.principal);
  if (s.monthly != null) inp("monthly").value = fmt(s.monthly);
  if (s.rate != null) inp("rate").value = String(s.rate);
  if (s.years != null) inp("years").value = String(s.years);
  if (s.freq != null) $<HTMLSelectElement>("freq").value = String(s.freq);
  if (s.infl != null) inp("infl").value = String(s.infl);
  if (s.tax != null) inp("tax").value = String(s.tax);
}
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("rate") && !q.has("monthly")) return null;
  const o: Partial<State> = {};
  for (const k of ["principal", "monthly", "rate", "years", "freq", "infl", "tax"] as const) if (q.has(k)) o[k] = num(q.get(k));
  return o;
}
const shareQuery = (s: State) => "?" + new URLSearchParams(Object.entries(s).map(([k, v]) => [k, String(v)])).toString();

function render(opts: { save?: boolean } = {}) {
  const s = read();
  $("yearsLbl").textContent = String(s.years);
  setPct("years", 1, 50);
  const r = compound({ principal: s.principal, monthly: s.monthly, rate: s.rate / 100, years: s.years, perYear: s.freq, inflation: s.infl / 100 });
  const has = s.principal > 0 || s.monthly > 0;

  $("heroLead").textContent = `After ${s.years} year${s.years === 1 ? "" : "s"} you could have`;
  $("heroVal").textContent = has ? dollars2(r.balance) : "$0.00";
  $("heroSub").textContent = has ? `from ${money(r.contributed)} put in.` : "Enter an amount to start.";
  $("pinVal").textContent = has ? money(r.balance) : "$0";
  const ip = r.balance > 0 ? r.interest / r.balance : 0;
  $("splitBar").innerHTML = has ? `<i style="flex-grow:${Math.max(0.001, r.contributed)};background:var(--s2)"></i><i style="flex-grow:${Math.max(0.001, r.interest)};background:var(--keep)"></i>` : "";
  $("splitKey").innerHTML = has ? `<span><i class="c-in"></i>You put in ${money(r.contributed)}</span><span><i class="c-gain"></i>Interest ${money(r.interest)} (${Math.round(ip * 100)}%)</span>` : "";
  const dbl = r.doubleYear;
  $("plain").textContent = !has ? "" : r.interest <= 0 ? "At 0% there's no interest, so the balance is just what you put in." :
    `Of the final ${money(r.balance)}, ${Math.round(ip * 100)}% is interest. ${dbl ? `Your balance is double what you've put in by year ${dbl}. ` : ""}At ${s.rate}% money takes about ${s.rate > 0 ? yearsToDouble(s.rate / 100).toFixed(1) : "–"} years to double (Rule of 72).`;

  $("stIn").textContent = money(r.contributed);
  $("stInP").textContent = `${money(s.principal)} start + ${money(s.monthly)} × ${s.years * 12} months`;
  $("stInt").textContent = money(r.interest);
  $("stIntP").textContent = `${(s.freq === 12 ? "monthly" : s.freq === 1 ? "yearly" : s.freq === 2 ? "twice-yearly" : s.freq === 4 ? "quarterly" : "daily")} compounding at ${s.rate}%`;
  $("stReal").textContent = money(r.real);
  $("stRealP").textContent = `what ${money(r.balance)} buys at ${s.infl}% inflation`;

  // chart
  const xs = ["0", ...r.rows.map((x) => String(x.year))];
  const contrib = [s.principal, ...r.rows.map((x) => x.contributed)], gain = [0, ...r.rows.map((x) => Math.max(0, x.interest))];
  stackedAreas("chart", xs, [{ cls: "a-in", vals: contrib }, { cls: "a-gain", vals: gain }], `Balance by year for ${s.years} years: ${money(r.contributed)} put in and ${money(r.interest)} interest, ${money(r.balance)} in total.`, s.years > 30 ? 10 : 5);
  $("chartPlain").textContent = has && r.rows.length > 1 ? `In year 1 your money earns ${money(r.rows[0].interestThisYear)}. In year ${s.years} it earns ${money(r.rows[s.years - 1].interestThisYear)}, because the interest has been earning interest.` : "";
  ($("yearTable") as HTMLTableElement).tBodies[0].innerHTML = r.rows.map((x) => `<tr><td>${x.year}</td><td class="r">${dollars2(x.contributed)}</td><td class="r">${dollars2(x.interestThisYear)}</td><td class="r">${dollars2(x.interest)}</td><td class="r">${dollars2(x.balance)}</td></tr>`).join("");

  // TFSA vs taxable
  const t = Math.min(100, Math.max(0, s.tax)) / 100;
  const taxable = compound({ principal: s.principal, monthly: s.monthly, rate: (s.rate / 100) * (1 - t), years: s.years, perYear: s.freq });
  const saved = r.balance - taxable.balance;
  const fits = s.monthly * 12 <= TFSA;
  $("tfsaPlain").innerHTML = has ? `<span>In a TFSA all ${money(r.interest)} of interest is tax-free. Held in a regular account and taxed every year at ${s.tax}%, the same savings would end at ${money(taxable.balance)}, so the TFSA keeps you <strong>${money(saved)}</strong> ahead.</span>` : "";
  $("tfsaDuo").innerHTML = `<div class="is-on"><span class="k">In a TFSA</span><span class="v">${money(r.balance)}</span></div><div><span class="k">In a taxable account</span><span class="v">${money(taxable.balance)}</span></div>`;
  $("tfsaNote").textContent = `Your deposits of ${money(s.monthly * 12)} a year ${fits ? `fit under` : `are more than`} the ${rates.taxYear} TFSA limit of ${money(TFSA)}${fits ? "" : `, so only ${money(TFSA)} a year can go in a TFSA (more with unused room from earlier years)`}. The ${money(s.principal)} you start with also counts against your room.`;

  $("workPlain").innerHTML = `Monthly growth factor = (1 + ${s.rate}% ÷ ${s.freq}) ^ (${s.freq} ÷ 12) = ${Math.pow(1 + s.rate / 100 / s.freq, s.freq / 12).toFixed(6)}. Each month: balance × that factor + ${money(s.monthly)}. After ${s.years * 12} months that gives ${dollars2(r.balance)}.`;

  if (opts.save !== false) { saveSlice(KEY, s); try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ } }
}

export function initCompoundPage() {
  const start = fromUrl() ?? loadSlice<State>(KEY);
  if (start) write({ ...DEF, ...start });
  for (const id of ["principal", "monthly"]) inp(id).addEventListener("input", () => { reformat(inp(id)); render(); });
  for (const id of ["rate", "infl", "tax"]) inp(id).addEventListener("input", () => render());
  inp("years").addEventListener("input", () => render());
  $("freq").addEventListener("change", () => render());
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  onResizeRedraw("chart", () => render({ save: false }));
  render({ save: !!start });
}
