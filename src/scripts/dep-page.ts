import { valueAt } from "../lib/calc/teen";
import { money } from "../lib/site";
import { $, inp, set, html, setPct, initShell, save, loadKey } from "./kids-common";

const ITEMS = [
  { id: "car", name: "car", price: 30000, rate: -0.15, color: "var(--s2)" },
  { id: "phone", name: "phone", price: 1200, rate: -0.3, color: "var(--bad)" },
  { id: "home", name: "home", price: 600000, rate: 0.03, color: "var(--s1)" },
];
const DEF = ITEMS.map((i) => i.rate);
let years = 5;
const pct = (r: number) => `${r > 0 ? "+" : ""}${Math.round(r * 100)}%`;

function chart() {
  const svg = $("chart");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = W < 480 ? 220 : 260, pl = 44, pr = 12, pt = 16, pb = 28;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const max = Math.max(100, ...ITEMS.map((i) => valueAt(100, i.rate, 10)));
  const x = (t: number) => pl + t / 10 * (W - pl - pr), y = (v: number) => pt + (1 - v / max) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= max; v += 50) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`;
  for (let t = 0; t <= 10; t += 2) g += `<text class="ax" x="${x(t)}" y="${H - 8}" text-anchor="middle">${t} yr</text>`;
  g += `<line class="grid" x1="${x(years)}" x2="${x(years)}" y1="${pt}" y2="${H - pb}" style="stroke:var(--ink-3);stroke-dasharray:4 4"/>`;
  for (const i of ITEMS) {
    const pts = Array.from({ length: 11 }, (_, t) => `${x(t).toFixed(1)},${y(valueAt(100, i.rate, t)).toFixed(1)}`).join(" ");
    g += `<polyline class="ln is-on" points="${pts}" style="stroke:${i.color}"/><circle cx="${x(years)}" cy="${y(valueAt(100, i.rate, years))}" r="5" style="fill:${i.color}"/>`;
  }
  svg.innerHTML = `<desc id="chDesc">Value as a percentage of the price paid over 10 years: ${ITEMS.map((i) => `${i.name} ${Math.round(valueAt(100, i.rate, 10))}%`).join(", ")}.</desc>` + g;
}
function draw() {
  ITEMS.forEach((i) => { i.rate = +inp(`r-${i.id}`).value; setPct(inp(`r-${i.id}`)); set(`o-${i.id}`, pct(i.rate)); });
  setPct(inp("years")); set("yOut", String(years));
  ITEMS.forEach((i) => {
    const el = document.querySelector<HTMLElement>(`[data-item=${i.id}]`)!, v = valueAt(i.price, i.rate, years), d = v - i.price;
    el.querySelector("[data-k=v]")!.textContent = money(v);
    const dd = el.querySelector<HTMLElement>("[data-k=d]")!; dd.textContent = years === 0 ? "Today" : `${d >= 0 ? "Gained" : "Lost"} ${money(Math.abs(d))} in ${years} year${years > 1 ? "s" : ""}`;
    dd.className = `d ${d >= 0 ? "up" : "down"}`;
    el.querySelectorAll(".d")[1].textContent = `Bought for ${money(i.price)}, ${i.rate < 0 ? "loses" : "gains"} ${Math.abs(Math.round(i.rate * 100))}% a year`;
  });
  chart();
  const car = ITEMS[0], cv = valueAt(car.price, car.rate, years);
  html("aLead", `After ${years} years the ${money(car.price)} car is worth <span class="big">${money(cv)}</span> and the home ${valueAt(ITEMS[2].price, ITEMS[2].rate, years) >= ITEMS[2].price ? "gained" : "lost"} ${money(Math.abs(valueAt(ITEMS[2].price, ITEMS[2].rate, years) - ITEMS[2].price))}.`);
  html("formula", `<b>V = P(1 + r)<sup>t</sup></b>` + ITEMS.map((i) => `<span>${i.name[0].toUpperCase() + i.name.slice(1)}: ${i.price.toLocaleString("en-CA")} × (1 ${i.rate < 0 ? "−" : "+"} ${Math.abs(i.rate).toFixed(2)})<sup>${years}</sup> = ${money(valueAt(i.price, i.rate, years))}</span>`).join("") + `<span class="sub">P = price paid, r = yearly change as a decimal (negative for depreciation), t = years.</span>`);
  $("tbl").querySelector("tbody")!.innerHTML = Array.from({ length: 11 }, (_, t) => `<tr${t === years ? ' class="sum"' : ""}><td>${t}</td>${ITEMS.map((i) => `<td class="r">${money(valueAt(i.price, i.rate, t))}</td>`).join("")}</tr>`).join("");
  save({ dep: { rates: ITEMS.map((i) => i.rate), years } });
}
export function initDepPage() {
  initShell("dep");
  const st = loadKey<{ rates: number[]; years: number }>("dep");
  if (st?.rates?.length === 3) ITEMS.forEach((i, k) => (inp(`r-${i.id}`).value = String(st.rates[k])));
  if (st?.years != null) { years = st.years; inp("years").value = String(years); }
  inp("years").addEventListener("input", () => { years = +inp("years").value; draw(); });
  $("inputs").addEventListener("input", draw);
  $("clear").addEventListener("click", () => { ITEMS.forEach((i, k) => (inp(`r-${i.id}`).value = String(DEF[k]))); years = 5; inp("years").value = "5"; draw(); });
  addEventListener("resize", chart);
  draw();
}
