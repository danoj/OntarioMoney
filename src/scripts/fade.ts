/**
 * "Read more" fade. Mark a block with data-fade="3" (lines to show) and, if its background isn't the page card colour,
 * style="--fade-bg: <colour>". If the text is taller than that, it is clamped with a fade at the bottom and a button.
 * Opens on click or tap, and on hover where a mouse is used (it stays open until "Show less"). Without JS the full text shows.
 */
export function initFade(root: ParentNode = document) {
  const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  root.querySelectorAll<HTMLElement>("[data-fade]").forEach((el) => {
    if (el.dataset.fadeReady) return;
    const lines = Math.max(1, parseFloat(el.dataset.fade || "3"));
    el.style.setProperty("--fade-lines", String(lines));
    const fits = () => { el.classList.remove("om-fade"); const full = el.scrollHeight; el.classList.add("om-fade"); return full <= el.clientHeight + 6; };
    // measure after layout
    el.classList.add("om-fade");
    if (fits()) { el.classList.remove("om-fade"); el.dataset.fadeReady = "1"; return; }
    el.dataset.fadeReady = "1";
    const wrap = document.createElement("div"); wrap.className = "om-fade-wrap";
    el.parentNode!.insertBefore(wrap, el); wrap.appendChild(el);
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "om-fade-btn";
    if (!el.id) el.id = "fade" + Math.random().toString(36).slice(2, 8);
    btn.setAttribute("aria-controls", el.id);
    const set = (open: boolean) => { el.classList.toggle("is-open", open); btn.setAttribute("aria-expanded", String(open)); btn.textContent = open ? "Show less" : "Read more"; };
    set(false);
    btn.addEventListener("click", () => set(!el.classList.contains("is-open")));
    if (canHover) wrap.addEventListener("mouseenter", () => { if (!el.classList.contains("is-open")) set(true); });
    wrap.appendChild(btn);
  });
}
