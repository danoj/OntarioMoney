/**
 * Kids Grades 4–6 (plan v2.2): ways to pay, shopping and change, money choices.
 * Money in the shop is worked in cents so there's no rounding drift.
 */
import { HST_ON } from "./goal";
import { fewest } from "./coins";

/* ---------- Ways to pay (Gr 4 F1.1, Gr 5 F1.1, Gr 6 F1.1) ---------- */
export type MethodId = "cash" | "debit" | "credit" | "etransfer";
export interface Method { id: MethodId; icon: string; name: string; steps: [string, string, string]; whose: string; when: string; cost: string; good: string }
export const METHODS: Method[] = [
  { id: "cash", icon: "💵", name: "Cash", steps: ["👛 Your wallet", "🤝 Hand it over", "🏪 The store's till"],
    whose: "Your money, in your hand", when: "Right away", cost: "None", good: "Small buys, and seeing exactly what you have left" },
  { id: "debit", icon: "💳", name: "Debit card", steps: ["🏦 Your bank account", "📡 Card machine asks your bank", "🏪 The store's bank account"],
    whose: "Your money, from your bank account", when: "Right away, the same day", cost: "Usually none. Some accounts charge a small fee", good: "Paying with money you already have, without carrying cash" },
  { id: "credit", icon: "🪪", name: "Credit card", steps: ["🏦 The card company pays the store", "📬 You get a bill once a month", "💸 You pay the card company back"],
    whose: "Borrowed. The card company lends it to you", when: "When you pay the bill, about a month later", cost: "Interest (about 20% a year) if you don't pay the whole bill on time", good: "Online buys and building a credit history, if you pay the bill in full" },
  { id: "etransfer", icon: "📲", name: "E-transfer", steps: ["🏦 Your bank account", "📧 A message to their email or phone", "🏦 Their bank account"],
    whose: "Your money, from your bank account", when: "Within minutes", cost: "Usually none. Some accounts charge a small fee", good: "Paying a person, like a babysitter or a friend" },
];
export const PAY_QUIZ: { q: string; answer: MethodId; why: string }[] = [
  { q: "You pay the babysitter from your phone, and the money lands in her bank account.", answer: "etransfer", why: "An e-transfer moves money from your bank account to another person's, using their email or phone number." },
  { q: "You buy a $2 freezie at the corner store and get coins back.", answer: "cash", why: "Coins back means you paid with cash. The money left your wallet right away." },
  { q: "The bank pays the store now. You pay the bank back when the bill comes next month.", answer: "credit", why: "That's borrowing. A credit card company lends you the money until you pay the bill." },
  { q: "You tap a card and the money comes out of your own bank account right away.", answer: "debit", why: "A debit card uses money that's already in your account. No borrowing." },
  { q: "Paying this way can cost extra, called interest, if you don't pay the whole bill on time.", answer: "credit", why: "Credit cards charge interest on what you don't pay back by the due date." },
  { q: "At the store, you pay with a card that can only spend what's already in your bank account.", answer: "debit", why: "A card that uses your own bank money is a debit card. (An e-transfer also uses your bank account, but it sends money to a person, not a store till.)" },
];

