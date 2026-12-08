import { describe, it, expect } from "vitest";
import bank from "../../data/grade10-practice.json";
import { drawFull, drawTopic, nextSeen, scoreByTopic, passMark, betterBest, shuffleOptions, type PQ } from "../../src/lib/calc/practice-test";
import { tvoTopics } from "../../src/lib/kids-curriculum";
import fs from "node:fs";

const QS = bank.questions as PQ[];
const TOPICS = bank.topics.map((t) => t.id);
/** Seeded random, so failures repeat. */
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

describe("Grade 10 practice bank (plan v2.8 K7)", () => {
  it("has exactly 8 questions per topic, 56 in all, ids unique", () => {
    for (const t of TOPICS) expect(QS.filter((q) => q.topic === t).length, t).toBe(8);
    expect(QS.length).toBe(56);
    expect(new Set(QS.map((q) => q.id)).size).toBe(56);
  });
  it("four paper forms of 14, two per topic each", () => {
    for (const f of ["A", "B", "C", "D"]) for (const t of TOPICS) expect(QS.filter((q) => q.set === f && q.topic === t).length).toBe(2);
  });
  it("every question has 4 distinct options, a valid answer and worked answer", () => {
    for (const q of QS) {
      expect(q.options.length).toBe(4); expect(new Set(q.options).size).toBe(4);
      expect(q.answer).toBeGreaterThanOrEqual(0); expect(q.answer).toBeLessThan(4);
      expect(q.work.length).toBeGreaterThan(20);
    }
  });
  it("never claims to be TVO's test in a question", () => {
    for (const q of QS) expect(/\bTVO\b/.test(q.q + q.work)).toBe(false);
  });
});

describe("draws", () => {
  it("a full draw is 14 questions, 2 per topic, no duplicates, answers still right", () => {
    for (let s = 1; s < 60; s++) {
      const d = drawFull(QS, TOPICS, rng(s));
      expect(d.length).toBe(14);
      expect(new Set(d.map((q) => q.id)).size).toBe(14);
      for (const t of TOPICS) expect(d.filter((q) => q.topic === t).length).toBe(2);
      for (const q of d) { const o = QS.find((x) => x.id === q.id)!; expect(q.options[q.answer]).toBe(o.options[o.answer]); }
    }
  });
  it("retakes vary: different seeds give different sets", () => {
    const sets = new Set(Array.from({ length: 20 }, (_, s) => drawFull(QS, TOPICS, rng(s + 1)).map((q) => q.id).sort().join()));
    expect(sets.size).toBeGreaterThan(5);
  });
  it("a mini-quiz draws 2 from one topic", () => {
    const d = drawTopic(QS, "credit", rng(7));
    expect(d.length).toBe(2); expect(d.every((q) => q.topic === "credit")).toBe(true); expect(d[0].id).not.toBe(d[1].id);
  });
  it("options with 'all of the above' keep their order", () => {
    const q: PQ = { id: "x", topic: "fraud", q: "?", options: ["a", "b", "c", "All of the above"], answer: 3, work: "w", set: "A" };
    expect(shuffleOptions(q, rng(3))).toBe(q);
  });
});

describe("unseen first", () => {
  it("four full tries on one device show all 56 questions, then it starts over", () => {
    let seen = new Set<string>(); const shown = new Set<string>();
    for (let k = 0; k < 4; k++) { const d = drawFull(QS, TOPICS, rng(k + 5), seen); d.forEach((q) => shown.add(q.id)); seen = nextSeen(QS, seen, d); }
    expect(shown.size).toBe(56);
    const fifth = drawFull(QS, TOPICS, rng(99), seen);
    expect(fifth.length).toBe(14);
    expect(new Set(fifth.map((q) => q.id)).size).toBe(14);
  });
});

describe("scoring", () => {
  it("pass line is 10 of 14", () => expect(passMark(14)).toBe(10));
  it("scores by topic", () => {
    const d = drawFull(QS, TOPICS, rng(11));
    const picks = d.map((q, i) => (i % 3 === 0 ? (q.answer + 1) % 4 : q.answer));
    const by = scoreByTopic(d, picks, TOPICS);
    expect(by.length).toBe(7);
    expect(by.reduce((a, t) => a + t.right, 0)).toBe(picks.filter((p, i) => p === d[i].answer).length);
    expect(by.every((t) => t.of === 2)).toBe(true);
  });
  it("best score keeps the higher score, and the earlier date on a tie", () => {
    const a = { score: 9, of: 14, date: "2026-12-01" };
    expect(betterBest(undefined, a)).toEqual(a);
    expect(betterBest(a, { score: 12, of: 14, date: "2026-12-02" }).score).toBe(12);
    expect(betterBest(a, { score: 9, of: 14, date: "2026-12-03" }).date).toBe("2026-12-01");
    expect(betterBest(a, { score: 5, of: 14, date: "2026-12-03" })).toEqual(a);
  });
});

describe("learn-this-gap links", () => {
  it("every topic has a gap link that exists; fraud links the explainer and the Anti-Fraud Centre", () => {
    for (const t of TOPICS) {
      const m = tvoTopics.find((x) => x.id === t)!;
      expect(m.gap.length).toBeGreaterThan(0);
      for (const g of m.gap) {
        if (g.href.startsWith("http")) continue;
        const p = g.href.split(/[?#]/)[0].replace(/^\/|\/$/g, "");
        expect(fs.existsSync(`src/pages/${p}/index.astro`), g.href).toBe(true);
      }
    }
    const fraud = tvoTopics.find((x) => x.id === "fraud")!.gap.map((g) => g.href);
    expect(fraud).toContain("/kids/financial-literacy-practice-test/#fraud");
    expect(fraud.some((h) => h.includes("antifraudcentre"))).toBe(true);
    expect(fs.readFileSync("src/pages/kids/financial-literacy-practice-test/index.astro", "utf8")).toContain('id="fraud"');
  });
});
