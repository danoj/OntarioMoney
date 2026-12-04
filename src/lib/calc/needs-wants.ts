/**
 * Needs vs wants sorter + budget challenge (Kids K4, Grades 4–6).
 * A need is something you must have to be safe, healthy or get to school. A want is nice to have.
 * Some things are honestly "it depends": both answers count, and the reason explains why.
 */
export type Kind = "need" | "want" | "depends";
export interface Card { id: string; icon: string; name: string; kind: Kind; why: string }
export interface Item { id: string; icon: string; name: string; price: number; need: boolean; why: string }

export const DECK: Card[] = [
  { id: "boots", icon: "🥾", name: "Winter boots", kind: "need", why: "Ontario winters get cold. Warm, dry feet keep you safe." },
  { id: "game", icon: "🎮", name: "A new video game", kind: "want", why: "Fun, but you'd be fine without it." },
  { id: "food", icon: "🍎", name: "Healthy food", kind: "need", why: "Your body needs food every day to grow and learn." },
  { id: "bus", icon: "🚌", name: "Bus fare to school", kind: "need", why: "Getting to school is a must." },
  { id: "movie", icon: "🍿", name: "A movie with friends", kind: "want", why: "A treat. Nice to have, not a must." },
  { id: "toothbrush", icon: "🪥", name: "A toothbrush", kind: "need", why: "Keeping clean keeps you healthy." },
  { id: "sneakers", icon: "👟", name: "Brand-name sneakers", kind: "depends", why: "Shoes that fit are a need. The famous brand name is a want." },
  { id: "phone", icon: "📱", name: "A phone", kind: "depends", why: "Some families need one to stay in touch. The newest model is a want." },
  { id: "candy", icon: "🍬", name: "Candy", kind: "want", why: "Tasty, but not something you need." },
  { id: "home", icon: "🏠", name: "A place to live", kind: "need", why: "Everyone needs a safe, warm home." },
];

/** Budget challenge: pack for the class overnight camping trip. */
export const TRIP: Item[] = [
  { id: "bag", icon: "🛏️", name: "Sleeping bag rental", price: 10, need: true, why: "You need somewhere warm to sleep." },
  { id: "water", icon: "🧴", name: "Water bottle", price: 5, need: true, why: "You need to drink water on a hike." },
  { id: "bugs", icon: "🦟", name: "Bug spray", price: 6, need: true, why: "Ontario mosquitoes are no joke." },
  { id: "light", icon: "🔦", name: "Flashlight", price: 8, need: true, why: "It gets very dark at camp." },
  { id: "snacks", icon: "🍪", name: "Extra snacks", price: 7, need: false, why: "Camp gives you meals. Snacks are a treat." },
  { id: "comic", icon: "📚", name: "Comic book", price: 6, need: false, why: "Fun for quiet time." },
  { id: "glow", icon: "✨", name: "Glow sticks", price: 4, need: false, why: "Fun at night." },
  { id: "cards", icon: "🃏", name: "Card game", price: 5, need: false, why: "Something to play with your tent mates." },
];

export function answerMatches(card: Card, pick: "need" | "want") { return card.kind === "depends" || card.kind === pick; }

export function scoreSort(picks: Record<string, "need" | "want">, deck: Card[] = DECK) {
  let matched = 0, answered = 0;
  for (const c of deck) { const p = picks[c.id]; if (!p) continue; answered++; if (answerMatches(c, p)) matched++; }
  return { matched, answered, total: deck.length };
}

export interface BudgetCheck {
  budget: number; spent: number; left: number; needsCost: number; wantsCost: number;
  missingNeeds: Item[]; over: boolean; ok: boolean; needsTotal: number;
}
export function checkBudget(budget: number, chosen: string[], items: Item[] = TRIP): BudgetCheck {
  const set = new Set(chosen), pick = items.filter((i) => set.has(i.id));
  const needsCost = pick.filter((i) => i.need).reduce((s, i) => s + i.price, 0);
  const wantsCost = pick.filter((i) => !i.need).reduce((s, i) => s + i.price, 0);
  const spent = needsCost + wantsCost, left = budget - spent;
  const missingNeeds = items.filter((i) => i.need && !set.has(i.id));
  const needsTotal = items.filter((i) => i.need).reduce((s, i) => s + i.price, 0);
  return { budget, spent, left, needsCost, wantsCost, missingNeeds, over: left < 0, ok: left >= 0 && missingNeeds.length === 0, needsTotal };
}
