import { cardFixed, cardMinimum, multiPayoff, paymentFor, type Debt } from "../lib/calc/debt";
import { money } from "../lib/site";
import { $, inp, num, fmt, esc, loadSlice, saveSlice, clearSlice, wireShare, wirePin, reformat, dollars2, lines, onResizeRedraw } from "./gap-common";

const KEY = "debtPayoff";
interface Row { name: string; balance: number; apr: number; min: number }
interface State { mode: "one" | "many"; bal: number; apr: number; pay: number; rows: Row[]; extra: number }
const DEF_ROWS: Row[] = [{ name: "Visa", balance: 8000, apr: 22.99, min: 240 }, { name: "Store card", balance: 1500, apr: 19.99, min: 45 }, { name: "Line of credit", balance: 6000, apr: 9.99, min: 120 }];
let rows: Row[] = DEF_ROWS.map((r) => ({ ...r }));

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const span = (n: number) => { const y = Math.floor(n / 12), r = n % 12; return y && r ? `${plural(y, "year")} ${plural(r, "month")}` : y ? plural(y, "year") : plural(r, "month"); };
const dateIn = (months: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); return d.toLocaleDateString("en-CA", { month: "long", year: "numeric" }); };
const dec = (id: string) => { const v = inp(id).value.trim(); return v === "" ? 0 : num(v); };

function drawRows() {
  $("debtRows").innerHTML = rows.map((r, i) => `<div class="om-debtrow" data-i="${i}">
    <div class="om-field"><label for="dn${i}">Name</label><input class="om-input" id="dn${i}" data-k="name" value="${esc(r.name)}" maxlength="30" autocomplete="off" /></div>
    <div class="om-field"><label for="db${i}">Balance</label><div class="om-money"><input class="om-input" id="db${i}" data-k="balance" inputmode="numeric" value="${fmt(r.balance)}" autocomplete="off" /></div></div>
    <div class="om-field"><label for="da${i}">Rate (APR)</label><div class="om-pct-input"><input class="om-input" id="da${i}" data-k="apr" inputmode="decimal" value="${r.apr}" autocomplete="off" /></div></div>
    <div class="om-field"><label for="dm${i}">Minimum a month</label><div class="om-money"><input class="om-input" id="dm${i}" data-k="min" inputmode="numeric" value="${fmt(r.min)}" autocomplete="off" /></div></div>
    ${rows.length > 1 ? `<button class="om-btn ghost" type="button" data-del="${i}" aria-label="Remove ${esc(r.name || "this debt")}">Remove</button>` : ""}
  </div>`).join("");
}
function readRows() {
  rows = Array.from(document.querySelectorAll<HTMLElement>(".om-debtrow")).map((el) => {
    const g = (k: string) => (el.querySelector(`[data-k="${k}"]`) as HTMLInputElement).value;
    return { name: g("name").trim() || "Debt", balance: num(g("balance")), apr: g("apr").trim() === "" ? 0 : num(g("apr")), min: num(g("min")) };
  });
}
function read(): State {
  if (document.querySelector(".om-debtrow")) readRows();
  return { mode: inp("mMany").checked ? "many" : "one", bal: num(inp("bal").value), apr: dec("apr"), pay: num(inp("pay").value), rows: rows.map((r) => ({ ...r })), extra: num(inp("extra").value) };
}
function write(s: Partial<State>) {
  if (s.bal != null) inp("bal").value = fmt(s.bal);
  if (s.apr != null) inp("apr").value = String(s.apr);
  if (s.pay != null) inp("pay").value = fmt(s.pay);
  if (s.extra != null) inp("extra").value = fmt(s.extra);
  if (s.rows && s.rows.length) rows = s.rows.slice(0, 12);
  if (s.mode) inp(s.mode === "many" ? "mMany" : "mOne").checked = true;
}
const encRows = (rs: Row[]) => rs.map((r) => [r.name.replace(/[|:]/g, " "), r.balance, r.apr, r.min].join(":")).join("|");
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!q.has("bal") && !q.has("debts")) return null;
  const o: Partial<State> = {};
  if (q.has("bal")) o.bal = num(q.get("bal"));
  if (q.has("apr")) o.apr = num(q.get("apr"));
  if (q.has("pay")) o.pay = num(q.get("pay"));
  if (q.has("extra")) o.extra = num(q.get("extra"));
  if (q.get("mode") === "many") o.mode = "many";
  if (q.has("debts")) o.rows = q.get("debts")!.split("|").slice(0, 12).map((x) => { const p = x.split(":"); return { name: p[0] || "Debt", balance: +p[1] || 0, apr: +p[2] || 0, min: +p[3] || 0 }; });
  return o;
}
const shareQuery = (s: State) => { const q = new URLSearchParams({ mode: s.mode, bal: String(s.bal), apr: String(s.apr), pay: String(s.pay), extra: String(s.extra), debts: encRows(s.rows) }); return "?" + q.toString(); };

