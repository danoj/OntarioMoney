/**
 * Ontario Money Worker.
 * Everything is the static site from ./dist, except the suggestion board (build plan v2.2 §16):
 *   POST /api/suggest            visitor sends a suggestion (stored as pending, never shown until approved)
 *   POST /api/vote               upvote an approved suggestion (one per browser + one per hashed IP)
 *   GET  /api/suggestions?page=  approved suggestions for one page
 *   GET  /admin/                 Daniel's approval page (locked, see adminAuth)
 *   GET  /media/<key>          kids videos etc. from R2 (binding MEDIA), with Range support
 *   GET  /api/admin/list, POST /api/admin/approve|reject   (locked)
 * Storage: Cloudflare D1 (binding DB). No names, emails or cookies are collected.
 */
import { retiredResponse } from "./retired";
import { cleanSuggestion, isBoardSlug, normalizeForMatch, boardPageNames, MIN_LEN, MAX_PER_HOUR } from "../lib/board";
import { adminPage } from "./admin-page";
import { serveMedia, type R2BucketLike } from "./media";

// ---- Minimal Cloudflare types (no extra dependency) ----
export interface D1Result<T = unknown> { results?: T[]; meta?: { changes?: number } }
export interface D1Stmt {
  bind(...v: unknown[]): D1Stmt;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}
