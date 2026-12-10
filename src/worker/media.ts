/**
 * GET/HEAD /media/<key>: files from the private R2 bucket "ontariomoney-media" (binding MEDIA),
 * served from our own domain so kids pages never load a third-party player.
 * Supports Range requests (needed for video seeking, and by Safari/iOS to play at all).
 */
export interface R2Range { offset?: number; length?: number; suffix?: number }
export interface R2ObjectLike {
  size: number;
  httpEtag: string;
  range?: R2Range;
  body?: ReadableStream;
  writeHttpMetadata(h: Headers): void;
}
export interface R2BucketLike {
  get(key: string, opts?: { range?: Headers | R2Range; onlyIf?: Headers }): Promise<R2ObjectLike | null>;
  head(key: string): Promise<R2ObjectLike | null>;
}

const TYPES: Record<string, string> = { mp4: "video/mp4", vtt: "text/vtt; charset=utf-8", jpg: "image/jpeg", png: "image/png", srt: "text/plain; charset=utf-8" };
const SAFE_KEY = /^[a-z0-9][a-z0-9/_.-]*$/;

export async function serveMedia(req: Request, bucket: R2BucketLike | undefined, path: string): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  const key = decodeURIComponent(path.slice("/media/".length));
  if (!bucket || !SAFE_KEY.test(key) || key.includes("..") || key.endsWith("/")) return new Response("Not found", { status: 404 });

  const obj = req.method === "HEAD" ? await bucket.head(key) : await bucket.get(key, { range: req.headers, onlyIf: req.headers });
  if (!obj) return new Response("Not found", { status: 404 });

  const h = new Headers();
  obj.writeHttpMetadata(h);
  const ext = key.split(".").pop() ?? "";
  if (TYPES[ext]) h.set("content-type", TYPES[ext]);
  h.set("etag", obj.httpEtag);
  h.set("accept-ranges", "bytes");
  h.set("cache-control", "public, max-age=86400");
  h.set("x-content-type-options", "nosniff");

  // onlyIf matched (e.g. If-None-Match): R2 returns the object without a body.
  if (req.method === "GET" && !obj.body) return new Response(null, { status: 304, headers: h });

  const r = obj.range;
  if (req.method === "GET" && r && req.headers.has("range")) {
    let start: number, end: number;
    if (r.suffix != null) { start = Math.max(0, obj.size - r.suffix); end = obj.size - 1; }
    else { start = r.offset ?? 0; end = r.length != null ? start + r.length - 1 : obj.size - 1; }
    h.set("content-range", `bytes ${start}-${end}/${obj.size}`);
    h.set("content-length", String(end - start + 1));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set("content-length", String(obj.size));
  return new Response(req.method === "HEAD" ? null : obj.body, { status: 200, headers: h });
}
