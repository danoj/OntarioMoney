// Builds data/cost-of-living/fir-<year>.json from Ontario's Financial Information Return (FIR) open data.
// Source: Ministry of Municipal Affairs and Housing, Open Government Licence – Ontario.
// Usage: node scripts/build-fir.mjs <path to fir_data_YYYY.csv> <year>
// The CSV zips are at https://efis.fma.csc.gov.on.ca/fir/MultiYearReport/MYCIndex.html (fir_data_<year>.zip).
import fs from "node:fs";
import readline from "node:readline";

const [csvPath, yearArg] = process.argv.slice(2);
if (!csvPath || !yearArg) { console.error("usage: node scripts/build-fir.mjs <csv> <year>"); process.exit(1); }
const year = Number(yearArg);

// The datapoints we use (FIR Schedule 02 declaration, Schedule 26A residential line).
const WANT = {
  "slc.02X.L0040.C01.01": "households",
  "slc.02X.L0041.C01.01": "population",
  "slc.26A.L0010.C01.02": "asmt",   // residential taxable assessment (weighted & discounted CVA): the rate base
  "slc.26A.L0010.C01.03": "total",  // residential total taxes: municipal + upper tier + education
  "slc.26A.L0010.C01.04": "muni",   // municipal (lower / single tier)
  "slc.26A.L0010.C01.05": "upper",  // upper tier (county / region)
  "slc.26A.L0010.C01.06": "edu",    // education
};

function splitCsv(line) {
  const out = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur); return out;
}

const KIND = { C: "City", T: "Town", Tp: "Township", M: "Municipality", V: "Village", County: "County", ST: "Separated town", D: "District municipality", R: "Region", Co: "County", UCo: "United counties" };
const MSO = { 11: "Central", 12: "Eastern", 13: "Northeastern", 14: "Northwestern", 15: "Western" };

const rows = new Map(); // munid -> record
const rl = readline.createInterface({ input: fs.createReadStream(csvPath, { encoding: "latin1" }), crlfDelay: Infinity });
let header = null; let idx = {};
for await (const line of rl) {
  if (!header) { header = splitCsv(line); header.forEach((h, i) => (idx[h] = i)); continue; }
  if (!line) continue;
  // Cheap pre-filter: only parse lines for the datapoints we need.
  if (!line.includes("slc.02X.L004") && !line.includes("slc.26A.L0010.C01.0")) continue;
  const f = splitCsv(line);
  const slc = f[idx.SLC];
  const key = WANT[slc]; if (!key) continue;
  const id = f[idx.MUNID].trim();
  let r = rows.get(id);
  if (!r) {
    r = { id, rawName: f[idx.MUNICIPALITY_DESC].trim(), tier: f[idx.TIER_CODE], mso: Number(f[idx.MSO_NUMBER]), utNumber: f[idx.UT_NUMBER].trim(), updated: f[idx.LAST_UPDATE_DATE] };
    rows.set(id, r);
  }
  r[key] = Number(String(f[idx.AMOUNT]).trim());
}

const clean = (raw) => {
  const parts = raw.split(/\s+/); const last = parts[parts.length - 1];
  if (KIND[last] && parts.length > 1) return { name: parts.slice(0, -1).join(" "), kind: KIND[last] };
  return { name: raw, kind: "Municipality" };
};
const slugify = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and").replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Upper tiers, by upper-tier number.
const uppers = new Map();
for (const r of rows.values()) if (r.tier === "UT") uppers.set(r.utNumber, clean(r.rawName).name);

const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
const list = [];
for (const r of rows.values()) {
  if (r.tier === "UT") continue;
  if (!(r.asmt > 0) || !(r.total > 0)) continue; // no residential levy on file
  const { name, kind } = clean(r.rawName);
  list.push({
    id: r.id, name, kind, slug: slugify(name), tier: r.tier,
    region: MSO[r.mso] || "", upperTier: r.tier === "LT" ? uppers.get(r.utNumber) || null : null,
    population: r.population || null, households: r.households || null,
    assessment: Math.round(r.asmt), taxes: Math.round(r.total),
    rate: round(r.total / r.asmt, 6),
    split: { municipal: round((r.muni || 0) / r.asmt, 6), upper: round((r.upper || 0) / r.asmt, 6), education: round((r.edu || 0) / r.asmt, 6) },
    updated: r.updated,
  });
}
list.sort((a, b) => a.name.localeCompare(b.name));
// Slugs must be unique: add the kind, then the id, only where two municipalities share a name.
const count = {}; list.forEach((m) => (count[m.slug] = (count[m.slug] || 0) + 1));
for (const m of list) if (count[m.slug] > 1) m.slug = `${m.slug}-${slugify(m.upperTier || m.kind)}`;
const seen = new Set(); for (const m of list) { if (seen.has(m.slug)) m.slug += "-" + m.id; seen.add(m.slug); }

const out = {
  year,
  source: "Ontario Ministry of Municipal Affairs and Housing, Financial Information Return (FIR) Schedule 26A, residential class. Open Government Licence – Ontario.",
  url: "https://efis.fma.csc.gov.on.ca/fir/MultiYearReport/MYCIndex.html",
  note: "rate = residential taxes levied (municipal + upper tier + education) / residential taxable assessment. Assessments are 2016 MPAC values, frozen.",
  built: new Date().toISOString().slice(0, 10),
  count: list.length,
  municipalities: list,
};
const dir = new URL("../data/cost-of-living/", import.meta.url);
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(new URL(`fir-${year}.json`, dir), JSON.stringify(out, null, 1) + "\n");
console.log(`fir-${year}.json: ${list.length} municipalities`);
