// Dev tool: call one ORK JSON method with the build key and print the response.
// Only useful from GitHub Actions (workflow "ORK probe"), where ORK_BUILD_KEY
// is available; locally the ORK's Cloudflare challenge blocks it.
//
//   ORK_BUILD_KEY=... node scripts/ork-probe.mjs 'Park/GetParkDays' 'ParkId=77'
//
// Extra args are request[...] parameters as key=value.

const ORK = 'https://ork.amtgard.com/orkservice/Json/index.php';
const ORK_CLIENT = 'NineBlades.ca/1.0';
const ORK_USER_AGENT = `${ORK_CLIENT} (+https://nineblades.ca)`;

const [call, ...params] = process.argv.slice(2);
if (!call) { console.error('usage: ork-probe.mjs <Service/Method> [Key=value ...]'); process.exit(2); }
const key = process.env.ORK_BUILD_KEY;
if (!key) { console.error('ORK_BUILD_KEY not set.'); process.exit(2); }

const qs = new URLSearchParams({ call, request: '' });
for (const p of params) {
  const [k, ...v] = p.split('=');
  qs.append(`request[${k}]`, v.join('='));
}
const url = `${ORK}?${qs}`;
console.log(`GET ${url}`);
const res = await fetch(url, {
  headers: { 'x-nb-build': key, 'X-ORK-Client': ORK_CLIENT, 'User-Agent': ORK_USER_AGENT },
  signal: AbortSignal.timeout(20000),
});
const body = await res.text();
console.log(`HTTP ${res.status} ${res.headers.get('content-type') || ''}`);
try { console.log(JSON.stringify(JSON.parse(body), null, 2)); } catch { console.log(body.slice(0, 2000)); }
