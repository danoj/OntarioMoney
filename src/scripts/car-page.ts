import { carLoan, type Sale } from "../lib/calc/car";
import { money } from "../lib/site";
import { $, inp, num, fmt, esc, loadSlice, saveSlice, clearSlice, wireShare, wirePin, reformat, dollars2 } from "./gap-common";

const KEY = "carLoan";
interface State { sale: Sale; price: number; trade: number; whole: number; down: number; rate: number; term: number; fees: number }
const DEF: State = { sale: "dealer", price: 35000, trade: 0, whole: 0, down: 5000, rate: 6.99, term: 60, fees: 0 };
const dec = (id: string) => { const v = inp(id).value.trim(); return v === "" ? 0 : num(v); };

function read(): State { return { sale: inp("sPrivate").checked ? "private" : "dealer", price: num(inp("price").value), trade: num(inp("trade").value), whole: num(inp("whole").value), down: num(inp("down").value), rate: dec("rate"), term: +$<HTMLSelectElement>("term").value, fees: num(inp("fees").value) }; }
function write(s: Partial<State>) {
  if (s.sale) inp(s.sale === "private" ? "sPrivate" : "sDealer").checked = true;
  for (const [k, id] of [["price", "price"], ["trade", "trade"], ["whole", "whole"], ["down", "down"], ["fees", "fees"]] as const) if (s[k] != null) inp(id).value = fmt(s[k] as number);
  if (s.rate != null) inp("rate").value = String(s.rate);
  if (s.term) $<HTMLSelectElement>("term").value = String(s.term);
}
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("price")) return null;
  const o: Partial<State> = {};
  for (const k of ["price", "trade", "whole", "down", "rate", "term", "fees"] as const) if (q.has(k)) o[k] = num(q.get(k));
  if (q.get("sale") === "private") o.sale = "private";
  return o;
}
const shareQuery = (s: State) => "?" + new URLSearchParams(Object.entries(s).map(([k, v]) => [k, String(v)])).toString();

function render(opts: { save?: boolean } = {}) {
  const s = read();
  const priv = s.sale === "private";
  $("fTrade").hidden = priv; $("fWhole").hidden = !priv;
  const inputOf = (months: number) => ({ price: s.price, down: s.down, tradeIn: s.trade, fees: s.fees, rate: s.rate / 100, months, sale: s.sale, wholesale: s.whole || s.price });
  const r = carLoan(inputOf(s.term));
  const has = s.price > 0;
  $("heroVal").textContent = has ? dollars2(r.payment) : "$0.00";
  $("heroSub").textContent = has ? `a month for ${s.term} months.` : "Enter a price to start.";
  $("pinVal").textContent = has ? `${dollars2(r.payment)} / month` : "–";
  const parts: [string, number, string][] = [["Car price", s.price - r.tradeInUsed, "var(--s2)"], [priv ? "RST" : "HST", r.tax, "var(--s3)"], ["Interest", r.interest, "var(--bad)"], ["Fees", s.fees, "var(--s4)"]];
  $("splitBar").innerHTML = has ? parts.filter((p) => p[1] > 0).map((p) => `<i style="flex-grow:${p[1]};background:${p[2]}"></i>`).join("") : "";
  $("splitKey").innerHTML = has ? parts.filter((p) => p[1] > 0).map((p) => `<span><i style="background:${p[2]}"></i>${p[0]} ${money(p[1])}</span>`).join("") : "";
  $("plain").innerHTML = has ? `<span>The car costs you <strong>${dollars2(r.totalCost)}</strong> in all: ${money(s.price)} plus ${money(r.tax, 2)} tax${s.fees ? ` and ${money(s.fees)} fees` : ""} plus ${money(r.interest, 2)} interest${r.tradeInUsed ? `, less your ${money(r.tradeInUsed)} trade-in` : ""}. You pay ${money(s.down)} up front and finance ${money(r.financed)}.</span>` : "";
  $("taxK").textContent = priv ? "RST (13%)" : "HST (13%)";
  $("stTax").textContent = money(r.tax, 2); $("stTaxP").textContent = priv ? `on ${money(r.taxableAmount)}, the greater of price and wholesale` : `on ${money(r.taxableAmount)}${r.tradeInUsed ? " after the trade-in" : ""}`;
  $("stFin").textContent = money(r.financed); $("stFinP").textContent = `${money(r.totalDue)} total less ${money(s.down)} down`;
  $("stInt").textContent = money(r.interest, 2); $("stIntP").textContent = `${s.rate}% over ${s.term} months`;
  const w = $("warn"), msgs: string[] = [];
  if (s.down >= r.totalDue && has) msgs.push("Your down payment covers the whole cost, so there is nothing to finance.");
  if (s.term >= 84) msgs.push(`A ${s.term}-month loan keeps payments low but adds a lot of interest, and cars lose value faster than these loans are paid off, so you could owe more than the car is worth for years.`);
  if (priv && s.trade > 0) msgs.push("A private sale has no trade-in credit, so the trade-in isn't used here.");
  w.hidden = !msgs.length; if (msgs.length) w.querySelector("span:last-child")!.textContent = msgs.join(" ");
  ($("terms") as HTMLTableElement).tBodies[0].innerHTML = has ? [36, 48, 60, 72, 84, 96].map((m) => { const x = carLoan(inputOf(m)); return `<tr${m === s.term ? ' class="is-me"' : ""}><td>${m} months (${m / 12} yr)</td><td class="r">${dollars2(x.payment)}</td><td class="r">${dollars2(x.interest)}</td><td class="r">${dollars2(x.totalCost)}</td></tr>`; }).join("") : "";
  const rows: [string, number][] = [["Price of the car", s.price]];
  if (r.tradeInUsed) rows.push(["Less trade-in", -r.tradeInUsed]);
  rows.push([priv ? `13% RST on ${money(r.taxableAmount)} (greater of price and wholesale)` : `13% HST on ${money(r.taxableAmount)}`, r.tax]);
  if (s.fees) rows.push(["Licensing and other fees", s.fees]);
  rows.push(["Total due", r.totalDue], ["Less down payment", -s.down], ["Amount financed", r.financed], [`Monthly payment (${s.rate}% ÷ 12, ${s.term} months)`, r.payment], ["Total paid on the loan", r.totalPaid], ["Interest", r.interest]);
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = has ? rows.map(([k, v], i) => `<tr class="${["Total due", "Amount financed"].includes(k) ? "sum" : ""}"><td class="ln">${i + 1}</td><td>${esc(k)}</td><td class="r">${dollars2(v)}</td></tr>`).join("") : "";
  if (opts.save !== false) { saveSlice(KEY, s); try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ } }
}

export function initCarPage() {
  const start = fromUrl() ?? loadSlice<State>(KEY);
  if (start) write({ ...DEF, ...start });
  for (const id of ["price", "trade", "whole", "down", "fees"]) inp(id).addEventListener("input", () => { reformat(inp(id)); render(); });
  inp("rate").addEventListener("input", () => render());
  $("term").addEventListener("change", () => render());
  for (const id of ["sDealer", "sPrivate"]) inp(id).addEventListener("change", () => render());
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  const more = document.getElementById("more") as HTMLDetailsElement | null; if (more && inp("fees").value) more.open = true;
  render({ save: !!start });
}
