// Prerender each chapter's weekly schedule (the ORK's "park days") and its
// park title into the chapter page at build time, so the Meeting Times cards
// and the "The Duchy of X" line stay in step with what park officers maintain
// in the ORK instead of being hand-edited here.
//
// Two ORK calls per chapter: Park/GetParkDays (schedule) and
// Park/GetParkDetails (ParkTitle + park-level Directions). Both use the
// x-nb-build header (ORK_BUILD_KEY) via lib/ork.mjs.
//
// Markers in each chapter page:
//   <!-- PARKDAYS:START --> … <!-- PARKDAYS:END -->    the schedule cards
//   <!-- PARKTITLE:START --> … <!-- PARKTITLE:END -->  the chapter-city line
//
// Testing: set ORK_FIXTURE=path.json to
//   { "parkDays": { "<parkId>": <GetParkDays response> },
//     "parkDetails": { "<parkId>": <GetParkDetails response> } }
// to render offline. Parks missing from the fixture are skipped.
//
// GUARD: a failed / challenged / empty response for a park leaves that page's
// block unchanged (last good render stays). Nothing is ever blanked.

import { readFile, writeFile } from 'node:fs/promises';
import { CHAPTER_TARGETS, loadFixture, fetchOrk, orkUrl, esc, injectBetween, latLngFrom } from './lib/ork.mjs';

const FIXTURE = await loadFixture();

// ---- ORK access ------------------------------------------------------------

function ok(data) { return data && data.Status && Number(data.Status.Status) === 0; }

// Returns the park's schedule entries, or null if unavailable.
async function loadParkDays(parkId) {
  const data = FIXTURE ? (FIXTURE.parkDays || {})[parkId] : await fetchOrk(orkUrl('Park/GetParkDays', { ParkId: parkId }));
  if (!ok(data) || !Array.isArray(data.ParkDays)) return null;
  return data.ParkDays;
}

// Returns { title, directions, address, latLng, mapUrl } for the park, or
// null if unavailable. title is "Duchy" / "Barony" / …; directions is the
// ORK's park-level Directions text (plain text, newlines preserved) or ''.
// The address fields are the park's own location, used for park days that
// say "use park location" (see shape()).
async function loadParkDetails(parkId) {
  const data = FIXTURE ? (FIXTURE.parkDetails || {})[parkId] : await fetchOrk(orkUrl('Park/GetParkDetails', { ParkId: parkId }));
  if (!ok(data)) return null;
  const title = typeof data.ParkTitle === 'string' ? data.ParkTitle.trim() : '';
  return {
    title,
    directions: htmlToText(data.Directions),
    address: cleanAddress(data.Address),
    latLng: latLngFrom(data.Location),
    mapUrl: String(data.MapUrl || '').trim(),
  };
}

// The ORK returns Directions/Description through nl2br(): turn <br> back into
// newlines, drop any other tags, and decode the few entities it emits.
function htmlToText(h) {
  if (typeof h !== 'string') return '';
  return h.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
}

