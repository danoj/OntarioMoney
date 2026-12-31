#!/usr/bin/env node
// Page review checker: reads the finished site in dist/ and checks every page against the rules in rules.json.
// Usage: npm run review            (fails on NEW problems only; known old ones live in baseline.json)
//        npm run review -- --report (also writes review-report.md)
//        npm run review -- --update-baseline (accept today's problems as known)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const dist = path.join(root, "dist");
const rules = JSON.parse(fs.readFileSync(path.join(here, "rules.json"), "utf8"));
const baselinePath = path.join(here, "baseline.json");
const args = process.argv.slice(2);
const SITE = "https://ontariomoney.ca";

if (!fs.existsSync(dist)) { console.error("No dist/ folder. Run `npm run build` first."); process.exit(2); }

// ---------- helpers ----------
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const urlOf = (file) => "/" + path.relative(dist, file).replace(/\\/g, "/").replace(/index\.html$/, "");
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const strip = (h) => decode(h.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const meta = (h, name) => { const m = h.match(new RegExp(`<meta[^>]+(?:name|property)="${name}"[^>]*content="([^"]*)"`, "i")) || h.match(new RegExp(`<meta[^>]+content="([^"]*)"[^>]*(?:name|property)="${name}"`, "i")); return m ? decode(m[1]) : null; };
const wordRe = (w) => new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu");

function elementAt(html, start) { // html of the element opening at index `start`
  const tag = html.slice(start).match(/^<([a-z0-9]+)/i)[1].toLowerCase();
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi"); re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(html))) { depth += m[1] ? -1 : 1; if (depth === 0) return html.slice(start, re.lastIndex); }
  return html.slice(start);
}
const syll = (w) => { w = w.toLowerCase().replace(/[^a-z]/g, ""); if (!w) return 0; if (w.length <= 3) return 1; w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, ""); const m = w.match(/[aeiouy]{1,2}/g); return m ? m.length : 1; };
function grade(text) {
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => /[a-z]{3}/i.test(s));
  const words = text.match(/[A-Za-z']+/g) || [];
  if (sentences.length < 5 || words.length < 80) return null;
  const syl = words.reduce((a, w) => a + syll(w), 0);
  return 0.39 * (words.length / sentences.length) + 11.8 * (syl / words.length) - 15.59;
}

// ---------- load pages ----------
const files = walk(dist).filter((f) => f.endsWith("index.html") || f.endsWith("404.html"));
const pages = new Map();
for (const f of files) {
  const html = fs.readFileSync(f, "utf8");
  const url = f.endsWith("404.html") ? "/404.html" : urlOf(f);
  const noindex = /<meta[^>]+name="robots"[^>]*noindex/i.test(html);
  const redirect = /http-equiv="refresh"/i.test(html);
  pages.set(url, { url, html, noindex, redirect, indexable: !noindex && !redirect && url !== "/404.html" });
}
const indexable = [...pages.values()].filter((p) => p.indexable);

const issues = []; // {level, rule, url, msg}
const seenIssue = new Set();
const add = (level, rule, url, msg) => { const k = `${rule}|${url}|${msg}`; if (!seenIssue.has(k)) { seenIssue.add(k); issues.push({ level, rule, url, msg }); } };

// ---------- sitemap ----------
const sm = fs.readFileSync(path.join(dist, "sitemap.xml"), "utf8");
const smUrls = new Set([...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(SITE, "")));
for (const p of indexable) if (!smUrls.has(p.url)) add("fail", "sitemap-missing", p.url, "Page is not listed in the sitemap.");
for (const u of smUrls) { const p = pages.get(u); if (!p) add("fail", "sitemap-dead", u, "Sitemap lists a page that does not exist."); else if (!p.indexable) add("fail", "sitemap-dead", u, "Sitemap lists a redirect or hidden page."); }

// ---------- links ----------
const inbound = new Map();
const exists = (u) => pages.has(u) || fs.existsSync(path.join(dist, u.replace(/^\//, ""))) && fs.statSync(path.join(dist, u.replace(/^\//, ""))).isFile();
for (const p of pages.values()) {
  const body = p.html.replace(/<script[\s\S]*?<\/script>/gi, "");
  const seen = new Set();
  for (const m of body.matchAll(/<a\b[^>]*\bhref="([^"]*)"/gi)) {
    let h = decode(m[1]).trim();
    if (!h || h.startsWith("#") || /^(mailto:|tel:|javascript:)/i.test(h)) continue;
    if (h.startsWith(SITE)) h = h.slice(SITE.length) || "/";
    if (!h.startsWith("/")) continue; // external
    h = h.split("#")[0].split("?")[0];
    if (!h || seen.has(h)) continue; seen.add(h);
    if (h.startsWith("/api/") || h.startsWith("/admin") || h.startsWith("/media/")) continue; // served by the Worker, not in dist
    if (!exists(h)) { add("fail", "broken-link", p.url, `Link to ${h} goes nowhere.`); continue; }
    if (h !== p.url) { if (!inbound.has(h)) inbound.set(h, new Set()); inbound.get(h).add(p.url); }
  }
}
for (const p of indexable) if (p.url !== "/" && !inbound.get(p.url)?.size) add("fail", "orphan", p.url, "No other page links to this page with a normal link.");

// ---------- per page ----------
const titles = new Map(), descs = new Map();
for (const p of indexable) {
  const h = p.html, url = p.url;
  const title = (h.match(/<title>([\s\S]*?)<\/title>/i) || [])[1];
  const desc = meta(h, "description");
  const t = title ? decode(title).trim() : "";
  if (!t) add("fail", "title-missing", url, "No title."); else {
    if (t.length > rules.titleMax) add("fail", "title-long", url, `Title is ${t.length} characters (max ${rules.titleMax}): "${t}"`);
    if (t.includes(rules.titleBannedTail)) add("fail", "title-tail", url, `Title ends with "${rules.titleBannedTail}".`);
    (titles.get(t) || titles.set(t, []).get(t)).push(url);
  }
  if (!desc) add("fail", "description-missing", url, "No description."); else {
    const dated = /checked|updated|as of/i.test(desc) && /\b(20\d\d)\b/.test(desc);
    const max = rules.descriptionMax - (dated ? rules.descriptionSpareWithDate : 0);
    if (desc.length > max) add("fail", "description-long", url, `Description is ${desc.length} characters (max ${max}${dated ? ", spare kept for the date" : ""}).`);
    (descs.get(desc) || descs.set(desc, []).get(desc)).push(url);
  }
  const h1s = (h.match(/<h1\b/gi) || []).length;
  if (h1s !== 1) add("fail", "one-heading", url, `Page has ${h1s} main headings (needs exactly 1).`);
  if (!/<link[^>]+rel="canonical"/i.test(h)) add("fail", "canonical-missing", url, "No canonical link.");
  if (!meta(h, "og:image")) add("fail", "share-image-missing", url, "No share image tag.");

  // text
  const main = (h.match(/<main[\s\S]*?<\/main>/i) || [h])[0];
  const text = strip(main);
  const kids = url.startsWith("/kids/");

  // schema
  const ld = [...h.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join(" ");
  const isCalc = /<input\b/i.test(main) && (main.match(/<input\b/gi) || []).length >= 2 && !url.startsWith("/cost-of-living/") && !/om-tchart/.test(main);
  if (isCalc && !/"WebApplication"/.test(ld) && !kids) add("warn", "schema-webapp", url, "Calculator page has no WebApplication markup.");
  const faqBlocks = [...main.matchAll(/<div class="om-faq">/g)];
  if (faqBlocks.length) {
    if (!/"FAQPage"/.test(ld)) add("fail", "schema-faq-missing", url, "Page shows questions but has no FAQ markup.");
    else {
      const shown = (elementAt(main, faqBlocks[0].index).match(/<summary/g) || []).length;
      const marked = (ld.match(/"@type":"Question"/g) || []).length;
      if (shown !== marked) add("fail", "schema-faq-mismatch", url, `Page shows ${shown} questions but the FAQ markup has ${marked}.`);
    }
  } else if (/"FAQPage"/.test(ld)) add("fail", "schema-faq-mismatch", url, "FAQ markup but no questions shown on the page.");

  // fade
  for (const m of main.matchAll(/<[a-z0-9]+\b[^>]*\bdata-fade="[^"]*"[^>]*>/gi)) {
    const el = elementAt(main, m.index);
    const hit = rules.fadeForbiddenInside.find((x) => el.includes(x));
    if (hit) add("fail", "fade-misuse", url, `A "read more" fade covers a table, warning, FAQ or number block (${hit.replace(/[<"]/g, "")}).`);
    if (/<[^>]*\bom-note\b[^>]*data-fade|data-fade[^>]*om-note/.test(m[0])) add("fail", "fade-misuse", url, "A warning box has a fade.");
  }

  // guide pages: headings must have something under them; a "More ... guides" heading must have guide links under it (calculator pages fill sections with script, so they are skipped)
  if (/<main[^>]*om-guide-main/.test(h)) for (const m of main.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)) {
    const title = strip(m[1]);
    const after = main.slice(m.index + m[0].length);
    const seg = after.slice(0, (after.search(/<h2\b/i) + 1 || after.length + 1) - 1);
    const hasLink = /<a\s[^>]*href=/i.test(seg);
    if (/^more\b.*\bguides\b/i.test(title) && !hasLink) add("fail", "more-guides-empty", url, `"${title}" has no guide links under it. Fill the section or remove the heading.`);
    else if (!strip(seg) && !hasLink && !/<(table|figure|img|svg|canvas|input|select|button)\b/i.test(seg)) add("fail", "empty-heading", url, `Heading "${title}" has nothing under it.`);
  }

  // kids: no suggestion board
  if (kids && rules.noteKidsNoBoard && /class="om-wrap om-board"/.test(h)) add("fail", "kids-board", url, "Kids page shows the suggestion board.");

  // words (warnings)
  let lower = text;
  for (const a of rules.approvedLines) lower = lower.split(a).join(" ");
  const around = (re) => { const i = lower.search(re); return lower.slice(Math.max(0, i - 35), i + 45).trim(); };
  for (const [us, uk] of Object.entries(rules.usSpellings)) {
    if (!uk) continue;
    if (wordRe(us).test(lower)) {
      const idx = lower.search(wordRe(us));
      const ctx = lower.slice(Math.max(0, idx - 30), idx + 40);
      if (rules.spellingAllowContext.some((c) => ctx.includes(c))) continue;
      add("warn", "spelling", url, `"${us}" (Canadian: "${uk}") ...${ctx.trim()}...`);
    }
  }
  for (const w of rules.inflatedClaims) if (wordRe(w).test(lower) && !/(not|no|isn't|aren't|nothing is|without) (a )?guarantee/i.test(around(wordRe(w)))) add("warn", "inflated-claim", url, `Strong claim word "${w}": ...${around(wordRe(w))}...`);
  for (const w of rules.absoluteWords) if (wordRe(w).test(lower)) add("warn", "absolute-word", url, `"${w}": ...${around(wordRe(w))}... (fine if it is a rule of law, not a promise)`);
  for (const w of rules.updatePromiseBad) if (lower.toLowerCase().includes(w)) add("warn", "update-promise", url, `Update promise "${w}": use "we aim to".`);
  for (const w of rules.replyPromiseBad) if (lower.toLowerCase().includes(w)) add("warn", "reply-promise", url, `Reply promise "${w}": use "We endeavour to reply within 5 days".`);
  for (const w of rules.trustBadPhrases) if (lower.toLowerCase().includes(w)) add("warn", "trust-wording", url, `Trust wording "${w}": use the approved line.`);
  if (isCalc && !/source/i.test(strip(h))) add("warn", "sources-missing", url, "Calculator page shows no sources line.");
  const g = grade(text);
  const lim = kids ? rules.readingGradeWarnKids : rules.readingGradeWarnAdult;
  if (g !== null && g > lim && !rules.readingLevelSkip.some((x) => url.startsWith(x) && url.split("/").length > 3)) add("warn", "reading-level", url, `Reads at about grade ${g.toFixed(1)} (aim for ${lim} or lower${kids ? " for kids pages" : ""}).`);
}
for (const [t, us] of titles) if (us.length > 1) for (const u of us) add("fail", "title-duplicate", u, `Same title as ${us.length - 1} other page(s): "${t}"`);
for (const [d, us] of descs) if (us.length > 1) for (const u of us) add("fail", "description-duplicate", u, `Same description as ${us.length - 1} other page(s).`);

// ---------- baseline + output ----------
const key = (i) => `${i.rule}|${i.url}|${i.msg}`;
const baseline = fs.existsSync(baselinePath) ? new Set(JSON.parse(fs.readFileSync(baselinePath, "utf8")).known) : new Set();
if (args.includes("--update-baseline")) {
  fs.writeFileSync(baselinePath, JSON.stringify({ _about: "Problems already on live pages when the checker was added. The checker only fails on problems NOT in this list. Clear them over time, then re-run with --update-baseline.", known: [...new Set(issues.map(key))].sort() }, null, 1) + "\n");
  console.log(`Baseline saved: ${new Set(issues.map(key)).size} known issues.`);
}
const isNew = (i) => !baseline.has(key(i));
const fresh = issues.filter(isNew), fails = fresh.filter((i) => i.level === "fail");

if (args.includes("--report")) {
  const by = {};
  for (const i of issues) ((by[i.rule] ||= { level: i.level, items: [] }).items.push(i));
  let md = `# Page review report\n\nPages checked: ${indexable.length} (plus ${pages.size - indexable.length} redirect/hidden pages skipped).\nProblems: ${issues.filter((i) => i.level === "fail").length} must-fix, ${issues.filter((i) => i.level === "warn").length} warnings.\n\n`;
  for (const [rule, v] of Object.entries(by).sort((a, b) => (a[1].level < b[1].level ? -1 : 1) || b[1].items.length - a[1].items.length)) {
    md += `## ${v.level === "fail" ? "MUST FIX" : "Warning"}: ${rule} (${v.items.length})\n`;
    for (const i of v.items.slice(0, 40)) md += `- ${i.url}: ${i.msg}\n`;
    if (v.items.length > 40) md += `- ...and ${v.items.length - 40} more\n`;
    md += "\n";
  }
  fs.writeFileSync(path.join(root, "review-report.md"), md);
  console.log("Wrote review-report.md");
}
const counts = {}; for (const i of issues) counts[`${i.level}:${i.rule}`] = (counts[`${i.level}:${i.rule}`] || 0) + 1;
console.log(`Checked ${indexable.length} pages. ${issues.length} problems (${issues.filter(i=>i.level==="fail").length} must-fix, ${issues.filter(i=>i.level==="warn").length} warnings). New since baseline: ${fresh.length}.`);
if (args.includes("--summary")) console.log(counts);
if (fails.length) {
  console.error(`\nNEW must-fix problems (${fails.length}):`);
  for (const i of fails.slice(0, 60)) console.error(` - [${i.rule}] ${i.url}: ${i.msg}`);
  process.exit(1);
}
const warns = fresh.filter((i) => i.level === "warn");
if (warns.length) { console.log(`\nNew warnings (${warns.length}, do not block):`); for (const i of warns.slice(0, 30)) console.log(` - [${i.rule}] ${i.url}: ${i.msg}`); }
