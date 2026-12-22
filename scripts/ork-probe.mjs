// Dev tool: call one ORK JSON method with the build key and print the response.
// Only useful from GitHub Actions (workflow "ORK probe"), where ORK_BUILD_KEY
// is available; locally the ORK's Cloudflare challenge blocks it.
//
//   ORK_BUILD_KEY=... node scripts/ork-probe.mjs 'Park/GetParkDays' 'ParkId=77'
//
// Extra args are request[...] parameters as key=value.

import { ORK_CLIENT, ORK_USER_AGENT, orkUrl } from './lib/ork.mjs';

const [call, ...params] = process.argv.slice(2);
if (!call) { console.error('usage: ork-probe.mjs <Service/Method> [Key=value ...]'); process.exit(2); }
const key = process.env.ORK_BUILD_KEY;
if (!key) { console.error('ORK_BUILD_KEY not set.'); process.exit(2); }

const url = orkUrl(call, Object.fromEntries(params.map((p) => {
  const [k, ...v] = p.split('=');
  return [k, v.join('=')];
})));
console.log(`GET ${url}`);
const res = await fetch(url, {
  headers: { 'x-nb-build': key, 'X-ORK-Client': ORK_CLIENT, 'User-Agent': ORK_USER_AGENT },
  signal: AbortSignal.timeout(20000),
});
const body = await res.text();
console.log(`HTTP ${res.status} ${res.headers.get('content-type') || ''}`);
try { console.log(JSON.stringify(JSON.parse(body), null, 2)); } catch { console.log(body.slice(0, 2000)); }
