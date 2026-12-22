// Shared ORK access + HTML helpers for the build-time prerender scripts
// (build-events.mjs, build-park-days.mjs) and the ork-probe.mjs dev tool.

import { readFile } from 'node:fs/promises';

export const ORK = 'https://ork.amtgard.com/orkservice/Json/index.php';

// Identifies this build to the ORK. X-ORK-Client is what the ORK's Platform
// Trends tally reads; User-Agent is what its nginx access log and Cloudflare
// analytics show, so we set that too instead of leaving Node's default
// ("node"). x-nb-build is the WAF credential and stays secret; these two are
// just labels and are safe in the repo.
export const ORK_CLIENT = 'NineBlades.ca/1.0';
export const ORK_USER_AGENT = `${ORK_CLIENT} (+https://nineblades.ca)`;

export const KINGDOM_ID = 31;

// One entry per chapter page. parkId is the ORK park; name and city are the
// site's own wording (the ORK's ParkName/City fields are inconsistent), used
// by build-park-days.mjs for the "The <Title> of <name> · <city>" line.
export const CHAPTER_TARGETS = [
  { file: 'chapters/bellhollow/index.html', parkId: 609, name: 'Bellhollow', city: 'Brantford, Ontario' },
  { file: 'chapters/felfrost/index.html', parkId: 277, name: 'Felfrost', city: 'Ottawa, Ontario' },
  { file: 'chapters/grandes-fourches/index.html', parkId: 1093, name: 'Grandes Fourches', city: 'Sherbrooke, Québec' },
  { file: 'chapters/heathens-cove/index.html', parkId: 901, name: "Heathen's Cove", city: 'Kingston, Ontario' },
  { file: 'chapters/legends-library/index.html', parkId: 1059, name: 'Legends Library', city: 'Barrie, Ontario' },
  { file: 'chapters/lichwood-grove/index.html', parkId: 615, name: 'Lichwood Grove', city: 'Kitchener, Ontario' },
  { file: 'chapters/linnagond/index.html', parkId: 494, name: 'Linnagond', city: 'Peterborough, Ontario' },
  { file: 'chapters/wolvenfang/index.html', parkId: 77, name: 'Wolvenfang', city: 'Sudbury, Ontario' },
];

// Testing: ORK_FIXTURE=path.json renders offline from a canned object instead
// of calling the ORK. Each script documents the keys it reads.
export async function loadFixture() {
  return process.env.ORK_FIXTURE ? JSON.parse(await readFile(process.env.ORK_FIXTURE, 'utf8')) : null;
}

// Build an ORK JSON URL: orkUrl('Park/GetParkDays', { ParkId: 77 }).
export function orkUrl(call, params = {}) {
  const qs = new URLSearchParams({ call, request: '' });
  for (const [k, v] of Object.entries(params)) qs.append(`request[${k}]`, String(v));
  return `${ORK}?${qs}`;
}

// GET an ORK JSON URL with the build key. Returns the parsed body, or null
// (after logging a GUARD line) on any failure, Cloudflare challenge, or
// non-JSON response — callers treat null as "leave the page unchanged".
export async function fetchOrk(url) {
  const key = process.env.ORK_BUILD_KEY;
  if (!key) { console.error('GUARD: ORK_BUILD_KEY not set.'); return null; }
  try {
    const res = await fetch(url, {
      headers: { 'x-nb-build': key, 'X-ORK-Client': ORK_CLIENT, 'User-Agent': ORK_USER_AGENT },
      signal: AbortSignal.timeout(20000),
    });
    const ct = res.headers.get('content-type') || '';
    const body = await res.text();
    if (/just a moment|challenge-platform|cf[-_]mitigated/i.test(body) || ct.includes('text/html')) {
      console.error('GUARD: Cloudflare challenge / non-JSON.');
      return null;
    }
    return JSON.parse(body);
  } catch (err) {
    console.error(`GUARD: fetch failed (${err.name}: ${err.message}).`);
    return null;
  }
}

export const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Replace everything between two marker comments with content. The END marker
// is re-indented to endIndent (the events markers have always used 4 spaces).
export function injectBetween(html, start, end, content, endIndent = '    ') {
  const s = html.indexOf(start);
  const e = html.indexOf(end);
  if (s === -1 || e === -1 || e < s) throw new Error(`markers not found: ${start}`);
  return html.slice(0, s + start.length) + '\n' + content + '\n' + endIndent + html.slice(e);
}

// The ORK stores Google geocode results as JSON strings, sometimes
// double-escaped ("{\"location\":...}" with literal backslashes). Returns
// { lat, lng } or null.
export function latLngFrom(locationJson) {
  if (typeof locationJson !== 'string' || !locationJson.trim()) return null;
  for (const text of [locationJson, locationJson.replace(/\\(["\\])/g, '$1')]) {
    try {
      const loc = JSON.parse(text);
      const p = loc && loc.location;
      if (p && typeof p.lat === 'number' && typeof p.lng === 'number') return { lat: p.lat, lng: p.lng };
    } catch { /* try the next form */ }
  }
  return null;
}
