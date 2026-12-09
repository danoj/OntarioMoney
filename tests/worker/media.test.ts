import { describe, it, expect } from "vitest";
import { serveMedia, type R2BucketLike, type R2ObjectLike } from "../../src/worker/media";

const DATA = new Uint8Array(1000).map((_, i) => i % 256);
function obj(range?: { offset?: number; length?: number; suffix?: number }, withBody = true): R2ObjectLike {
  let slice = DATA;
  if (range?.suffix != null) slice = DATA.slice(DATA.length - range.suffix);
  else if (range) slice = DATA.slice(range.offset ?? 0, range.length != null ? (range.offset ?? 0) + range.length : undefined);
  return { size: DATA.length, httpEtag: '"abc"', range, body: withBody ? new Response(slice).body! : undefined, writeHttpMetadata() {} };
}
function parseRange(h?: Headers | { offset?: number }) {
  const v = h instanceof Headers ? h.get("range") : null;
  if (!v) return undefined;
  const m = /bytes=(\d*)-(\d*)/.exec(v)!;
  if (!m[1]) return { suffix: +m[2] };
  return m[2] ? { offset: +m[1], length: +m[2] - +m[1] + 1 } : { offset: +m[1] };
}
const bucket: R2BucketLike = {
  async get(key, o) { return key === "videos/a.mp4" ? obj(parseRange(o?.range as Headers)) : null; },
  async head(key) { return key === "videos/a.mp4" ? obj(undefined, false) : null; },
};
const req = (path: string, init?: RequestInit) => new Request("https://x.test" + path, init);

describe("/media/ route", () => {
  it("serves the whole file with type and length", async () => {
    const r = await serveMedia(req("/media/videos/a.mp4"), bucket, "/media/videos/a.mp4");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("video/mp4");
    expect(r.headers.get("accept-ranges")).toBe("bytes");
    expect((await r.arrayBuffer()).byteLength).toBe(1000);
  });
  it("answers a byte range with 206", async () => {
    const r = await serveMedia(req("/media/videos/a.mp4", { headers: { range: "bytes=100-199" } }), bucket, "/media/videos/a.mp4");
    expect(r.status).toBe(206);
    expect(r.headers.get("content-range")).toBe("bytes 100-199/1000");
    expect((await r.arrayBuffer()).byteLength).toBe(100);
  });
  it("answers an open-ended and a suffix range", async () => {
    const a = await serveMedia(req("/media/videos/a.mp4", { headers: { range: "bytes=900-" } }), bucket, "/media/videos/a.mp4");
    expect(a.headers.get("content-range")).toBe("bytes 900-999/1000");
    const b = await serveMedia(req("/media/videos/a.mp4", { headers: { range: "bytes=-10" } }), bucket, "/media/videos/a.mp4");
    expect(b.headers.get("content-range")).toBe("bytes 990-999/1000");
  });
  it("HEAD has no body", async () => {
    const r = await serveMedia(req("/media/videos/a.mp4", { method: "HEAD" }), bucket, "/media/videos/a.mp4");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-length")).toBe("1000");
  });
  it("404s for missing, odd or traversal keys and no bucket", async () => {
    for (const p of ["/media/nope.mp4", "/media/../secret", "/media/A.MP4", "/media/videos/"])
      expect((await serveMedia(req(p), bucket, p)).status).toBe(404);
    expect((await serveMedia(req("/media/videos/a.mp4"), undefined, "/media/videos/a.mp4")).status).toBe(404);
  });
  it("rejects POST", async () => {
    expect((await serveMedia(req("/media/videos/a.mp4", { method: "POST" }), bucket, "/media/videos/a.mp4")).status).toBe(405);
  });
});