// ---- shaping ---------------------------------------------------------------

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// "13:00:00" -> "1:00 PM"
function formatTime(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
  if (!m) return null;
  const h = Number(m[1]); const min = m[2];
  const ampm = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${min} ${ampm}`;
}

// "fighter-practice" -> "Fighter Practice", "arts-and-sciences" -> "Arts and Sciences"
const SMALL_WORDS = new Set(['and', 'or', 'of', 'the', 'at', 'in', 'for']);
function purposeLabel(p) {
  if (!p) return '';
  return String(p).split(/[-_\s]+/).filter(Boolean)
    .map((w, i) => (i && SMALL_WORDS.has(w.toLowerCase()) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

const ordinal = (n) => (n < 0 ? 'Last' : ['', '1st', '2nd', '3rd', '4th', '5th'][n] || `${n}th`);

// Human wording for the ORK's recurrence rules.
function whenLabel(d) {
  const day = d.WeekDay || '';
  switch (d.Recurrence) {
    case 'every-x-weeks': return `Every ${Number(d.WeekInterval) || 2} weeks on ${day}`;
    case 'week-of-month': return `${ordinal(Number(d.WeekOfMonth))} ${day} of the month`;
    case 'monthly': return `Day ${Number(d.MonthDay)} of the month`;
    default: return day; // weekly
  }
}

// "155 Kehoe Ave, Greater Sudbury, ON P3C 2W7, Canada" -> without ", Canada"
const cleanAddress = (a) => String(a || '').replace(/,\s*Canada$/i, '').trim();

// park is the loadParkDetails() result (or null). A park day with
// AlternateLocation = 0 means "use the park's location"; the ORK copies the
// park address onto the row when it is saved, but that copy goes stale when
// the park address later changes (and may lack a geocode), so prefer the
// park's current address and coordinates for those rows.
function shape(d, park) {
  const online = Number(d.Online) === 1;
  const usePark = !online && Number(d.AlternateLocation) !== 1 && park && park.address;
  return {
    when: whenLabel(d),
    weekdayIndex: WEEKDAYS.indexOf(d.WeekDay),
    time: formatTime(d.Time),
    purpose: d.Purpose === 'other' ? '' : purposeLabel(d.Purpose),
    isParkDay: d.Purpose === 'park-day',
    online,
    address: usePark ? park.address : cleanAddress(d.Address),
    notes: String(d.Description || '').trim(),
    latLng: (usePark && park.latLng) || latLngFrom(d.Location),
    mapUrl: ((usePark && park.mapUrl) || d.MapUrl || d.LocationUrl || '').trim(),
  };
}

// ---- rendering -------------------------------------------------------------

// Google Maps embed for a point, labelled with the address (no API key needed).
function mapEmbedUrl({ lat, lng }, label) {
  const q = encodeURIComponent(label);
  return `https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3000!2d${lng}!3d${lat}!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x0%3A0x0!2s${q}!5e1!3m2!1sen!2sca!4v1766400000000!5m2!1sen!2sca`;
}

function cardHtml(d) {
  const rows = [];
  const heading = d.purpose ? `${d.when} · ${d.purpose}` : d.when;
  rows.push(`                        <div class="location-day">${esc(heading)}</div>`);
  if (d.time) rows.push(`                        <div class="location-details"><strong>Time:</strong> ${esc(d.time)}</div>`);
  if (d.online) {
    rows.push(`                        <div class="location-details"><strong>Where:</strong> Online${d.mapUrl ? ` — <a href="${esc(d.mapUrl)}" target="_blank" rel="noopener noreferrer">join link</a>` : ''}</div>`);
  } else if (d.address) {
    rows.push(`                        <div class="location-details"><strong>Address:</strong> ${esc(d.address)}</div>`);
  }
  if (d.notes) rows.push(`                        <div class="location-details"><strong>Notes:</strong> ${esc(d.notes).replace(/\r?\n/g, '<br>')}</div>`);
  if (!d.online && d.latLng) {
    rows.push(`                        <div class="location-map">
                            <iframe src="${esc(mapEmbedUrl(d.latLng, d.address || 'Park day'))}" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
                        </div>`);
  } else if (!d.online && d.mapUrl) {
    rows.push(`                        <div class="location-details"><a href="${esc(d.mapUrl)}" target="_blank" rel="noopener noreferrer">Map</a></div>`);
  }
  return `                    <div class="location-card">
${rows.join('\n')}
                    </div>`;
}

// Chapter pages differ in how deep the markers sit; keep the END marker
// aligned with the START marker's own indentation.
function indentOf(html, marker) {
  const i = html.indexOf(marker);
  if (i === -1) return '    ';
  const lineStart = html.lastIndexOf('\n', i) + 1;
  return html.slice(lineStart, i).replace(/\S/g, '');
}

// ---- main ------------------------------------------------------------------

let wrote = 0;
for (const c of CHAPTER_TARGETS) {
  const before = await readFile(c.file, 'utf8');
  let after = before;
  const notes = [];

  const days = await loadParkDays(c.parkId);
  const details = await loadParkDetails(c.parkId);

  if (!days) {
    notes.push('park days unavailable — cards left unchanged');
  } else if (!days.length) {
    notes.push('ORK lists no park days — cards left unchanged');
  } else {
    const shaped = days.map((d) => shape(d, details))
      .sort((a, b) => a.weekdayIndex - b.weekdayIndex || (a.time || '').localeCompare(b.time || ''));
    const parts = shaped.map(cardHtml);
    if (details && details.directions) {
      parts.push(`                    <div class="location-details"><strong>Directions:</strong> ${esc(details.directions).replace(/\n/g, '<br>')}</div>`);
    }
    after = injectBetween(after, '<!-- PARKDAYS:START -->', '<!-- PARKDAYS:END -->', parts.join('\n'), indentOf(after, '<!-- PARKDAYS:START -->'));
    notes.push(`${shaped.length} park day(s)${details && details.directions ? ' + directions' : ''}`);
  }

  if (!details || !details.title) {
    notes.push('park title unavailable — title left unchanged');
  } else {
    const indent = indentOf(after, '<!-- PARKTITLE:START -->');
    const line = `${indent}<p class="chapter-city">The ${esc(details.title)} of ${esc(c.name)} · ${esc(c.city)}</p>`;
    after = injectBetween(after, '<!-- PARKTITLE:START -->', '<!-- PARKTITLE:END -->', line, indent);
    notes.push(`title: ${details.title}`);
  }

  if (after !== before) { await writeFile(c.file, after); wrote++; }
  console.log(`${c.file}: ${notes.join('; ')}`);
}
console.log(`\n${wrote} file(s) changed.`);
