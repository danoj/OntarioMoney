/**
 * Guide articles (first batch: RRSP). One list drives the sibling links, the "Guides" box on tool pages
 * and the guide template (src/components/GuideLayout.astro).
 *
 * Season label: these are 2026-season guides (2026 rates, deadline Mar 1, 2027). Kept as plain constants,
 * not read from a rates file, so the January 1 tax-year switch cannot change a guide's numbers by accident.
 * Seasonal update = change SEASON and the guide text, not the template.
 */
export const SEASON = { taxYear: 2026, ratesChecked: "2026-12-03", published: "2026-12-20" };

export type Cluster = "rrsp" | "col" | "baby" | "retire" | "season" | "resp";
export interface Guide { id: string; cluster: Cluster; href: string; title: string; short: string; blurb: string; tools: string[]; also?: string[]; stamp?: string; year?: number }
/** Label convention: "<year the figures are for> <topic> guide". `stamp` and `year` override the cluster label for one guide whose figures are for another year. */
/** `also` links two guides from different clusters both ways (each shows the other under "More ... guides"). */

/**
 * Per-cluster labels for the guide template (src/components/GuideLayout.astro). A new batch of guides
 * adds a cluster here instead of changing the template, so every guide keeps the same look.
 */
export const CLUSTERS: Record<Cluster, {
  more: string; stamp: string; eyebrowYear: number; checkedLabel: string; checked: string; published: string;
  footerSource: (checked: string) => string; sourcesTail: string;
}> = {
  rrsp: {
    more: "More RRSP guides", stamp: `${SEASON.taxYear} tax-year guide`, eyebrowYear: SEASON.taxYear, checkedLabel: "Rates checked",
    checked: SEASON.ratesChecked, published: SEASON.published,
    footerSource: (c) => `Rates and limits from the Canada Revenue Agency, checked ${c}.`,
    sourcesTail: "Estimate, not advice. Your return may differ because of credits and deductions this guide does not include.",
  },
  col: {
    more: "More cost of living guides", stamp: "2027 data guide", eyebrowYear: 2027, checkedLabel: "Figures checked",
    checked: "2026-12-20", published: "2026-12-20",
    footerSource: (c) => `Property tax from each municipality's Financial Information Return (Open Government Licence – Ontario). Rents from Rentals.ca and home prices from CREA. Checked ${c}.`,
    sourcesTail: "Estimate, not advice. Your own household, home and bills will differ.",
  },
  baby: {
    more: "More baby guides", stamp: "2026 benefits guide", eyebrowYear: 2026, checkedLabel: "Figures checked",
    checked: "2026-12-20", published: "2026-12-20",
    footerSource: (c) => `EI amounts from Service Canada and child benefits from the Canada Revenue Agency, checked ${c}. Other costs are estimates.`,
    sourcesTail: "Estimate, not advice. Your own pay, employer top-up and family income will change the numbers.",
  },
  season: {
    more: "More tax season guides", stamp: "2027 tax-season guide", eyebrowYear: 2027, checkedLabel: "Figures checked",
    checked: "2026-12-27", published: "2026-12-27",
    footerSource: (c) => `Limits, brackets and account rules from the Canada Revenue Agency, checked ${c}.`,
    sourcesTail: "Estimate, not advice. Your own room, income and tax situation will change the numbers.",
  },
  resp: {
    more: "More guides for parents", stamp: "2026 RESP guide", eyebrowYear: 2026, checkedLabel: "Figures checked",
    checked: "2026-12-27", published: "2026-12-27",
    footerSource: (c) => `Grant and Canada Learning Bond rules from Employment and Social Development Canada and the Canada Revenue Agency, checked ${c}.`,
    sourcesTail: "Estimate, not advice. Your own contributions, growth and family income will change the numbers.",
  },
  retire: {
    more: "More retirement guides", stamp: "2026 retirement guide", eyebrowYear: 2026, checkedLabel: "Figures checked",
    checked: "2026-12-20", published: "2026-12-20",
    footerSource: (c) => `CPP rules from Service Canada and RRIF and pension splitting rules from the Canada Revenue Agency, checked ${c}.`,
    sourcesTail: "Estimate, not advice. Your own pension record, income and tax situation will change the numbers.",
  },
};


