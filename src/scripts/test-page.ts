import bank from "../../data/grade10-practice.json";
import { tvoTopics } from "../lib/kids-curriculum";
import { TOPIC_VIDEOS } from "../lib/videos";
import { drawFull, drawTopic, nextSeen, scoreByTopic, passMark, betterBest, type PQ, type Best } from "../lib/calc/practice-test";
import { $, initShell, save, loadKey } from "./kids-common";

/** Grade 10 practice test (plan v2.8 K7): every try draws 2 questions per topic from the 56-question bank (unseen on this device first),
 *  in a new order with the answers shuffled. Best full-test score stays on this device only. */
const L = ["A", "B", "C", "D"];
const QS = bank.questions as PQ[];
const TOPICS = bank.topics.map((t) => t.id);
const tName = (id: string) => bank.topics.find((t) => t.id === id)!.name;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
let list: PQ[] = [], idx = 0, mode: "full" | "topic" = "full";
const picks: (number | undefined)[] = [];

function drawQ() {
  const root = $("test"), q = (s: string) => root.querySelector(s) as HTMLElement;
  q("[data-dots]").innerHTML = list.map((x, i) => `<i class="${picks[i] == null ? (i === idx ? "now" : "") : picks[i] === x.answer ? "done" : "miss"}"></i>`).join("");
  const done = idx >= list.length;
  $("qcard").hidden = done; $("result").hidden = !done; $("parentBox").hidden = !done; if (!done) $("missed").hidden = true;
  const next = q("[data-next]") as HTMLButtonElement;
  if (done) { next.hidden = true; drawResult(); return; }
  const item = list[idx], p = picks[idx];
  q("[data-topic-label]").textContent = `Question ${idx + 1} of ${list.length} · ${tName(item.topic)}`;
  q("[data-stem]").textContent = item.q;
  q("[data-opts]").innerHTML = item.options.map((o, i) => `<li><button type="button" data-o="${i}" ${p != null ? "disabled" : ""} class="${p == null ? "" : i === item.answer ? "is-right" : i === p ? "is-wrong" : ""}"><span class="l">${L[i]}</span><span>${esc(o)}</span></button></li>`).join("");
  const w = q("[data-work]"); w.hidden = p == null;
  if (p != null) w.innerHTML = `<b>${p === item.answer ? "✓ Correct." : `✗ The answer is ${L[item.answer]}.`}</b> ${esc(item.work)}`;
  next.hidden = p == null; next.textContent = idx === list.length - 1 ? "See my score" : "Next question";
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const niceDate = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric" });
function drawBest() {
  const b = loadKey<Best>("testBest"), el = $("best");
  el.hidden = !b;
  if (b) $("bestText").textContent = `Your best: ${b.score}/${b.of} on ${niceDate(b.date)}. Saved on this device only.`;
}

let lastLine = "";
function drawResult() {
  const root = $("result"), right = list.filter((x, i) => picks[i] === x.answer).length;
  const need = passMark(list.length), pass = right >= need;
  root.querySelector("[data-score]")!.innerHTML = `You got <span class="big">${right} of ${list.length}</span> ${mode === "full" ? (pass ? `That's a pass: ${Math.round(right / list.length * 100)}%, and you need 70%.` : `You need ${need} (70%) to pass. Check your lowest topic below, then try a new set.`) : `on ${tName(list[0].topic).toLowerCase()}.`}`;
  const bar = root.querySelector<HTMLElement>("[data-bar]")!;
  bar.hidden = mode !== "full";
  bar.style.setProperty("--got", `${right / list.length * 100}%`); bar.style.setProperty("--pass", `${need / list.length * 100}%`);
  bar.classList.toggle("is-pass", pass);
  bar.setAttribute("aria-label", `${right} of ${list.length}. The pass line is ${need}.`);
  root.querySelector("[data-pass-label]")!.textContent = `Pass line: ${need}`;
  root.querySelector("[data-bytopic]")!.innerHTML = scoreByTopic(list, picks, TOPICS).map((t) =>
    `<div class="${t.right === t.of ? "is-ok" : t.right === 0 ? "is-low" : ""}"><span class="k">${tName(t.topic)}</span><span class="v">${t.right}/${t.of}</span></div>`).join("");
  const missed = list.map((x, i) => ({ x, i })).filter(({ x, i }) => picks[i] !== x.answer);
  const gap = (topic: string) => tvoTopics.find((t) => t.id === topic)!.gap.map((g) => `<a href="${g.href}">${esc(g.name)}</a>`).join(" · ");
  $("missed").hidden = missed.length === 0;
  document.querySelector("[data-missed]")!.innerHTML = missed.map(({ x, i }) =>
    `<li><p class="q"><b>Question ${i + 1}</b> · ${esc(tName(x.topic))}</p><p>${esc(x.q)}</p><p class="a"><b>Answer: ${L[x.answer]}. ${esc(x.options[x.answer])}</b> ${esc(x.work)}</p><p class="gap">Learn this gap: <a href="#video-${TOPIC_VIDEOS[x.topic]}">▶ 1-minute video</a> · ${gap(x.topic)}</p></li>`).join("");
  if (mode === "full") {
    const best = betterBest(loadKey<Best>("testBest"), { score: right, of: list.length, date: today() });
    save({ testBest: best });
    drawBest();
  }
  lastLine = `I scored ${right}/${list.length} on the Ontario Money financial literacy practice test (Grade 10, Ontario). Try it: https://ontariomoney.ca/kids/financial-literacy-practice-test/`;
}

function start(m: "full" | "topic", topic?: string) {
  mode = m; idx = 0; picks.length = 0;
  const seen = new Set(loadKey<string[]>("testSeen") ?? []);
  list = m === "full" ? drawFull(QS, TOPICS, Math.random, seen) : drawTopic(QS, topic ?? TOPICS[0], Math.random, seen);
  save({ testSeen: [...nextSeen(QS, seen, list)] });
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
  document.querySelectorAll("[data-restart]").forEach((b) => b.addEventListener("click", () => { start(mode, mode === "topic" ? list[0].topic : undefined); root.scrollIntoView({ block: "nearest" }); }));
  document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((b) => b.addEventListener("click", () => start(b.dataset.mode as "full" | "topic")));
  document.querySelectorAll<HTMLButtonElement>("[data-topic]").forEach((b) => b.addEventListener("click", () => start("topic", b.dataset.topic)));
  $("shareScore").addEventListener("click", () => {
    const done = (ok: boolean) => { $("shareDone").textContent = ok ? "Copied. Paste it anywhere." : lastLine; };
    navigator.clipboard?.writeText(lastLine).then(() => done(true), () => done(false)) ?? done(false);
  });
  $("clearBest").addEventListener("click", () => { save({ testBest: undefined, testSeen: undefined }); drawBest(); });
  drawBest();
  const t = q.get("topic");
  if (t && TOPICS.includes(t)) start("topic", t); else start("full");
}