/* ---------- Shopping and change (Gr 4 F1.2, Gr 5 F1.2) ---------- */
export interface Item { id: string; icon: string; name: string; g4: number; g5: number } // g4 in whole dollars, g5 in cents
export const SHOP: Item[] = [
  { id: "notebook", icon: "📓", name: "Notebook", g4: 3, g5: 349 },
  { id: "markers", icon: "🖍️", name: "Markers", g4: 6, g5: 579 },
  { id: "ball", icon: "⚽", name: "Soccer ball", g4: 12, g5: 1199 },
  { id: "book", icon: "📘", name: "Comic book", g4: 8, g5: 795 },
  { id: "stickers", icon: "⭐", name: "Stickers", g4: 2, g5: 225 },
  { id: "kite", icon: "🪁", name: "Kite", g4: 9, g5: 949 },
  { id: "puzzle", icon: "🧩", name: "Puzzle", g4: 7, g5: 689 },
  { id: "bottle", icon: "🧴", name: "Water bottle", g4: 5, g5: 450 },
];
export const BILLS = [500, 1000, 2000, 5000]; // cents
/** Round to the nearest 5¢, the way Canadian stores round cash totals since the penny went away. */
export const cashRound = (cents: number) => Math.round(cents / 5) * 5;
export interface Receipt { subtotal: number; tax: number; total: number; cash: number }
/** Grade 4: whole dollars, no tax. Grade 5: cents plus 13% HST, cash rounded to 5¢. All in cents. */
export function receipt(ids: string[], grade: 4 | 5): Receipt {
  const items = ids.map((id) => SHOP.find((s) => s.id === id)!).filter(Boolean);
  const subtotal = items.reduce((s, i) => s + (grade === 4 ? i.g4 * 100 : i.g5), 0);
  const tax = grade === 4 ? 0 : Math.round(subtotal * HST_ON);
  const total = subtotal + tax;
  return { subtotal, tax, total, cash: grade === 4 ? total : cashRound(total) };
}
/** Smallest bill that pays for it (or null if even $50 isn't enough). */
export const billFor = (cents: number) => BILLS.find((b) => b >= cents) ?? null;
/** The coins and bills handed back, smallest first, and the "count up" a cashier says: total, then each step to the bill. */
export function countUp(from: number, to: number): { give: number[]; steps: number[] } {
  const give = fewest(to - from).sort((x, y) => x - y);
  const steps = [from]; let at = from;
  for (const g of give) { at += g; steps.push(at); }
  return { give, steps };
}

/* ---------- Money choices (Gr 4 F1.3, F1.4) ---------- */
export type Choice = "spend" | "save" | "earn" | "invest" | "donate";
export const CHOICE_LABEL: Record<Choice, string> = { spend: "Spend", save: "Save", earn: "Earn", invest: "Invest", donate: "Donate" };
export const CHOICE_ICON: Record<Choice, string> = { spend: "🛍️", save: "🐷", earn: "💪", invest: "🌱", donate: "💝" };
export const CHOICE_CARDS: { id: string; icon: string; text: string; kind: Choice; why: string }[] = [
  { id: "slushie", icon: "🥤", text: "Buy a slushie after school", kind: "spend", why: "You swap money for something you use up now." },
  { id: "leaves", icon: "🍂", text: "Rake a neighbour's leaves for $10", kind: "earn", why: "You get money in return for your work." },
  { id: "piggy", icon: "🐷", text: "Put birthday money away for later", kind: "save", why: "You keep money now so you can use it later." },
  { id: "food", icon: "🥫", text: "Give $2 to the school food drive", kind: "donate", why: "You give money to help others, and get nothing back but a good feeling." },
  { id: "share", icon: "📈", text: "Buy a small piece of a company (a share) with a parent's help", kind: "invest", why: "You put money where it could grow over time. It could also shrink." },
  { id: "game", icon: "🎮", text: "Buy a new video game", kind: "spend", why: "Spending gets you something now. The money is gone." },
  { id: "lemonade", icon: "🍋", text: "Sell lemonade on a hot day", kind: "earn", why: "Selling something you made is a way to earn." },
  { id: "bikejar", icon: "🚲", text: "Keep $5 a week in a jar for a bike", kind: "save", why: "Saving a bit each week adds up to a bigger goal." },
  { id: "mower", icon: "🌿", text: "Buy a lawn mower to start a mowing business", kind: "invest", why: "You spend money on something that helps you earn more later. That's investing in a business." },
  { id: "hospital", icon: "🏥", text: "Give $5 to a children's hospital", kind: "donate", why: "A donation helps a cause you care about." },
];
/** Spend-or-save: weekly money, how much is saved each week, and the weeks to a goal. */
export function spendSave(weekly: number, saveEach: number, goal: number) {
  const s = Math.max(0, Math.min(weekly, saveEach));
  return { spendEach: weekly - s, weeks: s > 0 ? Math.ceil(goal / s) : null };
}