export const guides: Guide[] = [
  { id: "rrsp-how-much", cluster: "rrsp", href: "/rrsp/how-much-to-contribute/", title: "How much RRSP should I contribute?", short: "How much RRSP to contribute",
    blurb: "The refund rate decides it, not a percentage of pay. What $5,000, $10,000 and $30,000 get back.", tools: ["rrsp-refund", "rrsp-tfsa"] },
  { id: "rrsp-deadline", cluster: "rrsp", href: "/rrsp/deadline-2027-first-60-days/", title: "RRSP deadline 2027: the first 60 days explained", short: "RRSP deadline 2027",
    blurb: "March 1, 2027 is the date. What counts for 2026, and the receipt trap.", tools: ["rrsp-refund"] },
  { id: "rrsp-vs-tfsa", cluster: "rrsp", href: "/rrsp/rrsp-vs-tfsa/", title: "RRSP vs TFSA at $60k, $100k and $150k salary", short: "RRSP vs TFSA by salary",
    blurb: "Which account goes first at three salaries, and why the refund rate decides it.", tools: ["rrsp-refund", "rrsp-tfsa"] },
  { id: "col-cheapest", cluster: "col", href: "/cost-of-living/cheapest-places-ontario/", title: "Cheapest places to live in Ontario 2027", short: "Cheapest places to live in Ontario",
    blurb: "Windsor is cheapest to rent, Greater Sudbury cheapest to own. The 19 cities we can price, rent and own.", tools: ["cost-of-living"] },
  { id: "col-expensive", cluster: "col", href: "/cost-of-living/most-expensive-cities-ontario/", title: "Most expensive cities in Ontario to live in", short: "Most expensive Ontario cities",
    blurb: "Toronto tops renting, Vaughan tops owning. Why they are different lists.", tools: ["cost-of-living"] },
  { id: "col-proptax", cluster: "col", href: "/cost-of-living/property-tax-by-city/", title: "Ontario property tax by city", short: "Ontario property tax by city",
    blurb: "Rates run from 0.585% to 7.058%. Why the rate alone tells you almost nothing.", tools: ["cost-of-living"] },
  { id: "baby-cost", cluster: "baby", also: ["resp-grant"], href: "/baby/how-much-does-a-baby-cost-ontario/", title: "How much does a baby cost in Ontario?", short: "How much a baby costs",
    blurb: "About $34,942 in the first year on our defaults, and why $28,125 of it is pay you do not earn.", tools: ["baby-costs", "planner"] },
  { id: "baby-ei", cluster: "baby", href: "/baby/ei-parental-standard-vs-extended/", title: "EI parental leave: standard vs extended", short: "EI standard vs extended",
    blurb: "On $65,000, extended pays $1,100 more in total and $275 less every week.", tools: ["ei", "planner"] },
  { id: "baby-ccb", cluster: "baby", also: ["resp-grant"], href: "/baby/canada-child-benefit-explained-ontario/", title: "Canada Child Benefit explained for Ontario families", short: "Canada Child Benefit explained",
    blurb: "How the CCB and the Ontario Child Benefit shrink as income rises, and why July matters.", tools: ["ccb", "baby-costs"] },
  { id: "ret-cpp", cluster: "retire", href: "/retirement/when-to-take-cpp/", title: "When to take CPP: 60 vs 65 vs 70 in dollars", short: "When to take CPP",
    blurb: "At the maximum, $964.90, $1,507.65 or $2,140.86 a month. Where waiting breaks even, and when starting early is fine.", tools: ["cpp-when", "ret-planner"] },
  { id: "ret-rrif", cluster: "retire", href: "/retirement/rrif-minimums-explained/", title: "RRIF minimums explained", short: "RRIF minimums explained",
    blurb: "$5,280 on $100,000 at 71, $11,920 at 90. Why the percentage climbs and why not to convert early.", tools: ["rrif", "ret-planner"] },
  { id: "ret-split", cluster: "retire", href: "/retirement/pension-income-splitting/", title: "Pension income splitting in Ontario", short: "Pension income splitting",
    blurb: "A couple with $76,150 and $15,650 of income saves $4,502 a year. Who can split, and when it saves little.", tools: ["split", "ret-planner"] },
  { id: "tfsa-limit", cluster: "season", href: "/tfsa/tfsa-limit-2027/", title: "TFSA contribution limit 2027: $7,500", short: "TFSA limit 2027",
    blurb: "$7,500 of new room on January 1, the first rise in three years. What your total room is, and the two traps.", tools: ["tfsa", "rrsp-tfsa"] },
  { id: "fhsa-how", cluster: "season", href: "/fhsa/how-the-fhsa-works/", title: "FHSA in 2027: the December 31 deadline and carry-forward", short: "How the FHSA works",
    blurb: "Room starts the year you open, with no 60-day rule. Why opening before December 31 matters, and FHSA vs RRSP.", tools: ["fhsa"] },
  { id: "tax-brackets", cluster: "season", href: "/tax/ontario-tax-brackets-2027/", title: "Ontario tax brackets 2027: what you actually pay, combined", short: "Ontario tax brackets 2027",
    blurb: "One combined table, 19.05% to 53.53% with the surtax included. Then the federal and Ontario pieces.", tools: ["salary", "rrsp-refund"] },
  { id: "resp-grant", cluster: "resp", also: ["baby-cost", "baby-ccb"], href: "/resp/how-to-get-the-full-resp-grant/", title: "RESP in Ontario: how to get the full $7,200 grant", short: "How to get the full RESP grant",
    blurb: "$2,500 a year from birth grows to about $84,691 by 18. Starting at 9 on the same plan is $50,722 less, and how to catch up.", tools: ["resp"] },
  { id: "rrsp-spousal", cluster: "season", stamp: "2026 tax-season guide", year: 2026, also: ["rrsp-vs-tfsa", "ret-split", "rrsp-deadline"], href: "/rrsp/spousal-rrsp/", title: "Spousal RRSP: how it works, the 3-year rule and pension splitting", short: "Spousal RRSP",
    blurb: "You deduct, your spouse owns it. The 3-year rule that sends withdrawals back to you, and when it beats pension splitting.", tools: ["rrsp-refund"] },
];

export const guidesForTool = (toolId: string) => guides.filter((g) => g.tools.includes(toolId));

/** CRA limits page (same link the calculators cite). Plain constant so guides never import a rates file. */
export const CRA_LIMITS_URL = "https://www.canada.ca/en/revenue-agency/services/tax/registered-plans-administrators/pspa/mp-rrsp-dpsp-tfsa-limits-ympe.html";
