/**
 * Canadian money game (Kids K3, Grades 1–3). All amounts in cents, so there's no rounding.
 * Canada has no penny since 2013: cash totals round to 5¢, so every question here uses multiples of 5¢.
 */
export interface Denom { cents: number; label: string; kind: "coin" | "bill"; name: string }
export const DENOMS: Denom[] = [
  { cents: 5, label: "5¢", kind: "coin", name: "nickel" },
  { cents: 10, label: "10¢", kind: "coin", name: "dime" },
  { cents: 25, label: "25¢", kind: "coin", name: "quarter" },
  { cents: 50, label: "50¢", kind: "coin", name: "50-cent coin" },
  { cents: 100, label: "$1", kind: "coin", name: "loonie" },
  { cents: 200, label: "$2", kind: "coin", name: "toonie" },
  { cents: 500, label: "$5", kind: "bill", name: "five-dollar bill" },
  { cents: 1000, label: "$10", kind: "bill", name: "ten-dollar bill" },
  { cents: 2000, label: "$20", kind: "bill", name: "twenty-dollar bill" },
  { cents: 5000, label: "$50", kind: "bill", name: "fifty-dollar bill" },
  { cents: 10000, label: "$100", kind: "bill", name: "hundred-dollar bill" },
];
export const byCents = (c: number) => DENOMS.find((d) => d.cents === c)!;

export function fmt(cents: number) {
  return cents < 100 ? `${cents}¢` : "$" + (cents / 100).toFixed(cents % 100 ? 2 : 0);
}
export const sum = (tray: number[]) => tray.reduce((a, b) => a + b, 0);

/** Fewest coins and bills (greedy is exact for Canadian money). */
export function fewest(cents: number, allowed: number[] = DENOMS.map((d) => d.cents)): number[] {
  const out: number[] = []; let left = cents;
  for (const d of [...allowed].sort((a, b) => b - a)) while (left >= d) { out.push(d); left -= d; }
  return left === 0 ? out : [];
}
/** Two trays are "different ways" when they don't use the same coins (order doesn't matter). */
export function sameWay(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  const x = [...a].sort((p, q) => p - q), y = [...b].sort((p, q) => p - q);
  return x.every((v, i) => v === y[i]);
}

/** Small seeded random so a teacher can replay the same questions. */
export function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export type Level = 1 | 2 | 3;
export type Question =
  | { level: 1; ask: "more" | "name"; a: number; b: number; answer: number }
  | { level: 2; target: number; allowed: number[] }
  | { level: 3; item: string; price: number; paid: number; change: number };

const G1 = [5, 10, 25, 50, 100, 200, 500, 1000, 2000, 5000];
const ITEMS: [string, number][] = [["juice box", 135], ["pencil", 85], ["apple", 60], ["comic book", 450], ["bag of popcorn", 275], ["sticker pack", 120], ["ball", 700], ["notebook", 315],
  ["eraser", 45], ["banana", 35], ["muffin", 195], ["toy car", 380], ["skipping rope", 560], ["box of crayons", 240], ["yo-yo", 165], ["puzzle", 825]];

export function question(level: Level, rand: () => number): Question {
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  if (level === 1) {
    let a = pick(G1), b = pick(G1); while (b === a) b = pick(G1);
    // Grade 1 F1.1: identify the coins and bills, and compare their values. Alternate the two.
    if (rand() < 0.5) return { level, ask: "name", a, b, answer: rand() < 0.5 ? a : b };
    return { level, ask: "more", a, b, answer: Math.max(a, b) };
  }
  if (level === 2) {
    if (rand() < 0.6) { const target = 5 * (5 + Math.floor(rand() * 36)); return { level, target, allowed: [5, 10, 25, 50, 100] }; } // 25¢–200¢ in coins
    const target = 100 * (5 + Math.floor(rand() * 196)); return { level, target: Math.min(target, 20000), allowed: [100, 200, 500, 1000, 2000, 5000, 10000] }; // up to $200
  }
  const [item, price] = pick(ITEMS);
  // Pay with the next coin or bill up, or sometimes the one after it, so the same item gives different change.
  const ups = [100, 200, 500, 1000].filter((p) => p > price);
  const paid = ups.length > 1 && rand() < 0.35 ? ups[1] : ups[0];
  return { level, item, price, paid, change: paid - price };
}
