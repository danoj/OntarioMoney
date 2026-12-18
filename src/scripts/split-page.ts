import rates from "../../data/rates-2026.json";
import { splitting, eligiblePension, type Spouse } from "../lib/calc/retirement-plan";
import type { RetirementRules } from "../lib/calc/retirement";
import type { RatesYear } from "../lib/calc/salary";
import { money } from "../lib/site";
import { reformat } from "./money-input";
import { $, inp, num, fmt, clamp, short, niceStep, setPct, loadSlice, saveSlice, clearSlice, wireShare, wirePin, onResizeRedraw, chartWidth, esc } from "./retire-common";

const R = rates as unknown as RatesYear;
const RT = rates.retirement as unknown as RetirementRules;
const T = rates.retirement;
const KEY = "splitting";
interface State { a: Spouse; b: Spouse; amount: number | null }
const FIELDS: (keyof Spouse)[] = ["pension", "rrif", "cpp", "oas", "other"];
const ID = (w: "a" | "b", f: keyof Spouse) => w + (f === "age" ? "Age" : f[0].toUpperCase() + f.slice(1));

function readSpouse(w: "a" | "b"): Spouse {
  return { age: +inp(ID(w, "age")).value, pension: num(inp(ID(w, "pension")).value), rrif: num(inp(ID(w, "rrif")).value), cpp: num(inp(ID(w, "cpp")).value), oas: num(inp(ID(w, "oas")).value), other: num(inp(ID(w, "other")).value) };
}
function writeSpouse(w: "a" | "b", s: Partial<Spouse>) {
  if (s.age != null) inp(ID(w, "age")).value = String(clamp(s.age, 50, 95));
  for (const f of FIELDS) if (s[f] != null) inp(ID(w, f)).value = s[f] ? fmt(s[f] as number) : "";
}
/** Slider step is $100, so the amount snaps to a multiple of 100 except at the ends. */
let amountTouched = false;
let lastAmount = 0;

const KEYS = ["age", "pension", "rrif", "cpp", "oas", "other"] as const;
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (![...q.keys()].some((k) => /^[ab]_/.test(k))) return null;
  const sp = (w: "a" | "b"): Partial<Spouse> => { const s: Partial<Spouse> = {}; for (const k of KEYS) if (q.has(`${w}_${k}`)) s[k] = num(q.get(`${w}_${k}`)); return s; };
  const a = sp("a"), b = sp("b");
  return { a: a as Spouse, b: b as Spouse, amount: q.has("move") ? num(q.get("move")) * (q.get("dir") === "ba" ? -1 : 1) : null };
}
function shareQuery(s: State) {
  const q = new URLSearchParams();
  for (const [w, sp] of [["a", s.a], ["b", s.b]] as const) for (const k of KEYS) q.set(`${w}_${k}`, String(Math.round(sp[k])));
  if (amountTouched && s.amount != null) { q.set("move", String(Math.abs(Math.round(s.amount)))); if (s.amount < 0) q.set("dir", "ba"); }
  return "?" + q.toString();
}

