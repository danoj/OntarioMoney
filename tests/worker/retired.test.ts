import { describe, it, expect } from "vitest";
import { retiredResponse } from "../../src/worker/retired";

describe("retired /kids/ paths", () => {
  it("ignores every other path", () => {
    for (const p of ["/", "/resp-calculator/", "/kidsfoo/", "/baby/"]) expect(retiredResponse(p)).toBeNull();
  });
  it("redirects pages that have a live equivalent (with or without the slash)", () => {
    for (const [from, to] of [["/kids/resp-calculator/", "/resp-calculator/"], ["/kids/car-cost-calculator", "/car-loan-calculator/"], ["/kids/first-paycheque-calculator/", "/salary-after-tax-ontario/"]]) {
      const r = retiredResponse(from)!;
      expect(r.status).toBe(301);
      expect(r.headers.get("location")).toBe(to);
    }
  });
  it("answers 410 Gone for everything else under /kids/", async () => {
    for (const p of ["/kids/", "/kids", "/kids/teachers/", "/kids/grade-10-financial-literacy-test/", "/kids/anything/else"]) {
      const r = retiredResponse(p)!;
      expect(r.status).toBe(410);
      expect(await r.text()).toContain("removed");
    }
  });
});
