import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { pricedCities, cheapestToRent, cheapestToOwn, dearestToRent, dearestToOwn, bigCityTax } from "../src/lib/col-guides";

// The cost-of-living guides quote figures from the approved drafts (checked Dec 20, 2026). The tables and
// charts are built from the engine; this test pins the engine to the draft figures, so if the city data
// refreshes the guide text has to be updated on purpose.
const rent: Record<string, [number, number]> = { // total/mo, 2-bed rent
  Windsor: [3810, 1851], "St Catharines": [3865, 1889], Brantford: [3900, 1944], London: [3962, 1994], Oshawa: [4005, 2015], Hamilton: [4009, 2075],
  Kitchener: [4011, 2065], "Greater Sudbury": [4059, 2100], Waterloo: [4238, 2292], Kingston: [4270, 2260], Brampton: [4298, 2338], Guelph: [4356, 2290],
  Mississauga: [4372, 2412], Burlington: [4434, 2428], Ottawa: [4446, 2462], Barrie: [4458, 2430], Vaughan: [4469, 2458], Oakville: [4741, 2735], Toronto: [4937, 2965] };
const own: Record<string, [number, number, number, number]> = { // total/mo, price, mortgage, tax
  "Greater Sudbury": [5639, 593000, 2597, 433], "St Catharines": [5812, 630000, 2759, 396], Kingston: [5905, 636000, 2785, 424], London: [5910, 641000, 2807, 445],
  Windsor: [5957, 669000, 2930, 354], Kitchener: [6290, 723000, 3166, 419], Brantford: [6382, 740000, 3240, 413], Waterloo: [6403, 723000, 3166, 532],
  Ottawa: [6410, 735000, 3219, 438], Barrie: [6928, 809000, 3543, 527], Oshawa: [6980, 823000, 3604, 544], Hamilton: [7081, 847000, 3709, 576],
  Guelph: [7193, 850000, 3722, 541], Brampton: [7883, 975000, 4270, 684], Burlington: [7960, 998000, 4370, 596], Mississauga: [7997, 1016000, 4449, 585],
  Toronto: [8291, 1103000, 4830, 414], Oakville: [9438, 1244000, 5447, 792], Vaughan: [9662, 1302000, 5701, 709] };
const taxRows: Record<string, [string, number, number | null, number | null]> = { // rate %, tax on $400,000, price, rate x price
  Markham: ["0.700", 2801, null, null], Vaughan: ["0.734", 2935, 1302000, 9557], Toronto: ["0.754", 3016, 1103000, 8317], Oakville: ["0.835", 3338, 1244000, 10387],
  Burlington: ["0.969", 3875, 998000, 9671], Mississauga: ["1.034", 4136, 1016000, 10505], Ottawa: ["1.200", 4802, 735000, 8820], Brampton: ["1.201", 4802, 975000, 11710],
  Kitchener: ["1.357", 5427, 723000, 9811], Hamilton: ["1.359", 5436, 847000, 11511], Waterloo: ["1.365", 5462, 723000, 9869], Guelph: ["1.398", 5591, 850000, 11883],
  Barrie: ["1.412", 5647, 809000, 11423], Kingston: ["1.496", 5985, 636000, 9515], Oshawa: ["1.524", 6096, 823000, 12543], London: ["1.676", 6706, 641000, 10743],
  "Greater Sudbury": ["1.756", 7026, 593000, 10413], "Thunder Bay": ["1.834", 7336, null, null], Windsor: ["2.095", 8381, 669000, 14016] };

// Estimated 2016 assessed value of an average-sized house (FIR residential assessment / households, house-type and size factors), as the city pages use it.
// Not in the drafts: pinned here so the guide column always equals the city-page calculation (Windsor and Toronto match the draft's prose).
const assessed: Record<string, number> = { Markham: 1265849, Vaughan: 1159929, Toronto: 658839, Oakville: 1138256, Burlington: 738086, Mississauga: 679464, Ottawa: 438116, Brampton: 683786,
  Kitchener: 370442, Hamilton: 508725, Waterloo: 467317, Guelph: 464175, Barrie: 448339, Kingston: 339790, Oshawa: 428763, London: 318653, "Greater Sudbury": 295702, "Thunder Bay": 273276, Windsor: 202826 };

describe("cost-of-living guide figures match the approved drafts", () => {
  const rows = pricedCities();
  it("19 priced cities", () => expect(rows.length).toBe(19));
  for (const r of rows) {
    it(`${r.name}: rent and own`, () => {
      expect([r.rentTotal, r.rent2bed]).toEqual(rent[r.name]);
      expect([r.ownTotal, r.price, r.mortgage, r.tax]).toEqual(own[r.name]);
    });
  }
  it("rankings", () => {
    expect(cheapestToRent().map((r) => r.name)).toEqual(["Windsor", "St Catharines", "Brantford", "London", "Oshawa", "Hamilton", "Kitchener", "Greater Sudbury", "Waterloo", "Kingston"]);
    expect(cheapestToOwn().map((r) => r.name)).toEqual(["Greater Sudbury", "St Catharines", "Kingston", "London", "Windsor", "Kitchener", "Brantford", "Waterloo", "Ottawa", "Barrie"]);
    expect(dearestToRent().map((r) => r.name)).toEqual(["Toronto", "Oakville", "Vaughan", "Barrie", "Ottawa", "Burlington", "Mississauga", "Guelph", "Brampton", "Kingston"]);
    expect(dearestToOwn().map((r) => r.name)).toEqual(["Vaughan", "Oakville", "Toronto", "Mississauga", "Burlington", "Brampton", "Guelph", "Hamilton", "Oshawa", "Barrie"]);
  });
  const big = bigCityTax();
  it("property tax table", () => {
    expect(big.length).toBe(19);
    for (const r of big) { expect([(r.rate * 100).toFixed(3), r.tax400, r.price, r.illustrative]).toEqual(taxRows[r.name]); expect(r.assessed).toBe(assessed[r.name]); }
    expect(big.find((r) => r.name === "Windsor")!.actual).toBe(4250);
    expect(big.find((r) => r.name === "Toronto")!.actual).toBe(4968);
  });
  it("answer-box and prose figures appear on the pages", () => {
    const a = readFileSync("src/pages/cost-of-living/cheapest-places-ontario/index.astro", "utf8");
    for (const t of ["$3,810", "$3,865", "$3,900", "$5,639", "$5,812", "$5,905", "$5,910", "$5,957", "$4,937", "$8,291", "$1,580"]) expect(a).toContain(t);
    const b = readFileSync("src/pages/cost-of-living/most-expensive-cities-ontario/index.astro", "utf8");
    for (const t of ["$4,937", "$4,741", "$9,662", "$9,438", "$8,291", "$4,023", "$48,276", "$1,127", "$5,193"]) expect(b).toContain(t);
    const c = readFileSync("src/pages/cost-of-living/property-tax-by-city/index.astro", "utf8");
    for (const t of ["0.585%", "7.058%", "1.414%", "$14,016", "$8,317", "$4,250", "$4,968", "$5,365"]) expect(c).toContain(t);
  });
});
