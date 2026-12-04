import rates from "../../data/rates-2026.json";
import { tfsaRoom, checkDeposit, trackerYear, firstEligibleYear, type TfsaResult } from "../lib/calc/tfsa";
import { money } from "../lib/site";

const LIM = rates.registered.tfsaLimitsByYear as Record<string, number>;
const PROFILE_KEY = "ontario-money-profile-v1";
const NOW = new Date();
const YEAR = trackerYear(NOW, LIM);
// If today is past the last year we have limits for, count every month as "this year" ending.
const MONTH = NOW.getFullYear() === YEAR ? NOW.getMonth() + 1 : 12;

interface Entry { d: string; t: "in" | "out"; a: number }
interface State {
  mode: "hist" | "cra"; born: number; since: number; away: number;
  cin: number; cout: number; yin: number; yout: number; cra: number | null; craCheck: number | null; amt: number;
}
const DEFAULTS: State = { mode: "hist", born: 1990, since: 0, away: 0, cin: 0, cout: 0, yin: 0, yout: 0, cra: null, craCheck: null, amt: 0 };
let log: Entry[] = [];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const numOrNull = (v: string) => (v.trim() === "" ? null : num(v));
const fmt = (n: number | null) => (n ? Math.round(n).toLocaleString("en-CA") : n === 0 ? "0" : "");
const blankZero = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");

function readForm(): State {
  return {
    mode: inp("mCra").checked ? "cra" : "hist",
    born: Math.round(num(inp("born").value)) || DEFAULTS.born,
    since: +$<HTMLSelectElement>("since").value || 0,
    away: Math.round(num(inp("away").value)),
    cin: num(inp("cin").value), cout: num(inp("cout").value),
    yin: num(inp("yin").value), yout: num(inp("yout").value),
    cra: numOrNull(inp("cra").value), craCheck: numOrNull(inp("craCheck").value),
    amt: num(inp("amt").value),
  };
}
function writeForm(s: Partial<State>) {
  if (s.mode) inp(s.mode === "cra" ? "mCra" : "mHist").checked = true;
  if (s.born) inp("born").value = String(s.born);
  if (s.since != null) { const sel = $<HTMLSelectElement>("since"); sel.value = String(s.since); if (sel.value !== String(s.since)) sel.value = "0"; }
  if (s.away != null) inp("away").value = s.away ? String(s.away) : "";
  if (s.cin != null) inp("cin").value = blankZero(s.cin);
  if (s.cout != null) inp("cout").value = blankZero(s.cout);
  if (s.yin != null) inp("yin").value = blankZero(s.yin);
  if (s.yout != null) inp("yout").value = blankZero(s.yout);
  if (s.cra !== undefined) inp("cra").value = fmt(s.cra);
  if (s.craCheck !== undefined) inp("craCheck").value = fmt(s.craCheck);
  if (s.amt != null) inp("amt").value = blankZero(s.amt);
  if (s.away || s.craCheck != null) ($("more") as HTMLDetailsElement).open = true;
}

