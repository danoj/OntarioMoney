import { DENOMS, byCents, fmt, sum, fewest, sameWay, question, rng, type Level, type Question } from "../lib/calc/coins";

const KEY = "ontario-money-kids-v1";
type View = "kid" | "grown";
const PER_SET = 10;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function save(patch: Record<string, unknown>) { try { const prev = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ ...prev, version: 1, ...patch })); } catch { /* blocked */ } }
function load(): { level?: Level; view?: View } { try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && p.version === 1 ? { level: p.coinLevel, view: p.coinView } : {}; } catch { return {}; } }

/** A set of questions with no repeats inside it. */
const setQs = (level: Level, set: number) => {
  const r = rng(level * 1000 + set), out: Question[] = [], seen = new Set<string>();
  for (let tries = 0; out.length < PER_SET && tries < 500; tries++) { const q = question(level, r), k = JSON.stringify(q); if (seen.has(k)) continue; seen.add(k); out.push(q); }
  return out;
};
/** Grade 2 coin amounts are in cents (the curriculum works to 200¢); bills stay in whole dollars. */
const inCents = (q: Question) => q.level === 2 && q.allowed.includes(5);
const amt = (q: Question, c: number) => (inCents(q) ? `${c}¢` : fmt(c));
const coinHtml = (c: number, extra = "") => { const d = byCents(c); return `<button type="button" class="om-money-${d.kind} c${c}${extra}" data-c="${c}" aria-label="${d.name}"><span>${d.label}</span></button>`; };
const qText = (q: Question) => q.level === 1 ? (q.ask === "name" ? `Which one is the ${byCents(q.answer).name}?` : "Which is worth more?") : q.level === 2 ? `Make ${amt(q, q.target)}.` : `${/^[aeiou]/.test(q.item) ? "An" : "A"} ${q.item} costs ${fmt(q.price)}. You pay with a ${byCents(q.paid).name}. What's your change?`;

let level: Level = 2, set = 1, qs = setQs(2, 1), i = 0, tray: number[] = [], firstWay: number[] | null = null, results: boolean[] = [], solved = false;

