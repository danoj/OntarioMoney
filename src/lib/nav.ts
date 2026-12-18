import { tools, blurbs, money, type NavLink } from "./site";
import { salary } from "./home-previews";

/**
 * Top menu: per-heading mega-menu cards (plan v2.6 §4, Bankrate model).
 * Each heading opens its own card: every tool with a one-line description, a spotlight box,
 * and an optional "start here" footer. New kids grade tools go into the Kids card's links.
 */
export interface Spotlight {
  eyebrow: string;
  title: string;
  stat?: { k: string; v: string; s: string };
  chips?: NavLink[];
  text: string;
  cta: { label: string; href: string };
}
export interface NavCard {
  id: string;
  label: string;
  chip: string;
  tagline: string;
  links: NavLink[];
  spotlight: Spotlight;
  foot?: { lead: string; links: NavLink[] };
}
export type NavEntry = NavCard | NavLink;
export const isCard = (e: NavEntry): e is NavCard => "links" in e;

const tool = (id: string, extra: Partial<NavLink> = {}): NavLink => {
  const t = tools.find((x) => x.id === id)!;
  return { id, label: t.title, href: t.href, blurb: blurbs[id], ...extra };
};
const band = (b: string, label = `Grade${b.length > 2 ? "s" : ""} ${b}`): NavLink => ({ id: `grades-${b.replace("–", "-")}`, label, href: `/kids/#grades-${b.replace("–", "-")}` });

const earn: NavCard = {
  id: "earn",
  label: "Earn & save",
  chip: "10 tools",
  tagline: "Pay, tax, and the accounts that grow what you keep.",
  links: [
    tool("salary", { badge: "Start here", blurb: "Ontario tax, CPP and EI on any salary: what actually lands in your account" }),
    tool("rrsp-tfsa", { blurb: "Which account leaves you with more, side by side in after-tax dollars" }),
    tool("rrsp-refund", { badge: "New", blurb: "How much refund an RRSP contribution gets you, bracket by bracket, with the real Ontario tax" }),
    tool("tfsa", { blurb: "Your contribution room today, rebuilt year by year from 2009" }),
    tool("hourly", { badge: "New", blurb: "Hourly wage to yearly, monthly and bi-weekly pay, with what you keep after tax" }),
    tool("cg", { badge: "New", blurb: "The tax on selling an investment or property at half the gain, stacked on your real brackets" }),
    tool("compound", { badge: "New", blurb: "What a starting amount and monthly deposits grow to, and what a TFSA saves in tax" }),
    tool("debt", { badge: "New", blurb: "How long a credit card takes to clear, minimums vs more, and snowball vs avalanche" }),
    tool("cpp-oas", { badge: "New", blurb: "CPP at 60, 65 or 70, OAS after the clawback, GIS, and your retirement income after tax" }),
    { id: "col", label: "Cost of living by city", href: "/cost-of-living/", badge: "New", blurb: "A month in your Ontario city, line by line, and what moving would change" },
  ],
  spotlight: {
    eyebrow: "Start here",
    title: "The number everyone checks first",
    stat: { k: `On a ${money(salary.gross)} salary`, v: `${money(salary.takeHome)} kept`, s: `${money(salary.monthly)} a month after tax, CPP and EI` },
    text: "Run your own number. It takes about ten seconds and needs no sign-up.",
    cta: { label: "Check your take-home", href: "/salary-after-tax-ontario/" },
  },
  foot: { lead: "New to this?", links: [
    { id: "salary", label: "Start with your take-home pay", href: "/salary-after-tax-ontario/" },
    { id: "tfsa", label: "Then check your TFSA room", href: "/tfsa-room/" },
  ] },
};

