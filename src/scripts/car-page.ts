import { carCost, type CarInput } from "../lib/calc/teen";
import { money } from "../lib/site";
import { $, inp, num, set, html, setPct, pctTxt, initShell, save, loadKey } from "./kids-common";

const GAS: CarInput = { price: 28000, years: 5, dep1: 0.2, depAfter: 0.15, insurance: 3600, km: 15000, fuel: "gas", lPer100: 7.5, gasPrice: 1.4, kwhPer100: 18, kwhPrice: 0.13, maintenance: 1000, rate: 0.07, down: 5000, loanMonths: 60 };
const EV: CarInput = { ...GAS, fuel: "ev", price: 42000, maintenance: 600 };
let S: CarInput = { ...GAS };
const numIds = ["price", "down", "insurance", "km", "lPer100", "gasPrice", "kwhPer100", "kwhPrice", "maintenance"] as const;
const rangeIds = ["rate", "loanMonths", "years", "dep1", "depAfter"] as const;
const fuelSel = () => document.getElementById("fuel") as HTMLSelectElement;
const COLORS: Record<string, [string, string]> = {
  depreciation: ["Value lost", "var(--s2)"], hst: ["HST", "var(--ink-3)"], interest: ["Loan interest", "var(--bad)"],
  insurance: ["Insurance", "var(--s3)"], energy: ["Gas or charging", "var(--s1)"], maintenance: ["Maintenance", "var(--brand)"],
};

function write() { numIds.forEach((k) => (inp(k).value = String(S[k]))); rangeIds.forEach((k) => (inp(k).value = String(S[k]))); fuelSel().value = S.fuel; inp("kYears").value = String(S.years); }
function read() {
  numIds.forEach((k) => ((S as unknown as Record<string, number>)[k] = Math.min(1e7, num(inp(k).value))));
  rangeIds.forEach((k) => ((S as unknown as Record<string, number>)[k] = +inp(k).value));
  S.fuel = fuelSel().value as "gas" | "ev"; S.down = Math.min(S.down, S.price * 1.13);
}
function draw() {
  const c = carCost(S);
  rangeIds.forEach((k) => setPct(inp(k))); setPct(inp("kYears"));
  set("rateOut", pctTxt(S.rate)); set("loanOut", `${S.loanMonths} months`); set("yearsOut", `${S.years} years`); set("kYearsOut", `${S.years} year${S.years > 1 ? "s" : ""}`);
  set("dep1Out", pctTxt(S.dep1)); set("depAfterOut", pctTxt(S.depAfter));
  document.querySelectorAll<HTMLElement>("[data-fuel]").forEach((el) => (el.hidden = el.dataset.fuel !== S.fuel));
  document.querySelectorAll<HTMLButtonElement>("[data-car]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.car === S.fuel)));
  set("hPay", money(c.payment)); set("hPrice", money(S.price)); set("hMo", money(c.perMonth));
  set("kMo", money(c.perMonth)); set("kKm", `${Math.round(c.perKm * 100)}¢`); set("kTot", money(c.total));
  const parts = Object.entries(c.parts);
  html("kBar", parts.map(([k, v]) => `<i style="flex-grow:${Math.max(0, v).toFixed(0)};background:${COLORS[k][1]}"></i>`).join(""));
  html("kKey", parts.map(([k, v]) => `<li><i style="background:${COLORS[k][1]}"></i>${COLORS[k][0]} <b class="num">${money(v / (S.years * 12))}/mo</b></li>`).join(""));
  const biggest = parts.sort((a, b) => b[1] - a[1])[0];
  const m = $("kMsg"); m.className = "om-jar-msg is-big";
  m.textContent = `With ${money(S.down)} down, the loan payment is ${money(c.payment)}, but the real cost is ${money(c.perMonth)} a month. The biggest piece: ${COLORS[biggest[0]][0].toLowerCase()}, ${money(biggest[1])} over ${S.years} years.`;
  html("aLead", `Over ${S.years} years this car costs <span class="big">${money(c.perMonth)} a month</span> all in, or ${Math.round(c.perKm * 100)}¢ a kilometre.`);
  html("trio", `<div><span class="k">Loan payment</span><span class="v">${money(c.payment)}</span></div><div><span class="k">Worth at the end</span><span class="v">${money(c.value)}</span></div><div class="is-on"><span class="k">Total cost</span><span class="v">${money(c.total)}</span></div>`);
  const how: Record<string, string> = {
    depreciation: `${money(S.price)} − ${money(c.value)} (−${pctTxt(S.dep1)} year 1, −${pctTxt(S.depAfter)} after)`,
    hst: `${money(S.price)} × 13%`,
    interest: `Interest on the loan during the ${Math.min(S.years * 12, S.loanMonths)} months you own it`,
    insurance: `${money(S.insurance)} × ${S.years} years`,
    energy: S.fuel === "gas" ? `${S.km.toLocaleString("en-CA")} km ÷ 100 × ${S.lPer100} L × ${money(S.gasPrice, 2)} = ${money(c.energyYear)} a year` : `${S.km.toLocaleString("en-CA")} km ÷ 100 × ${S.kwhPer100} kWh × ${money(S.kwhPrice, 2)} = ${money(c.energyYear)} a year`,
    maintenance: `${money(S.maintenance)} × ${S.years} years`,
  };
  $("tbl").querySelector("tbody")!.innerHTML = Object.entries(c.parts).map(([k, v]) => `<tr><td>${COLORS[k][0]}</td><td class="r">${money(v)}</td><td class="r">${money(v / (S.years * 12))}</td><td>${how[k]}</td></tr>`).join("") + `<tr class="sum"><td>Total</td><td class="r">${money(c.total)}</td><td class="r">${money(c.perMonth)}</td><td></td></tr>`;
  set("lAns", `${money(c.perMonth)} ÷ $17.95 ≈ ${Math.ceil(c.perMonth / 17.95)} hours a month, before tax.`);
  save({ car: S });
}
export function initCarPage() {
  initShell("car");
  const st = loadKey<CarInput>("car"); if (st) S = { ...GAS, ...st };
  write();
  $("inputs").addEventListener("input", () => { read(); draw(); });
  fuelSel().addEventListener("change", () => { read(); draw(); });
  document.querySelectorAll<HTMLButtonElement>("[data-car]").forEach((b) => b.addEventListener("click", () => { const y = S.years; S = { ...(b.dataset.car === "ev" ? EV : GAS), years: y }; write(); draw(); }));
  inp("kYears").addEventListener("input", () => { S.years = +inp("kYears").value; write(); draw(); });
  $("clear").addEventListener("click", () => { S = { ...GAS }; write(); draw(); });
  draw();
}