function draw() {
  const root = $("game"), q = qs[i], x = (s: string) => root.querySelector(s) as HTMLElement;
  x("[data-qn]").textContent = i >= PER_SET ? "All done" : `Question ${i + 1} of ${PER_SET}`;
  const msg = x("[data-msg]"); msg.className = "om-jar-msg";
  const pickrow = x("[data-pickrow]"), build = x("[data-buildrow]");
  const check = x("[data-check]") as HTMLButtonElement, next = x("[data-next]") as HTMLButtonElement, clear = x("[data-clear]") as HTMLButtonElement;
  x("[data-dots]").innerHTML = Array.from({ length: PER_SET }, (_, k) => `<i class="${k < results.length ? (results[k] ? "done" : "miss") : k === i ? "now" : ""}"></i>`).join("");
  if (i >= PER_SET) {
    const right = results.filter(Boolean).length;
    x("[data-q]").textContent = `You got ${right} of ${PER_SET} on the first try!`;
    pickrow.hidden = true; build.hidden = true; check.hidden = true; clear.hidden = true; next.hidden = false; next.textContent = "Play again";
    msg.classList.add("is-done"); msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>${right >= 8 ? "Money expert!" : right >= 5 ? "Great counting!" : "Good practice. Try again and beat your score!"}</span>`;
    return;
  }
  x("[data-q]").textContent = qText(q);
  next.textContent = "Next question"; next.hidden = !solved && !firstWay;
  if (q.level === 1) {
    pickrow.hidden = false; build.hidden = true; check.hidden = true; clear.hidden = true;
    pickrow.innerHTML = coinHtml(q.a, " big") + `<span class="or">or</span>` + coinHtml(q.b, " big");
    if (!solved && !msg.textContent) msg.textContent = q.ask === "name" ? "Tap the one with that name." : "Tap the one that's worth more money.";
    return;
  }
  pickrow.hidden = true; build.hidden = false; clear.hidden = solved;
  const allowed = q.level === 2 ? q.allowed : [5, 10, 25, 50, 100, 200];
  root.querySelectorAll<HTMLButtonElement>("[data-add]").forEach((b) => (b.hidden = !allowed.includes(+b.dataset.add!)));
  x("[data-tray]").innerHTML = tray.length ? tray.map((c, k) => coinHtml(c, `" data-k="${k}`)).join("") : `<span class="empty">Empty</span>`;
  x("[data-sum]").textContent = amt(q, sum(tray));
  check.hidden = solved; check.textContent = firstWay ? "Check the new way" : "Check";
  if (!solved && !msg.textContent) msg.textContent = q.level === 2 ? `Add coins until the tray shows ${amt(q, q.target)}.` : `Count up from ${fmt(q.price)} to ${fmt(q.paid)}.`;
}

function setMsg(html: string, cls = "") { const m = $("game").querySelector("[data-msg]") as HTMLElement; m.className = "om-jar-msg" + (cls ? " " + cls : ""); m.innerHTML = html; }
function record(ok: boolean) { if (results.length === i) results.push(ok); }

function checkBuild() {
  const q = qs[i]; const got = sum(tray);
  const target = q.level === 2 ? q.target : q.level === 3 ? q.change : 0;
  if (got === target) {
    if (q.level === 2 && !firstWay) {
      record(true); firstWay = [...tray]; tray = [];
      setMsg(`<span class="star" aria-hidden="true">★</span><span>Yes! That's ${amt(q, target)}. Bonus: can you make it a <b>different way</b>? Or go to the next question.</span>`, "is-done");
      solved = false; draw(); return;
    }
    if (q.level === 2 && firstWay && sameWay(firstWay, tray)) { setMsg(`<span class="star" aria-hidden="true">🤔</span><span>That's the same coins as last time. Try swapping a coin for smaller ones.</span>`, "is-big"); draw(); return; }
    record(true); solved = true;
    setMsg(`<span class="star" aria-hidden="true">★</span><span>${q.level === 3 ? `Right! ${fmt(q.paid)} − ${fmt(q.price)} = ${fmt(q.change)} change.` : "Two different ways! Great thinking."}</span>`, "is-done");
  } else {
    const diff = target - got;
    // Checking a tray that is still short is a progress check, not a wrong answer: only "too much" counts as a miss.
    if (diff < 0) record(false);
    setMsg(`<span class="star" aria-hidden="true">↺</span><span>${diff > 0 ? `Not yet: you need ${amt(q, diff)} more.` : `Too much: take out ${amt(q, -diff)}.`}${q.level === 3 ? ` Hint: count up from ${fmt(q.price)}.` : ""}</span>`, "is-big");
  }
  draw();
}

