// Meta Ads delivery simulator. Ported from royaltymeter/backend/app/simulator.py.
// Everything it produces is labelled simulated in the UI.

const PATTERNS = {
  summer_reel: { 'US-TX': 2.2, 'UK-LDN': 1.9, 'US-NY': 1.0, 'US-CA': 0.45, 'UK-MAN': 0.8, 'US-FL': 1.3, 'CA-TOR': 1.1 },
  leg_day_vlog: { 'UK-MAN': 1.8, 'US-NY': 1.5, 'UK-LDN': 1.1, 'US-CA': 1.0, 'US-TX': 0.6, 'CA-TOR': 0.9 },
  unboxing: { 'US-CA': 1.7, 'US-NY': 1.2, 'US-TX': 0.9, 'UK-LDN': 0.7, 'UK-MAN': 0.6 },
};
const PLACEMENT_SHARE = { reels: 0.7, stories: 0.3, feed: 0.25 };
const BASE_DAILY = 4400;
const WEEKDAY = [1.04, 0.95, 0.92, 0.97, 1.0, 1.08, 1.12]; // Sun..Sat
const DAY_MS = 86_400_000;

/** Small seeded PRNG (mulberry32) so a given seed always produces the same delivery. */
function rng(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function patternFor(videoRef) {
  if (PATTERNS[videoRef]) return PATTERNS[videoRef];
  const r = rng(videoRef);
  return Object.fromEntries(['US-TX', 'US-CA', 'US-NY', 'UK-LDN', 'UK-MAN', 'CA-TOR'].map((k) => [k, 0.5 + r() * 1.6]));
}

/** `days` days of delivery ending at `end`, for each placement x region. */
export function simulateDelivery({ videoRef, placements, regions, end = new Date(), days = 7, seed = 'demo' }) {
  const rand = rng(`${seed}:${videoRef}:${end.toISOString().slice(0, 10)}`);
  const pat = patternFor(videoRef);
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const dayStart = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) - i * DAY_MS);
    const wd = WEEKDAY[dayStart.getUTCDay()];
    for (const p of placements) {
      for (const r of regions) {
        const impressions = Math.round(BASE_DAILY * (pat[r] ?? 1) * (PLACEMENT_SHARE[p] ?? 0.3) * wd * (0.9 + rand() * 0.2));
        if (impressions <= 0) continue;
        const ts = new Date(Math.min(dayStart.getTime() + (0.3 + rand() * 0.6) * DAY_MS, end.getTime() - 1000));
        out.push({ placement: p, region: r, impressions, ts: ts.toISOString() });
      }
    }
  }
  return out;
}

/** An out-of-territory run (e.g. the ad picked up by a Toronto audience), split over two days. */
export function simulateBreachRun({ placement, region, impressions = 12000, end = new Date(), seed = 'breach' }) {
  const rand = rng(`${seed}:${region}:${placement}`);
  const first = Math.round(impressions * (0.35 + rand() * 0.25));
  return [
    { placement, region, impressions: first, ts: new Date(end.getTime() - DAY_MS - 3_600_000).toISOString() },
    { placement, region, impressions: impressions - first, ts: new Date(end.getTime() - 3_600_000).toISOString() },
  ].filter((e) => e.impressions > 0);
}
