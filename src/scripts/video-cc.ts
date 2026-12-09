/** One-tap CC button on each kids video (Daniel 2026-12-09): toggles textTracks[0] between showing and hidden. */
export function initVideoCC(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>(".om-vwrap").forEach((wrap) => {
    const v = wrap.querySelector("video"), btn = wrap.querySelector<HTMLButtonElement>(".om-cc");
    if (!v || !btn || btn.dataset.ready) return;
    btn.dataset.ready = "1";
    const track = () => v.textTracks[0];
    const paint = () => { const on = track()?.mode === "showing"; btn.setAttribute("aria-pressed", String(on)); btn.title = on ? "Captions on (tap to turn off)" : "Captions off (tap to turn on)"; };
    btn.addEventListener("click", (e) => { e.stopPropagation(); const t = track(); if (!t) return; t.mode = t.mode === "showing" ? "hidden" : "showing"; paint(); });
    v.textTracks.addEventListener?.("change", paint);
    v.addEventListener("loadedmetadata", () => { const t = track(); if (t && t.mode === "disabled") t.mode = "showing"; paint(); });
    const t = track(); if (t && t.mode === "disabled") t.mode = "showing";
    paint();
  });
}
