import rates from "../../data/rates-2027.json";
import type { RatesYear } from "../lib/calc/salary";
import { capitalGains, sliceGain, type CgInput } from "../lib/calc/capital-gains";
import { money, percent } from "../lib/site";
import { $, inp, num, fmt, esc, loadSlice, saveSlice, clearSlice, wireShare, wirePin, reformat, dollars2 } from "./gap-common";

const R = rates as unknown as RatesYear;
const INCL = rates.housing.capitalGainsInclusion;
const KEY = "capitalGains";
interface State { proceeds: number; acb: number; costs: number; salary: number; other: number; losses: number }
const DEF: State = { proceeds: 300000, acb: 200000, costs: 5000, salary: 75000, other: 0, losses: 0 };
const IDS: (keyof State)[] = ["proceeds", "acb", "costs", "salary", "other", "losses"];
const COLORS = ["var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--bad)", "var(--ink-3)"];

const read = (): State => Object.fromEntries(IDS.map((k) => [k, num(inp(k).value)])) as unknown as State;
function write(s: Partial<State>) { for (const k of IDS) if (s[k] != null) inp(k).value = s[k] ? fmt(s[k] as number) : ""; }
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("proceeds")) return null;
  const o: Partial<State> = {}; for (const k of IDS) if (q.has(k)) o[k] = num(q.get(k)); return o;
}
const shareQuery = (s: State) => "?" + new URLSearchParams(Object.entries(s).map(([k, v]) => [k, String(v)])).toString();
const toIn = (s: State): CgInput => ({ proceeds: s.proceeds, acb: s.acb, costs: s.costs, losses: s.losses, salary: s.salary, otherIncome: s.other });

