import { FX, toForeign, payAbroad } from "../lib/calc/teen";
import { money } from "../lib/site";
import { $, inp, num, initShell, save, loadKey } from "./kids-common";

const f2 = (n: number) => n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function drawConvert() {
  const cad = Math.min(1e7, num(inp("cad").value));
  FX.forEach((f) => { const el = document.querySelector(`[data-fx=${f.code}]`); if (el) el.textContent = f.sym + f2(toForeign(cad, f.cad)); });
}
function drawAbroad() {
  const f = FX.find((x) => x.code === (document.getElementById("cur") as HTMLSelectElement).value)!;
  const price = Math.min(1e8, num(inp("price").value));
  const pa = payAbroad(price, f.cad);
  pa.forEach((w) => {
    document.querySelector(`[data-way=${w.id}]`)!.textContent = money(w.cad, 2);
    document.querySelector(`[data-extra=${w.id}]`)!.textContent = w.markup ? `+${money(w.cad - pa[0].cad, 2)} extra` : "Closest to the real rate";
  });
  const m = $("aMsg"); m.className = "om-jar-msg is-done";
  m.textContent = `${f.sym}${f2(price)} is ${money(pa[0].cad, 2)} at the Bank of Canada rate. The airport booth costs ${money(pa.at(-1)!.cad - pa[0].cad, 2)} more for the same hoodie.`;
  save({ fxCur: f.code });
}
export function initFxPage() {
  initShell("fx");
  const c = loadKey<string>("fxCur"); if (c && FX.some((f) => f.code === c)) (document.getElementById("cur") as HTMLSelectElement).value = c;
  inp("cad").addEventListener("input", drawConvert);
  document.querySelectorAll<HTMLButtonElement>("[data-cad]").forEach((b) => b.addEventListener("click", () => { inp("cad").value = b.dataset.cad!; drawConvert(); }));
  document.getElementById("cur")!.addEventListener("change", drawAbroad);
  inp("price").addEventListener("input", drawAbroad);
  drawConvert(); drawAbroad();
}
