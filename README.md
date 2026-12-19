# Ontario Money

Ontario money, worked out. Seven connected Ontario money calculators at **ontariomoney.ca**.

- **Domain:** ontariomoney.ca (primary) and ontariomoney.com (to 301-redirect to .ca). Registered at Webnames on Dec 3, 2026, auto-renew on, expires around **Dec 3, 2027**.
- **Hosting:** Cloudflare Workers (static assets, free tier), deployed from GitHub. Build command `npm run build`, deploy command `npx wrangler deploy`. Settings live in `wrangler.jsonc` (serves `dist/`). `public/_redirects` holds the 301 redirects. Then point ontariomoney.ca at it from the Worker's Domains settings.
- **Stack:** Astro (static output), plain CSS design library, hand-built SVG charts, Vitest. One small Worker (`src/worker/`) runs only the suggestion board (`/api/*`, `/admin/`), storing in Cloudflare D1 (`ontariomoney-suggestions`). No login for visitors.
- **Suggestion board (plan v2.2 §16):** form + upvotes on the home page and the 8 adult tools, never on `/kids/`. Nothing shows until approved at https://ontariomoney.ca/admin/ (locked by Cloudflare Access, or the `ADMIN_PASSWORD` Worker secret if Access is not set up). Tables are created automatically.
- **Analytics:** Cloudflare Web Analytics (free, cookieless), switched on in the Cloudflare dashboard with automatic setup, so there is no snippet in the code.

## Run it on your computer

```sh
npm install
npm run dev      # http://localhost:4321
npm test         # maths tests
npm run build    # static site in dist/
```

## Where things live

| What | Where |
|---|---|
| Rates for each tax year, keyed by province | `data/rates-2026.json` |
| The maths (pure functions, one file per tool) | `src/lib/calc/` |
| Tests (one file per tool, CI fails if any fails) | `tests/calc/` |
| Pages | `src/pages/` |
| Design library (tokens, components, guide) | `src/styles/`, `design/DESIGN.md` |
| Approved design mockup | `design/mockup/` |

No rate is typed into a page or component. Every number comes from the rates file, so the site can't disagree with itself.

## Updating rates

Edit the JSON, change the `checked` date (shown on every page), re-run the tests. Full checklist: [docs/RATES-UPDATE.md](docs/RATES-UPDATE.md).

## Status

- **Page 1, Salary after tax (Ontario):** built. 2026 rates checked against CRA T4032-ON on Dec 3, 2026. All build-plan test figures pass.
- **To do, Pages 2–7:** RRSP vs TFSA, TFSA room tracker, rent vs buy, affordability, mortgage payment + closing costs, land transfer tax. Also: shared profile flows between pages, 2027 rates when CRA confirms them, analytics (Plausible or Umami), Search Console, hosting + DNS.
- **Not in scope yet (Phase 2):** other provinces and the province selector, Quebec, live mortgage rates, login, paywall.

## Page review checker

`npm run build` then `npm run review` checks every finished page (title/description length, sitemap, links, FAQ and app markup, "read more" fade rules, Canadian spelling, claims wording, reading level). It fails only on NEW must-fix problems; older ones are listed in `scripts/review/baseline.json`. Settings are in plain words in `scripts/review/rules.json`. Add `-- --report` for a full list in `review-report.md`. It runs on every pull request.
