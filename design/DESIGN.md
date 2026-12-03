# Ontario Money design library (v0.1 draft, 2026-12-03)

Status: **draft, awaiting Daniel's approval.** Do not change tokens or components without asking him.

Live review page: https://claude.ai/artifact/35sPvLpVBvERba6s2cqWsK (tabs: Page 1 mockup, Design library).

## Files
- `tokens.css` — every colour, font, size, space and radius. Two layers:
  - **Brand layer** (`--brand*`): the only thing a sister site changes (see `[data-site="sister"]` example).
  - **System layer**: neutrals, the "keep" green, status colours, chart series, type, spacing. Shared by every site.
- `components.css` — all `om-` building blocks. Uses tokens only, never raw colours.
- `mockup/` — review page sources (`page.html`, `app.js`, `review.css`) and `build.sh`, which assembles `ontario-money-design.html`. `app.js` holds a mockup estimate only; the real engine goes in `src/lib/calc/` with tests.

## Principles
1. Page title is the question. First thing read is the answer, as a sentence.
2. Live update, no Calculate button.
3. Date + source stamp sits inside the answer card, not the footer.
4. One chart per page, directly labelled, with a text version (`<desc>`, table or sentence).
5. Every tool has a "What would change this" panel and pre-filled next-step cards.
6. Calm: white space, one brand colour, no pop-ups, nothing shifts on load (ad and partner slots have reserved heights).
7. No login, no email gate for a result. Profile in localStorage `ontario-money-profile-v1`.

## Colour rules
- Brand "Lake" `--brand` for links, buttons, focus. Nothing else.
- `--keep` green always means money you keep, on every page.
- Chart series `--s1`…`--s5`, fixed order, validated for colour-blind readers (light and dark):
  1 keep · 2 federal tax · 3 provincial tax · 4 CPP · 5 EI. Other pages reuse slots in order; never cycle, never invent a 6th hue (fold into "Other").
- Status (`--good`, `--warn`, `--bad`) only for notes/warnings, always with an icon + words. Never a chart series.

## Type
- Display / headings / big numbers: Schibsted Grotesk 600–800.
- Body: Public Sans 400–700.
- Worksheet ("How we got this"): IBM Plex Mono.
- Production: self-host the three families (woff2 subsets, `font-display: swap`); Google Fonts is for the review page only.
- Large display numbers use proportional figures; tables use `tabular-nums`.

## Page template (order is fixed)
Header → question (H1) → inputs (left, sticky desktop / first on mobile) → answer card with stamp (pinned bar on mobile once scrolled past) → key numbers → partner slot → the one chart → what would change this → ad slot → extras (compare, tracker) → how we got this → next-step cards → optional notify-me → explainer + FAQ (300–500 words) → footer "Estimate, not advice".

## Chart per page
| Page | Chart |
|---|---|
| Salary after tax | Donut, with "every $100" grid as an alternate view |
| RRSP vs TFSA | Two growth lines + break-even marker |
| TFSA room | Room waterfall |
| Rent vs buy | Two wealth lines, crossover marked |
| Affordability | GDS/TDS bars vs 39%/44% caps |
| Mortgage payment | Principal vs interest area |
| Land transfer tax | Bracket bars |

## Performance / SEO / accessibility targets
LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 on mobile. Answer is real text. FAQPage + SoftwareApplication schema. Tap targets ≥ 44px, keyboard sliders, visible focus, WCAG 2.2 AA contrast in both themes, `prefers-reduced-motion` respected.

## Proposed (needs Daniel's OK)
- Stack: Astro, static output.
- Styling: these plain CSS files (no Tailwind).
- Charts: small hand-built SVG components instead of a chart library (the plan suggested Recharts or Chart.js). Smaller and faster for donut/bars/lines; one shared style.
