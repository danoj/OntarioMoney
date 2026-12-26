/**
 * Retired section: the old /kids/ pages (removed 2026-12). Anything under /kids/ gets a permanent redirect to the
 * closest live page, or "410 Gone" when there is no real match, so old links, bookmarks and Google results
 * never hit a broken page. (Cloudflare's _redirects file cannot send 410, so this lives in the Worker.)
 */
const MOVED: Record<string, string> = {
  "/kids/resp-calculator/": "/resp-calculator/",
  "/kids/compound-interest-calculator/": "/compound-interest-calculator/",
  "/kids/savings-goal-calculator/": "/compound-interest-calculator/",
  "/kids/credit-card-interest-calculator/": "/debt-payoff-calculator/",
  "/kids/car-cost-calculator/": "/car-loan-calculator/",
  "/kids/buy-vs-lease-calculator/": "/car-loan-calculator/",
  "/kids/first-paycheque-calculator/": "/salary-after-tax-ontario/",
  "/kids/budget-builder/": "/cost-of-living/",
};

const GONE_HTML = `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>This page has been removed | Ontario Money</title><style>body{font:18px/1.5 system-ui,sans-serif;max-width:34rem;margin:15vh auto;padding:0 1rem;color:#14212b}a{color:#0d5c73}</style></head><body><h1>This page has been removed</h1><p>The kids' pages are no longer on Ontario Money. The calculators for adults are all still here.</p><p><a href="/">See all calculators</a></p></body></html>`;

/** A response for a retired /kids/ path, or null when the path is not one. */
export function retiredResponse(pathname: string): Response | null {
  if (pathname !== "/kids" && !pathname.startsWith("/kids/")) return null;
  const withSlash = pathname.endsWith("/") ? pathname : pathname + "/";
  const to = MOVED[withSlash];
  if (to) return new Response(null, { status: 301, headers: { location: to } });
  return new Response(GONE_HTML, { status: 410, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
