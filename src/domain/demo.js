// One-click demo workspace so judges see a working app right after installing.
// Names follow RoyaltyMeter's seeded demo cast; all delivery data is simulated and labelled.

import { createLicense, ingestUsage } from './rights.js';
import { simulateDelivery } from './simulator.js';

const DAY_MS = 86_400_000;

export function buildDemoLicenses(now = new Date()) {
  const ago = (d) => new Date(now.getTime() - d * DAY_MS);

  // Metered license, 3 days left in its base term, healthy usage.
  const summer = createLicense({
    title: 'Summer Reel', creator: 'Asha Rao', videoRef: 'summer_reel', startsAt: ago(27),
    terms: {
      placements: ['reels', 'stories'], regions: ['US-TX', 'US-NY', 'UK-LDN'],
      rates: [
        { placement: 'reels', region: 'US-TX', per1kCents: 250 }, { placement: 'reels', region: 'US-NY', per1kCents: 300 },
        { placement: 'reels', region: 'UK-LDN', per1kCents: 280 }, { placement: 'stories', region: 'US-TX', per1kCents: 150 },
      ],
      baseFeeCents: 50000, baseTermDays: 30, monthlyCapCents: 60000, prepaidCommitCents: 20000, onExpiry: 'convert_to_metered',
    },
  }, now);
  ingestUsage(summer, simulateDelivery({ videoRef: 'summer_reel', placements: ['reels', 'stories'],
    regions: ['US-TX', 'US-NY', 'UK-LDN'], end: now, days: 10 }), { now });

  // Fixed-term (legacy PDF-style) license whose rights ended 2 days ago while the ad kept running.
  const legDay = createLicense({
    title: 'Leg Day Vlog', creator: 'Marcus Lee', videoRef: 'leg_day_vlog', startsAt: ago(32),
    terms: {
      placements: ['reels'], regions: ['UK-MAN', 'UK-LDN', 'US-NY'],
      rates: [{ placement: 'reels', region: 'UK-MAN', per1kCents: 300 }],
      baseFeeCents: 40000, baseTermDays: 30, onExpiry: 'end',
    },
  }, now);
  ingestUsage(legDay, simulateDelivery({ videoRef: 'leg_day_vlog', placements: ['reels'],
    regions: ['UK-MAN', 'UK-LDN', 'US-NY'], end: now, days: 6 }), { now });

  // Metered license past its base term (already metered), with a monthly cap.
  const unboxing = createLicense({
    title: 'Unboxing', creator: 'Priya Nair', videoRef: 'unboxing', startsAt: ago(45),
    terms: {
      placements: ['reels', 'feed'], regions: ['US-CA', 'US-NY'],
      rates: [{ placement: 'reels', region: 'US-CA', per1kCents: 350 }, { placement: 'feed', region: 'US-CA', per1kCents: 200 }],
      baseFeeCents: 60000, baseTermDays: 30, monthlyCapCents: 25000, onExpiry: 'convert_to_metered',
    },
  }, now);
  ingestUsage(unboxing, simulateDelivery({ videoRef: 'unboxing', placements: ['reels', 'feed'],
    regions: ['US-CA', 'US-NY'], end: now, days: 8 }), { now });

  for (const l of [summer, legDay, unboxing]) l.demo = true;
  return [summer, legDay, unboxing];
}
