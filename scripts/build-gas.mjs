// Builds data/cost-of-living/gas.json from Ontario's weekly fuel price survey (regular unleaded, cents a litre).
// Source: Government of Ontario, Fuels Price Survey, Open Government Licence – Ontario.
// Usage: node scripts/build-gas.mjs <path to fueltypesall.csv>
// The CSV is at https://ontario.ca/v1/files/fuel-prices/fueltypesall.csv (it redirects to www.ontario.ca).
import fs from "node:fs";
const rows = fs.readFileSync(process.argv[2], "utf8").split(/\r?\n/).map((l) => l.split(","));
const head = rows[0];
const COLS = { ottawa: "Ottawa", toronto: ["Toronto West/Ouest", "Toronto East/Est"], windsor: "Windsor", london: "London", peterborough: "Peterborough", stcatharines: "St. Catharine's",
  sudbury: "Sudbury", sault: "Sault Saint Marie", thunderbay: "Thunder Bay", northbay: "North Bay", timmins: "Timmins", kenora: "Kenora", parrysound: "Parry Sound",
  southern: "Southern Average/Moyenne du sud de l'Ontario", northern: "Northern Average/Moyenne du nord de l'Ontario", ontario: "Ontario Average/Moyenne provinciale" };
const fuelCol = head.indexOf("Fuel Type");
const reg = rows.slice(1).filter((r) => r[fuelCol] === "Regular Unleaded Gasoline" && /^\d{4}-\d\d-\d\d$/.test(r[0])).sort((a, b) => a[0].localeCompare(b[0]));
const last = reg.slice(-4); // four latest weeks, to smooth out a single odd week
const val = (r, name) => Number(r[head.indexOf(name)]);
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const out = { source: "Government of Ontario, Fuels Price Survey: weekly average pump price of regular unleaded gasoline, cents a litre. Open Government Licence – Ontario.", url: "https://data.ontario.ca/dataset/fuels-price-survey-information",
  weeks: last.map((r) => r[0]), asOf: last[last.length - 1][0], cents: {} };
for (const [k, c] of Object.entries(COLS)) {
  const names = Array.isArray(c) ? c : [c];
  const v = last.map((r) => mean(names.map((n) => val(r, n)).filter((x) => x > 0))).filter((x) => isFinite(x) && x > 0);
  if (v.length >= 3) out.cents[k] = Math.round(mean(v) * 10) / 10;
}
fs.writeFileSync(new URL("../data/cost-of-living/gas.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(out.asOf, out.cents);
