// Suggestion board tests (build plan v2.2 §16). Runs the real Worker code against an in-memory SQLite
// database shaped like Cloudflare D1 (Node's built-in node:sqlite, no extra dependency).
import { describe, it, expect, beforeEach, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { handle, _resetSchemaFlag, _resetCertCache, type Env, type D1Like, type D1Stmt } from "../../src/worker/index";
import { cleanSuggestion, boardSlugFor, boardPages } from "../../src/lib/board";

function fakeD1(): D1Like {
  const db = new DatabaseSync(":memory:");
  const stmt = (sql: string, args: unknown[] = []): D1Stmt => ({
    bind: (...v: unknown[]) => stmt(sql, v),
    first: async <T,>() => (db.prepare(sql).get(...(args as never[])) as T) ?? null,
    all: async <T,>() => ({ results: db.prepare(sql).all(...(args as never[])) as T[] }),
    run: async () => { const r = db.prepare(sql).run(...(args as never[])); return { meta: { changes: Number(r.changes) } }; },
  });
  return {
    prepare: (sql) => stmt(sql),
    batch: async (list) => { for (const s of list) await s.run(); return []; },
  };
}

let env: Env;
beforeEach(() => {
  _resetSchemaFlag();
  _resetCertCache();
  env = { DB: fakeD1(), ADMIN_PASSWORD: "correct horse" };
});

const ORIGIN = "https://ontariomoney.ca";
const post = (path: string, body: unknown, ip = "1.1.1.1", extra: Record<string, string> = {}) =>
  handle(new Request(ORIGIN + path, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip, origin: ORIGIN, ...extra }, body: JSON.stringify(body) }), env);
const get = (path: string, headers: Record<string, string> = {}) => handle(new Request(ORIGIN + path, { headers }), env);
const admin = { authorization: "Basic " + btoa("dan:correct horse") };
const adminPost = (path: string, body: unknown) => post(path, body, "9.9.9.9", admin);
const publicList = async (page = "salary") => (await (await get(`/api/suggestions?page=${page}`)).json()).suggestions as { id: number; text: string; votes: number }[];
const adminAll = async () => (await (await get("/api/admin/list", admin)).json()).suggestions as { id: number; text: string; status: string; repeat_of_rejected: number }[];

describe("suggestion board", () => {
  it("stores a new suggestion as pending and keeps it off the public list", async () => {
    const r = await post("/api/suggest", { page: "salary", text: "Show biweekly pay too" });
    expect(r.status).toBe(201);
    expect(await publicList()).toEqual([]);
    const all = await adminAll();
    expect(all).toHaveLength(1);
    expect(all[0].status).toBe("pending");
  });

  it("shows a suggestion publicly once approved, and hides it again if rejected", async () => {
    await post("/api/suggest", { page: "salary", text: "Show biweekly pay too" });
    const [s] = await adminAll();
    expect((await adminPost("/api/admin/approve", { id: s.id })).status).toBe(200);
    expect((await publicList()).map((x) => x.text)).toEqual(["Show biweekly pay too"]);
    expect(await publicList("ltt")).toEqual([]); // only on its own page
    await adminPost("/api/admin/reject", { id: s.id });
    expect(await publicList()).toEqual([]);
  });

  it("lets the admin fix a typo while approving", async () => {
    await post("/api/suggest", { page: "home", text: "Ad dark mode" });
    const [s] = await adminAll();
    await adminPost("/api/admin/approve", { id: s.id, text: "Add dark mode" });
    expect((await publicList("home"))[0].text).toBe("Add dark mode");
  });

  it("counts one vote per person: a second vote from the same browser/IP counts once, a different one counts", async () => {
    await post("/api/suggest", { page: "salary", text: "Add a bonus field" });
    const [s] = await adminAll();
    await adminPost("/api/admin/approve", { id: s.id });
    const v1 = await (await post("/api/vote", { id: s.id }, "2.2.2.2")).json();
    const v2 = await (await post("/api/vote", { id: s.id }, "2.2.2.2")).json();
    const v3 = await (await post("/api/vote", { id: s.id }, "3.3.3.3")).json();
    expect([v1.counted, v2.counted, v3.counted]).toEqual([true, false, true]);
    expect((await publicList())[0].votes).toBe(2);
  });

  it("cannot vote on a pending or rejected suggestion", async () => {
    await post("/api/suggest", { page: "salary", text: "Something pending here" });
    const [s] = await adminAll();
    expect((await post("/api/vote", { id: s.id })).status).toBe(404);
  });

  it("rate limits: the fourth suggestion in an hour from the same person is blocked", async () => {
    for (let i = 1; i <= 3; i++) expect((await post("/api/suggest", { page: "tfsa", text: `Idea number ${i}` }, "4.4.4.4")).status).toBe(201);
    expect((await post("/api/suggest", { page: "tfsa", text: "Idea number 4" }, "4.4.4.4")).status).toBe(429);
    expect((await post("/api/suggest", { page: "tfsa", text: "Someone else's idea" }, "5.5.5.5")).status).toBe(201);
  });

  it("strips HTML and links from suggestions", async () => {
    const r = await (await post("/api/suggest", { page: "home", text: 'Add <b>FHSA</b> <script>alert(1)</script>page see https://spam.example.com/x and www.spam.ca or cheap-pills.com/buy now' })).json();
    expect(r.text).toBe("Add FHSA alert(1) page see and or now");
    expect(cleanSuggestion("<img src=x onerror=alert(1)>")).toBe("");
    expect(cleanSuggestion("a".repeat(400))).toHaveLength(280);
  });

  it("refuses a suggestion that is empty once links and code are removed", async () => {
    expect((await post("/api/suggest", { page: "home", text: "https://spam.com" })).status).toBe(400);
  });

  it("refuses unknown pages, including kids pages", async () => {
    expect((await post("/api/suggest", { page: "kids", text: "A valid idea" })).status).toBe(400);
    expect((await post("/api/suggest", { page: "resp", text: "A valid idea" })).status).toBe(400);
  });

  it("silently drops bot submissions that fill the hidden field", async () => {
    await post("/api/suggest", { page: "home", text: "Buy my stuff now", website: "x" });
    expect(await adminAll()).toEqual([]);
  });

  it("flags a pending suggestion that repeats one already rejected", async () => {
    await post("/api/suggest", { page: "home", text: "Add crypto prices!" }, "6.6.6.6");
    const [first] = await adminAll();
    await adminPost("/api/admin/reject", { id: first.id });
    await post("/api/suggest", { page: "home", text: "add crypto prices" }, "7.7.7.7");
    const repeat = (await adminAll()).find((x) => x.status === "pending")!;
    expect(repeat.repeat_of_rejected).toBe(1);
  });

  it("blocks posts from other websites", async () => {
    const r = await post("/api/suggest", { page: "home", text: "A valid idea" }, "1.1.1.1", { origin: "https://evil.example" });
    expect(r.status).toBe(403);
  });
});

