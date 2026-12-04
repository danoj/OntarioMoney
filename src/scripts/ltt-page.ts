import rates from "../../data/rates-2026.json";
import { clearProfile } from "./clear-profile";
import type { HousingRates } from "../lib/calc/rent-vs-buy";
import { landTransfer, type BracketRow } from "../lib/calc/mortgage";
import { money, percent } from "../lib/site";

const Hs = rates.housing;
const H = Hs as unknown as HousingRates;
const NR = Hs.nonResident;
const PROFILE_KEY = "ontario-money-profile-v1";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const rateTxt = (r: number) => (r * 100).toFixed(2).replace(/0$/, "") + "%";

interface State { price: number; toronto: boolean; first: boolean; nonres: boolean }
const DEFAULTS: State = { price: 800000, toronto: true, first: false, nonres: false };

function readForm(): State {
  return { price: num(inp("price").value), toronto: inp("wTo").checked, first: inp("first").checked, nonres: inp("nonres").checked };
}
function writeForm(s: Partial<State>) {
  if (s.price != null) { inp("price").value = Math.round(s.price).toLocaleString("en-CA"); inp("priceR").value = String(clamp(s.price, 100000, 3500000)); }
  if (s.toronto != null) inp(s.toronto ? "wTo" : "wOn").checked = true;
  if (s.first != null) inp("first").checked = s.first;
  if (s.nonres != null) inp("nonres").checked = s.nonres;
}
function fromUrl(): Partial<State> | null {
  const q = new URLSearchParams(location.search);
  if (!["price", "toronto", "first", "nonres", "city"].some((k) => q.has(k))) return null;
  const s: Partial<State> = {};
  if (q.has("price")) s.price = num(q.get("price"));
  if (q.has("city")) { const c = Hs.cities.find((x) => x.id === q.get("city")); if (c) s.toronto = c.toronto; }
  if (q.has("toronto")) s.toronto = q.get("toronto") === "1";
  if (q.has("first")) s.first = q.get("first") === "1";
  if (q.has("nonres")) s.nonres = q.get("nonres") === "1";
  return s;
}
function shareUrl(s: State) {
  const q = new URLSearchParams({ price: String(Math.round(s.price)), toronto: s.toronto ? "1" : "0" });
  if (s.first) q.set("first", "1");
  if (s.nonres) q.set("nonres", "1");
  return location.origin + location.pathname + "?" + q.toString();
}
function loadProfile(): Partial<State> | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (!p || p.version !== 1) return null;
    const s: Partial<State> = {};
    if (p.homePrice) s.price = p.homePrice;
    const c = Hs.cities.find((x) => x.id === p.city);
    if (c) s.toronto = c.toronto;
    if (p.ltt && typeof p.ltt.toronto === "boolean") s.toronto = p.ltt.toronto;
    if (p.firstTimeBuyer != null) s.first = !!p.firstTimeBuyer;
    return Object.keys(s).length ? s : null;
  } catch { return null; }
}
function saveProfile(s: State) {
  try {
    const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...prev, version: 1, homePrice: s.price, firstTimeBuyer: s.first, ltt: { toronto: s.toronto } }));
  } catch { /* storage blocked: the page still works */ }
}

function rows(tb: HTMLTableElement, list: BracketRow[], total: number) {
  tb.tBodies[0].innerHTML = list.map((b) => {
    const band = b.to == null ? `Over ${money(b.from)}` : b.from === 0 ? `First ${money(b.to)}` : `${money(b.from)} to ${money(b.to)}`;
    return `<tr class="${b.taxed > 0 ? "hit" : "zero"}"><td>${band}</td><td class="r">${rateTxt(b.rate)}</td><td class="r">${b.taxed > 0 ? money(b.taxed) : "—"}</td><td class="r">${b.taxed > 0 ? money(b.tax) : "—"}</td></tr>`;
  }).join("") + `<tr class="sum"><td colspan="3">Total</td><td class="r">${money(total)}</td></tr>`;
}

