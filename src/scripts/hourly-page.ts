import rates from "../../data/rates-2027.json";
import { salaryAfterTax, type RatesYear } from "../lib/calc/salary";
import { fromHourly, fromAnnual } from "../lib/calc/hourly";
import { money } from "../lib/site";
import { $, inp, num, fmt, loadSlice, saveSlice, clearSlice, wireShare, wirePin, reformat, dollars2 } from "./gap-common";

const R = rates as unknown as RatesYear;
const KEY = "hourly";
const MW = rates.minimumWage.ontario;
interface State { mode: "hr" | "yr"; hourly: number; annual: number; hours: number; weeks: number }
const DEF: State = { mode: "hr", hourly: 25, annual: 48750, hours: 37.5, weeks: 52 };

const dec = (id: string) => { const v = inp(id).value.trim(); return v === "" ? 0 : num(v); };
function read(): State { return { mode: inp("mYr").checked ? "yr" : "hr", hourly: dec("hourly"), annual: num(inp("annual").value), hours: dec("hours"), weeks: +$<HTMLSelectElement>("weeks").value }; }
function write(s: Partial<State>) {
  if (s.hourly != null) inp("hourly").value = String(s.hourly);
  if (s.annual != null) inp("annual").value = fmt(s.annual);
  if (s.hours != null) inp("hours").value = String(s.hours);
  if (s.weeks != null) $<HTMLSelectElement>("weeks").value = String(s.weeks);
  if (s.mode) inp(s.mode === "yr" ? "mYr" : "mHr").checked = true;
}
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("hours") && !q.has("hourly") && !q.has("annual")) return null;
  const o: Partial<State> = {};
  for (const k of ["hourly", "annual", "hours", "weeks"] as const) if (q.has(k)) o[k] = num(q.get(k));
  if (q.get("mode") === "yr") o.mode = "yr";
  return o;
}
const shareQuery = (s: State) => "?" + new URLSearchParams(Object.entries(s).map(([k, v]) => [k, String(v)])).toString();

