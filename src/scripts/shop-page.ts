import { SHOP, receipt, billFor, countUp } from "../lib/calc/kids-g46";
import { fmt } from "../lib/calc/coins";
import { $, num, initShell, save, loadKey } from "./kids-common";

const d = (c: number) => "$" + (c / 100).toFixed(2);
let grade: 4 | 5 = 4; const basket = new Set<string>(); let answered = false;

function draw() {
  const root = $("shop"), q = (s: string) => root.querySelector(s) as HTMLElement;
  document.querySelectorAll<HTMLButtonElement>("[data-grade]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.grade! === grade)));
  root.querySelectorAll<HTMLButtonElement>("[data-item]").forEach((b) => {
    const it = SHOP.find((s) => s.id === b.dataset.item)!;
    b.setAttribute("aria-pressed", String(basket.has(it.id)));
    b.querySelector("[data-price]")!.textContent = grade === 4 ? `$${it.g4}` : d(it.g5);
  });
  const r = receipt([...basket], grade), bill = billFor(r.cash);
  const lines = [...basket].map((id) => { const it = SHOP.find((s) => s.id === id)!; return `<p><span>${it.name}</span><span>${grade === 4 ? `$${it.g4}.00` : d(it.g5)}</span></p>`; }).join("");
  q("[data-receipt]").innerHTML = basket.size === 0 ? `<p class="empty">Your basket is empty.</p>` : grade === 4
    ? `${lines}<p class="tot"><span>Total</span><span>${d(r.total)}</span></p><p class="note"><span>No tax in Grade 4 mode</span></p>`
    : `${lines}<p><span>Subtotal</span><span>${d(r.subtotal)}</span></p><p><span>HST 13%</span><span>${d(r.tax)}</span></p><p class="tot"><span>Total</span><span>${d(r.total)}</span></p>${r.cash !== r.total ? `<p><span>Cash total (to 5¢)</span><span>${d(r.cash)}</span></p>` : ""}`;
  const pay = q("[data-pay]"), ask = q("[data-ask]") as HTMLFormElement, msg = q("[data-msg]");
  msg.className = "om-jar-msg";
  if (basket.size === 0) { pay.hidden = true; ask.hidden = true; msg.textContent = "Estimate first: about how much will it all cost?"; return; }
  if (!bill) { pay.hidden = true; ask.hidden = true; msg.classList.add("is-big"); msg.textContent = `That's more than $50. Put something back.`; return; }
  pay.hidden = false; ask.hidden = false;
  pay.innerHTML = `<span aria-hidden="true">💵</span><span>You pay with <b>${fmt(bill)}</b>${grade === 5 ? " cash" : ""}.</span>`;
  if (!answered) misses = 0;
  if (!answered) { msg.textContent = "Count up from the total to the bill. Type the change and press Check."; (ask.querySelector("input") as HTMLInputElement).value = ""; }
}

let misses = 0;
function check() {
  const r = receipt([...basket], grade), bill = billFor(r.cash)!; const want = bill - r.cash;
  const got = Math.round(num((document.getElementById("chg") as HTMLInputElement).value) * 100);
  const msg = $("shop").querySelector("[data-msg]") as HTMLElement; msg.className = "om-jar-msg"; answered = true;
  const cu = countUp(r.cash, bill);
  if (got === want) { msg.classList.add("is-done"); msg.innerHTML = `<span class="star" aria-hidden="true">✓</span><span><b>Right! ${d(want)} change.</b> ${cu.steps.map(d).join(" → ")}</span>`; }
  else {
    // First miss: a nudge (too much / too little) and the first count-up step. Second miss: the whole path.
    misses++;
    const dir = got > want ? "That's too much change." : "That's not enough change.";
    const path = misses > 1 ? `Count up: ${cu.steps.map(d).join(" → ")}.` : `Start counting up: ${cu.steps.slice(0, 2).map(d).join(" → ")} → …`;
    msg.classList.add("is-big"); msg.innerHTML = `<span class="star" aria-hidden="true">↺</span><span>Not quite. ${dir} ${path} Try again.</span>`;
  }
}

export function initShopPage() {
  const q = initShell("shop");
  const g = q.get("grade") ?? loadKey<string>("shopGrade"); if (g === "5") grade = 5;
  document.querySelectorAll<HTMLButtonElement>("[data-grade]").forEach((b) => b.addEventListener("click", () => { grade = +b.dataset.grade! as 4 | 5; answered = false; save({ shopGrade: String(grade) }); draw(); }));
  $("shop").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-item]"); if (!b) return; const id = b.dataset.item!; basket.has(id) ? basket.delete(id) : basket.add(id); answered = false; draw(); });
  $("shop").querySelector("[data-ask]")!.addEventListener("submit", (e) => { e.preventDefault(); check(); });
  $("shop").querySelector("[data-reset]")!.addEventListener("click", () => { basket.clear(); answered = false; draw(); });
  draw();
}
