/**
 * Guide articles (first batch: RRSP). One list drives the sibling links, the "Guides" box on tool pages
 * and the guide template (src/components/GuideLayout.astro).
 *
 * Season label: these are 2026-season guides (2026 rates, deadline Mar 1, 2027). Kept as plain constants,
 * not read from a rates file, so the January 1 tax-year switch cannot change a guide's numbers by accident.
 * Seasonal update = change SEASON and the guide text, not the template.
 */
export const SEASON = { taxYear: 2026, ratesChecked: "2026-12-03", published: "2026-12-20" };

export interface Guide { id: string; href: string; title: string; short: string; blurb: string; tools: string[] }

export const guides: Guide[] = [
  { id: "rrsp-how-much", href: "/rrsp/how-much-to-contribute/", title: "How much RRSP should I contribute?", short: "How much RRSP to contribute",
    blurb: "The refund rate decides it, not a percentage of pay. What $5,000, $10,000 and $30,000 get back.", tools: ["rrsp-refund", "rrsp-tfsa"] },
  { id: "rrsp-deadline", href: "/rrsp/deadline-2027-first-60-days/", title: "RRSP deadline 2027: the first 60 days explained", short: "RRSP deadline 2027",
    blurb: "March 1, 2027 is the date. What counts for 2026, and the receipt trap.", tools: ["rrsp-refund"] },
  { id: "rrsp-vs-tfsa", href: "/rrsp/rrsp-vs-tfsa/", title: "RRSP vs TFSA at $60k, $100k and $150k salary", short: "RRSP vs TFSA by salary",
    blurb: "Which account goes first at three salaries, and why the refund rate decides it.", tools: ["rrsp-refund", "rrsp-tfsa"] },
];

export const guidesForTool = (toolId: string) => guides.filter((g) => g.tools.includes(toolId));

/** CRA limits page (same link the calculators cite). Plain constant so guides never import a rates file. */
export const CRA_LIMITS_URL = "https://www.canada.ca/en/revenue-agency/services/tax/registered-plans-administrators/pspa/mp-rrsp-dpsp-tfsa-limits-ympe.html";
