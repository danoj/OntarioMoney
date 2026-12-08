/** Shared bits for the kids pages: storage, view switch, part switch, print, small formatters. */
export const KEY = "ontario-money-kids-v1";
export type View = "kid" | "grown";
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const inp = (id: string) => $<HTMLInputElement>(id);
export const num = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };
export const setPct = (r: HTMLInputElement) => r.style.setProperty("--pct", ((+r.value - +r.min) / (+r.max - +r.min) * 100) + "%");
export const pctTxt = (r: number) => parseFloat((r * 100).toFixed(2)) + "%";
export const set = (id: string, t: string) => { const el = document.getElementById(id); if (el) el.textContent = t; };
export const html = (id: string, t: string) => { const el = document.getElementById(id); if (el) el.innerHTML = t; };

export function save(patch: Record<string, unknown>) {
  try { const prev = JSON.parse(localStorage.getItem(KEY) || "{}"); localStorage.setItem(KEY, JSON.stringify({ ...prev, version: 1, ...patch })); } catch { /* storage blocked */ }
}
export function loadKey<T>(k: string): T | undefined {
  try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && p.version === 1 ? p[k] : undefined; } catch { return undefined; }
}

export function setPart(p: string) {
  document.querySelectorAll<HTMLButtonElement>("[data-part]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.part === p)));
  document.querySelectorAll<HTMLElement>("[data-part-panel]").forEach((el) => (el.hidden = el.dataset.partPanel !== p));
}

/** View switch, part switch, print button and ?view= / ?part= handling. `name` keys the remembered view. */
export function initShell(name: string, onPart?: (p: string) => void) {
  const setView = (v: View, remember = true) => {
    $("main").dataset.view = v;
    document.querySelectorAll<HTMLButtonElement>(".om-viewswitch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
    if (remember) save({ [name + "View"]: v });
  };
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-v]"); if (b) setView(b.dataset.v as View); });
  document.querySelectorAll<HTMLButtonElement>("[data-part]").forEach((b) => b.addEventListener("click", () => { setPart(b.dataset.part!); onPart?.(b.dataset.part!); }));
  $("print")?.addEventListener("click", () => { $("lesson")?.classList.add("om-printing"); document.body.classList.add("print-lesson"); window.print(); });
  addEventListener("afterprint", () => document.body.classList.remove("print-lesson"));
  $("inputs")?.addEventListener("submit", (e) => e.preventDefault());
  const q = new URLSearchParams(location.search);
  const stored = loadKey<View>(name + "View");
  setView(q.get("view") === "grown" ? "grown" : q.get("view") === "kid" ? "kid" : stored ?? "kid", false);
  const part = q.get("part");
  if (part && document.querySelector(`[data-part="${part}"]`)) { setPart(part); onPart?.(part); }
  return q;
}
