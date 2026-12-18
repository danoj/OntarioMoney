import { tools, blurbs, money } from "./site";
import { mainNav, isCard, type NavCard, type NavLink } from "./nav";
import * as P from "./home-previews";

/**
 * Home page front door (plan: Muse handoff 2026-12-18). Edit THIS file to change what the home page shows.
 * - popular: the hero tile row (6 to 8 tiles). Seasonal swap = change one entry, or its `season` note.
 * - sections: the topic cards below it (4 flagship tools each, ordered by search demand: most-searched first). Every tool also stays in the menu and the footer list.
 */
export interface PopTile { id: string; label: string; blurb: string; href: string; stat?: { v: string; k: string }; tag?: string; seasonal?: boolean; viz?: "pay" | "gauge" | "bars" | "dots" | "stairs" | "decline" | "leave" | "lines" }
const tool = (id: string) => { const t = tools.find((x) => x.id === id)!; return { id, label: t.title, href: t.href, blurb: blurbs[id] }; };

export const popular: PopTile[] = [
  { ...tool("salary"), blurb: "What lands in your account after tax, CPP and EI.", stat: { v: money(P.salary.takeHome), k: "kept on $75,000" }, viz: "pay" },
  { ...tool("afford"), label: "How much mortgage can I afford?", blurb: "The most you can borrow under the stress test.", stat: { v: money(P.afford.maxPrice), k: "max price at $100,000 income" }, viz: "gauge" },
  { ...tool("tfsa"), blurb: "Your contribution room, rebuilt year by year since 2009." , tag: "Room in 10 seconds", viz: "bars" },
  { id: "col", label: "Cost of living by city", href: "/cost-of-living/", blurb: "A month in your Ontario city, line by line, and what moving changes.", tag: "379 cities", viz: "dots" },
  // Seasonal slot: RRSP refund Jan to Mar. Swap this one entry for another tool outside the season.
  { ...tool("rrsp-refund"), blurb: "What an RRSP contribution gets back, bracket by bracket.", tag: "RRSP season", seasonal: true, viz: "stairs" },
  { ...tool("planner"), blurb: "Will your savings last? On track or short, and what would close the gap.", tag: "Retirement", viz: "decline" },
  { id: "leave", label: "Parental leave planner", href: "/parental-leave-planner/", blurb: "Your household's money, month by month, while each parent is off.", tag: "New baby", viz: "leave" },
  { ...tool("rent-buy"), blurb: "Which leaves you ahead in 5, 10 and 20 years, with real Ontario prices." , tag: "19 markets", viz: "lines" },
];

export interface HomeSection { id: string; kicker: string; h: string; card?: string; ids: string[]; extra?: NavLink[]; allLabel: string; allHref: string; tone?: "kids" }
export const sections: HomeSection[] = [
  { id: "earn", kicker: "Earn & save", h: "Know what you keep, then grow it.", card: "earn", ids: ["salary", "hourly", "tfsa", "rrsp-refund"], allLabel: "All", allHref: "#all-earn" },
  { id: "home", kicker: "Buy a home", h: "Find the home your pay can carry.", card: "home", ids: ["mortgage", "afford", "ltt", "fhsa"], allLabel: "All", allHref: "#all-home" },
  { id: "baby", kicker: "New baby", h: "Plan the leave, the benefits and the first year.", card: "baby", ids: ["ei", "ccb", "costs", "planner"], allLabel: "All", allHref: "#all-baby" },
  { id: "retire", kicker: "Retirement", h: "Will your savings last?", card: "retire", ids: ["planner", "cpp-oas", "cpp-when", "rrif"], allLabel: "All", allHref: "#all-retire" },
  { id: "col", kicker: "Cost of living", h: "What a month costs where you live.", ids: [], allLabel: "Open the city calculator", allHref: "/cost-of-living/",
    extra: [
      { id: "col-calc", label: "City calculator", href: "/cost-of-living/", blurb: "Your monthly budget in any of 379 Ontario cities" },
      { id: "col-compare", label: "Compare two cities", href: "/cost-of-living/compare/", blurb: "What moving would change, line by line" },
      { id: "col-method", label: "How we work it out", href: "/cost-of-living/methodology/", blurb: "Sources and method behind every number" },
    ] },
  { id: "kids", kicker: "Kids & teachers", h: "Money lessons by grade, matched to the Ontario curriculum.", card: "kids", ids: ["allowance", "grade-10-test", "practice-test", "resp"], allLabel: "Open the kids' hub", allHref: "/kids/", tone: "kids" },
];

const cards = mainNav.filter(isCard) as NavCard[];
export const sectionLinks = (s: HomeSection): NavLink[] => {
  if (s.extra) return s.extra;
  const card = cards.find((c) => c.id === s.card);
  if (!card) return [];
  const picked = s.ids.map((id) => card.links.find((l) => l.id === id)).filter(Boolean) as NavLink[];
  return picked.length ? picked : card.links.slice(0, 4);
};
export const sectionCount = (s: HomeSection) => (s.card ? cards.find((c) => c.id === s.card)?.links.length ?? 0 : 0);
/** Footer list: every tool from the menu cards (so new tools appear here automatically). */
export const allTools = cards.filter((c) => c.id !== "kids").map((c) => ({ id: c.id, label: c.label, links: c.links }));
