/** Grade 10 practice test logic (plan v2.8 K7 upgrade): random draws, scoring, best score. Pure, so it's tested. */
export type PQ = { id: string; topic: string; q: string; options: string[]; answer: number; work: string; set: string };
export type Rng = () => number;

export const PER_TOPIC_DRAW = 2;
/** Pass line: 70%, rounded up (10 of 14). */
export const passMark = (n: number) => Math.ceil(n * 0.7);

export function shuffle<T>(a: T[], rng: Rng = Math.random): T[] {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}
/** Options whose wording depends on their position stay put (none in the bank today, but the rule holds). */
const fixedPos = (o: string) => /\b(all|none|both) of the above\b/i.test(o);
export function shuffleOptions(q: PQ, rng: Rng = Math.random): PQ {
  if (q.options.some(fixedPos)) return q;
  const order = shuffle(q.options.map((_, i) => i), rng);
  return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
}
/** A full attempt: PER_TOPIC_DRAW questions from each topic, no repeats, order and options shuffled. */
export function drawFull(bank: PQ[], topics: string[], rng: Rng = Math.random): PQ[] {
  const picked = topics.flatMap((t) => shuffle(bank.filter((q) => q.topic === t), rng).slice(0, PER_TOPIC_DRAW));
  return shuffle(picked, rng).map((q) => shuffleOptions(q, rng));
}
/** One-topic mini-quiz: PER_TOPIC_DRAW of that topic's questions. */
export function drawTopic(bank: PQ[], topic: string, rng: Rng = Math.random): PQ[] {
  return shuffle(bank.filter((q) => q.topic === topic), rng).slice(0, PER_TOPIC_DRAW).map((q) => shuffleOptions(q, rng));
}
export function scoreByTopic(list: PQ[], picks: (number | undefined)[], topics: string[]) {
  return topics.filter((t) => list.some((q) => q.topic === t)).map((t) => {
    const idx = list.map((q, i) => i).filter((i) => list[i].topic === t);
    return { topic: t, right: idx.filter((i) => picks[i] === list[i].answer).length, of: idx.length };
  });
}

export type Best = { score: number; of: number; date: string };
/** Keep the better score; a tie keeps the earlier date. */
export function betterBest(prev: Best | undefined, now: Best): Best {
  if (!prev || prev.of !== now.of || now.score > prev.score) return now;
  return prev;
}
