import { weeksToGoal } from "../lib/calc/jars";

const KEY = "ontario-money-kids-v1";
type View = "kid" | "grown";
type Jar = "spend" | "save" | "give";
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function save(patch: Record<string, unknown>) { try { const prev = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ ...prev, version: 1, ...patch })); } catch { /* blocked */ } }
function load(): { s?: { allowance: number; goal: number }; view?: View } { try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && p.version === 1 ? { s: p.jars, view: p.jarsView } : {}; } catch { return {}; } }

let allowance = 10, goal = 30, week = 0;
let split: Record<Jar, number> = { spend: 0, save: 0, give: 0 }; const order: Jar[] = [];
const inHand = () => allowance - split.spend - split.save - split.give;

function draw() {
  const root = $("jars"), q = (s: string) => root.querySelector(s) as HTMLElement;
  const hand = inHand();
  q("[data-hand]").innerHTML = hand > 0 ? Array.from({ length: hand }, () => `<span class="om-money-coin c100 mini" aria-hidden="true"><span>$1</span></span>`).join("") : `<span class="empty">All ${allowance} loonies are in jars</span>`;
  q("[data-handlab]").textContent = hand > 0 ? `${hand} loonie${hand > 1 ? "s" : ""} to sort. Tap a jar to drop one in.` : "Every loonie has a job. Now wait a week!";
  const maxShown = Math.max(goal, ...(["spend", "save", "give"] as Jar[]).map((j) => split[j] * (week + 1)));
  (["spend", "save", "give"] as Jar[]).forEach((j) => {
    const amt = split[j] * (week + 1);
    q(`[data-amt=${j}]`).textContent = `$${amt}`;
    q(`[data-per=${j}]`).textContent = `$${split[j]} a week`;
    q(`[data-fill=${j}]`).style.height = Math.min(100, amt / maxShown * 100).toFixed(1) + "%";
    q(`[data-coins=${j}]`).textContent = split[j] ? "●".repeat(Math.min(split[j], 20)) : "";
  });
  const saved = split.save * (week + 1), weeks = week + 1;
  const w = weeksToGoal(goal, split.save);
  q("[data-goalbar]").style.width = Math.min(100, saved / goal * 100).toFixed(1) + "%";
  q("[data-goalmsg]").textContent = saved >= goal ? "you can buy it!" : `$${saved} of $${goal} saved`;
  const msg = q("[data-msg]"); msg.className = "om-jar-msg";
  if (hand > 0 && week === 0) msg.textContent = "Split your loonies first. Then press “Wait a week”.";
  else if (saved >= goal) { msg.classList.add("is-done"); msg.innerHTML = `<span class="star" aria-hidden="true">🧸</span><span>You saved $${saved} in ${weeks} week${weeks > 1 ? "s" : ""}. The toy is yours! And you gave $${split.give * weeks} to help others.</span>`; }
  else if (split.save === 0) msg.textContent = "Nothing in the Save jar, so the toy never gets closer. Try putting a loonie in Save.";
  else if (week === 0) msg.textContent = `Week 1: $${saved} saved. Saving $${split.save} a week, you'll reach $${goal} in ${w} week${w! > 1 ? "s" : ""}. Press “Wait a week”.`;
  else { msg.classList.add("is-big"); msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>Week ${weeks}: $${saved} saved. ${w! - weeks} more week${w! - weeks > 1 ? "s" : ""} to go.</span>`; }
  (q("[data-week]") as HTMLButtonElement).disabled = hand > 0 || saved >= goal || split.save === 0;
  (q("[data-undo]") as HTMLButtonElement).disabled = week > 0 || order.length === 0;
}

function renderGrown() {
  $("allowOut").textContent = `$${allowance}`; $("goalOut").textContent = `$${goal}`; $("hA").textContent = `$${allowance}`;
  ["allow", "goal"].forEach((id) => { const r = $(id) as HTMLInputElement; r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%"); });
  ($("weeks") as HTMLTableElement).tBodies[0].innerHTML = Array.from({ length: allowance }, (_, k) => k + 1).map((s) => `<tr${s === Math.round(allowance * 0.4) ? ' class="sum"' : ""}><td>$${s}</td><td class="r">${weeksToGoal(goal, s)}</td><td class="r">$${allowance - s}</td></tr>`).join("");
  const s = Math.max(1, Math.round(allowance * 0.4));
  const fill = (k: string, t: string) => document.querySelectorAll<HTMLElement>(`[data-l="${k}"]`).forEach((el) => (el.textContent = t));
  fill("a", `$${allowance}`); fill("g", `$${goal}`); fill("s", `$${s}`); fill("w", `${weeksToGoal(goal, s)} weeks`);
}
function reset() { split = { spend: 0, save: 0, give: 0 }; order.length = 0; week = 0; draw(); }
function setView(v: View, remember = true) {
  $("main").dataset.view = v;
  document.querySelectorAll<HTMLButtonElement>(".om-viewswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  if (remember) save({ jarsView: v });
}
export function initJarsPage() {
  const stored = load(), p = new URLSearchParams(location.search);
  if (stored.s) { allowance = Math.max(2, Math.min(20, stored.s.allowance)); goal = Math.max(5, Math.min(100, stored.s.goal)); ($("allow") as HTMLInputElement).value = String(allowance); ($("goal") as HTMLInputElement).value = String(goal); }
  const root = $("jars");
  root.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const j = t.closest<HTMLElement>("[data-jar]"); if (j && week === 0 && inHand() > 0) { const k = j.dataset.jar as Jar; split[k]++; order.push(k); draw(); return; }
    if (t.closest("[data-week]")) { week++; draw(); return; }
    if (t.closest("[data-undo]")) { const k = order.pop(); if (k) split[k]--; draw(); return; }
    if (t.closest("[data-reset]")) reset();
  });
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-v]"); if (b) setView(b.dataset.v as View); });
  $("inputs").addEventListener("input", () => { allowance = +($("allow") as HTMLInputElement).value; goal = +($("goal") as HTMLInputElement).value; save({ jars: { allowance, goal } }); renderGrown(); reset(); });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { allowance = 10; goal = 30; ($("allow") as HTMLInputElement).value = "10"; ($("goal") as HTMLInputElement).value = "30"; save({ jars: { allowance, goal } }); renderGrown(); reset(); });
  $("print").addEventListener("click", () => { document.body.classList.add("print-lesson"); window.print(); });
  addEventListener("afterprint", () => document.body.classList.remove("print-lesson"));
  setView(p.get("view") === "grown" ? "grown" : p.get("view") === "kid" ? "kid" : stored.view ?? "kid", false);
  renderGrown(); draw();
}