// ---------- share link + shared profile ----------
const KEYS: [keyof State, string][] = [["mode", "mode"], ["born", "born"], ["since", "since"], ["away", "away"], ["cin", "in"], ["cout", "out"], ["yin", "yin"], ["yout", "yout"], ["cra", "cra"], ["craCheck", "check"], ["amt", "amt"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search); if (!q.has("born") && !q.has("cra")) return null;
  const s: Record<string, unknown> = {};
  for (const [k, p] of KEYS) if (q.has(p)) s[k] = k === "mode" ? (q.get(p) === "cra" ? "cra" : "hist") : num(q.get(p));
  return s as Partial<State>;
}
function shareUrl(s: State) {
  const q = new URLSearchParams();
  for (const [k, p] of KEYS) {
    const v = s[k];
    if (k === "mode") q.set(p, String(v));
    else if (v != null && v !== 0) q.set(p, String(Math.round(v as number)));
    else if (v === 0 && (k === "cra" || k === "craCheck")) q.set(p, "0");
  }
  return location.origin + location.pathname + "?" + q.toString();
}
interface Saved extends Partial<State> { year?: number; log?: Entry[] }
function loadProfile(): Partial<State> | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!p || p.version !== 1 || !p.tfsa) return null;
    const t = p.tfsa as Saved;
    const s: Partial<State> = { mode: t.mode, born: t.born, since: t.since, away: t.away, cin: t.cin, cout: t.cout, yin: t.yin, yout: t.yout, cra: t.cra ?? null, craCheck: t.craCheck ?? null };
    log = Array.isArray(t.log) ? t.log.filter((e) => e && e.d && (e.t === "in" || e.t === "out") && e.a > 0) : [];
    // New year since the last visit: roll last year into the history, so the tracker keeps working by itself.
    if (t.year && t.year < YEAR) rollOver(s, t.year);
    return s;
  } catch { return null; }
}
function rollOver(s: Partial<State>, from: number) {
  const st = { ...DEFAULTS, ...s } as State;
  if (st.mode === "cra" && st.cra != null) {
    // Carry CRA's January 1 figure forward the same way CRA will.
    let room = st.cra - st.yin;
    for (let y = from + 1; y <= YEAR; y++) { room += (y === from + 1 ? st.yout : 0) + (y >= firstEligibleYear(st.born, st.since) ? LIM[y] ?? 0 : 0); }
    s.cra = room;
  }
  s.cin = st.cin + st.yin; s.cout = st.cout + st.yout; s.yin = 0; s.yout = 0;
  s.craCheck = null;
  log = log.filter((e) => +e.d.slice(0, 4) >= YEAR);
  for (const e of log) { if (e.t === "in") s.yin! += e.a; else s.yout! += e.a; }
  rolled = from;
}
let rolled = 0;
function saveProfile(s: State, r: TfsaResult) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    const { amt: _amt, ...keep } = s;
    const next = { ...prev, version: 1, tfsaRoom: Math.max(0, Math.round(r.roomToday)), tfsa: { ...keep, year: YEAR, log } } as Record<string, unknown>;
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
  } catch { /* storage blocked: the page still works */ }
}

// ---------- chart: waterfall ----------
function waterfall(s: State, r: TfsaResult) {
  const svg = $("fall");
  const W = Math.round(Math.max(300, Math.min(640, svg.clientWidth || 640))), small = W < 480, H = small ? 230 : 260, pl = 8, pr = 8, pt = 22, pb = small ? 44 : 40;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  type Step = { k: string; v: number; kind: "add" | "use" | "tot" };
  const steps: Step[] = s.mode === "cra"
    ? [{ k: `CRA, Jan 1`, v: r.roomJan1, kind: "add" }]
    : [{ k: "Limits earned", v: r.limitsEarned, kind: "add" }, ...(s.cout ? [{ k: "Taken out before", v: s.cout, kind: "add" as const }] : []), ...(s.cin ? [{ k: `Put in before ${YEAR}`, v: -s.cin, kind: "use" as const }] : [])];
  if (s.yin) steps.push({ k: `Put in, ${YEAR}`, v: -s.yin, kind: "use" });
  steps.push({ k: r.roomToday < 0 ? "Over by" : "Room today", v: r.roomToday, kind: "tot" });
  let run = 0; const bars = steps.map((st) => {
    if (st.kind === "tot") return { ...st, a: 0, b: st.v };
    const a = run; run += st.v; return { ...st, a, b: run };
  });
  const lo = Math.min(0, ...bars.map((b) => Math.min(b.a, b.b))), hi = Math.max(1, ...bars.map((b) => Math.max(b.a, b.b)));
  const y = (v: number) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const n = bars.length, slot = (W - pl - pr) / n, bw = Math.min(84, slot * 0.62);
  let g = `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}"/>`;
  bars.forEach((b, i) => {
    const cx = pl + slot * (i + 0.5), x0 = cx - bw / 2;
    const top = y(Math.max(b.a, b.b)), h = Math.max(2, Math.abs(y(b.a) - y(b.b)));
    const cls = b.kind === "tot" ? (b.v < 0 ? "over" : "tot") : b.kind;
    g += `<rect class="${cls}" x="${x0.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3"/>`;
    if (i < n - 1 && bars[i + 1].kind !== "tot") g += `<line class="link" x1="${(x0 + bw).toFixed(1)}" x2="${(cx + slot - bw / 2).toFixed(1)}" y1="${y(b.b)}" y2="${y(b.b)}"/>`;
    const sign = b.kind === "tot" ? "" : b.v >= 0 ? "+" : "−";
    g += `<text class="v" x="${cx}" y="${(top - 6).toFixed(1)}" text-anchor="middle">${sign}${short(Math.abs(b.v))}</text>`;
    const words = b.k.split(" "), half = Math.ceil(words.length / 2);
    const l1 = small && words.length > 1 ? words.slice(0, half).join(" ") : b.k, l2 = small && words.length > 1 ? words.slice(half).join(" ") : "";
    g += `<text class="k" x="${cx}" y="${H - pb + 16}" text-anchor="middle">${l1}${l2 ? `<tspan x="${cx}" dy="13">${l2}</tspan>` : ""}</text>`;
  });
  svg.innerHTML = `<desc id="fallDesc">${steps.map((st) => `${st.k}: ${money(st.v)}`).join(". ")}.</desc>` + g;
}
function short(v: number) { return v >= 1000 ? "$" + (Math.round(v / 100) / 10).toString().replace(/\.0$/, "") + "k" : money(v); }

