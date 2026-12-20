import rates from "../../data/rates-2027.json";
import { clearProfile } from "./clear-profile";
import { salaryAfterTax, marginalTaxRate, nextDollarsLost, nextBracket, type RatesYear, type SalaryInput } from "../lib/calc/salary";
import { money, percent } from "../lib/site";
import { keepCaret } from "./money-input";

const R = rates as RatesYear;
const PROFILE_KEY = "ontario-money-profile-v1";
const FREQ_TEXT: Record<number, string> = { 52: "every week", 26: "every two weeks", 24: "twice a month", 12: "a month" };
const COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

interface State extends Required<Omit<SalaryInput, "province">> { freq: number; offer: number }

function readForm(): State {
  const freq = document.querySelector<HTMLInputElement>('input[name="freq"]:checked');
  return {
    salary: num($<HTMLInputElement>("salary").value), bonus: num($<HTMLInputElement>("bonus").value),
    unionDues: num($<HTMLInputElement>("dues").value), rpp: num($<HTMLInputElement>("rpp").value),
    rrsp: num($<HTMLInputElement>("rrsp").value), freq: freq ? +freq.value : 26, offer: num($<HTMLInputElement>("offer").value),
  };
}

function writeForm(s: Partial<State>) {
  if (s.salary != null) setSalary(s.salary);
  if (s.rrsp != null) $<HTMLInputElement>("rrsp").value = String(s.rrsp);
  if (s.bonus != null) $<HTMLInputElement>("bonus").value = s.bonus.toLocaleString("en-CA");
  if (s.unionDues != null) $<HTMLInputElement>("dues").value = s.unionDues.toLocaleString("en-CA");
  if (s.rpp != null) $<HTMLInputElement>("rpp").value = s.rpp.toLocaleString("en-CA");
  if (s.offer != null) $<HTMLInputElement>("offer").value = s.offer.toLocaleString("en-CA");
  if (s.freq != null) { const f = document.getElementById("f" + s.freq) as HTMLInputElement | null; if (f) f.checked = true; }
  if ((s.bonus || s.unionDues || s.rpp)) ($("more") as HTMLDetailsElement).open = true;
}

function setSalary(v: number) {
  v = Math.max(0, Math.min(10_000_000, Math.round(v)));
  $<HTMLInputElement>("salary").value = v.toLocaleString("en-CA");
  $<HTMLInputElement>("salaryRange").value = String(Math.max(30000, Math.min(250000, v)));
}
function setPct(r: HTMLInputElement) { r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%"); }

// ---------- share link + profile ----------
const KEYS: [keyof State, string][] = [["salary", "salary"], ["rrsp", "rrsp"], ["freq", "pay"], ["bonus", "bonus"], ["unionDues", "dues"], ["rpp", "rpp"], ["offer", "offer"]];
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search); if (!q.has("salary")) return null;
  const s: Partial<State> = {}; for (const [k, p] of KEYS) if (q.has(p)) (s as Record<string, number>)[k] = num(q.get(p)); return s;
}
function shareUrl(s: State) {
  const q = new URLSearchParams(); for (const [k, p] of KEYS) if (s[k] || k === "salary") q.set(p, String(s[k]));
  return location.origin + location.pathname + "?" + q.toString();
}
function saveProfile(s: State) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...prev, version: 1, salary: s.salary, payFrequency: s.freq, rrspThisYear: s.rrsp, bonus: s.bonus, unionDues: s.unionDues, rpp: s.rpp }));
  } catch { /* storage blocked: the page still works */ }
}
function loadProfile(): Partial<State> | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!p || p.version !== 1 || !p.salary) return null;
    return { salary: p.salary, freq: p.payFrequency, rrsp: p.rrspThisYear, bonus: p.bonus, unionDues: p.unionDues, rpp: p.rpp };
  } catch { return null; }
}

