import rates from "../../data/rates-2026.json";
import { rental, rentalProjection, AGE_BANDS, defaultUpkeep, upkeepPct, type AgeBand, type PropType, type RentalInput } from "../lib/calc/rental";
import type { HousingRates } from "../lib/calc/rent-vs-buy";
import type { RatesYear } from "../lib/calc/salary";
import { capitalGains } from "../lib/calc/capital-gains";
import { money } from "../lib/site";
import { $, inp, num, fmt, esc, loadSlice, saveSlice, clearSlice, wireShare, wirePin, reformat, dollars2, niceStep, short, chartWidth, onResizeRedraw } from "./gap-common";

const H = rates.housing as unknown as HousingRates;
const KEY = "rentalCashFlow";
interface State { type: PropType; age: AgeBand; price: number; down: number; rate: number; amort: number; rent: number; ptax: number; ins: number; upkeep: number; vac: number; mgmt: number; util: number; condo: number; closing: number; toronto: boolean; growth: number; rgrow: number; cgrow: number; mkt: number; income: number }
const CLOSING = rates.housing.closing.legal + rates.housing.closing.inspection + rates.housing.closing.other;
const DEF: State = { type: "house", age: "mid", price: 600000, down: 20, rate: 5, amort: 25, rent: 3200, ptax: 6000, ins: 1500, upkeep: 6000, vac: 4, mgmt: 0, util: 0, condo: 0, closing: CLOSING, toronto: false, growth: 3, rgrow: +(((rates.housing as any).rentGuideline["2027"]) * 100).toFixed(2), cgrow: +(rates.housing.defaults.costGrowth * 100).toFixed(2), mkt: +(rates.housing.defaults.investReturn * 100).toFixed(2), income: 100000 };
const dec = (id: string) => { const v = inp(id).value.trim(); return v === "" ? 0 : num(v); };
const touched = new Set<string>();

function read(): State {
  return { type: inp("tCondo").checked ? "condo" : "house", age: $<HTMLSelectElement>("age").value as AgeBand, price: num(inp("price").value), down: dec("down"), rate: dec("rate"), amort: +$<HTMLSelectElement>("amort").value, rent: num(inp("rent").value), ptax: num(inp("ptax").value), ins: num(inp("ins").value), upkeep: num(inp("upkeep").value), vac: dec("vac"), mgmt: dec("mgmt"), util: num(inp("util").value), condo: num(inp("condo").value), closing: num(inp("closing").value), toronto: inp("toronto").checked, growth: dec("growth"), rgrow: dec("rgrow"), cgrow: dec("cgrow"), mkt: dec("mkt"), income: num(inp("income").value) };
}
function write(s: State) {
  inp(s.type === "condo" ? "tCondo" : "tHouse").checked = true;
  $<HTMLSelectElement>("age").value = s.age; $<HTMLSelectElement>("amort").value = String(s.amort);
  for (const k of ["price", "rent", "ptax", "ins", "upkeep", "util", "condo", "closing", "income"] as const) inp(k).value = s[k] ? fmt(s[k]) : "";
  for (const [id, v] of [["down", s.down], ["rate", s.rate], ["vac", s.vac], ["mgmt", s.mgmt], ["growth", s.growth], ["rgrow", s.rgrow], ["cgrow", s.cgrow], ["mkt", s.mkt]] as const) inp(id).value = String(v);
  inp("toronto").checked = s.toronto;
}
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("price")) return null;
  const o: Record<string, unknown> = {};
  for (const k of ["price", "down", "rate", "amort", "rent", "ptax", "ins", "upkeep", "vac", "mgmt", "growth", "rgrow", "cgrow", "mkt", "income", "util", "condo", "closing"]) if (q.has(k)) o[k] = num(q.get(k));
  if (q.get("type") === "condo") o.type = "condo";
  if (AGE_BANDS.some((b) => b.id === q.get("age"))) o.age = q.get("age");
  if (q.get("toronto") === "1") o.toronto = true;
  return o as Partial<State>;
}
const shareQuery = (s: State) => "?" + new URLSearchParams(Object.entries(s).map(([k, v]) => [k, typeof v === "boolean" ? (v ? "1" : "0") : String(v)])).toString();
const toInput = (s: State): RentalInput => ({ price: s.price, downPct: s.down / 100, rate: s.rate / 100, amortYears: s.amort, rent: s.rent, vacancyPct: s.vac / 100, propertyTax: s.ptax, insurance: s.ins, upkeep: s.upkeep, utilities: s.util, condoFee: s.condo, mgmtPct: s.mgmt / 100, closing: s.closing, toronto: s.toronto, growth: s.growth / 100 });
const pc = (v: number, d = 1) => (v < 0 ? "−" : "") + Math.abs(v * 100).toFixed(d) + "%";
const sgn = (n: number) => (n < 0 ? "−" : "") + money(Math.abs(n));