function chart(res: ReturnType<typeof splitting>, chosen: number) {
  const svg = $("curve");
  const W = chartWidth("curve"), H = W < 480 ? 230 : 260, pl = 54, pr = 14, pt = 22, pb = 36;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const lo = -res.maxBtoA, hi = res.maxAtoB, span = hi - lo || 1;
  const totals = res.curve.map((p) => p.total);
  const mn = Math.min(...totals), mx = Math.max(...totals);
  const pad = Math.max(50, (mx - mn) * 0.15);
  const yLo = Math.floor((mn - pad) / 100) * 100, yHi = Math.ceil((mx + pad) / 100) * 100;
  const x = (v: number) => pl + ((v - lo) / span) * (W - pl - pr);
  const y = (v: number) => pt + (1 - (v - yLo) / (yHi - yLo || 1)) * (H - pt - pb);
  let g = "";
  const step = niceStep((yHi - yLo) / 4);
  for (let v = Math.ceil(yLo / step) * step; v <= yHi + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  g += `<text class="ax" x="${x(lo)}" y="${H - 8}" text-anchor="start">${res.maxBtoA > 0 ? `${short(res.maxBtoA)} to you` : ""}</text><text class="ax" x="${x(0)}" y="${H - 8}" text-anchor="middle">None</text><text class="ax" x="${x(hi)}" y="${H - 8}" text-anchor="end">${res.maxAtoB > 0 ? `${short(res.maxAtoB)} to spouse` : ""}</text>`;
  // fine curve through the real engine at 40 points
  const pts: string[] = [];
  for (let k = 0; k <= 40; k++) { const v = lo + (span * k) / 40; pts.push(`${x(v).toFixed(1)} ${y(res.at(v).total).toFixed(1)}`); }
  g += `<path class="ln l1 is-on" d="M${pts.join("L")}"/>`;
  const dot = (v: number, label: string, cls: string, dy: number) => { const t = res.at(v).total; g += `<circle class="dot" cx="${x(v)}" cy="${y(t)}" r="5" fill="${cls}"/><text class="xot" x="${Math.min(W - pr - 40, Math.max(pl + 20, x(v)))}" y="${y(t) + dy}" text-anchor="middle">${label}</text>`; };
  dot(0, `No split ${money(res.noSplit.total)}`, "var(--ink-3)", -10);
  if (Math.abs(res.best.amount) > 50) dot(res.best.amount, `Best ${money(res.best.total)}`, "var(--keep)", 20);
  if (Math.abs(chosen - res.best.amount) > 50 && Math.abs(chosen) > 50) dot(chosen, `Yours ${money(res.at(chosen).total)}`, "var(--s2)", -10);
  svg.innerHTML = `<desc id="curveDesc">Combined tax is ${money(res.noSplit.total)} with no split and ${money(res.best.total)} at the best split of ${money(Math.abs(res.best.amount))}.</desc>` + g;
}

function render(opts: { save?: boolean } = {}) {
  const a = readSpouse("a"), b = readSpouse("b");
  setPct("aAge", 50, 95); setPct("bAge", 50, 95);
  $("aAgeOut").textContent = String(a.age); $("bAgeOut").textContent = String(b.age);
  const res = splitting(a, b, R, RT);
  const slider = inp("amount");
  const lo = -res.maxBtoA, hi = res.maxAtoB;
  slider.min = String(Math.floor(lo)); slider.max = String(Math.max(Math.ceil(hi), Math.floor(lo) + 1)); slider.step = "100";
  let amount = amountTouched ? clamp(lastAmount, lo, hi) : res.best.amount;
  if (!amountTouched && res.saved < 1) amount = 0;
  slider.value = String(Math.round(amount));
  slider.style.setProperty("--pct", `${(((amount - lo) / ((hi - lo) || 1)) * 100).toFixed(2)}%`);
  const cur = res.at(amount), none = res.noSplit, saved = none.total - cur.total;
  $("endL").textContent = lo < 0 ? `${money(-lo)} to you` : "";
  $("endR").textContent = hi > 0 ? `${money(hi)} to spouse` : "";
  $("amountLbl").textContent = Math.abs(amount) < 1 ? "Move nothing" : `Move ${money(Math.abs(amount))} ${amount > 0 ? "from you to your spouse" : "from your spouse to you"}`;
  $("amountOut").textContent = "";

  const meaningful = res.saved >= 50;
  $("heroLead").textContent = meaningful ? (amountTouched && Math.abs(amount - res.best.amount) > 100 ? "Your split saves about" : "Splitting saves about") : "Splitting saves";
  $("heroVal").textContent = meaningful || amountTouched ? money(saved) : money(Math.max(0, res.saved));
  $("heroSub").textContent = meaningful
    ? `a year in tax. The most it can save is ${money(res.saved)}, by moving ${money(Math.abs(res.best.amount))} ${res.best.amount > 0 ? "from you to your spouse" : "from your spouse to you"}.`
    : `a year. Your incomes are already close, or both are low, so there is little to gain.`;
  $("pinVal").textContent = money(saved);

  $("cards").innerHTML = `<div><span class="k">Without splitting</span><span class="v">${money(none.total)}</span><span class="s">You ${money(none.a)} · Spouse ${money(none.b)}</span></div><div class="is-on is-best"><span class="k">With this split</span><span class="v">${money(cur.total)}</span><span class="s">You ${money(cur.a)} · Spouse ${money(cur.b)}</span></div>`;
  const incA = a.pension + a.rrif + a.cpp + a.oas + a.other, incB = b.pension + b.rrif + b.cpp + b.oas + b.other;
  $("plain").innerHTML = `<span>Before the split your incomes are ${money(incA)} and ${money(incB)}. After moving ${money(Math.abs(amount))} they're ${money(incA - amount)} and ${money(incB + amount)}. Tax is figured on each, with the age and pension credits, Ontario surtax and Health Premium.${res.eligibleA + res.eligibleB === 0 ? " Neither of you has pension income that's eligible to split, so there is nothing to move." : ""}</span>`;

  const cn = $("clawNote");
  const dClaw = none.clawback - cur.clawback;
  if (dClaw > 1) { cn.hidden = false; (cn.lastElementChild as HTMLElement).innerHTML = `This split also cuts the OAS clawback by <strong>${money(dClaw)}</strong> a year (already counted above).`; }
  else if (none.clawback > 1) { cn.hidden = false; (cn.lastElementChild as HTMLElement).innerHTML = `One of you is over ${money(T.oasRecovery.threshold)} of income, so <strong>${money(none.clawback)}</strong> of OAS is clawed back. Splitting doesn't reduce it here.`; }
  else cn.hidden = true;

  const an = $("ageNote");
  const notes: string[] = [];
  if (a.age < 65 && a.rrif > 0) notes.push("Your RRIF or annuity income isn't eligible to split until you're 65, so it's left out.");
  if (b.age < 65 && b.rrif > 0) notes.push("Your spouse's RRIF or annuity income isn't eligible until they're 65, so it's left out.");
  an.hidden = notes.length === 0;
  (an.lastElementChild as HTMLElement).textContent = notes.join(" ");

  const row = (label: string, x: number, y: number, bold = false) => `<tr class="${bold ? "sum" : ""}"><td>${label}</td><td class="r">${money(x)}</td><td class="r">${money(y)}</td><td class="r">${y - x === 0 ? "–" : (y - x < 0 ? "−" : "+") + money(Math.abs(y - x))}</td></tr>`;
  ($("cmp") as HTMLTableElement).tBodies[0].innerHTML =
    row("Your tax", none.a, cur.a) + row("Your spouse's tax", none.b, cur.b) + row("Combined tax", none.total, cur.total, true) +
    row("OAS clawback (included)", none.clawback, cur.clawback);

  chart(res, amount);
  const cap = res.best.amount >= 0 ? res.maxAtoB : res.maxBtoA, atCap = Math.abs(res.best.amount) >= cap - 1;
  $("chartPlain").innerHTML = `<span>${meaningful ? (atCap ? `The lowest point is the most you're allowed to move: half of the giver's eligible pension, ${money(Math.abs(res.best.amount))}, for ${money(res.best.total)} of combined tax. Every dollar moved up to that limit lowers your tax.` : `The lowest point is the best split: ${money(Math.abs(res.best.amount))} moved, ${money(res.best.total)} of combined tax. Moving more than that gives some of the saving back, because the receiving spouse starts paying a higher rate.`) : "The line is nearly flat, so splitting makes little difference for your incomes."}</span>`;

  const el = (x: Spouse) => eligiblePension(x);
  const rows: [string, string, string, boolean?][] = [
    ["1", `Eligible pension income: you ${money(el(a))}, spouse ${money(el(b))}`, `max ${money(res.maxAtoB)} / ${money(res.maxBtoA)}`],
    ["2", "Combined tax with no split (federal + Ontario + Health Premium + OAS clawback)", money(none.total)],
    ["3", `Best amount tried between −${money(res.maxBtoA)} and +${money(res.maxAtoB)}`, money(res.best.amount)],
    ["", "Combined tax at the best split", money(res.best.total), true],
    ["", "Most it can save", money(res.saved), true],
    ["4", `Your choice: ${money(amount)} moved`, money(cur.total)],
    ["", "Saved with your choice", money(saved), true],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([n, k, v, sum]) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${n}</td><td>${esc(k)}</td><td class="r">${v}</td></tr>`).join("");

  if (opts.save !== false) {
    const st: State = { a, b, amount: amountTouched ? amount : null };
    saveSlice(KEY, st);
    try { history.replaceState(null, "", location.pathname + shareQuery(st)); } catch { /* ignore */ }
  }
}

export function initSplitPage() {
  const start = fromUrl() ?? loadSlice<State>(KEY);
  if (start) {
    if (start.a) writeSpouse("a", start.a);
    if (start.b) writeSpouse("b", start.b);
    if (start.amount != null) { amountTouched = true; lastAmount = start.amount; }
  } else {
    // First visit: pick up the workplace pension from the CPP and OAS page if you used it there.
    const p = loadSlice<{ pension: number; couple: boolean; pPension: number }>("retirement");
    if (p && p.pension) writeSpouse("a", { pension: p.pension });
  }
  for (const w of ["a", "b"] as const) {
    inp(ID(w, "age")).addEventListener("input", () => render());
    for (const f of FIELDS) inp(ID(w, f)).addEventListener("input", () => { reformat(inp(ID(w, f))); render(); });
  }
  inp("amount").addEventListener("input", () => { amountTouched = true; lastAmount = +inp("amount").value; render(); });
  $("best").addEventListener("click", () => { amountTouched = false; render(); });
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("clear").addEventListener("click", () => { clearSlice(KEY); location.href = location.pathname; });
  wireShare(() => shareQuery({ a: readSpouse("a"), b: readSpouse("b"), amount: amountTouched ? lastAmount : null }));
  wirePin();
  onResizeRedraw("curve", () => render({ save: false }));
  render({ save: !!start });
}
