import rates from "../../data/rates-2026.json";
import { postedForMonths, type RenewalRules } from "../lib/calc/renewal";
import { penalty, lumpSaving, breakEven } from "../lib/calc/penalty";
import { money, percent } from "../lib/site";
import { $, inp, num, fmt, esc, loadSlice, saveSlice, clearSlice, wireShare, wirePin, reformat, dollars2, setPct } from "./gap-common";

const RR = rates.housing.renewal as unknown as RenewalRules;
const OFFERED = rates.housing.mortgageRate.rate;
const KEY = "mortgagePenalty";
interface State { bal: number; rate: number; fixed: boolean; left: number; newRate: number; postedSign: number; postedToday: number; offeredToday: number; amort: number; fees: number; quote: number; lump: number }
const DEF: State = { bal: 400000, rate: 5.19, fixed: true, left: 36, newRate: +(OFFERED * 100).toFixed(2), postedSign: 0, postedToday: 0, offeredToday: 0, amort: 25, fees: 1000, quote: 0, lump: 60000 };
const dec = (id: string) => { const v = inp(id).value.trim(); return v === "" ? 0 : num(v); };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const span = (n: number) => { const y = Math.floor(n / 12), r = n % 12; return y && r ? `${plural(y, "year")} ${plural(r, "month")}` : y ? plural(y, "year") : plural(r, "month"); };

function read(): State { return { bal: num(inp("bal").value), rate: dec("rate"), fixed: !inp("tVar").checked, left: +inp("left").value, newRate: dec("newRate"), postedSign: dec("postedSign"), postedToday: dec("postedToday"), offeredToday: dec("offeredToday"), amort: dec("amort"), fees: num(inp("fees").value), quote: num(inp("quote").value), lump: num(inp("lump").value) }; }
function write(s: Partial<State>) {
  for (const k of ["bal", "fees", "quote", "lump"] as const) if (s[k] != null) inp(k).value = fmt(s[k] as number);
  for (const [k, id] of [["rate", "rate"], ["newRate", "newRate"], ["postedSign", "postedSign"], ["postedToday", "postedToday"], ["offeredToday", "offeredToday"], ["amort", "amort"]] as const) if (s[k] != null) inp(id).value = s[k] ? String(s[k]) : "";
  if (s.left) inp("left").value = String(s.left);
  if (s.fixed != null) inp(s.fixed ? "tFixed" : "tVar").checked = true;
}
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("bal")) return null;
  const o: Partial<State> = {};
  for (const k of ["bal", "rate", "left", "newRate", "postedSign", "postedToday", "offeredToday", "amort", "fees", "quote", "lump"] as const) if (q.has(k)) o[k] = num(q.get(k));
  if (q.get("fixed") === "0") o.fixed = false;
  return o;
}
const shareQuery = (s: State) => "?" + new URLSearchParams(Object.entries(s).map(([k, v]) => [k, typeof v === "boolean" ? (v ? "1" : "0") : String(v)])).toString();