const RY = rates as unknown as RatesYear, INCL = rates.housing.capitalGainsInclusion;
const SELL_PCT = rates.housing.defaults.sellingPct, SELL_FIXED = rates.housing.defaults.sellingFixed;
interface Ser { cls: string; vals: number[] }
/** Lines over years that may go below zero (net gain). */
function yearLines(svgId: string, n: number, series: Ser[], desc: string) {
  const svg = $(svgId);
  const W = chartWidth(svgId), H = W < 480 ? 240 : 270, pl = 56, pr = 14, pt = 14, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const all = series.flatMap((x) => x.vals);
  const hi = Math.max(1, ...all), lo = Math.min(0, ...all);
  const step = niceStep((hi - lo) / 4), yMax = Math.ceil(hi / step) * step, yMin = Math.floor(lo / step) * step;
  const x = (k: number) => pl + (n ? (k / n) * (W - pl - pr) : 0);
  const y = (v: number) => pt + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - pt - pb);
  let g = "";
  for (let v = yMin; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"${v === 0 && yMin < 0 ? ' style="stroke:var(--ink-3);stroke-width:1.5"' : ""}/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${v < 0 ? "−" : ""}${short(Math.abs(v))}</text>`;
  const ticks = Math.min(5, n);
  for (let t = 0; t <= ticks; t++) { const k = Math.round((t / ticks) * n); g += `<text class="ax" x="${x(k)}" y="${H - 10}" text-anchor="${t === 0 ? "start" : t === ticks ? "end" : "middle"}">${k === 0 ? "Buy" : "Yr " + k}</text>`; }
  for (const sr of series) g += `<path class="${sr.cls}" d="M${sr.vals.map((v, k) => `${x(k).toFixed(1)} ${y(v).toFixed(1)}`).join("L")}"/>`;
  svg.innerHTML = `<desc id="${svgId}Desc">${desc}</desc>` + g;
}
const yr = (y: number | null, n: number) => (y === null ? `not within ${n} years` : `year ${y}`);

