import { buyVsLease, type LeaseInput } from "../lib/calc/teen";
import { money } from "../lib/site";
import { $, inp, num, set, html, setPct, pctTxt, initShell, save, loadKey } from "./kids-common";

const DEF: LeaseInput = { price: 30000, down: 3000, rate: 0.0699, loanMonths: 60, leaseMonths: 36, residual: 0.55 };
let S: LeaseInput = { ...DEF };
const ids = ["price", "down", "rate", "loanMonths", "leaseMonths", "residual"] as const;

function write() { ids.forEach((k) => (inp(k).value = String(S[k]))); }
function read() {
  S = { price: Math.min(500000, num(inp("price").value)), down: num(inp("down").value), rate: +inp("rate").value, loanMonths: +inp("loanMonths").value, leaseMonths: +inp("leaseMonths").value, residual: +inp("residual").value };
  S.down = Math.min(S.down, S.price);
}
function draw() {
  const r = buyVsLease(S), yrs = S.leaseMonths / 12;
  ["rate", "loanMonths", "leaseMonths", "residual"].forEach((k) => setPct(inp(k)));
  set("rateOut", pctTxt(S.rate)); set("loanOut", `${S.loanMonths} months`); set("leaseOut", `${S.leaseMonths} months`); set("resOut", pctTxt(S.residual));
  set("hP", money(S.price)); set("hL", money(r.lease.payment)); set("hB", money(r.buy.payment));
  document.querySelectorAll<HTMLButtonElement>("#kPrice [data-p]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.p! === S.price)));
  document.querySelectorAll<HTMLButtonElement>("#kDown [data-d]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.d! === S.down)));
  const card = (c: "buy" | "lease", pay: number, paid: number, own: string, net: number) => {
    const el = document.querySelector<HTMLElement>(`[data-c=${c}]`)!, q = (k: string) => el.querySelector(`[data-k=${k}]`)!;
    q("pay").textContent = `${money(pay)}/mo`; q("paid").textContent = `Paid in ${yrs} years: ${money(paid)}`; q("own").textContent = own; q("net").textContent = `Real cost: ${money(net)}`;
    el.classList.toggle("is-best", r.cheaper === c);
  };
  card("buy", r.buy.payment, r.buy.paidByEnd, `You own a car worth ${money(r.buy.value)}${r.buy.owedAtEnd > 1 ? `, still owe ${money(r.buy.owedAtEnd)}` : ""}`, r.buy.net);
  card("lease", r.lease.payment, r.lease.paidByEnd, "You hand the car back. You own nothing.", r.lease.net);
  const diff = Math.abs(r.buy.net - r.lease.net), m = $("kMsg"); m.className = "om-jar-msg is-done";
  m.textContent = r.cheaper === "lease"
    ? `Over ${yrs} years leasing costs ${money(diff)} less, but buying leaves you with a car. Keep it after the loan is paid and buying pulls ahead.`
    : `Buying costs ${money(diff)} less over ${yrs} years, once you count what the car is still worth.`;
  html("aLead", `Over ${yrs} years, ${r.cheaper === "lease" ? "leasing" : "buying"} costs <span class="big">${money(diff)} less</span> once the car's value is counted.`);
  html("trio", `<div><span class="k">Loan payment</span><span class="v">${money(r.buy.payment, 2)}</span></div><div><span class="k">Lease payment with HST</span><span class="v">${money(r.lease.payment, 2)}</span></div><div class="is-on"><span class="k">Car's value at the end</span><span class="v">${money(r.buy.value)}</span></div>`);
  html("p1", `<span>Real cost = what you paid − what you own (the car's value minus what's still owed on the loan).</span>`);
  const rows: [string, string, string][] = [
    ["Down payment", money(S.down), money(S.down)],
    ["Monthly payment", money(r.buy.payment, 2), money(r.lease.payment, 2)],
    [`Paid over ${S.leaseMonths} months`, money(r.buy.paidByEnd), money(r.lease.paidByEnd)],
    ["Car's value at the end", money(r.buy.value), "Returned"],
    ["Still owed on the loan", money(r.buy.owedAtEnd), "—"],
    ["What you own", money(r.buy.equity), "$0"],
  ];
  $("cmp").querySelector("tbody")!.innerHTML = rows.map((x) => `<tr><td>${x[0]}</td><td class="r">${x[1]}</td><td class="r">${x[2]}</td></tr>`).join("") + `<tr class="sum"><td>Real cost</td><td class="r">${money(r.buy.net)}</td><td class="r">${money(r.lease.net)}</td></tr>`;
  const i = S.rate / 12;
  html("formula", `<b>Loan payment: PMT = L × i ÷ (1 − (1 + i)<sup>−n</sup>)</b>
    <span>L = ${money(S.price)} × 1.13 HST − ${money(S.down)} down = ${money(r.buy.financed)}, i = ${pctTxt(S.rate)} ÷ 12 = ${(i * 100).toFixed(4)}%, n = ${S.loanMonths} → ${money(r.buy.payment, 2)}</span>
    <b>Lease payment = (depreciation part + finance part) × 1.13</b>
    <span>Depreciation: (${money(S.price - S.down / 1.13)} − ${money(r.lease.residualValue)}) ÷ ${S.leaseMonths} = ${money(r.lease.depreciation, 2)}</span>
    <span>Finance: (${money(S.price - S.down / 1.13)} + ${money(r.lease.residualValue)}) × ${pctTxt(S.rate)} ÷ 24 = ${money(r.lease.finance, 2)}</span>
    <span>(${money(r.lease.depreciation, 2)} + ${money(r.lease.finance, 2)}) × 1.13 = ${money(r.lease.payment, 2)}</span>
    <span class="sub">The down payment on a lease includes HST, so it lowers the price by down ÷ 1.13.</span>`);
  set("lAns", `${r.cheaper === "lease" ? "Leasing" : "Buying"} by ${money(diff)} over ${yrs} years. Keep the bought car for 10 years and there are no payments after year ${S.loanMonths / 12}, so buying usually wins.`);
  save({ lease: S });
}
export function initLeasePage() {
  initShell("lease");
  const st = loadKey<LeaseInput>("lease"); if (st) S = { ...DEF, ...st };
  write();
  $("inputs").addEventListener("input", () => { read(); draw(); });
  document.querySelectorAll<HTMLButtonElement>("#kPrice [data-p]").forEach((b) => b.addEventListener("click", () => { S.price = +b.dataset.p!; write(); draw(); }));
  document.querySelectorAll<HTMLButtonElement>("#kDown [data-d]").forEach((b) => b.addEventListener("click", () => { S.down = +b.dataset.d!; write(); draw(); }));
  $("clear").addEventListener("click", () => { S = { ...DEF }; write(); draw(); });
  draw();
}