function start(newLevel?: Level) {
  if (newLevel) level = newLevel;
  qs = setQs(level, set); i = 0; tray = []; firstWay = null; results = []; solved = false; setMsg("");
  document.querySelectorAll<HTMLButtonElement>("[data-level]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.level! === level)));
  draw(); renderKey();
}

function renderKey() {
  const lv = +(document.querySelector<HTMLInputElement>('input[name="lvl"]:checked')?.value ?? level) as Level;
  const st = +( $("set") as HTMLInputElement).value;
  $("setOut").textContent = String(st);
  $("keyTitle").textContent = `Answer key: Grade ${lv}, set ${st}`;
  const names = (cs: number[]) => cs.map((c) => byCents(c).label).join(" + ");
  ($("key") as HTMLTableElement).tBodies[0].innerHTML = setQs(lv, st).map((q, k) => `<tr><td>${k + 1}</td><td>${q.level === 1 ? (q.ask === "name" ? `${fmt(q.a)} or ${fmt(q.b)}: which is the ${byCents(q.answer).name}?` : `${fmt(q.a)} or ${fmt(q.b)}: which is more?`) : qText(q)}</td><td>${q.level === 1 ? fmt(q.answer) : q.level === 2 ? names(fewest(q.target, q.allowed)) : `${fmt(q.change)} (${names(fewest(q.change, [5, 10, 25, 50, 100, 200]))})`}</td></tr>`).join("");
  const r = $("set") as HTMLInputElement; r.style.setProperty("--pct", ((st - 1) / 19 * 100) + "%");
}

function setView(v: View, remember = true) {
  $("main").dataset.view = v;
  document.querySelectorAll<HTMLButtonElement>(".om-viewswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  if (remember) save({ coinView: v });
}

export function initCoinsPage() {
  const stored = load(), p = new URLSearchParams(location.search);
  const ql = +(p.get("grade") ?? stored.level ?? 2); if (ql === 1 || ql === 2 || ql === 3) level = ql;
  const qs2 = +(p.get("set") ?? 1); if (qs2 >= 1 && qs2 <= 20) { set = qs2; ($("set") as HTMLInputElement).value = String(qs2); }
  (document.getElementById(`l${level}`) as HTMLInputElement).checked = true;
  const root = $("game");
  root.addEventListener("click", (e) => {
    const t = e.target as HTMLElement, q = qs[i];
    const add = t.closest<HTMLElement>("[data-add]"); if (add && !solved) { if (tray.length < 30) tray.push(+add.dataset.add!); draw(); return; }
    const inTray = t.closest<HTMLElement>("[data-tray] [data-k]"); if (inTray && !solved) { tray.splice(+inTray.dataset.k!, 1); draw(); return; }
    const pick = t.closest<HTMLElement>("[data-pickrow] [data-c]");
    if (pick && q && q.level === 1 && !solved) {
      const c = +pick.dataset.c!, ok = c === q.answer; record(ok);
      if (ok) { solved = true; setMsg(`<span class="star" aria-hidden="true">★</span><span>${q.ask === "name" ? `Yes! That's the ${byCents(q.answer).name}. It's worth ${fmt(q.answer)}.` : `Yes! ${byCents(q.answer).label} is worth more than ${fmt(Math.min(q.a, q.b))}.`}</span>`, "is-done"); }
      else setMsg(`<span class="star" aria-hidden="true">↺</span><span>${q.ask === "name" ? `That's the ${byCents(c).name}. Look for the one worth ${fmt(q.answer)}.` : `Look again: ${fmt(c)} is less than ${fmt(q.answer)}. Size doesn't always tell you!`}</span>`, "is-big");
      draw(); return;
    }
    if (t.closest("[data-check]")) { checkBuild(); return; }
    if (t.closest("[data-clear]")) { tray = []; draw(); return; }
    if (t.closest("[data-next]")) { if (i >= PER_SET) { set = set % 20 + 1; start(); return; } record(false); i++; tray = []; firstWay = null; solved = false; setMsg(""); draw(); }
  });
  document.querySelectorAll<HTMLButtonElement>("[data-level]").forEach((b) => b.addEventListener("click", () => { start(+b.dataset.level! as Level); save({ coinLevel: level }); }));
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-v]"); if (b) setView(b.dataset.v as View); });
  $("inputs").addEventListener("input", () => { const lv = +(document.querySelector<HTMLInputElement>('input[name="lvl"]:checked')!.value) as Level; set = +($("set") as HTMLInputElement).value; start(lv); });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("print").addEventListener("click", () => { document.body.classList.add("print-lesson"); window.print(); });
  addEventListener("afterprint", () => document.body.classList.remove("print-lesson"));
  setView(p.get("view") === "grown" ? "grown" : p.get("view") === "kid" ? "kid" : stored.view ?? "kid", false);
  start();
}
void DENOMS;