function longView(s: State, has: boolean) {
  const card = $("longCard"); card.hidden = !has; $("riskNote").hidden = !has;
  if (!has) return;
  const base = toInput(s);
  const opts = { rentGrowth: s.rgrow / 100, costGrowth: s.cgrow / 100, priceGrowth: s.growth / 100, marketReturn: s.mkt / 100, sellPct: SELL_PCT, sellFixed: SELL_FIXED, taxOnGain: (g: number) => capitalGains({ proceeds: g, acb: 0, costs: 0, salary: s.income }, RY, INCL).taxOnGain };
  const p = rentalProjection(base, opts, H), n = p.rows.length - 1, f = p.final;
  $("longH").textContent = `The long view: ${n} years`;
  $("longPlain").innerHTML = `<span>Rent rises ${s.rgrow}% a year while the mortgage payment stays the same, so the monthly gap ${p.rows[1].monthlyCashFlow < 0 ? "shrinks" : "grows"}. Cash flow ${p.positiveCashFlowYear === null ? "stays negative for all " + n + " years" : p.positiveCashFlowYear === 1 ? "is positive from the start" : "turns positive in <strong>year " + p.positiveCashFlowYear + "</strong>"}. Your net gain, after selling costs and capital gains tax, breaks even (gets back everything you put in) by <strong>${yr(p.breakEvenYear, n)}</strong>. After ${n} years the property is worth <strong>${money(f.value)}</strong> and you owe ${money(f.balance)}. After selling costs your net gain is <strong>${sgn(f.propertyNet)}</strong>, and after ${money(f.taxOnSale)} of capital gains tax it is <strong>${sgn(f.propertyNetAfterTax)}</strong>, against <strong>${sgn(f.marketNet)}</strong> if the same money had gone into the market at ${s.mkt}%. <em>Not a like-for-like race: the market side is untaxed, as if in a TFSA with unlimited room, and the property side leaves out income tax on the rent.</em></span>`;
  yearLines("chartOwn", n, [{ cls: "l2", vals: p.rows.map((r) => r.value) }, { cls: "l1", vals: p.rows.map((r) => r.balance) }, { cls: "l3", vals: p.rows.map((r) => r.equity) }], `Property value grows to ${money(f.value)} while the mortgage falls to ${money(f.balance)} over ${n} years.`);
  yearLines("chartNet", n, [{ cls: "l1", vals: p.rows.map((r) => r.propertyNet) }, { cls: "l3", vals: p.rows.map((r) => r.propertyNetAfterTax) }, { cls: "l2", vals: p.rows.map((r) => r.marketNet) }], `Net gain after ${n} years: property ${sgn(f.propertyNet)} after selling costs, ${sgn(f.propertyNetAfterTax)} after capital gains tax, market ${sgn(f.marketNet)}.`);
  $("netNote").textContent = `Net gain counts selling costs (${(SELL_PCT * 100).toFixed(2)}% plus ${money(SELL_FIXED)}) and every dollar you put in: ${money(f.contributed)} in total (${money(r0cash(s))} to start plus ${money(f.contributed - r0cash(s))} of monthly top-ups). The capital gains tax assumes you sell at the end of that year with your income of ${money(s.income)} (cost base ${money(s.price + r0tax(s))}), and half the gain is taxed. It leaves out income tax on the rent. The market side is untaxed, as if in a TFSA, with no TFSA room limit applied to the ${money(f.contributed)} put in, while the property side leaves out tax on the rent. ${p.aheadOfMarketYear === null ? "After tax, the property doesn't pass the market in this period." : `After tax, the property passes the market in year ${p.aheadOfMarketYear}.`}`;
  const picks = [...new Set([1, 5, 10, 15, 20, 25, 30, n].filter((k) => k <= n))].sort((a, b) => a - b);
  ($("longTable") as HTMLTableElement).tBodies[0].innerHTML = picks.map((k) => { const r = p.rows[k]; return `<tr><td>${k}</td><td class="r">${money(r.rent)}</td><td class="r">${sgn(r.monthlyCashFlow)}</td><td class="r">${money(r.value)}</td><td class="r">${money(r.balance)}</td><td class="r">${sgn(r.propertyNet)}</td><td class="r">${sgn(r.propertyNetAfterTax)}</td><td class="r">${sgn(r.marketNet)}</td></tr>`; }).join("");
  ($("growTable") as HTMLTableElement).tBodies[0].innerHTML = [0, 1, 2, 3, 4, 5].map((g) => { const q = rentalProjection(base, { ...opts, priceGrowth: g / 100 }, H); return `<tr${g === Math.round(s.growth) && Math.abs(g - s.growth) < 0.01 ? ' class="is-me"' : ""}><td>${g}% a year</td><td class="r">${sgn(q.final.propertyNet)}</td><td class="r">${sgn(q.final.propertyNetAfterTax)}</td><td class="r">${sgn(q.final.marketNet)}</td><td class="r">${q.aheadOfMarketYear === null ? "never in " + n + " years" : "year " + q.aheadOfMarketYear}</td></tr>`; }).join("");
}
const r0cash = (s: State) => rental(toInput(s), H).cashIn;
const r0tax = (s: State) => rental(toInput(s), H).ltt + s.closing;