function render(opts: { save?: boolean } = {}) {
  const s = read(), i = toIn(s);
  const r = capitalGains(i, R, INCL);
  const has = s.proceeds > 0;
  const note = $("note"); note.hidden = true;
  if (has && r.loss) { note.hidden = false; note.querySelector("span:last-child")!.textContent = `This is a capital loss of ${money(Math.abs(r.gain))}. There is no tax on it. You can use it against capital gains in the three years before this one or in any later year, and it can't reduce your other income.`; }
  else if (has && s.losses > 0 && r.gain > 0 && r.netGain === 0) { note.hidden = false; note.querySelector("span:last-child")!.textContent = "Your losses cancel the whole gain, so there is no tax."; }
  $("heroVal").textContent = has && !r.loss ? dollars2(r.taxOnGain) : "$0.00";
  $("heroSub").textContent = !has ? "Enter a sale price to start." : r.loss ? "because it's a loss." : `on a ${money(r.netGain)} gain.`;
  $("pinVal").textContent = money(r.taxOnGain);
  const keep = Math.max(0, r.netGain - r.taxOnGain);
  $("splitBar").innerHTML = has && r.netGain > 0 ? `<i style="flex-grow:${Math.max(0.001, keep)};background:var(--keep)"></i><i style="flex-grow:${Math.max(0.001, r.taxOnGain)};background:var(--bad)"></i>` : "";
  $("splitKey").innerHTML = has && r.netGain > 0 ? `<span><i style="background:var(--keep)"></i>You keep ${money(keep, 2)}</span><span><i style="background:var(--bad)"></i>Tax ${money(r.taxOnGain, 2)}</span>` : "";
  $("plain").innerHTML = has && r.netGain > 0 ? `<span>Half the gain, ${money(r.taxableGain)}, is added to your income. It raises your ${R.taxYear} income tax from ${money(r.taxBefore, 2)} to ${money(r.taxAfter, 2)}, which is <strong>${percent(r.effectiveOnGain, 1)}</strong> of the gain. Your tax rate on the next dollar goes from ${percent(r.marginalBefore, 2)} to ${percent(r.marginalAfter, 2)}.</span>` : "";
  $("stGain").textContent = has ? money(r.gain) : "–"; $("stGainP").textContent = `${money(s.proceeds)} − ${money(s.costs)} − ${money(s.acb)}`;
  $("stTax").textContent = money(r.taxableGain); $("stTaxP").textContent = s.losses > 0 ? `after ${money(s.losses)} of losses` : "added to your income";
  $("stEff").textContent = r.netGain > 0 ? percent(r.effectiveOnGain, 1) : "–"; $("stEffP").textContent = r.netGain > 0 ? `${money(r.taxOnGain)} on ${money(r.netGain)}` : "";

  const sl = sliceGain(i, R, r.taxableGain);
  $("sliceBar").innerHTML = sl.map((x, k) => `<i style="flex-grow:${x.to - x.from};background:${COLORS[k % COLORS.length]}" title="${money(x.from)} to ${money(x.to)} at ${percent(x.rate, 1)}"></i>`).join("");
  $("sliceRows").innerHTML = sl.map((x, k) => { const col = COLORS[k % COLORS.length]; const hp = sl.length > 1 && x.to - x.from <= 1500 && ((k > 0 && x.rate > sl[k - 1].rate + 0.1) || (k < sl.length - 1 && x.rate > sl[k + 1].rate + 0.1)) ? " (includes the Ontario Health Premium step)" : ""; return `<div class="om-slicerow"><span class="k"><i style="background:${col}"></i>${money(x.from)} to ${money(x.to)}</span><span class="v"><strong>${dollars2(x.tax)}</strong> at ${percent(x.rate, 1)}${hp}</span><span class="om-stackbar"><i style="flex-grow:${x.from};background:transparent"></i><i style="flex-grow:${x.to - x.from};background:${col};min-width:3px"></i><i style="flex-grow:${Math.max(0, r.taxableGain - x.to)};background:transparent"></i></span></div>`; }).join("");
  $("slicePlain").textContent = sl.length > 1 ? `The first part is taxed at ${percent(sl[0].rate, 1)} and the last at ${percent(sl[sl.length - 1].rate, 1)}, so a flat rate would get this wrong. Steps in between come from the Ontario surtax and Health Premium.` : sl.length === 1 ? `All of it is taxed at about ${percent(sl[0].rate, 1)}.` : "";

  ($("bySize") as HTMLTableElement).tBodies[0].innerHTML = [10000, 25000, 50000, 100000, 250000, 500000].map((g) => { const x = capitalGains({ ...i, proceeds: g, acb: 0, costs: 0, losses: 0 }, R, INCL); return `<tr><td>${money(g)}</td><td class="r">${money(x.taxableGain)}</td><td class="r">${dollars2(x.taxOnGain)}</td><td class="r">${percent(x.effectiveOnGain, 1)}</td><td class="r">${money(x.afterTaxGain)}</td></tr>`; }).join("");

  const rows: [string, number][] = [["Sale price", s.proceeds], ["Less selling costs", -s.costs], ["Less adjusted cost base", -s.acb], ["Capital gain", r.gain]];
  if (s.losses > 0) rows.push(["Less capital losses applied", -Math.min(s.losses, Math.max(0, r.gain))], ["Net capital gain", r.netGain]);
  rows.push([`Taxable gain (${percent(INCL, 0)})`, r.taxableGain], ["Income tax without the gain", r.taxBefore], ["Income tax with the gain", r.taxAfter], ["Tax on the gain", r.taxOnGain], ["Gain you keep after tax", r.afterTaxGain]);
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = has ? rows.map(([k, v], n) => `<tr class="${/^(Capital gain|Net capital|Tax on the gain|Gain you keep)/.test(k) ? "sum" : ""}"><td class="ln">${n + 1}</td><td>${esc(k)}</td><td class="r">${dollars2(v)}</td></tr>`).join("") : "";
  if (opts.save !== false) { saveSlice(KEY, s); try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ } }
}

export function initCgPage() {
  const start = fromUrl() ?? loadSlice<State>(KEY);
  if (start) write({ ...DEF, ...start });
  else { try { const p = JSON.parse(localStorage.getItem("ontario-money-profile-v1") || "null"); if (p && p.version === 1 && p.salary) inp("salary").value = fmt(p.salary + (p.bonus || 0)); } catch { /* ignore */ } }
  for (const k of IDS) inp(k).addEventListener("input", () => { reformat(inp(k)); render(); });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  const more = document.getElementById("more") as HTMLDetailsElement | null; if (more && (inp("other").value || inp("losses").value)) more.open = true;
  render({ save: !!start });
}
