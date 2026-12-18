/**
 * Money fields show thousands commas as you type. Re-writing the value would throw the cursor to
 * the end, so we count the digits before the cursor and put it back after the same digit.
 */
const isDigit = (c: string) => /[0-9.]/.test(c);

export function keepCaret(el: HTMLInputElement, change: () => void) {
  const focused = document.activeElement === el;
  const pos = el.selectionStart ?? el.value.length;
  const before = Array.from(el.value.slice(0, pos)).filter(isDigit).length;
  change();
  if (!focused) return;
  const v = el.value;
  let i = 0, seen = 0;
  while (i < v.length && seen < before) { if (isDigit(v[i])) seen++; i++; }
  try { el.setSelectionRange(i, i); } catch { /* some input types don't allow it */ }
}

/** Re-format a money field with commas, keeping the cursor where it was. Blank stays blank. */
export function reformat(el: HTMLInputElement) {
  if (el.value.trim() === "") return;
  keepCaret(el, () => {
    const n = parseFloat(el.value.replace(/[^0-9.]/g, ""));
    el.value = String(isFinite(n) ? n : 0).replace(/^(\d+)/, (d) => d.replace(/\B(?=(\d{3})+(?!\d))/g, ","));
  });
}