function renderOne(s: State) {
  const apr = s.apr / 100;
  const c = cardFixed(s.bal, apr, s.pay), m = cardMinimum(s.bal, apr);
  const first = s.bal * apr / 12, minFirst = Math.max(10, (s.bal + first) * 0.03);
  $("minHint").textContent = s.bal > 0 ? `The minimum on this card is about ${money(minFirst, 2)} this month (3% of the balance, $10 floor), and it shrinks as the balance does.` : "";
  const warn = $("warn");
  const stuck = s.bal > 0 && c.months === null;
  warn.hidden = !stuck;
  if (stuck) warn.querySelector("span:last-child")!.textContent = `${money(s.pay, 2)} a month doesn't cover the ${money(first, 2)} of interest charged in month 1, so the balance would grow. You need to pay more than ${money(first, 2)} a month, and ${money(Math.ceil(first * 1.5), 0)} or more to make real progress.`;
  const ok = s.bal > 0 && !stuck;
  $("heroLead").textContent = ok ? "You'll be debt-free in" : s.bal > 0 ? "At this payment" : "Enter a balance";
  $("heroVal").textContent = ok ? span(c.months!) : s.bal > 0 ? "never" : "–";
  $("heroSub").textContent = ok ? `(${dateIn(c.months!)}), paying ${money(c.interest, 2)} in interest.` : "";
  $("pinLbl").textContent = "You're debt-free in"; $("pinVal").textContent = ok ? span(c.months!) : "–";
  $("splitBar").innerHTML = ok ? `<i style="flex-grow:${s.bal};background:var(--s2)"></i><i style="flex-grow:${Math.max(0.001, c.interest)};background:var(--bad)"></i>` : "";
  $("splitKey").innerHTML = ok ? `<span><i class="k2"></i>Borrowed ${money(s.bal)}</span><span><i style="background:var(--bad)"></i>Interest ${money(c.interest, 2)}</span>` : "";
  const mOk = m.months !== null;
  $("duo").innerHTML = ok ? `<div class="is-on"><span class="k">Your ${money(s.pay)} a month</span><span class="v">${span(c.months!)}</span></div><div><span class="k">Minimum payments only</span><span class="v">${mOk ? span(m.months!) : "never"}</span></div>` : "";
  $("plain").innerHTML = ok && mOk ? `<span>Your plan costs ${dollars2(c.interest)} in interest. Paying only the minimum would cost ${dollars2(m.interest)} over ${span(m.months!)}, so your payment saves <strong>${dollars2(m.interest - c.interest)}</strong> and ${span(m.months! - c.months!)}.</span>` : "";

  // chart: balances
  const n = Math.max(c.months ?? 0, m.months ?? 0, 12);
  const pad = (b: number[]) => Array.from({ length: n + 1 }, (_, k) => (k < b.length ? b[k] : 0));
  const cb = stuck ? [s.bal] : c.balances, mb = m.months === null ? [s.bal] : m.balances;
  lines("chart", n, [{ cls: "l2", vals: pad(cb) }, { cls: "l1", vals: pad(mb) }], (k) => (k === 0 ? "Now" : k >= 24 ? `${(k / 12).toFixed(k % 12 ? 1 : 0)} yr` : `${k} mo`), `Balance month by month: your payment clears it in ${ok ? span(c.months!) : "never"}, minimum-only in ${mOk ? span(m.months!) : "never"}.`);

  // faster table
  const targets = [12, 24, 36, 60].filter((t) => ok ? t < c.months! : true);
  const body = s.bal > 0 ? targets.map((t) => { const p = paymentFor(s.bal, apr, t), r = cardFixed(s.bal, apr, p); return `<tr><td>${span(t)}</td><td class="r">${dollars2(p)}</td><td class="r">${dollars2(r.interest)}</td><td class="r">${ok ? dollars2(c.interest - r.interest) : "–"}</td></tr>`; }).join("") : "";
  ($("fast") as HTMLTableElement).tBodies[0].innerHTML = body || `<tr><td colspan="4">Your payment already clears it in a year or less.</td></tr>`;
  $("workPlain").innerHTML = `Month 1: interest = ${dollars2(s.bal)} × (${s.apr}% ÷ 12) = ${dollars2(first)}. The balance becomes ${dollars2(s.bal + first)}, then your ${dollars2(s.pay)} comes off, leaving ${dollars2(Math.max(0, s.bal + first - s.pay))}. Repeat until it reaches zero.${ok ? ` That takes ${c.months} months in all, and the last payment is ${dollars2(c.lastPayment)}.` : ""}`;
}

