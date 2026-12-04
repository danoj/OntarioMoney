import { METHODS, PAY_QUIZ, type MethodId } from "../lib/calc/kids-g46";
import { $, initShell } from "./kids-common";

function show(id: MethodId) {
  const m = METHODS.find((x) => x.id === id)!, root = $("see");
  root.querySelectorAll<HTMLButtonElement>("[data-m]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === id)));
  root.querySelector("[data-title]")!.textContent = `Paying for a $20 book with ${id === "etransfer" ? "an e-transfer to the friend selling it" : id === "cash" ? "cash" : "a " + m.name.toLowerCase()}`;
  root.querySelectorAll(".om-flow .box").forEach((b, i) => (b.textContent = m.steps[i]));
  (["whose", "when", "cost"] as const).forEach((k) => (root.querySelector(`[data-f=${k}]`)!.textContent = m[k]));
  root.querySelector("[data-good]")!.innerHTML = `<span><b>Good for:</b> ${m.good}</span>`;
}

let idx = 0; const got: boolean[] = [];
function drawQuiz(picked?: MethodId) {
  const root = $("quiz"), q = (s: string) => root.querySelector(s) as HTMLElement;
  const done = idx >= PAY_QUIZ.length;
  q("[data-dots]").innerHTML = PAY_QUIZ.map((_, i) => `<i class="${got[i] === true ? "done" : got[i] === false ? "miss" : i === idx ? "now" : ""}"></i>`).join("");
  const msg = q("[data-msg]"); msg.className = "om-jar-msg";
  const next = q("[data-next]") as HTMLButtonElement;
  const btns = root.querySelectorAll<HTMLButtonElement>("[data-a]");
  if (done) {
    const s = got.filter(Boolean).length;
    q("[data-count]").textContent = "All done"; q("[data-icon]").textContent = "🎉"; q("[data-q]").textContent = `${s} of ${PAY_QUIZ.length} right`;
    btns.forEach((b) => (b.hidden = true)); q("[data-ask]").textContent = "Nice work!";
    msg.classList.add("is-done"); msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>You got ${s} of ${PAY_QUIZ.length}. The big one to remember: credit is borrowed money.</span>`;
    next.hidden = true; return;
  }
  const item = PAY_QUIZ[idx];
  q("[data-count]").textContent = `Question ${idx + 1} of ${PAY_QUIZ.length}`; q("[data-icon]").textContent = "🤔"; q("[data-q]").textContent = item.q;
  q("[data-ask]").textContent = "Which way to pay is it?";
  btns.forEach((b) => { b.hidden = false; b.disabled = !!picked; b.classList.toggle("is-right", !!picked && b.dataset.a === item.answer); b.classList.toggle("is-wrong", !!picked && b.dataset.a === picked && picked !== item.answer); });
  if (!picked) { msg.textContent = "Read it, then pick one."; next.hidden = true; return; }
  const ok = picked === item.answer, nm = METHODS.find((m) => m.id === item.answer)!.name;
  msg.classList.add(ok ? "is-done" : "is-big");
  msg.innerHTML = `<span class="star" aria-hidden="true">${ok ? "✓" : "↺"}</span><span><b>${ok ? "Yes!" : `It's ${{ cash: "cash", debit: "a debit card", credit: "a credit card", etransfer: "an e-transfer" }[item.answer] ?? nm.toLowerCase()}.`}</b> ${item.why}</span>`;
  next.hidden = false; next.textContent = idx === PAY_QUIZ.length - 1 ? "See how you did" : "Next question";
}

export function initPayPage() {
  initShell("pay");
  $("see").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-m]"); if (b) show(b.dataset.m as MethodId); });
  const quiz = $("quiz");
  quiz.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-a]");
    if (b && !b.disabled && idx < PAY_QUIZ.length) { const p = b.dataset.a as MethodId; got[idx] = p === PAY_QUIZ[idx].answer; drawQuiz(p); }
  });
  quiz.querySelector("[data-next]")!.addEventListener("click", () => { idx++; drawQuiz(); });
  quiz.querySelector("[data-reset]")!.addEventListener("click", () => { idx = 0; got.length = 0; drawQuiz(); });
  show("cash"); drawQuiz();
}