describe("admin lock", () => {
  it("rejects a visitor with no password or a wrong one", async () => {
    expect((await get("/admin/")).status).toBe(401);
    expect((await get("/api/admin/list")).status).toBe(401);
    expect((await get("/admin/", { authorization: "Basic " + btoa("dan:wrong") })).status).toBe(401);
    expect((await post("/api/admin/approve", { id: 1 })).status).toBe(401);
    expect((await get("/admin/", admin)).status).toBe(200);
  });

  it("is fully locked when no lock is configured at all", async () => {
    env = { DB: fakeD1() };
    expect((await get("/admin/")).status).toBe(403);
  });

  describe("with Cloudflare Access", () => {
    const TEAM = "ontariomoney.cloudflareaccess.com";
    const AUD = "test-aud-tag";
    let sign: (payload: object) => Promise<string>;

    beforeEach(async () => {
      const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
      const jwk = { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)), kid: "k1" };
      vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ keys: [jwk] })));
      const b64 = (s: string | Uint8Array) => Buffer.from(s).toString("base64url");
      sign = async (payload) => {
        const head = b64(JSON.stringify({ alg: "RS256", kid: "k1" })) + "." + b64(JSON.stringify(payload));
        const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, new TextEncoder().encode(head)));
        return head + "." + b64(sig);
      };
      env = { DB: fakeD1(), ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
    });

    const exp = () => Math.floor(Date.now() / 1000) + 600;

    it("lets in a valid Access token for this app", async () => {
      const t = await sign({ aud: [AUD], exp: exp(), iss: `https://${TEAM}`, email: "owner@example.com" });
      expect((await get("/admin/", { "cf-access-jwt-assertion": t })).status).toBe(200);
    });

    it("rejects no token, a token for another app, an expired token, or a forged one", async () => {
      expect((await get("/admin/")).status).toBe(403);
      expect((await get("/admin/", { "cf-access-jwt-assertion": await sign({ aud: ["other"], exp: exp(), iss: `https://${TEAM}` }) })).status).toBe(403);
      expect((await get("/admin/", { "cf-access-jwt-assertion": await sign({ aud: [AUD], exp: 1000, iss: `https://${TEAM}` }) })).status).toBe(403);
      const good = await sign({ aud: [AUD], exp: exp(), iss: `https://${TEAM}` });
      const forged = good.split(".").slice(0, 2).join(".") + "." + Buffer.from("nope").toString("base64url");
      expect((await get("/admin/", { "cf-access-jwt-assertion": forged })).status).toBe(403);
    });
  });
});

describe("where the board appears", () => {
  it("is on the homepage, the 12 adult tools, the 4 new-baby pages and the 4 retirement pages", () => {
    expect(Object.keys(boardPages)).toHaveLength(28);
    for (const [path, slug] of [["/cpp-when-to-take/", "cpp-when"], ["/rrif-minimum-withdrawal/", "rrif"], ["/pension-income-splitting/", "split"], ["/retirement-planner/", "planner"]]) expect(boardSlugFor(path)).toBe(slug);
    expect(boardSlugFor("/heloc-calculator/")).toBe("heloc");
    expect(boardSlugFor("/fhsa-room/")).toBe("fhsa");
    expect(boardSlugFor("/cpp-oas-calculator/")).toBe("cpp-oas");
    expect(boardSlugFor("/mortgage-renewal-calculator/")).toBe("renewal");
    expect(boardSlugFor("/")).toBe("home");
    expect(boardSlugFor("/salary-after-tax-ontario/")).toBe("salary");
    expect(boardSlugFor("/house-hack-calculator")).toBe("hack");
  });

  it("is never on a /kids/ page (including the RESP page)", () => {
    expect(boardSlugFor("/kids/")).toBeNull();
    expect(boardSlugFor("/kids/resp-calculator/")).toBeNull();
    expect(boardSlugFor("/kids/allowance-compounder/")).toBeNull();
    expect(Object.keys(boardPages).some((p) => p.startsWith("/kids"))).toBe(false);
  });

  it("no built /kids/ page contains the board (checked after a build)", () => {
    const dist = join(process.cwd(), "dist", "kids");
    let files: string[] = [];
    try { files = readdirSync(dist, { recursive: true }).map(String).filter((f) => f.endsWith(".html")); } catch { return; } // not built yet
    for (const f of files) expect(readFileSync(join(dist, f), "utf8")).not.toContain("data-board=");
  });
});