// ---------- charts ----------
function donut(parts: { k: string; v: number }[], total: number) {
  const cx = 110, cy = 110, ro = 100, ri = 66, gap = 0.018;
  let a0 = -Math.PI / 2, html = "";
  const pt = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  parts.forEach((s, i) => {
    const sweep = (s.v / total) * Math.PI * 2; if (sweep <= 0.0001) return;
    const a1 = a0 + sweep, g = Math.min(gap, sweep / 3), s0 = a0 + g / 2, s1 = a1 - g / 2, large = s1 - s0 > Math.PI ? 1 : 0;
    html += `<path class="seg" data-i="${i}" fill="${COLORS[i]}" d="M${pt(ro, s0)} A${ro} ${ro} 0 ${large} 1 ${pt(ro, s1)} L${pt(ri, s1)} A${ri} ${ri} 0 ${large} 0 ${pt(ri, s0)}Z"><title>${s.k}: ${money(s.v)} (${percent(s.v / total)})</title></path>`;
    a0 = a1;
  });
  html += `<text class="c-big" x="110" y="112" text-anchor="middle">${percent(parts[0].v / total, 0)}</text><text class="c-small" x="110" y="132" text-anchor="middle">you keep</text>`;
  const svg = $("donut"); svg.innerHTML = html;
  svg.setAttribute("aria-label", "Salary breakdown: " + parts.map((p) => `${p.k} ${money(p.v)}`).join(", "));
}
function legend(parts: { k: string; v: number; sub?: string }[], total: number, label: string) {
  ($("legend") as HTMLTableElement).tBodies[0].innerHTML = parts.map((s, i) =>
    `<tr data-i="${i}"><td><span class="sw" style="background:${COLORS[i]}"></span>${s.k}${s.sub ? ` <span class="sub">${s.sub}</span>` : ""}</td><td class="amt">${money(s.v)}</td><td class="pct">${percent(s.v / total)}</td></tr>`
  ).join("") + `<tr class="total"><td>${label}</td><td class="amt">${money(total)}</td><td class="pct">100%</td></tr>`;
}
function hundred(parts: { v: number }[], total: number) {
  const exact = parts.map((s) => (s.v / total) * 100), counts = exact.map(Math.floor);
  let rem = 100 - counts.reduce((a, b) => a + b, 0);
  exact.map((e, i) => [e - counts[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rem > 0) { counts[i]++; rem--; } });
  $("hundred").innerHTML = counts.map((c, i) => `<i style="background:${COLORS[i]}"></i>`.repeat(c)).join("");
  const txt = `Of every $100 you earn, you keep $${counts[0]}. Federal tax takes $${counts[1]}, Ontario tax $${counts[2]}, CPP $${counts[3]} and EI $${counts[4]}.`;
  $("hundredTxt").textContent = txt; $("hundred").setAttribute("aria-label", txt);
}
function hover(i: string | null) {
  const svg = $("donut"); svg.classList.toggle("has-hover", i != null);
  svg.querySelectorAll(".seg").forEach((el) => el.classList.toggle("is-hover", el.getAttribute("data-i") === i));
  $("legend").querySelectorAll("tr[data-i]").forEach((el) => el.classList.toggle("is-hover", el.getAttribute("data-i") === i));
}

