# Updating rates (once a year, plus when rules change)

When: late November (CRA publishes next year's indexation), January 1 (new tax year), and whenever a federal or Ontario budget changes a rate.

1. Copy `data/rates-2026.json` to `data/rates-2027.json` and update every number from the official sources listed in its `sources` block (CRA T4032-ON general information page for the year, CRA T4127).
2. Set `checked` to today's date. This date is shown on every page ("Rates checked …").
3. Add or update the test vectors in `tests/calc/` for the new year. Work the expected numbers out from the CRA tables, not from this code.
4. Run `npm test`. If a test fails, fix the data or the formula, never the expected number (unless the official source changed it, and say so in the commit message).
5. Point the pages at the new year's file and rebuild.

Done for 2027 on 2026-12-08 (data/rates-2027.json, tests/calc/salary-2027.test.ts). Not yet known at that time, so left at their last values for the January check: CPP maximum pension for 2027, OAS/GIS for January to March 2027, the 2028 TFSA limit (set to null; pages hide it), Ontario age and pension amounts (worked out with Ontario's official 2.1% index, re-check against the 2027 TD1ON).

The 2026 file stays for the 2026 test vectors.

Old note: known 2027 changes already announced (CRA T4127, 2027 edition): base CPP employee rate drops from 4.95% to 4.75% on January 1, 2027; Ontario surtax thresholds $5,940 / $7,603; Ontario tax reduction basic amount $306; federal basic personal amount $16,879 (min $15,214). Re-check all of these against the 2027 T4032-ON before using them.

## Retirement cluster (added 2026-12-18)

The pages /cpp-when-to-take/, /rrif-minimum-withdrawal/, /pension-income-splitting/ and /retirement-planner/ read `retirement` in the rates file (CPP rules and amounts, RRIF factors, GIS/OAS, pension credit amounts) and `retirement.planner` (capital gains inclusion 0.5, default return, life expectancy, retiree spending defaults with their source labels). Re-check in January (new tax year and CPP max), and OAS/GIS each quarter. The CPP break-even ages never change unless the 0.6% / 0.7% monthly rules do.
