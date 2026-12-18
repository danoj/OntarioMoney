import { describe, it, expect } from "vitest";
import { pickCity } from "../src/lib/where";
import { handle } from "../src/worker/index";

const cands = [{ slug: "toronto", name: "Toronto" }, { slug: "kitchener", name: "Kitchener" }, { slug: "ottawa", name: "Ottawa" }, { slug: "armour", name: "Armour" }];
const on = (city: string | null, lat: number | null, lon: number | null) => ({ country: "CA", region: "Ontario", city, lat, lon });

describe("starting city from approximate location", () => {
  it("uses the visitor's own city when we have it", () => expect(pickCity(on("Armour", 45, -79), cands)).toBe("armour"));
  it("otherwise the nearest larger city", () => expect(pickCity(on("Scarborough", 43.77, -79.23), cands)).toBe("toronto"));
  it("is null outside Ontario, without a location, or with none at all", () => {
    expect(pickCity({ country: "US", region: "Texas", city: "Austin", lat: 30, lon: -97 }, cands)).toBeNull();
    expect(pickCity({ country: "CA", region: "Quebec", city: "Montréal", lat: 45.5, lon: -73.6 }, cands)).toBeNull();
    expect(pickCity(on("Nowhere", null, null), cands)).toBeNull();
    expect(pickCity(null, cands)).toBeNull();
  });
});

describe("/api/where", () => {
  it("passes on what Cloudflare knows and is never cached", async () => {
    const req = new Request("https://ontariomoney.ca/api/where") as Request & { cf?: unknown };
    Object.defineProperty(req, "cf", { value: { country: "CA", region: "Ontario", city: "Kitchener", latitude: "43.45", longitude: "-80.49" } });
    const res = await handle(req, {} as never);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ country: "CA", region: "Ontario", city: "Kitchener", lat: 43.45, lon: -80.49 });
  });
  it("answers with empty values when there is no location", async () => {
    const res = await handle(new Request("https://ontariomoney.ca/api/where"), {} as never);
    expect(await res.json()).toEqual({ country: null, region: null, city: null, lat: null, lon: null });
  });
});
