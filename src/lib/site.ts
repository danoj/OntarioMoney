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

/** Kids cluster navigation (its own nav and tone, plan v1.7 §14). */
export const kidsNav = [
  { id: "kids", short: "Kids home", href: "/kids/" },
  { id: "allowance", short: "Allowance jar", href: "/kids/allowance-compounder/" },
  { id: "resp", short: "RESP (parents)", href: "/kids/resp-calculator/" },
  { id: "teachers", short: "For teachers", href: "/kids/#teachers" },
];

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

export const money = (n: number, digits = 0) =>
  (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-CA", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const percent = (n: number, digits = 1) => (n * 100).toFixed(digits) + "%";