function render(opts: { save?: boolean } = {}) {
  const s = readForm();
  const r = landTransfer({ price: s.price, toronto: s.toronto, firstTimeBuyer: s.first, nonResident: s.nonres }, H);
  const pr = inp("priceR"); pr.style.setProperty("--pct", ((+pr.value - +pr.min) / (+pr.max - +pr.min) * 100) + "%");
  $("heroTax").textContent = money(r.net);
  $("pinVal").textContent = money(r.net);
  const nrTax = s.nonres ? s.price * (NR.ontarioNrst + (s.toronto ? NR.torontoMnrst : 0)) : 0;
  $("heroSub").textContent = r.rebates > 0 && r.net < 0.5 ? "in land transfer tax. Your first-time buyer rebates cover all of it."
    : s.nonres ? `in land transfer tax. As a non-resident you'd also pay about ${money(nrTax)} in non-resident tax: ${money(r.net + nrTax)} in all, on closing day.`
    : `in land transfer tax${s.toronto ? ", to Ontario and the City of Toronto" : ""}, on closing day.`;
  $("dOn").textContent = money(r.ontario);
  $("dTo").textContent = money(r.toronto);
  $("dToBox").style.opacity = s.toronto ? "1" : ".45";
  $("dReb").textContent = r.rebates ? "−" + money(r.rebates) : money(0);
  $("dRebBox").classList.toggle("is-on", r.rebates > 0);

  let plain = "";
  if (s.first && !s.nonres) {
    plain = r.net < 0.5 ? `The rebates cover the whole tax. ` : `Before rebates it's ${money(r.gross)}. Rebates take ${money(r.rebates)} off. `;
    plain += s.toronto ? `Ontario's rebate covers the tax up to about ${money(Math.round(r.fullyCoveredUpTo.ontario / 1000) * 1000)} and Toronto's up to ${money(r.fullyCoveredUpTo.toronto)}.` : `Ontario's rebate covers the tax on a home up to about ${money(Math.round(r.fullyCoveredUpTo.ontario / 1000) * 1000)}.`;
  } else if (s.nonres) {
    plain = "First-time buyer rebates are only for Canadian citizens and permanent residents.";
  } else {
    plain = `A first-time buyer would pay ${money(landTransfer({ price: s.price, toronto: s.toronto, firstTimeBuyer: true }, H).net)}.`;
  }
  if (s.toronto && r.adminFee) plain += ` Toronto also charges a ${money(r.adminFee, 2)} processing fee.`;
  $("plain1").textContent = plain;
  const nr = $("nrNote");
  nr.hidden = !s.nonres;
  nr.querySelector("span:last-child")!.textContent = `Buyers who aren't citizens or permanent residents also pay Ontario's Non-Resident Speculation Tax of ${percent(NR.ontarioNrst, 0)} of the price${s.toronto ? `, plus Toronto's ${percent(NR.torontoMnrst, 0)} city tax` : ""}. Exemptions exist and the rules are detailed, so get legal advice. They're in the total at the top, but not in the tables below.`;

  rows($<HTMLTableElement>("onT"), r.ontarioRows, r.ontario);
  $("toH").hidden = !s.toronto; $("toWrap").hidden = !s.toronto; $("toHelp").hidden = !s.toronto;
  if (s.toronto) rows($<HTMLTableElement>("toT"), r.torontoRows, r.toronto);
  document.querySelectorAll<HTMLTableRowElement>("#common tbody tr").forEach((tr) => tr.classList.toggle("is-on", Math.abs(+tr.dataset.p! - s.price) < 1));

  ($("nx1") as HTMLAnchorElement).href = `/mortgage-payment-calculator/?price=${Math.round(s.price)}&toronto=${s.toronto ? 1 : 0}&first=${s.first ? 1 : 0}${s.toronto ? "&city=toronto" : ""}`;
  $("nx1d").textContent = `Your payment on ${money(s.price)} and the full closing-day bill, with this tax included.`;

  if (opts.save !== false) {
    saveProfile(s);
    try { history.replaceState(null, "", location.pathname + new URL(shareUrl(s)).search); } catch { /* ignore */ }
  }
}

export function initLttPage() {
  const u = fromUrl(), pr = loadProfile();
  const start = u || pr ? { ...(pr ?? {}), ...(u ?? {}) } : null;
  if (start) writeForm(start);
  inp("price").addEventListener("input", () => { const v = num(inp("price").value); if (inp("price").value.trim() !== "") inp("price").value = v.toLocaleString("en-CA"); inp("priceR").value = String(clamp(v, 100000, 3500000)); render(); });
  inp("priceR").addEventListener("input", () => { inp("price").value = (+inp("priceR").value).toLocaleString("en-CA"); render(); });
  document.querySelectorAll('input[name="where"], #first, #nonres').forEach((el) => el.addEventListener("change", () => render()));
  $("inputs").addEventListener("submit", (e) => e.preventDefault());
  $("common").addEventListener("click", (e) => { const tr = (e.target as HTMLElement).closest<HTMLTableRowElement>("tr[data-p]"); if (tr) { writeForm({ price: +tr.dataset.p! }); render(); $("answer").scrollIntoView({ behavior: "smooth", block: "nearest" }); } });
  $("clear").addEventListener("click", () => {
    if (!clearProfile()) return;
    writeForm(DEFAULTS); render({ save: false }); history.replaceState(null, "", location.pathname);
  });
  $("share").addEventListener("click", async () => {
    const url = shareUrl(readForm()), msg = $("shareMsg");
    try { await navigator.clipboard.writeText(url); msg.textContent = "Link copied."; msg.dataset.state = "ok"; }
    catch { msg.textContent = url; msg.dataset.state = ""; }
  });
  let ticking = false;
  const checkPin = () => { ticking = false; $("pin").classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(checkPin); } }, { passive: true });
  render({ save: !!start });
}
