/** Ontario curriculum map for the kids tools (plan v2.8 teacher page).
 *  Strand F (Money and Finances) codes for Grades 1–8 and MTH1W F1 for Grade 9 were read on
 *  dcp.edu.gov.on.ca (2026-12-03/04). "text" is our short plain-language summary, not the Ministry wording.
 *  The kids hub's grade cards and the teacher page both read this list, so coverage is stated once. */
export type Cov = "y" | "p" | "n";
export type ToolRef = { name: string; href: string };
export type Expectation = { grade: string; code: string; text: string; cov: Cov; tools: ToolRef[] };

export const covLabel: Record<Cov, string> = { y: "covered by a tool", p: "partly covered", n: "no tool yet" };

const t = {
  coins1: { name: "Name the coins", href: "/kids/canadian-money-game/?grade=1" },
  coins2: { name: "Count the money", href: "/kids/canadian-money-game/?grade=2" },
  coins3: { name: "Making change", href: "/kids/canadian-money-game/?grade=3" },
  jars: { name: "Spend, save, give jars", href: "/kids/spend-save-give-jars/" },
  pay: { name: "Ways to pay", href: "/kids/ways-to-pay/" },
  shop: { name: "Shopping and change", href: "/kids/shopping-and-change/" },
  shop5: { name: "Shopping and change (with HST)", href: "/kids/shopping-and-change/?grade=5" },
  sorter: { name: "Five things money can do", href: "/kids/money-choices-sorter/" },
  needs: { name: "Needs vs wants", href: "/kids/needs-vs-wants/" },
  jar: { name: "Allowance jar", href: "/kids/allowance-compounder/" },
  goal: { name: "Savings goal planner", href: "/kids/savings-goal-calculator/" },
  fx: { name: "Currency converter", href: "/kids/currency-converter/" },
  race: { name: "Simple vs compound race", href: "/kids/compound-interest-calculator/" },
  formulas: { name: "Interest formulas", href: "/kids/compound-interest-calculator/?view=grown" },
  lease: { name: "Buy vs lease a car", href: "/kids/buy-vs-lease-calculator/" },
  dep: { name: "Appreciation vs depreciation", href: "/kids/appreciation-depreciation/" },
  budget: { name: "Budget builder", href: "/kids/budget-builder/" },
  pay1: { name: "First paycheque", href: "/kids/first-paycheque-calculator/" },
  card: { name: "What $500 on a credit card costs", href: "/kids/credit-card-interest-calculator/" },
  test: { name: "Practice test", href: "/kids/financial-literacy-practice-test/" },
  annuity: { name: "Annuity calculator", href: "/kids/annuity-calculator/" },
  car: { name: "The full cost of a car", href: "/kids/car-cost-calculator/" },
  tfsa: { name: "TFSA room", href: "/tfsa-room/" },
  salary: { name: "Salary after tax", href: "/salary-after-tax-ontario/" },
} satisfies Record<string, ToolRef>;
export const tools = t;