// ---------- render ----------
function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  $("histFields").hidden = s.mode === "cra";
  $("craFields").hidden = s.mode !== "cra";
  $("checkField").hidden = s.mode === "cra";
  const r = tfsaRoom({
    birthYear: s.born, residentSince: s.since, yearsAway: s.mode === "cra" ? 0 : s.away, year: YEAR,
    contributedBefore: s.cin, withdrawnBefore: s.cout, contributedThisYear: s.yin, withdrawnThisYear: s.yout,
    craRoom: s.mode === "cra" ? (s.cra ?? 0) : null,
  }, LIM);
  const over = r.roomToday < 0;

  // Hero
  $("heroLead").textContent = over ? "You're over your TFSA room by" : "You can put";
  $("heroVal").textContent = money(Math.abs(r.roomToday));
  $("heroSub").textContent = over ? "right now. Take the extra out to stop the 1% a month tax." : "in your TFSA today, tax-free.";
  $("pinLbl").textContent = over ? "Over your TFSA room by" : "TFSA room today";
  $("pinVal").textContent = money(Math.abs(r.roomToday));
  $("vJan1").textContent = money(r.roomJan1);
  $("vNext").textContent = r.roomNextJan1 == null ? "Not announced" : money(r.roomNextJan1);
  const nl = r.nextLimit;
  const firstFuture = r.firstYear > YEAR;
  $("plain1").innerHTML = "<span>" + (nl == null
    ? `CRA hasn't announced the ${YEAR + 1} limit yet. It's usually published in November.`
    : firstFuture && r.firstYear === YEAR + 1
      ? `Your TFSA room starts on January 1, ${YEAR + 1}, the year you turn 18: <strong>${money(nl)}</strong>.`
      : `On January 1, ${YEAR + 1} you get <strong>${money(nl)}</strong> of new room${s.yout ? `, plus the ${money(s.yout)} you took out this year` : ""}.`) + "</span>";
  if (s.mode === "hist") $("bornTxt").textContent = r.firstYear > YEAR ? `Your room starts in ${r.firstYear}, the year you turn 18.` : r.firstYear === 2009 ? "Your room started in 2009, the year TFSAs began." : `Your room started in ${r.firstYear}${r.firstYear === s.born + 18 ? ", the year you turned 18" : ", the year you moved to Canada"}.`;

  // Deposit checker
  const cn = $("checkNote"), on = $("overNote"), bn = $("backNote");
  if (s.amt > 0) {
    const c = checkDeposit(r, s.amt, MONTH);
    cn.hidden = false;
    cn.className = "om-note " + (c.fits ? "good" : "warn");
    (cn.firstElementChild as HTMLElement).textContent = c.fits ? "✓" : "!";
    (cn.lastElementChild as HTMLElement).innerHTML = c.fits
      ? `Yes, that fits. You'd have <strong>${money(c.leftAfter)}</strong> of room left this year.`
      : `No. That's <strong>${money(c.excess)}</strong> over your room. Left in until December 31, CRA would charge about <strong>${money(c.taxIfLeft)}</strong> (1% a month for ${c.months} month${c.months === 1 ? "" : "s"}). `
        + (c.excessAfterJan1 === 0 ? `Waiting until January 1, ${YEAR + 1} costs nothing: it fits then.` : r.roomToday > 0 ? `Put in ${money(r.roomToday)} today and the rest later.` : `Wait until you have room.`);
  } else cn.hidden = true;
  if (over) {
    const months = 13 - MONTH;
    on.hidden = false;
    (on.lastElementChild as HTMLElement).innerHTML = `You've put in <strong>${money(r.excess)}</strong> more than your room. CRA charges 1% of the excess each month, about <strong>${money(r.excess * 0.01)}</strong> a month, ${money(r.excess * 0.01 * months)} if it stays in until December 31. Take it out now, or wait for January 1 if the new room covers it. You'll also need to file an RC243 return.`;
  } else on.hidden = true;
  if (s.yout > 0) {
    bn.hidden = false;
    (bn.lastElementChild as HTMLElement).textContent = `The ${money(s.yout)} you took out this year comes back as room on January 1, ${YEAR + 1}. Putting it back before then uses your current room.`;
  } else bn.hidden = true;

  // CRA comparison (history mode, CRA figure given)
  const cmp = $("cmpNote");
  if (s.mode === "hist" && s.craCheck != null) {
    const d = s.craCheck - r.roomJan1FromHistory;
    cmp.hidden = false;
    (cmp.lastElementChild as HTMLElement).innerHTML = Math.abs(d) < 1
      ? `CRA's ${money(s.craCheck)} matches our January 1 figure. Good.`
      : `CRA says <strong>${money(s.craCheck)}</strong> on January 1, we work out <strong>${money(r.roomJan1FromHistory)}</strong>: ${money(Math.abs(d))} ${d > 0 ? "more" : "less"} on CRA's side. ${d > 0 ? "Check your totals put in, or the year your room started." : "Check for withdrawals you missed, a year abroad, or a deposit CRA hasn't got yet."} When in doubt, CRA's number is the one that counts. <button type="button" class="om-linkbtn" id="useCra">Use CRA's number</button>`;
  } else cmp.hidden = true;

  // Log list
  const mine = log.filter((e) => +e.d.slice(0, 4) === YEAR).sort((a, b) => b.d.localeCompare(a.d));
  $("logList").innerHTML = mine.map((e) => `<li><span class="d">${new Date(e.d + "T12:00:00").toLocaleDateString("en-CA", { month: "short", day: "numeric" })}</span><span>${e.t === "in" ? "Put in" : "Took out"}</span><span class="a">${e.t === "in" ? "" : "−"}${money(e.a)}</span><button type="button" class="x" data-i="${log.indexOf(e)}" aria-label="Remove this entry">Remove</button></li>`).join("");
  $("logEmpty").hidden = mine.length > 0;
  // The log and the "so far this year" boxes should agree: the room uses the boxes.
  const logIn = mine.filter((e) => e.t === "in").reduce((a, e) => a + e.a, 0), logOut = mine.filter((e) => e.t === "out").reduce((a, e) => a + e.a, 0);
  const lw = $("logWarn"), off: string[] = [];
  if (Math.round(logIn) !== Math.round(s.yin)) off.push(`your log adds up to ${money(logIn)} put in, but the box above says ${money(s.yin)}`);
  if (Math.round(logOut) !== Math.round(s.yout)) off.push(`your log adds up to ${money(logOut)} taken out, but the box above says ${money(s.yout)}`);
  lw.hidden = !mine.length || !off.length;
  lw.innerHTML = off.length ? `Heads up: ${off.join("; ")}. Your room uses the boxes. <button type="button" class="om-linkbtn" id="useLog">Use the log's totals</button>` : "";
  if (mine.length) $("logEmpty").hidden = true;

  waterfall(s, r);

  // Year by year
  ($("yrs") as HTMLTableElement).tBodies[0].innerHTML = r.rows.map((row) => {
    const cls = row.year === YEAR ? "now" : row.year > YEAR ? "next" : !row.earned ? "off" : "";
    const earnedNext = row.year === YEAR + 1 && row.year >= r.firstYear;
    const w = Math.round(row.limit / 10000 * 60);
    const cumTxt = row.year > YEAR ? (earnedNext ? `+${money(row.limit)} on Jan 1` : "") : row.earned ? money(row.cumulative) : row.year < r.firstYear ? "Not yet eligible" : "Abroad";
    return `<tr class="${cls}"><td>${row.year}</td><td class="r">${row.age}</td><td><span class="bar" style="width:${w}px"></span>${money(row.limit)}</td><td class="r">${cumTxt}</td></tr>`;
  }).join("");

  // Worksheet
  const rows: [string, string, number, boolean?][] = s.mode === "cra"
    ? [["1", `CRA's room on January 1, ${YEAR}`, r.roomJan1], ["2", `Put in so far in ${YEAR}`, -s.yin], ["3", "Room today (1 + 2)", r.roomToday, true],
       ["4", `Taken out in ${YEAR}, back on January 1`, s.yout], ["5", `New limit on January 1, ${YEAR + 1}`, nl ?? 0], ["6", `Room on January 1, ${YEAR + 1} (3 + 4 + 5)`, r.roomNextJan1 ?? 0, true]]
    : [["1", `Limits earned, ${r.firstYear} to ${YEAR}${s.away ? ` (less ${s.away} year${s.away > 1 ? "s" : ""} abroad)` : ""}`, r.limitsEarned], ["2", `Taken out before ${YEAR}, added back`, s.cout], ["3", `Put in before ${YEAR}`, -s.cin],
       ["4", `Room on January 1, ${YEAR} (1 + 2 + 3)`, r.roomJan1, true], ["5", `Put in so far in ${YEAR}`, -s.yin], ["6", "Room today (4 + 5)", r.roomToday, true],
       ["7", `Taken out in ${YEAR}, back on January 1`, s.yout], ["8", `New limit on January 1, ${YEAR + 1}`, firstFuture && r.firstYear > YEAR + 1 ? 0 : nl ?? 0], ["9", `Room on January 1, ${YEAR + 1} (6 + 7 + 8)`, r.roomNextJan1 ?? 0, true]];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.map(([ln, k, v, sum]) => `<tr class="${sum ? "sum" : ""}"><td class="ln">${ln}</td><td>${k}</td><td class="r">${money(v)}</td></tr>`).join("");

  // Next step: carry TFSA room to RRSP vs TFSA
  ($("nx1") as HTMLAnchorElement).href = `/rrsp-vs-tfsa/?tfsaroom=${Math.max(0, Math.round(r.roomToday))}`;
  $("nx1d").textContent = `See which one leaves you more after tax. Your ${money(Math.max(0, r.roomToday))} of TFSA room comes with you.`;

  if (opts.save !== false) {
    saveProfile(s, r);
    try { history.replaceState(null, "", location.pathname + new URL(shareUrl(s)).search); } catch { /* ignore */ }
  }
}