export interface D1Like { prepare(sql: string): D1Stmt; batch(s: D1Stmt[]): Promise<unknown>; exec?(sql: string): Promise<unknown> }
export interface Env {
  DB: D1Like;
  ASSETS?: { fetch(r: Request): Promise<Response> };
  /** Cloudflare Access team domain, e.g. "ontariomoney.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN?: string;
  /** Cloudflare Access application audience tag. */
  ACCESS_AUD?: string;
  /** Fallback lock if Access is not set up: a secret password (set as a Worker secret). */
  ADMIN_PASSWORD?: string;
  /** R2 bucket "ontariomoney-media": kids videos, captions and posters, served at /media/*. */
  MEDIA?: R2BucketLike;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS suggestions (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     page TEXT NOT NULL,
     text TEXT NOT NULL,
     norm TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pending',
     votes INTEGER NOT NULL DEFAULT 0,
     submitter TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     decided_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_sugg_page ON suggestions(page, status)`,
  `CREATE INDEX IF NOT EXISTS idx_sugg_submitter ON suggestions(submitter, created_at)`,
  `CREATE TABLE IF NOT EXISTS votes (
     suggestion_id INTEGER NOT NULL,
     voter TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (suggestion_id, voter))`,
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
];

let ready: Promise<void> | null = null;
/** Creates the tables on first use (no separate migration step needed). */
function ensureSchema(db: D1Like): Promise<void> {
  if (!ready) ready = db.batch(SCHEMA.map((s) => db.prepare(s))).then(() => undefined).catch((e) => { ready = null; throw e; });
  return ready;
}
/** Test hook: forget that the schema was created (each test uses a fresh database). */
export const _resetSchemaFlag = () => { ready = null; };

const now = () => Math.floor(Date.now() / 1000);
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A random salt made once and kept in the database, so raw IPs are never stored. */
async function salt(db: D1Like): Promise<string> {
  const row = await db.prepare("SELECT v FROM meta WHERE k = 'salt'").first<{ v: string }>();
  if (row) return row.v;
  const fresh = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  await db.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('salt', ?)").bind(fresh).run();
  const again = await db.prepare("SELECT v FROM meta WHERE k = 'salt'").first<{ v: string }>();
  return again!.v;
}
const clientIp = (req: Request) => req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
async function personHash(req: Request, db: D1Like) { return sha256((await salt(db)) + "|" + clientIp(req)); }

async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  if (!(req.headers.get("content-type") || "").includes("application/json")) return null;
  try { const b = await req.json(); return b && typeof b === "object" ? (b as Record<string, unknown>) : null; } catch { return null; }
}
/** Writes must come from our own pages (blocks other sites posting on a visitor's behalf). */
function sameOrigin(req: Request): boolean {
  const o = req.headers.get("origin");
  if (!o) return true; // non-browser clients
  try { return new URL(o).host === new URL(req.url).host; } catch { return false; }
}

// ---------- Public endpoints ----------
async function suggest(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  if (!body) return json({ error: "Send JSON." }, 400);
  if (body.website) return json({ ok: true }); // honeypot field: bots fill it, people never see it
  if (!isBoardSlug(body.page)) return json({ error: "Unknown page." }, 400);
  const text = cleanSuggestion(body.text);
  if (text.length < MIN_LEN) return json({ error: "Please write a few more words (links and code are removed)." }, 400);

  const who = await personHash(req, env.DB);
  const hourAgo = now() - 3600;
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM suggestions WHERE submitter = ? AND created_at > ?").bind(who, hourAgo).first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_PER_HOUR) return json({ error: "Thanks! That's the limit for now. Please try again in an hour." }, 429);

  await env.DB.prepare("INSERT INTO suggestions (page, text, norm, status, votes, submitter, created_at) VALUES (?, ?, ?, 'pending', 0, ?, ?)")
    .bind(body.page, text, normalizeForMatch(text), who, now()).run();
  return json({ ok: true, text }, 201);
}

async function vote(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Bad id." }, 400);
  const s = await env.DB.prepare("SELECT id, votes FROM suggestions WHERE id = ? AND status = 'approved'").bind(id).first<{ id: number; votes: number }>();
  if (!s) return json({ error: "Not found." }, 404);
  const voter = await personHash(req, env.DB);
  const ins = await env.DB.prepare("INSERT OR IGNORE INTO votes (suggestion_id, voter, created_at) VALUES (?, ?, ?)").bind(id, voter, now()).run();
  if ((ins.meta?.changes ?? 0) > 0) {
    await env.DB.prepare("UPDATE suggestions SET votes = (SELECT COUNT(*) FROM votes WHERE suggestion_id = ?) WHERE id = ?").bind(id, id).run();
  }
  const after = await env.DB.prepare("SELECT votes FROM suggestions WHERE id = ?").bind(id).first<{ votes: number }>();
  return json({ ok: true, counted: (ins.meta?.changes ?? 0) > 0, votes: after?.votes ?? s.votes });
}

async function list(url: URL, env: Env): Promise<Response> {
  const page = url.searchParams.get("page");
  if (!isBoardSlug(page)) return json({ error: "Unknown page." }, 400);
  const r = await env.DB.prepare("SELECT id, text, votes FROM suggestions WHERE page = ? AND status = 'approved' ORDER BY votes DESC, id DESC LIMIT 50").bind(page).all();
  return json({ suggestions: r.results ?? [] });
}

// ---------- Admin lock ----------
function b64urlToBytes(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
let certCache: { at: number; keys: JsonWebKey[] } | null = null;
async function accessKeys(team: string, fresh = false): Promise<JsonWebKey[]> {
  if (!fresh && certCache && Date.now() - certCache.at < 3600_000) return certCache.keys;
  const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
  const j = (await r.json()) as { keys?: JsonWebKey[] };
  certCache = { at: Date.now(), keys: j.keys ?? [] };
  return certCache.keys;
}
export const _resetCertCache = () => { certCache = null; };

/** Checks the Cloudflare Access token: signed by our team, for our app, not expired. */
export async function verifyAccessJwt(token: string, team: string, aud: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  let header: { kid?: string; alg?: string }, payload: { aud?: string | string[]; exp?: number; iss?: string };
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
  } catch { return false; }
  if (header.alg !== "RS256") return false;
  const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!auds.includes(aud)) return false;
  if (!payload.exp || payload.exp < now()) return false;
  if (payload.iss && payload.iss !== `https://${team}`) return false;
  for (const fresh of [false, true]) {
    const jwk = (await accessKeys(team, fresh)).find((k) => (k as { kid?: string }).kid === header.kid);
    if (!jwk) continue;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  }
  return false;
}

function cookie(req: Request, name: string): string | null {
  const m = (req.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? m[1] : null;
}

/** Admin is allowed only through Cloudflare Access (preferred) or, if that is not set up, a secret password. */
export async function adminAuth(req: Request, env: Env): Promise<"ok" | "denied" | "ask-password"> {
  if (env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD) {
    const token = req.headers.get("cf-access-jwt-assertion") || cookie(req, "CF_Authorization");
    if (token && (await verifyAccessJwt(token, env.ACCESS_TEAM_DOMAIN, env.ACCESS_AUD))) return "ok";
    if (!env.ADMIN_PASSWORD) return "denied";
  }
  if (env.ADMIN_PASSWORD) {
    const h = req.headers.get("authorization") || "";
    if (h.startsWith("Basic ")) {
      let pass = "";
      try { pass = atob(h.slice(6)).split(":").slice(1).join(":"); } catch { /* bad header */ }
      if ((await sha256(pass)) === (await sha256(env.ADMIN_PASSWORD))) return "ok";
    }
    return "ask-password";
  }
  return "denied";
}

async function adminList(env: Env): Promise<Response> {
  const r = await env.DB.prepare(
    `SELECT s.id, s.page, s.text, s.status, s.votes, s.created_at,
            EXISTS (SELECT 1 FROM suggestions r WHERE r.status = 'rejected' AND r.norm = s.norm AND r.id <> s.id) AS repeat_of_rejected
       FROM suggestions s
      ORDER BY CASE s.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, s.id DESC
      LIMIT 500`,
  ).all();
  return json({ suggestions: r.results ?? [], pages: boardPageNames });
}

async function adminDecide(req: Request, env: Env, status: "approved" | "rejected"): Promise<Response> {
  const body = await readJson(req);
  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Bad id." }, 400);
  // Allow light editing (e.g. fixing a typo) before approving; same cleaning rules apply.
  const edited = body && typeof body.text === "string" ? cleanSuggestion(body.text) : null;
  if (edited !== null && edited.length < MIN_LEN) return json({ error: "Text too short." }, 400);
  const r = edited
    ? await env.DB.prepare("UPDATE suggestions SET status = ?, decided_at = ?, text = ?, norm = ? WHERE id = ?").bind(status, now(), edited, normalizeForMatch(edited), id).run()
    : await env.DB.prepare("UPDATE suggestions SET status = ?, decided_at = ? WHERE id = ?").bind(status, now(), id).run();
  if ((r.meta?.changes ?? 0) === 0) return json({ error: "Not found." }, 404);
  return json({ ok: true });
}

// ---------- Router ----------
export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const retired = retiredResponse(path);
  if (retired) return retired;
  if (path.startsWith("/media/")) return serveMedia(req, env.MEDIA, path);
  const isApi = path.startsWith("/api/");
  const isAdmin = path === "/admin" || path.startsWith("/admin/") || path.startsWith("/api/admin/");
  if (!isApi && !isAdmin) return env.ASSETS ? env.ASSETS.fetch(req) : new Response("Not found", { status: 404 });

  // Approximate location for the cost of living pages: what Cloudflare already knows about the request. Not stored, not cached.
  if (path === "/api/where" && req.method === "GET") {
    const cf = ((req as unknown as { cf?: Record<string, unknown> }).cf ?? {}) as Record<string, string | undefined>;
    const num = (v: string | undefined) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
    return new Response(JSON.stringify({ country: cf.country ?? null, region: cf.region ?? null, city: cf.city ?? null, lat: num(cf.latitude), lon: num(cf.longitude) }),
      { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }

  if (req.method === "POST" && !sameOrigin(req)) return json({ error: "Wrong origin." }, 403);

  try {
    await ensureSchema(env.DB);

    if (isAdmin) {
      const a = await adminAuth(req, env);
      if (a === "ask-password")
        return new Response("Password needed", { status: 401, headers: { "www-authenticate": 'Basic realm="Ontario Money admin", charset="UTF-8"', "cache-control": "no-store" } });
      if (a === "denied") return new Response("Not allowed", { status: 403, headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } });
      if (!isApi) return new Response(adminPage(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "x-frame-options": "DENY" } });
      if (path === "/api/admin/list" && req.method === "GET") return adminList(env);
      if (path === "/api/admin/approve" && req.method === "POST") return adminDecide(req, env, "approved");
      if (path === "/api/admin/reject" && req.method === "POST") return adminDecide(req, env, "rejected");
      return json({ error: "Not found." }, 404);
    }

    if (path === "/api/suggestions" && req.method === "GET") return list(url, env);
    if (path === "/api/suggest" && req.method === "POST") return suggest(req, env);
    if (path === "/api/vote" && req.method === "POST") return vote(req, env);
    return json({ error: "Not found." }, 404);
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}

export default { fetch: handle };