const retire: NavCard = {
  id: "retire",
  label: "Retirement",
  chip: "5 tools",
  tagline: "What CPP and OAS pay, when to take them, and whether your savings last.",
  links: [
    tool("planner", { badge: "New", blurb: "Will your RRSP, TFSA, CPP and OAS last? On track or short, and what would close the gap" }),
    tool("cpp-oas", { blurb: "CPP at 60, 65 or 70, OAS after the clawback, GIS, and your retirement income after tax" }),
    tool("cpp-when", { badge: "New", blurb: "The break-even age for starting CPP at 60, 65 or 70, with your lifetime total" }),
    tool("rrif", { badge: "New", blurb: "This year's minimum from your RRIF by age, and the tax on it" }),
    tool("split", { badge: "New", blurb: "How much tax a couple saves by moving up to half of a pension to the other spouse" }),
  ],
  spotlight: {
    eyebrow: "Start here",
    title: "Will my savings last?",
    text: "Put in your savings, retirement age and spending. See if you're on track, the monthly gap or surplus, and what would change it.",
    cta: { label: "Open the retirement planner", href: "/retirement-planner/" },
  },
  foot: { lead: "Close to retiring?", links: [
    { id: "cpp-when", label: "When to take CPP", href: "/cpp-when-to-take/" },
    { id: "rrif", label: "Your RRIF minimum", href: "/rrif-minimum-withdrawal/" },
  ] },
};

const home: NavCard = {
  id: "home",
  label: "Buy a home",
  chip: "11 tools",
  tagline: "From your first savings account to closing day and your first renewal, every cost in one place.",
  links: [
    tool("fhsa", { blurb: "First Home Savings Account room, tax saved, and how it stacks with the Home Buyers' Plan" }),
    tool("rent-buy", { blurb: "Five, ten, twenty years out: which one leaves you ahead, with real Ontario prices" }),
    tool("afford", { blurb: "The most you can borrow under the stress test, at your real income" }),
    tool("mortgage", { blurb: "Monthly payment plus everything due on closing day, in one number" }),
    tool("ltt", { blurb: "Ontario and Toronto tax, with the first-time buyer rebates applied" }),
    tool("renewal", { blurb: "How much your payment goes up at renewal, and what shopping the rate saves" }),
    tool("penalty", { badge: "New", blurb: "What breaking your mortgage costs, both ways lenders work it out, and if a lower rate pays for it" }),
    tool("car", { badge: "New", blurb: "Car loan payment and total cost, with Ontario HST, trade-ins and private-sale tax" }),
    tool("heloc", { badge: "New", blurb: "How much you can borrow against your home, the interest-only trap, and what a prime rise costs" }),
    tool("rental", { badge: "New", blurb: "Does the rent cover the mortgage and the costs? Cash flow, cap rate and cash-on-cash, with upkeep by building age" }),
    tool("hack", { blurb: "Rent out a suite, duplex or triplex and see what it does to your cost of owning" }),
  ],
  spotlight: {
    eyebrow: "New tool",
    title: "FHSA + Home Buyers' Plan: up to $100,000 from registered accounts",
    stat: { k: "FHSA room", v: "$8,000 a year", s: "$40,000 lifetime: deductible going in, tax-free coming out" },
    text: "It stacks on top of the Home Buyers' Plan for the same purchase.",
    cta: { label: "Work out your FHSA room", href: "/fhsa-room/" },
  },
  foot: { lead: "Buying soon?", links: [
    { id: "afford", label: "Start with affordability", href: "/how-much-mortgage-can-i-afford/" },
    { id: "mortgage", label: "Then the mortgage and closing costs", href: "/mortgage-payment-calculator/" },
  ] },
};

const kids: NavCard = {
  id: "kids",
  label: "Kids",
  chip: "By grade",
  tagline: "Money tools by grade, with printable lessons for teachers.",
  links: [
    { id: "allowance", label: "Allowance jar", href: "/kids/allowance-compounder/", blurb: "Watch a weekly allowance grow, with spend, save and give jars" },
    tool("resp", { blurb: "For parents: contributions, the free government grant, and growth to 18" }),
    { id: "interest", label: "Simple vs compound interest", href: "/kids/compound-interest-calculator/", blurb: "Grades 7 to 8: watch interest earn interest, year by year" },
    { id: "paycheque", label: "First paycheque", href: "/kids/first-paycheque-calculator/", blurb: "Grade 9: gross vs net, and where CPP, EI and tax go" },
    { id: "practice-test", label: "Grade 10 practice test", href: "/kids/financial-literacy-practice-test/", blurb: "For the financial literacy graduation requirement" },
    { id: "grade-10-test", label: "Grade 10 test guide", href: "/kids/grade-10-financial-literacy-test/", blurb: "What is on the test, the 70% pass mark and a one-week plan" },
    { id: "kids", label: "All kids' tools", href: "/kids/", blurb: "The full hub: every tool, tagged to its Ontario curriculum expectation" },
  ],
  spotlight: {
    eyebrow: "For teachers",
    title: "Pick your grade band",
    chips: [band("1–3"), band("4–6"), band("7–8"), band("9"), { id: "practice-test", label: "Grade 10", href: "/kids/financial-literacy-practice-test/" }, band("11–12")],
    text: "Each tool has a kid view, a grown-up view, and a printable lesson matched to the curriculum.",
    cta: { label: "Open the kids' hub", href: "/kids/" },
  },
  foot: { lead: "For parents:", links: [
    { id: "resp", label: "RESP calculator", href: "/kids/resp-calculator/" },
    { id: "allowance", label: "Allowance jar to try at home", href: "/kids/allowance-compounder/" },
  ] },
};

