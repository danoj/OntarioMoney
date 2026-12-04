import { describe, it, expect } from "vitest";
import { DECK, TRIP, answerMatches, scoreSort, checkBudget } from "../../src/lib/calc/needs-wants";

describe("needs vs wants (K4)", () => {
  it("deck has 10 cards with unique ids and a reason each", () => {
    expect(DECK).toHaveLength(10);
    expect(new Set(DECK.map((c) => c.id)).size).toBe(10);
    DECK.forEach((c) => expect(c.why.length).toBeGreaterThan(10));
  });
  it("'it depends' cards accept either answer", () => {
    const s = DECK.find((c) => c.id === "sneakers")!;
    expect(answerMatches(s, "need")).toBe(true); expect(answerMatches(s, "want")).toBe(true);
    const g = DECK.find((c) => c.id === "game")!;
    expect(answerMatches(g, "need")).toBe(false);
  });
  it("score counts matches", () => {
    const picks = Object.fromEntries(DECK.map((c) => [c.id, c.kind === "want" ? "want" : "need"])) as Record<string, "need" | "want">;
    expect(scoreSort(picks)).toEqual({ matched: 10, answered: 10, total: 10 });
    picks.game = "need";
    expect(scoreSort(picks).matched).toBe(9);
  });
});

describe("camping budget challenge (K4)", () => {
  it("needs cost $29 of the $40, leaving $11", () => {
    const r = checkBudget(40, TRIP.filter((i) => i.need).map((i) => i.id));
    expect(r.needsTotal).toBe(29); expect(r.spent).toBe(29); expect(r.left).toBe(11); expect(r.ok).toBe(true);
  });
  it("everything costs $51: $11 over", () => {
    const r = checkBudget(40, TRIP.map((i) => i.id));
    expect(r.spent).toBe(51); expect(r.over).toBe(true); expect(r.left).toBe(-11); expect(r.ok).toBe(false);
  });
  it("missing a need is flagged even when under budget", () => {
    const r = checkBudget(40, ["bag", "water", "bugs", "snacks"]);
    expect(r.missingNeeds.map((i) => i.id)).toEqual(["light"]); expect(r.ok).toBe(false); expect(r.left).toBe(12);
  });
  it("needs + snacks + glow sticks = $40 exactly, $0 left, ok", () => {
    const r = checkBudget(40, ["bag", "water", "bugs", "light", "snacks", "glow"]);
    expect(r.left).toBe(0); expect(r.ok).toBe(true); expect(r.wantsCost).toBe(11);
  });
});
