// Tells Bing and other IndexNow search engines which pages are new or changed.
// Usage: node scripts/indexnow.mjs [--all]   (default: pages whose sitemap lastmod is in the last 3 days)
import { readFileSync } from 'node:fs';

const KEY = '2b61a3c45d69a0b10c143e6db38650f6';
const HOST = 'ontariomoney.ca';
const all = process.argv.includes('--all');

const xml = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
const cutoff = Date.now() - 3 * 24 * 3600 * 1000;
const urls = [...xml.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?/g)]
  .filter(([, , lastmod]) => all || (lastmod && Date.parse(lastmod) >= cutoff))
  .map(([, loc]) => loc);

if (urls.length === 0) {
  console.log('No recently changed pages to submit.');
  process.exit(0);
}

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls.slice(0, 10000) }),
});
console.log(`Submitted ${urls.length} URLs, status ${res.status}`);
if (!res.ok && res.status !== 202) process.exit(1);
