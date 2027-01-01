import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// Every page must use the current tax year's rates file. Merges from main can quietly bring back
// an import of last year's file, so this fails the build if one slips in.
const CURRENT = "rates-2027.json";
const ALLOWED_OLD = new Set(["src/lib/refund-years.ts"]); // offers both tax years on purpose

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
}

describe("rates file year", () => {
  it(`all imports of a rates file use ${CURRENT}`, () => {
    const bad = files("src").filter((f) => /\.(ts|astro)$/.test(f) && !ALLOWED_OLD.has(f))
      .filter((f) => /from\s+"[^"]*data\/rates-(?!2027)\d{4}\.json"/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});