// ---------- render ----------
let levers: (() => void)[] = [];
function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  const input: SalaryInput = { salary: s.salary, bonus: s.bonus, rrsp: s.rrsp, rpp: s.rpp, unionDues: s.unionDues };
  const r = salaryAfterTax(input, R);
  const net = r.takeHome;

  $("heroYear").textContent = money(net);
  $("heroMonth").textContent = money(net / 12);
  $("heroPay").textContent = money(net / s.freq);
  $("heroPayLbl").textContent = FREQ_TEXT[s.freq];
  $("pinVal").textContent = money(net / 12) + " / month";
  const periods: [string, number][] = [["Year", 1], ["Month", 12], [s.freq === 24 ? "Twice a month" : "Every 2 weeks", s.freq === 24 ? 24 : 26], ["Week", 52]];
  $("periods").innerHTML = periods.map(([k, n]) => `<div class="${n === s.freq ? "is-on" : ""}"><span class="k">${k}</span><span class="v">${money(net / n)}</span></div>`).join("");

  $("plain2").hidden = !(r.gross > 0);
  if (!(r.gross > 0)) $("plain1").textContent = "Type a salary above to see where each dollar goes.";
  if (r.gross > 0) {
    $("plain1").textContent = `Your next $1,000 of pay loses about ${money(nextDollarsLost(input, R) * 1000)} to tax, CPP and EI.`;
    $("plain2").textContent = `You work roughly the first ${Math.round(((r.incomeTax + r.cpp + r.cpp2 + r.ei) / r.gross) * 260)} workdays of the year to cover your tax, CPP and EI.`;
  }
  const marg = marginalTaxRate(input, R);
  $("stTax").textContent = money(r.incomeTax);
  $("stTaxP").textContent = `Federal ${money(r.federal.tax)} · Ontario ${money(r.provincial.tax)}`;
  $("stAvg").textContent = percent(r.effectiveTaxRate);
  $("stMarg").textContent = percent(marg, 2);

  const set = s.rrsp + s.rpp + s.unionDues;
  const parts = [
    { k: "You keep", v: net + set, sub: set ? `incl. ${money(set)} you put aside` : "" },
    { k: "Federal tax", v: r.federal.tax },
    { k: "Ontario tax", v: r.provincial.tax, sub: r.provincial.healthPremium ? `incl. ${money(r.provincial.healthPremium)} health premium` : "" },
    { k: "CPP", v: r.cpp + r.cpp2, sub: r.cpp2 ? `incl. ${money(r.cpp2)} CPP2` : "" },
    { k: "EI", v: r.ei },
  ];
  if (r.gross > 0) { donut(parts, r.gross); legend(parts, r.gross, s.bonus ? "Salary + bonus" : "Salary"); hundred(parts, r.gross); }

  // What would change this
  const rr = salaryAfterTax({ ...input, rrsp: s.rrsp + 5000 }, R);
  const raise = salaryAfterTax({ ...input, salary: s.salary + 5000 }, R);
  const L = [
    { if: "Put $5,000 more into your RRSP", then: `Tax drops ${money(r.incomeTax - rr.incomeTax)}`, up: true,
      why: `Your take-home falls only ${money(net - rr.takeHome)}, because the tax saving covers the rest.`, act: () => { $<HTMLInputElement>("rrsp").value = String(Math.min(rates.registered.rrspDollarLimit, s.rrsp + 5000)); } },
    { if: "Get a $5,000 raise", then: `You keep ${money(raise.takeHome - net)}`, up: true,
      why: `That's ${money((raise.takeHome - net) / 12)} more a month. The other ${money(5000 - (raise.takeHome - net))} goes to tax, CPP and EI.`, act: () => setSalary(s.salary + 5000) },
    s.freq === 12
      ? { if: "Get paid every two weeks instead", then: `${money(net / 26)} per cheque`, up: false, why: "Same yearly total, in 26 smaller cheques. Two months a year have three paydays.", act: () => { ($("f26") as HTMLInputElement).checked = true; } }
      : { if: "Get paid monthly instead", then: `${money(net / 12)} per cheque`, up: false, why: `Same yearly total. Fewer, bigger cheques: 12 instead of ${s.freq}.`, act: () => { ($("f12") as HTMLInputElement).checked = true; } },
  ];
  levers = L.map((l) => l.act);
  $("levers").innerHTML = L.map((l, i) => `<div class="om-lever"><span class="if">${l.if}</span><span class="then${l.up ? " up" : ""}">${l.then}</span><span class="why">${l.why}</span><button class="try" type="button" data-l="${i}">Try it</button></div>`).join("");
  const nb = nextBracket(r.taxableIncome, R);
  ($("bracketNote").lastElementChild as HTMLElement).textContent = nb
    ? `Your taxable income is ${money(r.taxableIncome)}. The next tax bracket starts at ${money(nb)}, ${money(nb - r.taxableIncome)} away. Only the dollars above it pay the higher rate.`
    : "You're in the top tax bracket, both federal and Ontario.";

  // Compare
  const rb = salaryAfterTax({ ...input, salary: s.offer }, R), d = rb.takeHome - net;
  $("cmpA").textContent = money(net); $("cmpAs").textContent = "on " + money(s.salary);
  $("cmpB").textContent = money(rb.takeHome);
  $("cmpDelta").innerHTML = `The offer is ${money(Math.abs(s.offer - s.salary))} ${s.offer >= s.salary ? "more" : "less"} on paper. You'd take home <strong>${money(Math.abs(d))} ${d >= 0 ? "more" : "less"}</strong> a year, or ${money(Math.abs(d) / 12)} a month.`;

  // Worksheet
  const rows: [string, string, number, boolean?][] = [
    ["10100", "Employment income (salary + bonus)", r.gross],
    ["20700", "Workplace pension (RPP)", -s.rpp], ["20800", "RRSP deduction", -s.rrsp], ["21200", "Union dues", -s.unionDues],
    ["22215", "Enhanced CPP + CPP2 deduction", -(r.cppFirstAdditional + r.cpp2)],
    ["26000", "Taxable income", r.taxableIncome, true],
    ["", "Federal tax on brackets", r.federal.onBrackets],
    ["35000", "Federal credits (basic, employment, base CPP, EI) × 14%", -r.federal.credits],
    ["42000", "Federal tax", r.federal.tax, true],
    ["", "Ontario tax on brackets", r.provincial.onBrackets],
    ["", "Ontario credits (basic, base CPP, EI) × 5.05%", -r.provincial.credits],
    ["", "Ontario surtax", r.provincial.surtax], ["", "Ontario tax reduction", -r.provincial.reduction], ["", "Ontario Health Premium", r.provincial.healthPremium],
    ["42800", "Ontario tax", r.provincial.tax, true],
    ["30800", "CPP contributions (incl. CPP2)", r.cpp + r.cpp2], ["31200", "EI premiums", r.ei],
    ["", "Take-home pay", net, true],
  ];
  ($("sheet") as HTMLTableElement).tBodies[0].innerHTML = rows.filter((x) => x[2] !== 0 || x[3]).map(([ln, k, v, sum]) =>
    `<tr class="${sum ? "sum" : ""}"><td class="ln">${ln}</td><td>${esc(k)}</td><td class="r">${money(v, 2)}</td></tr>`).join("");
  const ladderRows = (["federal", "ontario"] as const).flatMap((which) => {
    const br = which === "federal" ? R.federal.brackets : R.provinces.ontario.brackets;
    return br.map((b, i) => {
      const lo = i ? br[i - 1].upTo! : 0, hi = b.upTo ?? Infinity, inB = Math.max(0, Math.min(r.taxableIncome, hi) - lo);
      return { lbl: which === "federal" ? "Fed" : "Ont", rate: b.rate, amt: inB, you: r.taxableIncome > lo && r.taxableIncome <= hi };
    });
  }).filter((x) => x.amt > 0);
  $("ladder").innerHTML = `<span class="om-eyebrow">Your taxable income in each bracket</span>` + ladderRows.map((x) =>
    `<div class="row${x.you ? " is-you" : ""}"><span class="rate">${x.lbl} ${+(x.rate * 100).toFixed(2)}%</span><span class="bar"><i style="width:${((x.amt / Math.max(1, r.taxableIncome)) * 100).toFixed(1)}%"></i></span><span class="amt">${money(x.amt)}</span></div>`).join("");

  $("nx1").textContent = `How much home ${money(s.salary)} can get you approved for.`;
  ($("nx1a") as HTMLAnchorElement).href = `/how-much-mortgage-can-i-afford/?salary=${Math.round(s.salary)}`;
  $("nx2").textContent = `At a ${percent(marg, 2)} marginal rate, see which one leaves you richer.`;
  ($("nx2a") as HTMLAnchorElement).href = `/rrsp-vs-tfsa/?salary=${Math.round(s.salary)}`;
  $("rrspOut").textContent = money(s.rrsp);
  setPct($("rrsp") as HTMLInputElement); setPct($("salaryRange") as HTMLInputElement);

  if (opts.save !== false) {
    saveProfile(s);
    try { history.replaceState(null, "", location.pathname + (new URL(shareUrl(s))).search); } catch { /* ignore */ }
  }
}