function renderMany(s: State) {
  const debts: Debt[] = s.rows.filter((r) => r.balance > 0).map((r) => ({ name: r.name, balance: r.balance, apr: r.apr / 100, min: r.min }));
  const sn = multiPayoff(debts, s.extra, "snowball"), av = multiPayoff(debts, s.extra, "avalanche");
  const ok = debts.length > 0 && sn.months !== null && av.months !== null;
  const total = debts.reduce((a, d) => a + d.balance, 0), budget = debts.reduce((a, d) => a + d.min, 0) + s.extra;
  $("mLead").textContent = ok ? "Avalanche gets you debt-free in" : debts.length ? "Your payments don't cover the interest" : "Add a debt to start";
  $("mVal").textContent = ok ? span(av.months!) : "–";
  $("mSub").textContent = ok ? `(${dateIn(av.months!)}), with ${money(av.interest, 2)} of interest.` : debts.length ? "Raise your monthly budget above the interest so the balance falls." : "";
  $("pinLbl").textContent = "Avalanche: debt-free in"; $("pinVal").textContent = ok ? span(av.months!) : "–";
  $("mDuo").innerHTML = ok ? `<div class="is-on"><span class="k">Avalanche (highest rate first)</span><span class="v">${span(av.months!)}</span><span class="k">${money(av.interest, 2)} interest</span></div><div><span class="k">Snowball (smallest balance first)</span><span class="v">${span(sn.months!)}</span><span class="k">${money(sn.interest, 2)} interest</span></div>` : "";
  const diff = sn.interest - av.interest;
  $("mPlain").innerHTML = ok ? `<span>You owe ${money(total)} and pay ${money(budget, 2)} a month in total (minimums plus ${money(s.extra)}). ${diff > 0.5 ? `Avalanche saves <strong>${dollars2(diff)}</strong> in interest${sn.months! > av.months! ? ` and ${span(sn.months! - av.months!)}` : ""}; snowball clears your first debt ${av.order[0] && sn.order[0] && sn.order[0].month < av.order[0].month ? `${plural(av.order[0].month - sn.order[0].month, "month")} sooner` : "at about the same time"}.` : "Both methods come out the same here, so pick either."}</span>` : "";
  const n = Math.max(sn.months ?? 0, av.months ?? 0, 12);
  const pad = (b: number[]) => Array.from({ length: n + 1 }, (_, k) => (k < b.length ? b[k] : 0));
  lines("mchart", n, [{ cls: "l1", vals: pad(sn.owed) }, { cls: "l2", vals: pad(av.owed) }], (k) => (k === 0 ? "Now" : k >= 24 ? `${(k / 12).toFixed(k % 12 ? 1 : 0)} yr` : `${k} mo`), `Total owed month by month: avalanche ${ok ? span(av.months!) : "–"}, snowball ${ok ? span(sn.months!) : "–"}.`);
  const names = debts.map((d) => d.name);
  const at = (o: { name: string; month: number }[], nm: string) => { const f = o.find((x) => x.name === nm); return f ? `month ${f.month} (${dateIn(f.month)})` : "–"; };
  ($("orderTbl") as HTMLTableElement).tBodies[0].innerHTML = ok ? names.map((nm) => `<tr><td>${esc(nm)}</td><td class="r">${at(sn.order, nm)}</td><td class="r">${at(av.order, nm)}</td></tr>`).join("") : "";
  $("workPlain").innerHTML = `Every month each debt gets its interest (balance × APR ÷ 12), then its minimum. The rest of ${money(budget, 2)} goes to the target debt: the smallest balance for snowball, the highest rate for avalanche. When a debt reaches zero its minimum rolls into the target, so the total stays ${money(budget, 2)}.`;
}

function render(opts: { save?: boolean } = {}) {
  const s = read();
  const many = s.mode === "many";
  $("oneBox").style.display = many ? "none" : "grid"; $("manyBox").style.display = many ? "grid" : "none";
  $("oneOut").hidden = many; $("manyOut").hidden = !many;
  if (many) renderMany(s); else renderOne(s);
  if (opts.save !== false) { saveSlice(KEY, s); try { history.replaceState(null, "", location.pathname + shareQuery(s)); } catch { /* ignore */ } }
}

export function initDebtPage() {
  const start = fromUrl() ?? loadSlice<State>(KEY);
  if (start) write(start);
  drawRows();
  $("manyBox").hidden = false;
  const rerender = () => render();
  for (const id of ["bal", "pay", "extra"]) inp(id).addEventListener("input", () => { reformat(inp(id)); rerender(); });
  inp("apr").addEventListener("input", rerender);
  for (const id of ["mOne", "mMany"]) inp(id).addEventListener("change", rerender);
  $("debtRows").addEventListener("input", (e) => { const t = e.target as HTMLInputElement; if (t.dataset.k === "balance" || t.dataset.k === "min") reformat(t); rerender(); });
  $("debtRows").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("[data-del]") as HTMLElement | null;
    if (b) { readRows(); rows.splice(+b.dataset.del!, 1); drawRows(); rerender(); }
  });
  $("addDebt").addEventListener("click", () => { readRows(); if (rows.length < 12) rows.push({ name: `Debt ${rows.length + 1}`, balance: 0, apr: 19.99, min: 25 }); drawRows(); rerender(); });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery(read()));
  wirePin();
  onResizeRedraw("chart", () => render({ save: false }));
  render({ save: !!start });
}