function render(opts: { save?: boolean } = {}) {
  const s = read();
  $("leftLbl").textContent = span(s.left); setPct("left", 1, 120);
  const has = s.bal > 0 && s.rate > 0;
  const pIn = (lump: number) => penalty({ balance: s.bal, rate: s.rate / 100, fixed: s.fixed, monthsLeft: s.left, postedAtSigning: s.postedSign ? s.postedSign / 100 : undefined, postedToday: s.postedToday ? s.postedToday / 100 : undefined, offeredToday: s.offeredToday ? s.offeredToday / 100 : undefined, lump }, RR, OFFERED);
  const p = pIn(0);
  const quoted = s.quote > 0;
  const headline = quoted ? s.quote : p.offeredPenalty;
  const hi = Math.max(p.postedPenalty, p.offeredPenalty), lo = Math.min(p.postedPenalty, p.offeredPenalty);
  $("heroLead").textContent = quoted ? "Your lender's quote:" : s.fixed && hi - lo > 1 ? "Breaking your mortgage would cost about" : "Breaking your mortgage would cost about";
  $("heroVal").textContent = has ? (quoted ? dollars2(s.quote) : s.fixed && hi - lo > 1 ? `${money(lo)} to ${money(hi)}` : dollars2(p.offeredPenalty)) : "–";
  $("heroSub").textContent = has ? (quoted ? "Used in the break-even below." : s.fixed ? (hi - lo > 1 ? "depending on how your lender works out the IRD." : "") : "(3 months' interest, the usual variable-rate penalty).") : "Enter a balance and rate to start.";
  $("pinVal").textContent = has ? (s.fixed && hi - lo > 1 && !quoted ? `${money(lo)} to ${money(hi)}` : money(headline)) : "–";
  $("duo").innerHTML = has && s.fixed && !quoted ? `<div${p.postedPenalty >= p.offeredPenalty ? ' class="is-on"' : ""}><span class="k">Big-bank (posted-rate) method</span><span class="v">${dollars2(p.postedPenalty)}</span></div><div${p.offeredPenalty > p.postedPenalty ? ' class="is-on"' : ""}><span class="k">Offered-rate method</span><span class="v">${dollars2(p.offeredPenalty)}</span></div>` : "";
  $("plain").innerHTML = !has ? "" : !s.fixed ? "<span>On a variable-rate mortgage the penalty is normally 3 months' interest. Some contracts differ, so check yours.</span>" : (p.irdPosted <= p.threeMonths && p.irdOffered <= p.threeMonths) ? `<span>Today's rates are close to yours, so the interest rate differential is smaller than 3 months' interest, and 3 months' interest, ${dollars2(p.threeMonths)}, is the penalty.</span>` : `<span>Rates are lower than yours, so the interest rate differential is bigger than 3 months' interest. Big banks use the posted-rate method, many other lenders use the offered-rate method. Your contract says which.</span>`;
  $("st3").textContent = has ? money(p.threeMonths) : "–"; $("st3P").textContent = `${money(s.bal)} × ${s.rate}% × 3 ÷ 12`;
  $("stP").textContent = has && s.fixed ? money(p.irdPosted) : "–"; $("stPP").textContent = s.fixed ? `${percent(p.comparisonPosted, 2)} comparison rate (posted ${percent(p.postedToday, 2)} − discount ${percent(p.discount, 2)})` : "fixed rates only";
  $("stO").textContent = has && s.fixed ? money(p.irdOffered) : "–"; $("stOP").textContent = s.fixed ? `${percent(p.comparisonOffered, 2)} comparison rate (offered today)` : "fixed rates only";

  // break-even uses the quote if given, else the larger estimate (the safer assumption)
  const pen = quoted ? s.quote : hi;
  const be = breakEven({ balance: s.bal, rate: s.rate / 100, newRate: s.newRate / 100, monthsLeft: s.left, amortYearsLeft: s.amort || 25, penalty: pen, fees: s.fees });
  const sv = be.savedOverTerm, svAbs = Math.abs(sv);
  const saveTxt = sv >= 0 ? `saves ${money(svAbs)} in interest` : `actually costs you ${money(svAbs)} more in interest`;
  $("bePlain").innerHTML = has && s.newRate > 0 ? `<span>Switching to <strong>${s.newRate}%</strong> ${saveTxt} over the ${span(s.left)} left, and breaking costs ${money(be.totalCost)} (${money(pen)} penalty${s.fees ? ` plus ${money(s.fees)} of other costs` : ""}). ${be.worthIt ? `You'd come out <strong>${money(be.net)} ahead</strong>, and the saving covers the cost after about ${be.paybackMonths} months.` : `Overall you'd end up <strong>${money(Math.abs(be.net))} worse off</strong>${s.newRate >= s.rate ? ", because the new rate isn't lower than yours" : ", so waiting for renewal is cheaper"}.`}</span>` : "";
  $("beDuo").innerHTML = has && s.newRate > 0 ? `<div class="${be.worthIt ? "is-on" : ""}"><span class="k">${sv >= 0 ? "Interest saved over the term" : "Extra interest over the term"}</span><span class="v">${money(svAbs)}</span></div><div><span class="k">Cost to break</span><span class="v">${money(be.totalCost)}</span></div><div><span class="k">${be.net >= 0 ? "You come out ahead by" : "You end up worse off by"}</span><span class="v">${money(Math.abs(be.net))}</span></div>` : "";
  $("beNote").textContent = `The break-even uses ${quoted ? "your lender's quote" : s.fixed ? "the higher of the two estimates, to be safe" : "3 months' interest"}. The interest figure is for ${span(s.left)} only; after that you'd renew at whatever the market offers either way.`;

  // lump sum
  const lump = Math.min(s.lump, s.bal);
  const pl = pIn(lump);
  const fullPen = quoted ? s.quote : hi, newPen = quoted ? s.quote * (1 - lump / (s.bal || 1)) : Math.max(pl.postedPenalty, pl.offeredPenalty);
  const saved = quoted ? lumpSaving(s.quote, s.bal, lump) : lumpSaving(fullPen, s.bal, lump);
  $("lumpPlain").innerHTML = has && lump > 0 ? `<span>Paying <strong>${money(lump)}</strong> off the balance first leaves ${money(s.bal - lump)} to break, and the penalty falls from ${money(fullPen)} to about ${money(newPen)}, a saving of <strong>${money(saved)}</strong>.</span>` : "";

  const rows: [string, number | string][] = [["Balance", s.bal], ["3 months' interest", p.threeMonths]];
  if (s.fixed) rows.push([`Posted-rate comparison: ${percent(p.postedToday, 2)} posted − ${percent(p.discount, 2)} discount`, percent(p.comparisonPosted, 2)], [`Big-bank IRD: (${s.rate}% − ${percent(p.comparisonPosted, 2)}) × balance × ${(s.left / 12).toFixed(2)} yrs`, p.irdPosted], [`Offered-rate IRD: (${s.rate}% − ${percent(p.comparisonOffered, 2)}) × balance × ${(s.left / 12).toFixed(2)} yrs`, p.irdOffered], ["Penalty, big-bank method (greater of the two)", p.postedPenalty], ["Penalty, offered-rate method (greater of the two)", p.offeredPenalty]);
  else rows.push(["Penalty, variable rate (3 months' interest)", p.threeMonths]);
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = has ? rows.map(([k, v], i) => `<tr class="${String(k).startsWith("Penalty") ? "sum" : ""}"><td class="ln">${i + 1}</td><td>${esc(String(k))}</td><td class="r">${typeof v === "number" ? dollars2(v) : esc(v)}</td></tr>`).join("") : "";
  void postedForMonths;
  if (opts.save !== false) { saveSlice(KEY, s); try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ } }
}

export function initPenaltyPage() {
  const start = fromUrl() ?? loadSlice<State>(KEY);
  if (start) write({ ...DEF, ...start });
  for (const id of ["bal", "fees", "quote", "lump"]) inp(id).addEventListener("input", () => { reformat(inp(id)); render(); });
  for (const id of ["rate", "newRate", "postedSign", "postedToday", "offeredToday", "amort", "left"]) inp(id).addEventListener("input", () => render());
  for (const id of ["tFixed", "tVar"]) inp(id).addEventListener("change", () => render());
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  const more = document.getElementById("more") as HTMLDetailsElement | null; if (more && (inp("postedSign").value || inp("postedToday").value || inp("offeredToday").value || inp("quote").value)) more.open = true;
  render({ save: !!start });
}
