import { DECK, TRIP, answerMatches, scoreSort, checkBudget } from "../lib/calc/needs-wants";
import { money } from "../lib/site";

const KEY = "ontario-money-kids-v1";
type View = "kid" | "grown";
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function save(patch: Record<string, unknown>) {
  try { const prev = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ ...prev, version: 1, ...patch })); } catch { /* storage blocked */ }
}
function load(): { budget?: number; view?: View } {
  try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && p.version === 1 ? { budget: p.needsBudget, view: p.needsView } : {}; } catch { return {}; }
}

/* ---------- Sorter ---------- */
let idx = 0, answered = false; const picks: Record<string, "need" | "want"> = {};
function drawCard() {
  const root = $("sorter"), q = (s: string) => root.querySelector(s) as HTMLElement;
  const done = idx >= DECK.length;
  root.classList.toggle("is-done", done);
  const msg = q("[data-msg]"); msg.className = "om-jar-msg";
  q("[data-dots]").innerHTML = DECK.map((c, i) => `<i class="${picks[c.id] ? (answerMatches(c, picks[c.id]) ? "done" : "miss") : i === idx ? "now" : ""}"></i>`).join("");
  root.querySelectorAll<HTMLButtonElement>("[data-pick]").forEach((b) => { b.disabled = done || answered; b.hidden = done; });
  const next = q("[data-next]") as HTMLButtonElement;
  if (done) {
    const s = scoreSort(picks);
    q("[data-count]").textContent = "All sorted";
    q("[data-icon]").textContent = "🎉"; q("[data-name]").textContent = `${s.matched} of ${s.total} match most people`;
    q(".om-sort-q").textContent = "Nice sorting!";
    msg.classList.add("is-done");
    msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>You matched ${s.matched} of ${s.total}. Remember: the sneakers and the phone could go either way. Now try the budget challenge.</span>`;
    next.hidden = false; next.textContent = "Go to the budget challenge"; next.dataset.go = "trip";
    return;
  }
  const c = DECK[idx];
  q("[data-count]").textContent = `Card ${idx + 1} of ${DECK.length}`;
  q("[data-icon]").textContent = c.icon; q("[data-name]").textContent = c.name;
  q(".om-sort-q").textContent = "Is it a need or a want?";
  if (!answered) { msg.textContent = "A need keeps you safe, healthy or gets you to school. A want is nice to have."; next.hidden = true; return; }
  const p = picks[c.id], ok = answerMatches(c, p);
  if (c.kind === "depends") { msg.classList.add("is-big"); msg.innerHTML = `<span class="star" aria-hidden="true">🤔</span><span><b>It depends!</b> ${c.why}</span>`; }
  else if (ok) { msg.classList.add("is-done"); msg.innerHTML = `<span class="star" aria-hidden="true">✓</span><span><b>Yes, it's a ${c.kind}.</b> ${c.why}</span>`; }
  else { msg.classList.add("is-big"); msg.innerHTML = `<span class="star" aria-hidden="true">↺</span><span><b>Most people say ${c.kind}.</b> ${c.why}</span>`; }
  next.hidden = false; next.textContent = idx === DECK.length - 1 ? "See how you did" : "Next card"; delete next.dataset.go;
}

/* ---------- Budget challenge ---------- */
let budget = 40; const chosen = new Set<string>();
function drawTrip() {
  const root = $("trip"), q = (s: string) => root.querySelector(s) as HTMLElement;
  const r = checkBudget(budget, [...chosen]);
  q("[data-budget]").textContent = money(budget);
  q("[data-spent]").textContent = money(r.spent);
  const left = q("[data-left]"); left.textContent = r.over ? `−${money(-r.left)}` : money(r.left); left.classList.toggle("is-over", r.over);
  q("[data-bar=need]").style.width = Math.min(100, r.needsCost / budget * 100).toFixed(2) + "%";
  q("[data-bar=want]").style.width = Math.max(0, Math.min(100 - r.needsCost / budget * 100, r.wantsCost / budget * 100)).toFixed(2) + "%";
  root.querySelectorAll<HTMLButtonElement>("[data-item]").forEach((b) => b.setAttribute("aria-pressed", String(chosen.has(b.dataset.item!))));
  const m = q("[data-tmsg]"); m.className = "om-jar-msg";
  if (chosen.size === 0) m.textContent = "Start with what you can't go without.";
  else if (r.over) { m.classList.add("is-big"); m.innerHTML = `<span class="star" aria-hidden="true">✋</span><span>That's ${money(-r.left)} over your ${money(budget)}. Put something back.</span>`; }
  else if (r.missingNeeds.length) {
    const n = r.missingNeeds[0];
    m.classList.add("is-big");
    m.innerHTML = r.needsTotal > budget
      ? `<span class="star" aria-hidden="true">🤔</span><span>The needs cost ${money(r.needsTotal)}, more than ${money(budget)}. What could you borrow from a friend instead of buying?</span>`
      : `<span class="star" aria-hidden="true">🔦</span><span>Wait! Don't forget the ${n.name.toLowerCase()}. ${n.why}</span>`;
  } else {
    m.classList.add("is-done");
    m.innerHTML = `<span class="star" aria-hidden="true">🏕️</span><span>Packed! Needs ${money(r.needsCost)}, wants ${money(r.wantsCost)}${r.left > 0 ? `, and ${money(r.left)} saved for next time` : ". Every dollar is used"}.</span>`;
  }
}

function renderGrown() {
  const r = checkBudget(budget, TRIP.filter((i) => i.need).map((i) => i.id));
  const set = (id: string, t: string) => { const el = $(id); if (el) el.textContent = t; };
  set("aB", money(budget)); set("aN", money(r.needsTotal));
  set("aSub", r.left >= 0 ? `and leave ${money(r.left)} for wants or saving.` : `which is ${money(-r.left)} more than the budget.`);
  set("hB", money(budget)); set("budgetOut", money(budget));
  const all = TRIP.reduce((s, i) => s + i.price, 0);
  $("trio").innerHTML = `<div><span class="k"><span class="sw b1"></span>Needs</span><span class="v">${money(r.needsTotal)}</span></div><div><span class="k">Left for wants or saving</span><span class="v">${money(Math.max(0, r.left))}</span></div><div class="is-on"><span class="k">Everything on the list</span><span class="v">${money(all)}</span></div>`;
  $("p1").innerHTML = `<span>${all <= budget ? `At ${money(budget)} everything fits, so there's no hard choice. Try a smaller budget.` : r.left >= 0 ? `Everything costs ${money(all)}, so with ${money(budget)} students must leave out ${money(all - budget)} of wants, or more if they save.` : `The needs don't fit. Good for discussion: share a sleeping bag? Borrow a flashlight?`}</span>`;
  document.querySelectorAll<HTMLElement>("[data-l]").forEach((el) => {
    const k = el.dataset.l; el.textContent = k === "b" ? money(budget) : k === "n" ? money(r.needsTotal) : k === "left" ? money(Math.max(0, r.left)) : el.textContent;
  });
  const range = $("budget") as HTMLInputElement; range.value = String(budget); range.style.setProperty("--pct", ((budget - 25) / 35 * 100) + "%");
}

function setPart(p: string) {
  document.querySelectorAll<HTMLButtonElement>("[data-part]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.part === p)));
  document.querySelectorAll<HTMLElement>("[data-part-panel]").forEach((el) => (el.hidden = el.dataset.partPanel !== p));
}
function setView(v: View, remember = true) {
  $("main").dataset.view = v;
  document.querySelectorAll<HTMLButtonElement>(".om-viewswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  if (remember) save({ needsView: v });
}

export function initNeedsPage() {
  const stored = load(), q = new URLSearchParams(location.search);
  if (stored.budget) budget = Math.max(25, Math.min(60, stored.budget));
  const sorter = $("sorter");
  sorter.querySelectorAll<HTMLButtonElement>("[data-pick]").forEach((b) => b.addEventListener("click", () => { if (answered || idx >= DECK.length) return; picks[DECK[idx].id] = b.dataset.pick as "need" | "want"; answered = true; drawCard(); }));
  sorter.querySelector<HTMLButtonElement>("[data-next]")!.addEventListener("click", (e) => {
    if ((e.currentTarget as HTMLElement).dataset.go === "trip") { setPart("trip"); return; }
    idx++; answered = false; drawCard();
  });
  sorter.querySelector("[data-reset]")!.addEventListener("click", () => { idx = 0; answered = false; for (const k in picks) delete picks[k]; drawCard(); });
  $("trip").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-item]"); if (!b) return; const id = b.dataset.item!; chosen.has(id) ? chosen.delete(id) : chosen.add(id); drawTrip(); });
  document.querySelectorAll<HTMLButtonElement>("[data-part]").forEach((b) => b.addEventListener("click", () => setPart(b.dataset.part!)));
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-v]"); if (b) setView(b.dataset.v as View); });
  $("budget").addEventListener("input", (e) => { budget = +(e.target as HTMLInputElement).value; chosen.clear(); renderGrown(); drawTrip(); save({ needsBudget: budget }); });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { budget = 40; chosen.clear(); renderGrown(); drawTrip(); save({ needsBudget: budget }); });
  $("print").addEventListener("click", () => { document.body.classList.add("print-lesson"); window.print(); });
  addEventListener("afterprint", () => document.body.classList.remove("print-lesson"));
  setView(q.get("view") === "grown" ? "grown" : q.get("view") === "kid" ? "kid" : stored.view ?? "kid", false);
  if (q.get("part") === "trip") setPart("trip");
  drawCard(); drawTrip(); renderGrown();
}