export function initSalaryPage() {
  const start = fromUrl() ?? loadProfile();
  if (start) writeForm(start);

  const salary = $<HTMLInputElement>("salary");
  salary.addEventListener("input", () => { keepCaret(salary, () => setSalary(num(salary.value))); render(); });
  $<HTMLInputElement>("salaryRange").addEventListener("input", (e) => { setSalary(+(e.target as HTMLInputElement).value); render(); });
  ["rrsp", "bonus", "dues", "rpp", "offer"].forEach((id) => $(id).addEventListener("input", () => render()));
  document.querySelectorAll('input[name="freq"]').forEach((el) => el.addEventListener("change", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());

  $("clear").addEventListener("click", () => {
    if (!clearProfile()) return;
    writeForm({ salary: 75000, rrsp: 0, freq: 26, bonus: 0, unionDues: 0, rpp: 0, offer: 85000 });
    render({ save: false }); history.replaceState(null, "", location.pathname);
  });
  $("levers").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".try"); if (!b) return;
    levers[+b.dataset.l!]?.(); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("donut").addEventListener("mouseover", (e) => hover((e.target as Element).getAttribute?.("data-i") ?? null));
  $("donut").addEventListener("mouseleave", () => hover(null));
  $("legend").addEventListener("mouseover", (e) => hover((e.target as Element).closest("tr[data-i]")?.getAttribute("data-i") ?? null));
  $("legend").addEventListener("mouseleave", () => hover(null));
  document.querySelectorAll<HTMLButtonElement>(".om-chartswitch button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".om-chartswitch button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $("chartDonut").hidden = b.dataset.chart !== "donut"; $("chartHundred").hidden = b.dataset.chart !== "hundred";
  }));
  $("share").addEventListener("click", async () => {
    const url = shareUrl(readForm()), msg = $("shareMsg");
    try { await navigator.clipboard.writeText(url); msg.textContent = "Link copied."; msg.dataset.state = "ok"; }
    catch { msg.textContent = url; msg.dataset.state = ""; }
  });
  // Mobile: pin the answer under the header once it has scrolled out of view.
  let ticking = false;
  const checkPin = () => { ticking = false; $("pin").classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(checkPin); } }, { passive: true });
  render({ save: !!start });
}