function render(opts: { save?: boolean } = {}) {
  const s = read();
  $("fHr").hidden = s.mode === "yr"; $("fYr").hidden = s.mode !== "yr";
  const p = s.mode === "hr" ? fromHourly({ hourly: s.hourly, hours: s.hours, weeks: s.weeks }) : fromAnnual(s.annual, s.hours, s.weeks);
  const has = p.annual > 0;
  const t = salaryAfterTax({ salary: p.annual }, R);
  const net = (n: number) => n * (t.takeHome / (p.annual || 1));

  if (s.mode === "hr") { $("heroLead").textContent = `${money(p.hourly, 2)} an hour is`; $("heroVal").textContent = money(p.annual); $("heroSub").textContent = `a year before tax (${s.hours} hours × ${s.weeks} weeks).`; }
  else { $("heroLead").textContent = `${money(p.annual)} a year is`; $("heroVal").textContent = money(p.hourly, 2); $("heroSub").textContent = `an hour (${s.hours} hours × ${s.weeks} weeks).`; }
  $("pinLbl").textContent = s.mode === "hr" ? "Yearly pay" : "Hourly wage"; $("pinVal").textContent = s.mode === "hr" ? money(p.annual) : money(p.hourly, 2);
  const cells: [string, number, boolean][] = [["Yearly", p.annual, s.mode === "hr"], ["Monthly", p.monthly, false], ["Bi-weekly", p.biWeekly, false], ["Weekly", p.weekly, false]];
  $("periods").innerHTML = has ? cells.map(([k, v, on]) => `<div${on ? ' class="is-on"' : ""}><span class="k">${k}</span><span class="v">${dollars2(v)}</span></div>`).join("") : "";
  const mwx = p.hourly / MW.general;
  $("plain").textContent = has ? `That's ${dollars2(p.daily)} a day and ${dollars2(p.hourly)} an hour. Ontario's minimum wage is ${money(MW.general, 2)}, so this is ${mwx >= 1 ? `${mwx.toFixed(2)} times` : "below"} the minimum${mwx >= 1 ? "" : " wage, which employers must pay"}.` : "Enter a wage and hours to start.";

  $("stNet").textContent = has ? money(t.takeHome) : "–"; $("stNetP").textContent = has ? `${money(t.takeHome / 12, 2)} a month` : "";
  $("stHr").textContent = has && p.hourly ? dollars2(t.takeHome / Math.max(1, s.hours * s.weeks)) : "–"; $("stHrP").textContent = has ? `of ${dollars2(p.hourly)} before tax` : "";
  const ded = t.incomeTax + t.cpp + t.cpp2 + t.ei;
  $("stTax").textContent = has ? money(ded) : "–"; $("stTaxP").textContent = has ? `${((ded / p.annual) * 100).toFixed(1)}% of your pay` : "";
  $("keepBar").innerHTML = has ? `<i style="flex-grow:${t.takeHome};background:var(--keep)"></i><i style="flex-grow:${t.incomeTax || 0.001};background:var(--ink-3);opacity:.55"></i><i style="flex-grow:${t.cpp + t.cpp2 + t.ei};background:var(--s3)"></i>` : "";
  $("keepKey").innerHTML = has ? `<span><i style="background:var(--keep)"></i>You keep ${money(t.takeHome)}</span><span><i style="background:var(--ink-3);opacity:.55"></i>Income tax ${money(t.incomeTax)}</span><span><i style="background:var(--s3)"></i>CPP and EI ${money(t.cpp + t.cpp2 + t.ei)}</span>` : "";
  const per: [string, number][] = [["Yearly", p.annual], ["Monthly", p.monthly], ["Bi-weekly", p.biWeekly], ["Weekly", p.weekly], ["An hour", p.hourly]];
  ($("net") as HTMLTableElement).tBodies[0].innerHTML = has ? per.map(([k, v]) => `<tr><td>${k}</td><td class="r">${dollars2(v)}</td><td class="r">${dollars2(net(v))}</td></tr>`).join("") : "";
  $("mwPlain").textContent = has ? (p.hourly >= MW.general ? `Your ${dollars2(p.hourly)} is ${dollars2(p.hourly - MW.general)} above the general minimum wage of ${money(MW.general, 2)}.` : `Your ${dollars2(p.hourly)} is below the general minimum wage of ${money(MW.general, 2)} an hour. Most Ontario employees must be paid at least that.`) : "";
  $("workPlain").textContent = s.mode === "hr" ? `${dollars2(s.hourly)} × ${s.hours} hours × ${s.weeks} weeks = ${dollars2(p.annual)} a year. Take-home: ${dollars2(p.annual)} − ${dollars2(t.incomeTax)} income tax − ${dollars2(t.cpp + t.cpp2)} CPP − ${dollars2(t.ei)} EI = ${dollars2(t.takeHome)}.` : `${dollars2(s.annual)} ÷ (${s.hours} hours × ${s.weeks} weeks) = ${dollars2(p.hourly)} an hour. Take-home: ${dollars2(p.annual)} − ${dollars2(t.incomeTax)} income tax − ${dollars2(t.cpp + t.cpp2)} CPP − ${dollars2(t.ei)} EI = ${dollars2(t.takeHome)}.`;

  const rows = Array.from(document.querySelectorAll<HTMLTableRowElement>("#wageTable tbody tr")); let best: HTMLTableRowElement | null = null, bd = Infinity;
  for (const tr of rows) { tr.classList.remove("is-me"); const d = Math.abs(+tr.dataset.w! - p.hourly); if (d < bd) { bd = d; best = tr; } }
  if (best && has && bd < 0.6) best.classList.add("is-me");
  if (opts.save !== false) { saveSlice(KEY, s); try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ } }
}

export function initHourlyPage() {
  const start = fromUrl() ?? loadSlice<State>(KEY);
  if (start) write({ ...DEF, ...start });
  inp("annual").addEventListener("input", () => { reformat(inp("annual")); render(); });
  for (const id of ["hourly", "hours"]) inp(id).addEventListener("input", () => render());
  $("weeks").addEventListener("change", () => render());
  for (const id of ["mHr", "mYr"]) inp(id).addEventListener("change", () => {
    // keep the two views in step when you switch
    const s = read(); const p = id === "mYr" ? fromHourly({ hourly: s.hourly, hours: s.hours, weeks: s.weeks }) : fromAnnual(s.annual, s.hours, s.weeks);
    if (id === "mYr") inp("annual").value = fmt(p.annual); else inp("hourly").value = String(p.hourly);
    render();
  });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  render({ save: !!start });
}
