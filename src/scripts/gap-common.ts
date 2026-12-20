/** Helpers shared by the gap-fill pages (compound interest, debt payoff, hourly to salary, and the next batches). */
import { money } from "../lib/site";
import { $, niceStep, short, chartWidth, onResizeRedraw } from "./retire-common";
export * from "./retire-common";
export { reformat } from "./money-input";

export const num2 = (v: string | null | undefined) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
export const dollars2 = (n: number) => money(n, 2);
export const pct = (v: number, d = 1) => (v * 100).toFixed(d) + "%";

export interface Series { cls: string; vals: number[] }

/** Stacked areas, one value per x step (x = 0..n). Series are stacked bottom-up in order. */
export function stackedAreas(svgId: string, xLabels: string[], series: Series[], desc: string, xEvery = 5) {
  const svg = $(svgId);
  const W = chartWidth(svgId), H = W < 480 ? 250 : 280, pl = 52, pr = 14, pt = 14, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const n = xLabels.length - 1;
  const tot = xLabels.map((_, k) => series.reduce((a, s) => a + s.vals[k], 0));
  const top = Math.max(1, ...tot), step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const x = (k: number) => pl + (n ? (k / n) * (W - pl - pr) : 0);
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  xLabels.forEach((l, k) => { if (k % xEvery === 0 || k === n) g += `<text class="ax" x="${x(k)}" y="${H - 10}" text-anchor="middle">${l}</text>`; });
  let lower = xLabels.map(() => 0);
  for (const s of series) {
    const upper = lower.map((v, k) => v + s.vals[k]);
    const up = upper.map((v, k) => `${x(k).toFixed(1)} ${y(v).toFixed(1)}`), dn = lower.map((v, k) => `${x(k).toFixed(1)} ${y(v).toFixed(1)}`).reverse();
    g += `<path class="${s.cls}" d="M${up.join("L")}L${dn.join("L")}Z"/>`;
    lower = upper;
  }
  svg.innerHTML = `<desc id="${svgId}Desc">${desc}</desc>` + g;
}

/** Lines over time (x = 0..n months), each with a label at its end. */
export function lines(svgId: string, n: number, series: Series[], xFmt: (k: number) => string, desc: string) {
  const svg = $(svgId);
  const W = chartWidth(svgId), H = W < 480 ? 240 : 270, pl = 52, pr = 14, pt = 14, pb = 30;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const top = Math.max(1, ...series.flatMap((s) => s.vals)), step = niceStep(top / 4), yMax = Math.ceil(top / step) * step;
  const x = (k: number) => pl + (n ? (k / n) * (W - pl - pr) : 0);
  const y = (v: number) => pt + (1 - v / yMax) * (H - pt - pb);
  let g = "";
  for (let v = 0; v <= yMax + 0.5; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  const ticks = 5;
  for (let t = 0; t <= ticks; t++) { const k = Math.round((t / ticks) * n); g += `<text class="ax" x="${x(k)}" y="${H - 10}" text-anchor="${t === 0 ? "start" : t === ticks ? "end" : "middle"}">${xFmt(k)}</text>`; }
  for (const s of series) {
    const pts = s.vals.map((v, k) => `${x(k).toFixed(1)} ${y(v).toFixed(1)}`);
    g += `<path class="${s.cls}" d="M${pts.join("L")}"/>`;
  }
  svg.innerHTML = `<desc id="${svgId}Desc">${desc}</desc>` + g;
}

export { onResizeRedraw };
