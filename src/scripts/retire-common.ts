/** Helpers shared by the retirement pages (CPP timing, RRIF, pension splitting, planner). */
import { money } from "../lib/site";

export const PROFILE_KEY = "ontario-money-profile-v1";

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const inp = (id: string) => $<HTMLInputElement>(id);
export const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
export const fmt = (n: number) => (n ? Math.round(n).toLocaleString("en-CA") : "");
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export const short = (v: number) => (v >= 1e6 ? "$" + (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : v >= 1000 ? "$" + (Math.round(v / 100) / 10).toString().replace(/\.0$/, "") + "k" : money(v));
export function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }

/** Paint the filled part of a range slider. */
export function setPct(id: string, lo: number, hi: number) {
  const el = inp(id);
  el.style.setProperty("--pct", `${(((+el.value - lo) / (hi - lo)) * 100).toFixed(2)}%`);
}

/** This page's slice of the shared profile (saved in this browser only). */
export function loadSlice<T>(key: string): Partial<T> | null {
  try { const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null"); return p && p.version === 1 && p[key] ? (p[key] as Partial<T>) : null; } catch { return null; }
}
export function saveSlice(key: string, value: unknown) {
  try { const prev = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...prev, version: 1, [key]: value })); } catch { /* storage blocked: the page still works */ }
}
export function clearSlice(key: string) {
  try { const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); delete p[key]; localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

/** Copy-link button + message. `query` builds the page's share query string. */
export function wireShare(query: () => string) {
  $("share").addEventListener("click", async () => {
    const url = location.origin + location.pathname + query(), msg = $("shareMsg");
    try { await navigator.clipboard.writeText(url); msg.textContent = "Link copied."; msg.dataset.state = "ok"; }
    catch { msg.textContent = url; msg.dataset.state = ""; }
  });
}

/** The sticky result bar that shows once the answer card scrolls out of view (phones). */
export function wirePin() {
  let ticking = false;
  const check = () => { ticking = false; $("pin").classList.toggle("is-on", $("answer").getBoundingClientRect().bottom < 120); };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } }, { passive: true });
}

/** Redraw charts when the width changes a lot (phone rotation). */
export function onResizeRedraw(probe: string, draw: () => void) {
  let lastW = 0, rt = 0;
  addEventListener("resize", () => { clearTimeout(rt); rt = window.setTimeout(() => { const w = $(probe).clientWidth; if (Math.abs(w - lastW) > 20) { lastW = w; draw(); } }, 150); });
}
export const chartWidth = (id: string) => Math.round(Math.max(300, Math.min(640, $(id).clientWidth || 640)));
