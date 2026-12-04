import { CHOICE_CARDS, CHOICE_LABEL, spendSave, type Choice } from "../lib/calc/kids-g46";
import { $, inp, set, setPct, initShell } from "./kids-common";

const D = { weekly: 10, goal: 60 };
let idx = 0; const got: boolean[] = [];
function drawSort(picked?: Choice) {
  const root = $("sorter"), q = (s: string) => root.querySelector(s) as HTMLElement;
  const done = idx >= CHOICE_CARDS.length;
  q("[data-dots]").innerHTML = CHOICE_CARDS.map((_, i) => `<i class="${got[i] === true ? "done" : got[i] === false ? "miss" : i === idx ? "now" : ""}"></i>`).join("");
  const msg = q("[data-msg]"); msg.className = "om-jar-msg";
  const next = q("[data-next]") as HTMLButtonElement, btns = root.querySelectorAll<HTMLButtonElement>("[data-k]");
  if (done) {
    const s = got.filter(Boolean).length;
    q("[data-count]").textContent = "All sorted"; q("[data-icon]").textContent = "🎉"; q("[data-name]").textContent = `${s} of ${CHOICE_CARDS.length} match`;
    q("[data-ask]").textContent = "Nice sorting!"; btns.forEach((b) => (b.hidden = true));
    msg.classList.add("is-done"); msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>Now try part 2: how spending and saving pull against each other.</span>`;
    next.hidden = false; next.textContent = "Go to part 2"; next.dataset.go = "pull"; return;
  }
  const c = CHOICE_CARDS[idx];
  q("[data-count]").textContent = `Card ${idx + 1} of ${CHOICE_CARDS.length}`; q("[data-icon]").textContent = c.icon; q("[data-name]").textContent = c.text;
  q("[data-ask]").textContent = "What kind of money choice is it?";
  btns.forEach((b) => { b.hidden = false; b.disabled = !!picked; b.classList.toggle("is-right", !!picked && b.dataset.k === c.kind); b.classList.toggle("is-wrong", !!picked && b.dataset.k === picked && picked !== c.kind); });
  delete next.dataset.go;
  if (!picked) { msg.textContent = "Read the card, then pick one."; next.hidden = true; return; }
  const ok = picked === c.kind;
  msg.classList.add(ok ? "is-done" : "is-big");
  msg.innerHTML = `<span class="star" aria-hidden="true">${ok ? "✓" : "🤔"}</span><span><b>${ok ? "Yes!" : `Most people say ${CHOICE_LABEL[c.kind].toLowerCase()}.`}</b> ${c.why}</span>`;
  next.hidden = false; next.textContent = idx === CHOICE_CARDS.length - 1 ? "See how you did" : "Next card";
}

function drawPull() {
  const r = inp("saveEach"); setPct(r);
  const s = +r.value, out = spendSave(D.weekly, s, D.goal);
  set("saveOut", `$${s}`); set("kSpend", `$${out.spendEach}`); set("kWeeks", out.weeks == null ? "Never" : String(out.weeks));
  set("kWhen", out.weeks == null ? "" : out.weeks > 8 ? `About ${Math.round(out.weeks / 4.33)} months` : "Under two months");
  const m = $("kMsg"); m.className = "om-jar-msg";
  if (s === 0) { m.classList.add("is-big"); m.textContent = "Spend it all and the bike never comes. That's the trade-off."; }
  else if (s === D.weekly) { m.classList.add("is-big"); m.textContent = `Fastest way to the bike, but nothing to spend for ${out.weeks} weeks. Could you stick to that?`; }
  else { m.classList.add("is-done"); m.textContent = `Saving $${s} a week: the bike in ${out.weeks} weeks, and $${out.spendEach} a week to spend.`; }
}

export function initChoicesPage() {
  initShell("choices", (p) => p === "pull" && drawPull());
  const root = $("sorter");
  root.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-k]"); if (b && !b.disabled && idx < CHOICE_CARDS.length) { const p = b.dataset.k as Choice; got[idx] = p === CHOICE_CARDS[idx].kind; drawSort(p); } });
  root.querySelector("[data-next]")!.addEventListener("click", (e) => {
    if ((e.currentTarget as HTMLElement).dataset.go === "pull") { document.querySelector<HTMLButtonElement>('[data-part="pull"]')!.click(); return; }
    idx++; drawSort();
  });
  root.querySelector("[data-reset]")!.addEventListener("click", () => { idx = 0; got.length = 0; drawSort(); });
  inp("saveEach").addEventListener("input", drawPull);
  drawSort(); drawPull();
}
