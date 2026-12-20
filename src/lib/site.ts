export interface Tool { id: string; short: string; title: string; href: string; live: boolean }

/** The tools (twelve adult pages, then RESP), in build order. Flip `live` when a page ships. */
export const tools: Tool[] = [
  { id: "salary", short: "Salary after tax", title: "Salary after tax", href: "/salary-after-tax-ontario/", live: true },
  { id: "rrsp-tfsa", short: "RRSP vs TFSA", title: "RRSP vs TFSA", href: "/rrsp-vs-tfsa/", live: true },
  { id: "compound", short: "Compound interest", title: "Compound interest calculator", href: "/compound-interest-calculator/", live: true },
  { id: "debt", short: "Debt payoff", title: "Debt payoff calculator", href: "/debt-payoff-calculator/", live: true },
  { id: "hourly", short: "Hourly to salary", title: "Hourly to salary calculator", href: "/hourly-to-salary-calculator/", live: true },
  { id: "rrsp-refund", short: "RRSP refund", title: "RRSP tax refund calculator", href: "/rrsp-tax-refund-calculator/", live: true },
  { id: "tfsa", short: "TFSA room", title: "TFSA room tracker", href: "/tfsa-room/", live: true },
  { id: "car", short: "Car loan", title: "Car loan calculator", href: "/car-loan-calculator/", live: true },
  { id: "penalty", short: "Mortgage penalty", title: "Mortgage penalty calculator", href: "/mortgage-penalty-calculator/", live: true },
  { id: "cg", short: "Capital gains", title: "Capital gains calculator", href: "/capital-gains-calculator/", live: true },
  { id: "rent-buy", short: "Rent vs buy", title: "Rent vs buy", href: "/rent-vs-buy/", live: true },
  { id: "afford", short: "Affordability", title: "How much mortgage can I afford?", href: "/how-much-mortgage-can-i-afford/", live: true },
  { id: "mortgage", short: "Mortgage", title: "Mortgage payment + closing costs", href: "/mortgage-payment-calculator/", live: true },
  { id: "ltt", short: "Land transfer tax", title: "Ontario land transfer tax", href: "/land-transfer-tax-ontario/", live: true },
  { id: "fhsa", short: "FHSA", title: "FHSA calculator", href: "/fhsa-room/", live: true },
  { id: "rental", short: "Rental cash flow", title: "Rental property cash flow calculator", href: "/rental-cash-flow-calculator/", live: true },
  { id: "hack", short: "House hack", title: "House hack calculator", href: "/house-hack-calculator/", live: true },
  { id: "cpp-oas", short: "CPP + OAS", title: "CPP and OAS calculator", href: "/cpp-oas-calculator/", live: true },
  { id: "cpp-when", short: "When to take CPP", title: "When to take CPP: 60, 65 or 70", href: "/cpp-when-to-take/", live: true },
  { id: "rrif", short: "RRIF minimum", title: "RRIF minimum withdrawal", href: "/rrif-minimum-withdrawal/", live: true },
  { id: "split", short: "Pension splitting", title: "Pension income splitting", href: "/pension-income-splitting/", live: true },
  { id: "planner", short: "Retirement planner", title: "Retirement planner", href: "/retirement-planner/", live: true },
  { id: "renewal", short: "Renewal", title: "Mortgage renewal calculator", href: "/mortgage-renewal-calculator/", live: true },
  { id: "heloc", short: "HELOC", title: "HELOC calculator", href: "/heloc-calculator/", live: true },
  { id: "resp", short: "RESP", title: "RESP calculator", href: "/kids/resp-calculator/", live: true },
];

/** One-line blurbs shown under each link in the menus. */
export const blurbs: Record<string, string> = {
  salary: "Take-home pay after tax, CPP and EI",
  "rrsp-tfsa": "Which account leaves you with more",
  "rrsp-refund": "How much tax an RRSP contribution gets back",
  cg: "Tax on a gain, bracket by bracket",
  car: "Payment and total cost with Ontario HST",
  rental: "Monthly cash flow, cap rate and cash-on-cash return",
  penalty: "What it costs to break a mortgage, and if it pays",
  compound: "Watch savings grow with monthly deposits",
  debt: "Your payoff date, and snowball vs avalanche",
  hourly: "Hourly wage to salary, with take-home pay",
  tfsa: "How much you can still put in",
  "rent-buy": "Side by side, over the years you stay",
  afford: "The price lenders will approve",
  mortgage: "Monthly payment and cash to close",
  ltt: "Ontario and Toronto tax, with rebates",
  hack: "Rent out part of the home you buy",
  fhsa: "Save your down payment tax-free",
  resp: "Grants and growth for a child's education",
  "cpp-oas": "Your government pensions, after tax",
  "cpp-when": "The break-even age for starting at 60, 65 or 70",
  rrif: "What your RRIF must pay each year, and the tax",
  split: "Tax saved by sharing pension income with a spouse",
  planner: "Will your savings, CPP and OAS last?",
  renewal: "Your new payment when your term ends",
  heloc: "Borrow against your home: room and payments",
  kids: "Money lessons by grade, for home and class",
  allowance: "Watch a weekly allowance grow",
};

export interface NavLink { id: string; label: string; href: string; blurb?: string; badge?: string }
// The menus themselves (mega-menu cards, plan v2.6) live in src/lib/nav.ts.

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

export const money = (n: number, digits = 0) =>
  (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-CA", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const percent = (n: number, digits = 1) => (n * 100).toFixed(digits) + "%";