const baby: NavCard = {
  id: "baby",
  label: "New baby",
  chip: "4 tools",
  tagline: "Leave pay, child benefits and first-year costs, with this year's government amounts.",
  links: [
    { id: "ei", label: "EI maternity and parental benefits", href: "/ei-parental-benefits/", badge: "New", blurb: "Weekly amount and total, standard 55% against extended 33%, for one parent or two" },
    { id: "ccb", label: "Canada Child Benefit", href: "/canada-child-benefit/", badge: "New", blurb: "Your monthly CCB plus the Ontario Child Benefit, from your family income" },
    { id: "costs", label: "First-year baby costs", href: "/baby-first-year-costs/", badge: "New", blurb: "Child care, gear and the pay you give up on leave, line by line" },
    { id: "planner", label: "Parental leave planner", href: "/parental-leave-planner/", badge: "New", blurb: "Your household's money month by month while each parent is off" },
  ],
  spotlight: {
    eyebrow: "Start here",
    title: "What will leave pay actually be?",
    stat: { k: "On a $65,000 salary", v: "$688 a week", s: "55% of pay on standard EI, for up to 50 weeks with maternity" },
    text: "Try your own pay and weeks, then see the child benefits on top.",
    cta: { label: "Work out your EI leave", href: "/ei-parental-benefits/" },
  },
  foot: { lead: "Saving for school?", links: [
    { id: "resp", label: "RESP calculator", href: "/kids/resp-calculator/" },
  ] },
};

/** Main menu: the headings, same groups as the home page. */
export const mainNav: NavEntry[] = [earn, retire, home, baby, { id: "col", label: "Cost of living", href: "/cost-of-living/" }, kids];

/** Kids cluster menu (its own nav and tone, plan v1.7 §14): the grade card plus plain links. */
const kidsBands: NavCard = {
  id: "grades",
  label: "By grade",
  chip: "1 to 12",
  tagline: "Tools for every grade band, matched to the Ontario curriculum.",
  links: [
    { ...band("1–3"), blurb: "Coins, change and three jars" },
    { ...band("4–6"), blurb: "Paying, shopping, choices and goals" },
    { ...band("7–8"), blurb: "Exchange rates, interest and a plan" },
    { ...band("9"), blurb: "Interest formulas, cars and budgets" },
    { id: "practice-test", label: "Grade 10", href: "/kids/financial-literacy-practice-test/", blurb: "Financial literacy practice test" },
    { id: "grade-10-test", label: "Grade 10 test guide", href: "/kids/grade-10-financial-literacy-test/", blurb: "What is on the test and a one-week plan" },
    { ...band("11–12"), blurb: "Annuities and the cost of a car" },
  ],
  spotlight: {
    eyebrow: "For teachers",
    title: "A printable lesson for every classroom tool",
    text: "Lesson sheets with worked answers and the curriculum codes they cover, listed by grade.",
    cta: { label: "Open the teacher page", href: "/kids/teachers/" },
  },
};
export const kidsNav: NavEntry[] = [
  { id: "kids", label: "Kids home", href: "/kids/" },
  kidsBands,
  { id: "teachers", label: "For teachers", href: "/kids/teachers/" },
  { id: "resp", label: "RESP (for parents)", href: "/kids/resp-calculator/" },
  { id: "back", label: "Grown-up tools", href: "/" },
];
