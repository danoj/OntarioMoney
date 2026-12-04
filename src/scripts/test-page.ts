import bank from "../../data/grade10-practice.json";
import { $, initShell } from "./kids-common";

type Q = (typeof bank.questions)[number];
const L = ["A", "B", "C", "D"];
const tName = (id: string) => bank.topics.find((t) => t.id === id)!.name;
let list: Q[] = bank.questions, idx = 0, mode: "full" | "topic" = "full";
const picks: (number | undefined)[] = [];

let attempt = 0;
/** Retakes mix up the question order and the answer letters, so the second try isn't a memory test.
 *  The first try keeps the printed answer key's order. */
function shuffled<T>(a: T[]) { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }
function mixed(qs: Q[]): Q[] {
  return shuffled(qs).map((q) => { const order = shuffled(q.options.map((_, i) => i)); return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) }; });
}
function drawQ() {
  const root = $("test"), q = (s: string) => root.querySelector(s) as HTMLElement;
  q("[data-dots]").innerHTML = list.map((x, i) => `<i class="${picks[i] == null ? (i === idx ? "now" : "") : picks[i] === x.answer ? "done" : "miss"}"></i>`).join("");
  const done = idx >= list.length;
  $("qcard").hidden = done; $("result").hidden = !done;
  const next = q("[data-next]") as HTMLButtonElement;
  if (done) { next.hidden = true; drawResult(); return; }
  const item = list[idx], p = picks[idx];
  q("[data-topic-label]").textContent = `Question ${idx + 1} of ${list.length} · ${tName(item.topic)}`;
  q("[data-stem]").textContent = item.q;
  q("[data-opts]").innerHTML = item.options.map((o, i) => `<li><button type="button" data-o="${i}" ${p != null ? "disabled" : ""} class="${p == null ? "" : i === item.answer ? "is-right" : i === p ? "is-wrong" : ""}"><span class="l">${L[i]}</span><span>${o}</span></button></li>`).join("");
  const w = q("[data-work]"); w.hidden = p == null;
  if (p != null) w.innerHTML = `<b>${p === item.answer ? "✓ Correct." : `✗ The answer is ${L[item.answer]}.`}</b> ${item.work}`;
  next.hidden = p == null; next.textContent = idx === list.length - 1 ? "See my score" : "Next question";
}
function drawResult() {
  const root = $("result"), right = list.filter((x, i) => picks[i] === x.answer).length;
  const need = Math.ceil(list.length * 0.7), pass = right >= need;
  root.querySelector("[data-score]")!.innerHTML = `You got <span class="big">${right} of ${list.length}</span> ${mode === "full" ? (pass ? `That's a pass: ${Math.round(right / list.length * 100)}%, and you need 70%.` : `You need ${need} (70%) to pass. Check your lowest topic below and try again.`) : `on ${tName(list[0].topic).toLowerCase()}.`}`;
  const by = bank.topics.filter((t) => list.some((x) => x.topic === t.id)).map((t) => {
    const qs = list.map((x, i) => [x, i] as const).filter(([x]) => x.topic === t.id), r = qs.filter(([x, i]) => picks[i] === x.answer).length;
    return `<div class="${r === qs.length ? "is-ok" : r === 0 ? "is-low" : ""}"><span class="k">${t.name}</span><span class="v">${r}/${qs.length}</span></div>`;
  });
  root.querySelector("[data-bytopic]")!.innerHTML = by.join("");
}
function start(m: "full" | "topic", topic?: string) {
  mode = m; idx = 0; picks.length = 0;
  const base = m === "full" ? bank.questions : bank.questions.filter((x) => x.topic === (topic ?? bank.topics[0].id));
  list = attempt > 0 ? mixed(base) : base;
  document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
  $("topicPick").hidden = m !== "topic";
  document.querySelectorAll<HTMLButtonElement>("[data-topic]").forEach((b) => b.setAttribute("aria-pressed", String(m === "topic" && b.dataset.topic === list[0].topic)));
  drawQ();
}
export function initTestPage() {
  const q = initShell("test");
  const root = $("test");
  root.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-o]"); if (b && !b.disabled && idx < list.length) { picks[idx] = +b.dataset.o!; drawQ(); } });
  root.querySelector("[data-next]")!.addEventListener("click", () => { idx++; drawQ(); root.scrollIntoView({ block: "nearest" }); });
  root.querySelector("[data-restart]")!.addEventListener("click", () => { attempt++; start(mode, mode === "topic" ? list[0].topic : undefined); });
  document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((b) => b.addEventListener("click", () => start(b.dataset.mode as "full" | "topic")));
  document.querySelectorAll<HTMLButtonElement>("[data-topic]").forEach((b) => b.addEventListener("click", () => start("topic", b.dataset.topic)));
  const t = q.get("topic");
  if (t && bank.topics.some((x) => x.id === t)) start("topic", t); else start("full");
}
