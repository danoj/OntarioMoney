/** Suggestion board in the browser: send a suggestion, list approved ones, upvote once per browser. */
const VOTES_KEY = "om-board-votes-v1";

function votedSet(): Set<number> {
  try { return new Set(JSON.parse(localStorage.getItem(VOTES_KEY) || "[]")); } catch { return new Set(); }
}
function remember(id: number) {
  try { const s = votedSet(); s.add(id); localStorage.setItem(VOTES_KEY, JSON.stringify([...s])); } catch { /* private mode */ }
}

interface Item { id: number; text: string; votes: number }

export function initBoards() {
  document.querySelectorAll<HTMLElement>("[data-board]").forEach((root) => {
    const page = root.dataset.board!;
    const form = root.querySelector<HTMLFormElement>("[data-board-form]")!;
    const ta = form.querySelector("textarea")!;
    const count = root.querySelector<HTMLElement>("[data-board-count]")!;
    const msg = root.querySelector<HTMLElement>("[data-board-msg]")!;
    const listEl = root.querySelector<HTMLOListElement>("[data-board-list]")!;
    const empty = root.querySelector<HTMLElement>("[data-board-empty]")!;
    const btn = form.querySelector<HTMLButtonElement>("button[type=submit]")!;

    const say = (t: string, kind: "ok" | "err" | "" = "") => { msg.textContent = t; msg.className = "om-help om-board-msg " + kind; };
    ta.addEventListener("input", () => { count.textContent = `${ta.value.length} / ${ta.maxLength}`; });

    function draw(items: Item[]) {
      const voted = votedSet();
      listEl.replaceChildren();
      for (const it of items) {
        const li = document.createElement("li");
        const b = document.createElement("button");
        b.type = "button";
        b.className = "om-vote";
        const mine = voted.has(it.id);
        b.setAttribute("aria-pressed", String(mine));
        b.setAttribute("aria-label", `${mine ? "You voted for" : "Vote for"} this idea, ${it.votes} vote${it.votes === 1 ? "" : "s"}`);
        b.textContent = String(it.votes);
        b.addEventListener("click", () => vote(it, b));
        const p = document.createElement("p");
        p.textContent = it.text; // plain text, never HTML
        li.append(b, p);
        listEl.append(li);
      }
      empty.hidden = items.length > 0;
    }

    async function load() {
      try {
        const r = await fetch(`/api/suggestions?page=${encodeURIComponent(page)}`);
        if (!r.ok) return;
        const j = await r.json();
        draw(j.suggestions || []);
      } catch { /* offline: leave the empty note */ }
    }

    async function vote(it: Item, b: HTMLButtonElement) {
      if (votedSet().has(it.id)) return;
      b.disabled = true;
      try {
        const r = await fetch("/api/vote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: it.id }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok) {
          remember(it.id);
          it.votes = j.votes ?? it.votes;
          b.textContent = String(it.votes);
          b.setAttribute("aria-pressed", "true");
          b.setAttribute("aria-label", `You voted for this idea, ${it.votes} vote${it.votes === 1 ? "" : "s"}`);
        }
      } finally { b.disabled = false; }
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = ta.value.trim();
      if (text.length < 5) { say("Please write a few more words.", "err"); ta.focus(); return; }
      btn.disabled = true;
      say("Sending…");
      try {
        const website = (form.elements.namedItem("website") as HTMLInputElement | null)?.value || "";
        const r = await fetch("/api/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page, text, website }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok) {
          ta.value = "";
          count.textContent = `0 / ${ta.maxLength}`;
          say("Thanks! We'll read it soon. If it's approved it will show up here for others to vote on.", "ok");
        } else say(j.error || "That didn't send. Please try again.", "err");
      } catch { say("That didn't send. Check your connection and try again.", "err"); }
      finally { btn.disabled = false; }
    });

    load();
  });
}