/** Refresh the boxes that follow other boxes (until the person types their own number). */
function autoFill() {
  const s = read();
  if (!touched.has("upkeep")) inp("upkeep").value = fmt(defaultUpkeep(s.price, s.age, s.type));
  if (!touched.has("ptax")) inp("ptax").value = fmt(Math.round(s.price * 0.01 / 100) * 100);
  if (!touched.has("condo") && s.type === "condo" && !inp("condo").value) { /* leave blank: person knows their fee */ }
}

function render(opts: { save?: boolean } = {}) {
  const s = read();
  const condo = s.type === "condo";
  $("fCondo").style.opacity = condo ? "1" : "0.6";
  const r = rental(toInput(s), H);
  const has = s.price > 0 && s.rent > 0;
  const cf = r.cashFlowMonthly;
  $("heroLead").textContent = cf >= 0 ? "The rental would put" : "You would need to add";
  $("heroVal").textContent = has ? money(Math.abs(cf)) : "$0";
  $("heroSub").textContent = !has ? "Enter a price and a rent to start." : cf >= 0 ? "a month in your pocket, before income tax." : "a month to cover the property.";
  $("pinVal").textContent = has ? `${sgn(cf)} / month` : "–";
  $("downHelp").textContent = `${money(r.down)}. Lenders usually want at least 20% down on a rental.`;
  $("upkeepHelp").textContent = `${pc(upkeepPct(s.age, s.type), 2)} of the price for ${AGE_BANDS.find((b) => b.id === s.age)!.label.toLowerCase()}${condo ? ", a quarter of a house because the condo fee covers the building" : ""}. Type your own if you have an inspection report.`;
  const mo = (n: number) => n / 12;
  const costs: [string, number, string][] = [
    ["Mortgage", r.payment, "var(--s2)"], ["Property tax", mo(s.ptax), "var(--s3)"], ["Insurance", mo(s.ins), "var(--s4)"], ["Upkeep", mo(s.upkeep), "var(--s5)"],
    ["Utilities, condo fee, management", s.util + s.condo + mo(r.mgmt), "var(--s1)"],
  ];
  const totalCost = costs.reduce((a, c) => a + c[1], 0);
  $("splitBar").innerHTML = has ? costs.filter((p) => p[1] > 0).map((p) => `<i style="flex-grow:${p[1]};background:${p[2]}"></i>`).join("") : "";
  $("splitKey").innerHTML = has ? costs.filter((p) => p[1] > 0).map((p) => `<span><i style="background:${p[2]}"></i>${p[0]} ${money(p[1])}</span>`).join("") : "";
  $("barCap").textContent = has ? `What the property costs each month: ${money(totalCost)}. Rent you collect after vacancy: ${money(r.effectiveRent / 12)} (vacancy loses ${money(r.vacancyLoss / 12)} of the ${money(s.rent)}).` : "";
  $("plain").innerHTML = has
    ? `<span>Rent of <strong>${money(s.rent)}</strong> a month brings in ${money(r.effectiveRent / 12)} after vacancy. The mortgage takes ${money(r.payment)} and the other costs ${money(r.opex / 12)}, so ${cf >= 0 ? `you keep <strong>${money(cf)}</strong> a month` : `you are <strong>${money(-cf)}</strong> short each month`}. Add the ${money(r.principalYear1)} of mortgage you pay off in year one and ${s.growth ? `${s.growth}% price growth (${money(r.appreciationYear1)}, a guess)` : "no price growth"}, and the total return on your ${money(r.cashIn)} is ${pc(r.totalReturn)} in year one (not a yearly average). ${s.growth ? `Without any price growth it is ${pc(r.returnNoGrowth)} in year one. ` : ""}This is before income tax and selling costs, and the growth and mortgage paydown only come to you when you sell or refinance.</span>` : "";
  $("stCap").textContent = has ? pc(r.capRate, 2) : "–"; $("stCapP").textContent = `${money(r.noi)} a year before the mortgage`;
  $("stCoc").textContent = has ? pc(r.cashOnCash) : "–"; $("stCocP").textContent = `${sgn(r.cashFlow)} a year on ${money(r.cashIn)} in`;
  $("stTr").textContent = has ? pc(r.totalReturn) : "–"; $("stTrP").textContent = has ? `in year one, with ${s.growth}% price growth; ${pc(r.returnNoGrowth)} with none` : "";
  $("stBe").textContent = has ? money(r.breakEvenRent) : "–"; $("stBeP").textContent = has ? `a month, ${r.breakEvenRent > s.rent ? money(r.breakEvenRent - s.rent) + " more than now" : money(s.rent - r.breakEvenRent) + " less than now"}` : "";
  longView(s, has);
  const msgs: string[] = [];
  if (has && cf < 0) msgs.push(`At this rent the property costs you ${money(-cf)} a month. That can still work if you expect rent or the price to rise, but you need to be able to cover it every month.`);
  if (s.down < 20 && s.price > 0) msgs.push("Lenders generally want at least 20% down on a property you won't live in.");
  if (has && r.dscr > 0 && r.dscr < 1.1) msgs.push(`Operating income covers the mortgage payments ${r.dscr.toFixed(2)} times (the debt service coverage ratio, DSCR). Many lenders want to see about 1.1 to 1.25 or more on a rental, and may lend less.`);
  const w = $("warn"); w.hidden = !msgs.length; if (msgs.length) w.querySelector("span:last-child")!.textContent = msgs.join(" ");
  const cashRows: [string, number, boolean?][] = [["Down payment", r.down], [s.toronto ? "Land transfer tax (Ontario and Toronto, no rebate)" : "Ontario land transfer tax (no first-time rebate)", r.ltt], ["Legal, inspection and other closing costs", s.closing], ["Cash you put in", r.cashIn, true]];
  ($("cashSheet") as HTMLTableElement).tBodies[0].innerHTML = has ? cashRows.map(([k, v, sum]) => `<tr class="${sum ? "sum" : ""}"><td>${esc(k)}</td><td class="r">${dollars2(v)}</td></tr>`).join("") : "";
  const rentRow = (f: number) => { const x = rental(toInput({ ...s, rent: s.rent * (1 + f) }), H); return `<tr${f === 0 ? ' class="is-me"' : ""}><td>${f === 0 ? "Your rent" : (f > 0 ? "+" : "−") + Math.abs(f * 100) + "%"}</td><td class="r">${money(s.rent * (1 + f))}</td><td class="r">${sgn(x.cashFlowMonthly)}</td><td class="r">${pc(x.cashOnCash)}</td></tr>`; };
  ($("rentTable") as HTMLTableElement).tBodies[0].innerHTML = has ? [-0.1, -0.05, 0, 0.05, 0.1].map(rentRow).join("") : "";
  const rateRow = (d: number) => { const rt = Math.max(0, s.rate + d); const x = rental(toInput({ ...s, rate: rt }), H); return `<tr${d === 0 ? ' class="is-me"' : ""}><td>${rt.toFixed(2)}%${d === 0 ? " (yours)" : ""}</td><td class="r">${dollars2(x.payment)}</td><td class="r">${sgn(x.cashFlowMonthly)}</td></tr>`; };
  ($("rateTable") as HTMLTableElement).tBodies[0].innerHTML = has ? [-1, -0.5, 0, 0.5, 1, 2].map(rateRow).join("") : "";
  const ageB = document.getElementById("ageBody");
  if (ageB && has) {
    ageB.innerHTML = AGE_BANDS.map((b) => { const up = defaultUpkeep(s.price, b.id, s.type); const x = rental({ ...toInput(s), upkeep: up }, H); return `<tr${b.id === s.age ? ' class="is-me"' : ""}><td>${b.label}${condo ? " (condo)" : ""}</td><td class="r">${money(up)}</td><td class="r">${pc(upkeepPct(b.id, s.type), 2)}</td><td class="r">${sgn(x.cashFlowMonthly)}</td></tr>`; }).join("");
    $("ageNote").textContent = `Shown with your price (${money(s.price)}), rent (${money(s.rent)}), rate and costs. Only the upkeep changes from row to row. A 1% rule suits a building around 10 to 24 years old; it is too little for an older one.`;
  }
  const rows: [string, number, boolean?][] = [["Rent for the year", r.grossRent], ["Less vacancy", -r.vacancyLoss], ["Rent you collect", r.effectiveRent, true], ["Less property tax", -s.ptax], ["Less insurance", -s.ins], ["Less upkeep and repairs", -s.upkeep]];
  if (s.util) rows.push(["Less utilities", -s.util * 12]); if (s.condo) rows.push(["Less condo fees", -s.condo * 12]); if (r.mgmt) rows.push(["Less property management", -r.mgmt]);
  rows.push(["Operating income (NOI)", r.noi, true], [`Less mortgage payments (${money(r.payment, 2)} × 12)`, -r.debtService], ["Cash flow for the year", r.cashFlow, true], ["Cash flow per month", r.cashFlowMonthly], ["Mortgage principal paid off in year one", r.principalYear1], [`Price growth in year one (${s.growth}%, your assumption)`, r.appreciationYear1], ["Total return (cash flow + principal + growth) ÷ cash in", NaN], [`Cap rate (NOI ÷ ${money(s.price)})`, NaN], ["Cash-on-cash (cash flow ÷ cash in)", NaN], ["Debt service coverage (NOI ÷ mortgage payments)", NaN]);
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = has ? rows.map(([k, v, sum], i) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${i + 1}</td><td>${esc(k)}</td><td class="r">${isNaN(v) ? (k.startsWith("Cap") ? pc(r.capRate, 2) : k.startsWith("Debt") ? r.dscr.toFixed(2) + "×" : k.startsWith("Total return") ? pc(r.totalReturn, 1) : pc(r.cashOnCash, 1)) : (v < 0 ? "−" : "") + dollars2(Math.abs(v))}</td></tr>`).join("") : "";
  if (opts.save !== false) { saveSlice(KEY, s); try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ } }
}

export function initRentalPage() {
  const fromQ = fromUrl(), saved = loadSlice<State>(KEY);
  const start = fromQ ? { ...DEF, ...fromQ } : saved ? { ...DEF, ...saved } : null;
  if (start) { write(start); for (const k of ["upkeep", "ptax"]) if (start[k as "upkeep" | "ptax"] !== DEF[k as "upkeep" | "ptax"]) touched.add(k); }
  for (const id of ["price", "rent", "ptax", "ins", "upkeep", "util", "condo", "closing", "income"]) inp(id).addEventListener("input", () => {
    reformat(inp(id));
    if (id === "upkeep" || id === "ptax") touched.add(id);
    if (id === "price") autoFill();
    render();
  });
  for (const id of ["down", "rate", "vac", "mgmt", "growth", "rgrow", "cgrow", "mkt"]) inp(id).addEventListener("input", () => render());
  for (const id of ["age", "amort"]) $(id).addEventListener("change", () => { if (id === "age") { touched.delete("upkeep"); autoFill(); } render(); });
  for (const id of ["tHouse", "tCondo"]) inp(id).addEventListener("change", () => { touched.delete("upkeep"); autoFill(); render(); });
  inp("toronto").addEventListener("change", () => render());
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  const more = document.getElementById("more") as HTMLDetailsElement | null;
  if (more && (inp("util").value || inp("condo").value || start?.toronto || (start && (start.vac !== DEF.vac || start.mgmt !== DEF.mgmt)))) more.open = true;
  onResizeRedraw("chartNet", () => render({ save: false }));
  render({ save: !!start });
}
