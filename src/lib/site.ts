export interface Tool { id: string; short: string; title: string; href: string; live: boolean }

/** The tools (eight adult pages, then RESP), in build order. Flip `live` when a page ships. */
export const tools: Tool[] = [
  { id: "salary", short: "Salary after tax", title: "Salary after tax", href: "/salary-after-tax-ontario/", live: true },
  { id: "rrsp-tfsa", short: "RRSP vs TFSA", title: "RRSP vs TFSA", href: "/rrsp-vs-tfsa/", live: true },
  { id: "tfsa", short: "TFSA room", title: "TFSA room tracker", href: "/tfsa-room/", live: true },
  { id: "rent-buy", short: "Rent vs buy", title: "Rent vs buy", href: "/rent-vs-buy/", live: true },
  { id: "afford", short: "Affordability", title: "How much mortgage can I afford?", href: "/how-much-mortgage-can-i-afford/", live: true },
  { id: "mortgage", short: "Mortgage", title: "Mortgage payment + closing costs", href: "/mortgage-payment-calculator/", live: true },
  { id: "ltt", short: "Land transfer tax", title: "Ontario land transfer tax", href: "/land-transfer-tax-ontario/", live: true },
  { id: "hack", short: "House hack", title: "House hack calculator", href: "/house-hack-calculator/", live: true },
  { id: "resp", short: "RESP", title: "RESP calculator", href: "/kids/resp-calculator/", live: true },
];

/** One-line blurbs shown under each link in the menus. */
export const blurbs: Record<string, string> = {
  salary: "Take-home pay after tax, CPP and EI",
  "rrsp-tfsa": "Which account leaves you with more",
  tfsa: "How much you can still put in",
  "rent-buy": "Side by side, over the years you stay",
  afford: "The price lenders will approve",
  mortgage: "Monthly payment and cash to close",
  ltt: "Ontario and Toronto tax, with rebates",
  hack: "Rent out part of the home you buy",
  resp: "Grants and growth for a child's education",
  kids: "Money lessons by grade, for home and class",
  allowance: "Watch a weekly allowance grow",
};

export interface NavLink { id: string; label: string; href: string; blurb?: string }
export interface NavGroup { label: string; links: NavLink[]; foot?: NavLink }
export type NavItem = NavLink | NavGroup;
export const isGroup = (i: NavItem): i is NavGroup => "links" in i;

const toolLink = (id: string): NavLink => {
  const t = tools.find((x) => x.id === id)!;
  return { id, label: t.title, href: t.href, blurb: blurbs[id] };
};

/** Main menu, grouped the same way as the home page. Add new kids tools to the Kids group. */
export const mainNav: NavItem[] = [
  { label: "Earn & save", links: ["salary", "rrsp-tfsa", "tfsa"].map(toolLink) },
  { label: "Buy a home", links: ["rent-buy", "afford", "mortgage", "ltt"].map(toolLink) },
  { id: "hack", label: "House hack", href: "/house-hack-calculator/", blurb: blurbs.hack },
  {
    label: "Kids",
    links: [
      { id: "kids", label: "Kids home", href: "/kids/", blurb: blurbs.kids },
      { id: "allowance", label: "Allowance jar", href: "/kids/allowance-compounder/", blurb: blurbs.allowance },
      toolLink("resp"),
    ],
  },
];

/** Kids cluster navigation (its own nav and tone, plan v1.7 §14). Add new kids tools to the Tools group. */
export const kidsNav: NavItem[] = [
  { id: "kids", label: "Kids home", href: "/kids/", blurb: blurbs.kids },
  {
    label: "Tools",
    links: [
      { id: "allowance", label: "Allowance jar", href: "/kids/allowance-compounder/", blurb: blurbs.allowance },
      { id: "resp", label: "RESP (for parents)", href: "/kids/resp-calculator/", blurb: blurbs.resp },
    ],
  },
  { id: "teachers", label: "For teachers", href: "/kids/#teachers", blurb: "Lesson sheets and curriculum codes" },
];

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

export const money = (n: number, digits = 0) =>
  (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-CA", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const percent = (n: number, digits = 1) => (n * 100).toFixed(digits) + "%";
