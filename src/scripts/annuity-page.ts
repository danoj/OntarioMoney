import { fvAnnuity, pvAnnuity, pmtForFv, periodRate, fvTerms } from "../lib/calc/teen";
import { money } from "../lib/site";
import { $, inp, num, set, html, setPct, pctTxt, initShell, save, loadKey } from "./kids-common";

type Solve = "fv" | "pv" | "pmt";
let solve: Solve = "fv";
const sel = () => document.getElementById("perYear") as HTMLSelectElement;
const per: Record<number, string> = { 1: "year", 4: "quarter", 12: "month", 26: "two weeks", 52: "week" };

function chart(R: number, i: number, n: number) {
  const svg = $("chart"), terms = fvTerms(R, i, n);
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), H = 200, pl = 8, pr = 8, pt = 10, pb = 20;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const max = Math.max(...terms, R), bw = (W - pl - pr) / n;
  let g = "";
  terms.forEach((t, k) => {
    const x = pl + k * bw, hR = R / max * (H - pt - pb), hT = t / max * (H - pt - pb);
    g += `<rect x="${x.toFixed(2)}" y="${(H - pb - hT).toFixed(2)}" width="${Math.max(0.6, bw - (bw > 4 ? 1 : 0)).toFixed(2)}" height="${(hT - hR).toFixed(2)}" style="fill:var(--s3)"/><rect x="${x.toFixed(2)}" y="${(H - pb - hR).toFixed(2)}" width="${Math.max(0.6, bw - (bw > 4 ? 1 : 0)).toFixed(2)}" height="${hR.toFixed(2)}" style="fill:var(--s1)"/>`;
  });
  g += `<text class="ax" x="${pl}" y="${H - 4}">First payment</text><text class="ax" x="${W - pr}" y="${H - 4}" text-anchor="end">Last payment</text>`;
  svg.innerHTML = `<desc id="chDesc">Each of ${n} payments of ${money(R, 2)} and what it grows to by the end. The first grows to ${money(terms[0], 2)}, the last stays ${money(R, 2)}.</desc>` + g;
  set("chartNote", `Each bar is one payment: the bottom part is the ${money(R, 2)} you put in, the top part is the interest it earns by the end. Early payments grow most. Add up all ${n} bars and you get the future value.`);
}
function draw() {
  const rate = +inp("rate").value, years = +inp("years").value, py = +sel().value;
  setPct(inp("rate")); setPct(inp("years")); set("rateOut", pctTxt(rate)); set("yearsOut", String(years));
  document.querySelectorAll<HTMLButtonElement>("[data-solve]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.solve === solve)));
  (document.querySelector("[data-for=pay]") as HTMLElement).hidden = solve === "pmt";
  (document.querySelector("[data-for=goal]") as HTMLElement).hidden = solve !== "pmt";
  const i = periodRate(rate, py), n = years * py, goal = Math.min(1e9, num(inp("goal").value));
  const R = solve === "pmt" ? pmtForFv(goal, i, n) : Math.min(1e7, num(inp("pmt").value));
  const fv = fvAnnuity(R, i, n), pv = pvAnnuity(R, i, n), put = R * n;
  const lead = solve === "fv" ? `${money(R, 2)} every ${per[py]} for ${years} years grows to <span class="big">${money(fv, 2)}</span> You put in ${money(put)}; interest adds ${money(fv - put)}.`
    : solve === "pv" ? `${money(R, 2)} every ${per[py]} for ${years} years is worth <span class="big">${money(pv, 2)} today</span> That's also what you could borrow if you can pay ${money(R, 2)} every ${per[py]}.`
    : `To reach ${money(goal)} in ${years} years, put away <span class="big">${money(R, 2)} every ${per[py]}</span> You put in ${money(put)}; interest adds ${money(goal - put)}.`;
  html("kLead", lead); html("aLead", lead); set("hFv", money(fvAnnuity(100, 0.005, 120)));
  const wrong = solve === "pv" ? pvAnnuity(R, rate, n) : fvAnnuity(R, rate, n);
  html("convert", `<b>Convert the rate and the periods together</b><span>i = ${pctTxt(rate)} ÷ ${py} = ${(i * 100).toFixed(4)}% per ${per[py]} · n = ${years} × ${py} = ${n} payments</span>` +
    (py > 1 ? `<span class="sub">⚠ Common mistake: using ${pctTxt(rate)} with n = ${n} treats it as ${pctTxt(rate)} per ${per[py]} and gives ${money(wrong)}${rate > 0 ? ", which is way off" : ""}.</span>` : ""));
  html("trio", `<div><span class="k">Future value</span><span class="v">${money(fv, 2)}</span></div><div><span class="k">Present value</span><span class="v">${money(pv, 2)}</span></div><div class="is-on"><span class="k">Payment (R)</span><span class="v">${money(R, 2)}</span></div>`);
  const r1 = (1 + i).toFixed(6).replace(/0+$/, "");
  html("formula", `<b>Future value: FV = R[(1 + i)<sup>n</sup> − 1] ÷ i</b>
    <span>${money(R, 2)} × [(${r1})<sup>${n}</sup> − 1] ÷ ${i.toFixed(6).replace(/0+$/, "")} = ${money(fv, 2)}</span>
    <span class="sub">Where it comes from: FV = R + R(1 + i) + R(1 + i)² + … + R(1 + i)<sup>n−1</sup>, a geometric series with first term R, ratio (1 + i) and n terms. Sum = R[(1 + i)<sup>n</sup> − 1] ÷ [(1 + i) − 1].</span>
    <b>Present value: PV = R[1 − (1 + i)<sup>−n</sup>] ÷ i</b>
    <span>${money(R, 2)} × [1 − (${r1})<sup>−${n}</sup>] ÷ ${i.toFixed(6).replace(/0+$/, "")} = ${money(pv, 2)}</span>
    <b>Payment for a goal: R = FV × i ÷ [(1 + i)<sup>n</sup> − 1]</b>
    <span class="sub">i = yearly rate ÷ payments a year; n = years × payments a year. Payments at the end of each period.</span>`);
  const terms = fvTerms(R, i, n), show = n <= 15 ? terms.map((t, k) => [k, t] as const) : [...terms.slice(0, 12).map((t, k) => [k, t] as const), ...terms.slice(-3).map((t, k) => [n - 3 + k, t] as const)];
  $("tbl").querySelector("tbody")!.innerHTML = show.map(([k, t]) => `<tr><td>${k + 1}</td><td class="r">${n - 1 - k}</td><td class="r">${money(t, 2)}</td></tr>`).join("") + `<tr class="sum"><td>Total (FV)</td><td></td><td class="r">${money(fv, 2)}</td></tr>`;
  chart(R, i, n);
  save({ annuity: { solve, pmt: inp("pmt").value, goal: inp("goal").value, rate, years, py } });
}
export function initAnnuityPage() {
  initShell("annuity");
  const st = loadKey<{ solve: Solve; pmt: string; goal: string; rate: number; years: number; py: number }>("annuity");
  if (st) { solve = st.solve ?? "fv"; inp("pmt").value = st.pmt; inp("goal").value = st.goal; inp("rate").value = String(st.rate); inp("years").value = String(st.years); sel().value = String(st.py); }
  document.querySelectorAll<HTMLButtonElement>("[data-solve]").forEach((b) => b.addEventListener("click", () => { solve = b.dataset.solve as Solve; draw(); }));
  $("inputs").addEventListener("input", draw); sel().addEventListener("change", draw);
  addEventListener("resize", draw);
  draw();
}