export const strandF: Expectation[] = [
  { grade: "Gr 1", code: "F1.1", text: "Name coins up to 50¢ and coins and bills up to $50, and compare their values", cov: "y", tools: [t.coins1, t.jars] },
  { grade: "Gr 2", code: "F1.1", text: "Show different ways to make the same amount of money", cov: "y", tools: [t.coins2, t.jars] },
  { grade: "Gr 3", code: "F1.1", text: "Estimate and work out the change for simple cash purchases", cov: "y", tools: [t.coins3, t.jars] },
  { grade: "Gr 4", code: "F1.1", text: "Describe different ways to pay for things", cov: "y", tools: [t.pay] },
  { grade: "Gr 4", code: "F1.2", text: "Work out the total and the change for a few whole-dollar items, no tax", cov: "y", tools: [t.shop] },
  { grade: "Gr 4", code: "F1.3", text: "Spending, saving, earning, investing and donating, and what affects those choices", cov: "y", tools: [t.sorter, t.needs, t.jar, t.jars] },
  { grade: "Gr 4", code: "F1.4", text: "How spending and saving are connected", cov: "y", tools: [t.needs, t.jar, t.sorter, t.jars] },
  { grade: "Gr 4", code: "F1.5", text: "Decide whether an item is reasonably priced", cov: "n", tools: [] },
  { grade: "Gr 5", code: "F1.1", text: "How money moves between people, organizations and businesses", cov: "y", tools: [t.pay] },
  { grade: "Gr 5", code: "F1.2", text: "Total cost of several items in dollars and cents, including sales tax", cov: "y", tools: [t.shop5] },
  { grade: "Gr 5", code: "F1.3", text: "Design basic budgets", cov: "y", tools: [t.needs] },
  { grade: "Gr 5", code: "F1.4", text: "What credit and debt are", cov: "n", tools: [] },
  { grade: "Gr 5", code: "F1.5", text: "Unit rates and finding the best value", cov: "n", tools: [] },
  { grade: "Gr 5", code: "F1.6", text: "Types of taxes and which level of government collects them", cov: "n", tools: [] },
  { grade: "Gr 6", code: "F1.1", text: "Pros and cons of different ways to pay", cov: "y", tools: [t.pay] },
  { grade: "Gr 6", code: "F1.2", text: "Kinds of financial goals, including saving goals, and the steps to reach them", cov: "y", tools: [t.goal, t.jar] },
  { grade: "Gr 6", code: "F1.3", text: "What helps or gets in the way of reaching a financial goal", cov: "y", tools: [t.sorter, t.needs] },
  { grade: "Gr 6", code: "F1.4", text: "Interest rates and fees on accounts and loans", cov: "p", tools: [t.jar] },
  { grade: "Gr 6", code: "F1.5", text: "Trading, lending, borrowing and donating", cov: "p", tools: [t.sorter] },
  { grade: "Gr 7", code: "F1.1", text: "Exchange rates and converting between currencies", cov: "y", tools: [t.fx] },
  { grade: "Gr 7", code: "F1.2", text: "Find reliable information for a financial goal", cov: "n", tools: [] },
  { grade: "Gr 7", code: "F1.3", text: "Create, track and adjust a budget for a longer-term goal", cov: "y", tools: [t.goal] },
  { grade: "Gr 7", code: "F1.4", text: "Personal and social factors in money decisions", cov: "n", tools: [] },
  { grade: "Gr 7", code: "F1.5", text: "How interest rates affect savings, investments and the cost of borrowing", cov: "y", tools: [t.race] },
  { grade: "Gr 7", code: "F1.6", text: "Compare interest rates and fees on accounts and loans", cov: "p", tools: [t.race] },
  { grade: "Gr 8", code: "F1.1", text: "Ways to pay, including in other currencies", cov: "y", tools: [t.fx] },
  { grade: "Gr 8", code: "F1.2", text: "A plan for a long-term goal, with income, expenses and tax", cov: "y", tools: [t.goal] },
  { grade: "Gr 8", code: "F1.3", text: "A balanced budget, tracking income and spending", cov: "y", tools: [t.goal, t.budget] },
  { grade: "Gr 8", code: "F1.4", text: "Simple vs compound interest, using digital tools", cov: "y", tools: [t.race, t.jar] },
  { grade: "Gr 8", code: "F1.5", text: "Value for money: sales, discounts and loyalty programs", cov: "n", tools: [] },
  { grade: "Gr 8", code: "F1.6", text: "Compare credit card interest rates, fees and rewards", cov: "p", tools: [t.card] },
];

/** Grade 9 de-streamed math, MTH1W strand F, F1 (Financial Decisions). */
export const mth1w: Expectation[] = [
  { grade: "Gr 9", code: "F1.1", text: "Use past and current financial situations to make decisions", cov: "y", tools: [t.pay1] },
  { grade: "Gr 9", code: "F1.2", text: "Appreciation and depreciation, with graphs", cov: "y", tools: [t.dep, t.lease] },
  { grade: "Gr 9", code: "F1.3", text: "How interest rate, time, the way interest is calculated and a down payment change the total cost", cov: "y", tools: [t.formulas, t.lease, t.card] },
  { grade: "Gr 9", code: "F1.4", text: "Change a budget when circumstances change", cov: "y", tools: [t.budget, t.pay1] },
];

/** Grade 10 Career Studies (GLC2O): the seven topics TVO lists for the graduation requirement.
 *  gap = the "learn this gap" links after a missed question (plan v2.8 K7 map); tools = everything that helps.
 *  Fraud has no Ontario Money tool: it links to the fraud explainer on the test page and the Anti-Fraud Centre. */
export const CAFC = { name: "Canadian Anti-Fraud Centre", href: "https://antifraudcentre-centreantifraude.ca/" };
export const FRAUD_EXPLAINER = { name: "How to spot a money scam", href: "/kids/financial-literacy-practice-test/#fraud" };
export const tvoTopics: { id: string; name: string; gap: ToolRef[]; tools: ToolRef[] }[] = [
  { id: "budgeting", name: "Budgeting", gap: [t.budget], tools: [t.budget, t.goal] },
  { id: "interest", name: "Interest rates", gap: [t.race], tools: [t.race] },
  { id: "earning", name: "Earning and saving", gap: [t.pay1, t.goal], tools: [t.pay1, t.goal, t.tfsa] },
  { id: "taxes", name: "Taxes", gap: [t.pay1], tools: [t.pay1, t.salary] },
  { id: "credit", name: "Credit and debt", gap: [t.card], tools: [t.card, t.lease] },
  { id: "consumer", name: "Consumer awareness", gap: [t.lease], tools: [t.lease, t.car] },
  { id: "fraud", name: "Financial fraud", gap: [FRAUD_EXPLAINER, CAFC], tools: [FRAUD_EXPLAINER, CAFC] },
];

/** Grades 11–12: courses each tool fits (by course, not by expectation). */
export const seniorCourses: { tool: ToolRef; courses: string }[] = [
  { tool: t.annuity, courses: "MCR3U · MAP4C · MCT4C" },
  { tool: t.car, courses: "MBF3C · MEL3E" },
];

/** Hub grade-card chips: [grade, [[code, cov]...]] for the listed grades. */
export const strandChips = (grades: string[]): [string, [string, Cov][]][] =>
  grades.map((g) => [g, strandF.filter((e) => e.grade === g).map((e) => [e.code, e.cov] as [string, Cov])]);
