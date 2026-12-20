/**
 * Suggestion board (build plan v2.2 §16): rules shared by the pages and the Worker.
 * Kept free of browser and Worker APIs so tests can check it directly.
 */

/** Pages that show the board, by path. Homepage + the 12 adult tools. Never anything under /kids/. */
export const boardPages: Record<string, string> = {
  "/": "home",
  "/salary-after-tax-ontario/": "salary",
  "/rrsp-vs-tfsa/": "rrsp-tfsa",
  "/rrsp-tax-refund-calculator/": "rrsp-refund",
  "/compound-interest-calculator/": "compound",
  "/capital-gains-calculator/": "cg",
  "/car-loan-calculator/": "car",
  "/mortgage-penalty-calculator/": "penalty",
  "/debt-payoff-calculator/": "debt",
  "/hourly-to-salary-calculator/": "hourly",
  "/tfsa-room/": "tfsa",
  "/rent-vs-buy/": "rent-buy",
  "/how-much-mortgage-can-i-afford/": "afford",
  "/mortgage-payment-calculator/": "mortgage",
  "/land-transfer-tax-ontario/": "ltt",
  "/rental-cash-flow-calculator/": "rental",
  "/house-hack-calculator/": "hack",
  "/fhsa-room/": "fhsa",
  "/cpp-oas-calculator/": "cpp-oas",
  "/cpp-when-to-take/": "cpp-when",
  "/rrif-minimum-withdrawal/": "rrif",
  "/pension-income-splitting/": "split",
  "/retirement-planner/": "planner",
  "/mortgage-renewal-calculator/": "renewal",
  "/heloc-calculator/": "heloc",
  "/ei-parental-benefits/": "ei-parental",
  "/canada-child-benefit/": "ccb",
  "/baby-first-year-costs/": "baby-costs",
  "/parental-leave-planner/": "leave-planner",
};

/** Friendly names for the admin page. */
export const boardPageNames: Record<string, string> = {
  home: "Home page",
  salary: "Salary after tax",
  "rrsp-tfsa": "RRSP vs TFSA",
  "rrsp-refund": "RRSP tax refund",
  compound: "Compound interest",
  cg: "Capital gains",
  car: "Car loan",
  penalty: "Mortgage penalty",
  debt: "Debt payoff",
  hourly: "Hourly to salary",
  tfsa: "TFSA room",
  "rent-buy": "Rent vs buy",
  afford: "Affordability",
  mortgage: "Mortgage payment",
  ltt: "Land transfer tax",
  rental: "Rental cash flow",
  hack: "House hack",
  fhsa: "FHSA calculator",
  "cpp-oas": "CPP and OAS",
  "cpp-when": "When to take CPP",
  rrif: "RRIF minimum withdrawal",
  split: "Pension income splitting",
  planner: "Retirement planner",
  renewal: "Mortgage renewal",
  heloc: "HELOC",
  "ei-parental": "EI parental benefits",
  ccb: "Canada Child Benefit",
  "baby-costs": "First-year baby costs",
  "leave-planner": "Parental leave planner",
};

/** The board slug for a page path, or null when the page must not show a board. */
export function boardSlugFor(pathname: string): string | null {
  let p = pathname || "/";
  if (!p.endsWith("/")) p += "/";
  if (p.startsWith("/kids/") || p === "/kids/") return null;
  return boardPages[p] ?? null;
}

export const isBoardSlug = (s: unknown): s is string => typeof s === "string" && Object.values(boardPages).includes(s);

export const MAX_LEN = 280;
export const MIN_LEN = 5;
export const MAX_PER_HOUR = 3;

const TLDS = "com|ca|net|org|io|co|info|biz|xyz|me|ly|gg|app|dev|site|online|shop|us|uk|ru|cn|top|link|club|live|store|tk";
const URL_RE = new RegExp(
  String.raw`(?:\b[a-z][a-z0-9+.-]*:\/\/\S+)|(?:\bwww\.\S+)|(?:\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:${TLDS})\b(?:\/\S*)?)`,
  "gi",
);

/**
 * Plain text only: HTML tags and links are removed, whitespace tidied, length capped.
 * Returns the cleaned text ("" if nothing usable is left).
 */
export function cleanSuggestion(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let t = raw.normalize("NFKC");
  t = t.replace(/<[^>]*>/g, " ");          // tags
  t = t.replace(/[<>]/g, " ");             // stray angle brackets
  t = t.replace(URL_RE, " ");               // links and bare domains
  t = t.replace(/[\u0000-\u001f\u007f]/g, " "); // control characters
  t = t.replace(/\s+/g, " ").trim();
  if (t.length > MAX_LEN) t = t.slice(0, MAX_LEN).trim();
  return t;
}

/** Lower-case, letters and digits only: used to spot a repeat of a rejected suggestion. */
export const normalizeForMatch = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
