import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { strandF, mth1w, tvoTopics, seniorCourses, strandChips } from "../../src/lib/kids-curriculum";
import bank from "../../data/grade10-practice.json";

const pageExists = (href: string) => {
  if (/^https?:/.test(href)) return true;
  const p = href.split(/[?#]/)[0].replace(/^\/|\/$/g, "");
  return fs.existsSync(`src/pages/${p}/index.astro`) || fs.existsSync(`src/pages/${p}.astro`);
};

describe("teacher curriculum map", () => {
  const all = [...strandF, ...mth1w];
  it("every tool link points at a real page", () => {
    const hrefs = [...all.flatMap((e) => e.tools), ...tvoTopics.flatMap((t) => t.tools), ...seniorCourses.map((c) => c.tool)].map((t) => t.href);
    for (const h of hrefs) expect(pageExists(h), h).toBe(true);
  });
  it("covered expectations name a tool, uncovered ones name none", () => {
    for (const e of all) expect(e.cov === "n" ? e.tools.length === 0 : e.tools.length > 0, `${e.grade} ${e.code}`).toBe(true);
  });
  it("no expectation is listed twice", () => {
    const keys = all.map((e) => `${e.grade} ${e.code}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("TVO topics match the practice test topics", () => {
    expect(tvoTopics.map((t) => t.id)).toEqual(bank.topics.map((t) => t.id));
  });
  it("hub chips keep the v2.3 coverage counts", () => {
    const flat = strandChips(["Gr 1", "Gr 2", "Gr 3", "Gr 4", "Gr 5", "Gr 6", "Gr 7", "Gr 8"]).flatMap(([, x]) => x.map(([, c]) => c));
    expect(flat.length).toBe(31);
    expect(flat.filter((c) => c === "y").length).toBe(20);
  });
});