function addLog(t: "in" | "out") {
  const a = num(inp("logAmt").value); if (!(a > 0)) { inp("logAmt").focus(); return; }
  const d = `${YEAR}-${String(MONTH).padStart(2, "0")}-${String(NOW.getFullYear() === YEAR ? NOW.getDate() : 31).padStart(2, "0")}`;
  log.push({ d, t, a });
  const id = t === "in" ? "yin" : "yout";
  inp(id).value = (num(inp(id).value) + a).toLocaleString("en-CA");
  inp("logAmt").value = "";
  render();
}
function removeLog(i: number) {
  const e = log[i]; if (!e) return;
  const id = e.t === "in" ? "yin" : "yout";
  inp(id).value = blankZero(Math.max(0, num(inp(id).value) - e.a));
  log.splice(i, 1);
  render();
}
function downloadIcs() {
  const y = YEAR + 1, stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ontario Money//TFSA room//EN", "BEGIN:VEVENT",
    `UID:tfsa-${y}@ontariomoney.ca`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${y}0101`, `DTEND;VALUE=DATE:${y}0102`,
    `SUMMARY:New TFSA room today`, `DESCRIPTION:Your new TFSA room is available. Check how much: https://ontariomoney.ca/tfsa-room/`,
    "BEGIN:VALARM", "TRIGGER:PT9H", "ACTION:DISPLAY", "DESCRIPTION:New TFSA room today", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = `tfsa-room-${y}.ics`; document.body.appendChild(a); a.click(); a.remove();
}

