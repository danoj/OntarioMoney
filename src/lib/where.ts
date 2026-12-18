/**
 * Picking a starting city from the visitor's approximate location.
 * Cloudflare tells the Worker roughly where a request comes from (city, province, latitude and longitude);
 * /api/where passes that on and the page picks the nearest city we cover. Nothing is stored anywhere.
 */
export interface Where { country: string | null; region: string | null; city: string | null; lat: number | null; lon: number | null }

/** Approximate centre points of the larger Ontario cities. Only slugs that have a page (or a compare entry) are used. */
export const CITY_COORDS: Record<string, [number, number]> = {
  toronto: [43.65, -79.38], ottawa: [45.42, -75.7], hamilton: [43.26, -79.87], london: [42.98, -81.25], kitchener: [43.45, -80.49], waterloo: [43.47, -80.52],
  cambridge: [43.36, -80.31], guelph: [43.54, -80.25], barrie: [44.39, -79.69], brampton: [43.73, -79.76], mississauga: [43.59, -79.64], vaughan: [43.84, -79.5],
  markham: [43.86, -79.34], "richmond-hill": [43.88, -79.44], oakville: [43.47, -79.69], burlington: [43.33, -79.8], milton: [43.52, -79.88], oshawa: [43.9, -78.86],
  whitby: [43.88, -78.94], ajax: [43.85, -79.02], pickering: [43.84, -79.09], "st-catharines": [43.16, -79.25], "niagara-falls": [43.09, -79.08], welland: [42.99, -79.25],
  windsor: [42.32, -83.04], sarnia: [42.97, -82.41], "chatham-kent": [42.4, -82.19], woodstock: [43.13, -80.75], stratford: [43.37, -80.98], brantford: [43.14, -80.26],
  kingston: [44.23, -76.49], belleville: [44.16, -77.38], peterborough: [44.3, -78.32], orillia: [44.61, -79.42], cornwall: [45.02, -74.73],
  "greater-sudbury": [46.49, -81.0], "north-bay": [46.31, -79.46], "sault-ste-marie": [46.52, -84.35], timmins: [48.48, -81.33], "thunder-bay": [48.38, -89.25], kenora: [49.77, -94.49],
};

const km = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The slug of the city to start on, or null when the visitor isn't (clearly) in Ontario.
 * 1) the visitor's own city if we have a page for it, 2) otherwise the nearest of our larger cities.
 */
export function pickCity(w: Where | null, candidates: { slug: string; name: string }[]): string | null {
  if (!w || w.country !== "CA" || w.region !== "Ontario" && w.region !== "ON") return null;
  if (w.city) { const n = norm(w.city); const hit = candidates.find((c) => norm(c.name) === n); if (hit) return hit.slug; }
  if (w.lat == null || w.lon == null) return null;
  let best: { slug: string; d: number } | null = null;
  for (const c of candidates) {
    const p = CITY_COORDS[c.slug]; if (!p) continue;
    const d = km([w.lat, w.lon], p); if (!best || d < best.d) best = { slug: c.slug, d };
  }
  return best ? best.slug : null;
}