export function initTfsaPage() {
  document.querySelectorAll(".yr").forEach((el) => (el.textContent = String(YEAR)));
  document.querySelectorAll(".yrPrev").forEach((el) => (el.textContent = String(YEAR - 1)));
  document.querySelectorAll(".ny").forEach((el) => (el.textContent = String(YEAR + 1)));
  const start = fromUrl() ?? loadProfile();
  if (start) writeForm(start);
  const moneyField = (id: string) => { const el = inp(id); el.addEventListener("input", () => { const v = num(el.value); if (el.value.trim() !== "") el.value = v.toLocaleString("en-CA"); render(); }); };
  ["cin", "cout", "yin", "yout", "cra", "craCheck", "amt"].forEach(moneyField);
  ["born", "away"].forEach((id) => inp(id).addEventListener("input", () => { const b = inp("born").value; if (id === "born" && b.length < 4) return; render(); }));
  $("since").addEventListener("change", () => render());
  document.querySelectorAll('input[name="mode"]').forEach((el) => el.addEventListener("change", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  inp("logAmt").addEventListener("input", () => { const el = inp("logAmt"); if (el.value.trim() !== "") el.value = num(el.value).toLocaleString("en-CA"); });
  inp("logAmt").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addLog("in"); } });
  $("logIn").addEventListener("click", () => addLog("in"));
  $("logOut").addEventListener("click", () => addLog("out"));
  $("logList").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".x"); if (b) removeLog(+b.dataset.i!); });
  $("ics").addEventListener("click", downloadIcs);
  $("logWarn").addEventListener("click", (e) => {
    if ((e.target as HTMLElement).id === "useLog") {
      const mine = log.filter((x) => +x.d.slice(0, 4) === YEAR);
      inp("yin").value = blankZero(mine.filter((x) => x.t === "in").reduce((a, x) => a + x.a, 0));
      inp("yout").value = blankZero(mine.filter((x) => x.t === "out").reduce((a, x) => a + x.a, 0));
      render();
    }
  });
  $("cmpNote").addEventListener("click", (e) => {
    if ((e.target as HTMLElement).id !== "useCra") return;
    inp("cra").value = inp("craCheck").value; inp("mCra").checked = true; render();
  });
  $("clear").addEventListener("click", () => {
    if (!window.confirm("This clears your TFSA numbers and your deposit log on this device. Clear them?")) return;
    try { const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); delete p.tfsa; delete p.tfsaRoom; localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
    log = []; writeForm(DEFAULTS); render({ save: false }); history.replaceState(null, "", location.pathname);
  });
  $("share").addEventListener("click", async () => {
    const url = shareUrl(readForm()), msg = $("shareMsg");
    try { await navigator.clipboard.writeText(url); msg.textContent = "Link copied. Your log isn't in the link, only the totals."; msg.dataset.state = "ok"; }
    catch { msg.textContent = url; msg.dataset.state = ""; }
  });
  let ticking = false;
  const checkPin = () => { ticking = false; $("pin").classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(checkPin); } }, { passive: true });
  let lastW = 0, rt = 0;
  addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => { const w = $("fall").clientWidth; if (Math.abs(w - lastW) > 20) { lastW = w; render({ save: false }); } }, 150); });
  render({ save: !!start });
  if (rolled) { const m = $("shareMsg"); m.textContent = `Happy new year: your ${rolled} deposits and withdrawals are now part of your history.`; m.dataset.state = "ok"; }
}
