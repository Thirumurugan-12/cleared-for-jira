import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyExpiry, checkRights, createLicense, displayStatus, ingestUsage, needsAction, resolveBreach, usageSummary,
} from '../src/domain/rights.js';
import { normalizeTerms, parsePlacement, parseRegion } from '../src/domain/terms.js';
import { reviewContract, SAMPLE_CONTRACT } from '../src/domain/redFlags.js';
import { simulateDelivery } from '../src/domain/simulator.js';
import { buildDemoLicenses } from '../src/domain/demo.js';

const NOW = new Date('2026-12-15T12:00:00Z');
const DAY = 86_400_000;
const ago = (d) => new Date(NOW.getTime() - d * DAY);

const make = (over = {}, start = ago(10)) => createLicense({
  title: 'Summer Reel', creator: 'Asha Rao', startsAt: start,
  terms: { placements: ['reels'], regions: ['US-TX', 'UK-LDN'], rates: [{ placement: 'reels', region: 'US-TX', per1kCents: 250 }],
    baseFeeCents: 50000, baseTermDays: 30, onExpiry: 'convert_to_metered', ...over },
}, NOW);

const ev = (region, impressions, daysAgo = 1, placement = 'reels') =>
  ({ placement, region, impressions, ts: ago(daysAgo).toISOString() });

test('terms fill missing rates from the cheapest rate for the placement and generate 7 clauses', () => {
  const t = normalizeTerms({ placements: ['reels'], regions: ['US-TX', 'UK-LDN'], rates: [{ placement: 'reels', region: 'US-TX', per1kCents: 250 }] });
  assert.deepEqual(t.rates.map((r) => r.per1kCents), [250, 250]);
  assert.equal(t.clauses.length, 7);
  assert.throws(() => normalizeTerms({ placements: ['tv'] }), /Unknown placement/);
});

test('licensed usage is billed at the clause c2 rate', () => {
  const lic = make();
  const c = ingestUsage(lic, [ev('US-TX', 10000)], { now: NOW });
  assert.equal(c.billed, 10000);
  const u = usageSummary(lic, NOW);
  assert.equal(u.costCents, 2500);
  assert.equal(u.rows[0].clause, 'c2');
});

test('out-of-territory usage is flagged into one open breach, never billed', () => {
  const lic = make();
  ingestUsage(lic, [ev('CA-TOR', 6000, 2), ev('CA-TOR', 4000, 1)], { now: NOW });
  assert.equal(lic.breaches.length, 1);
  assert.equal(lic.breaches[0].impressions, 10000);
  assert.equal(lic.breaches[0].proposedRate, 375); // cheapest reels rate 250 x 1.5
  assert.equal(usageSummary(lic, NOW).costCents, 0);
  assert.equal(displayStatus(lic, NOW), 'breach');
});

test('licensing a breach adds the region and bills the stored usage under c7', () => {
  const lic = make();
  ingestUsage(lic, [ev('CA-TOR', 10000)], { now: NOW });
  resolveBreach(lic, lic.breaches[0].id, 'license', { now: NOW });
  assert.ok(lic.terms.regions.includes('CA-TOR'));
  const u = usageSummary(lic, NOW);
  assert.equal(u.costCents, 3750);
  assert.equal(u.rows[0].clause, 'c7');
  const r = checkRights(lic, { placement: 'reels', region: 'CA-TOR' }, NOW);
  assert.equal(r.verdict, 'allowed');
  assert.match(r.message, /clause c7/);
  assert.notEqual(displayStatus(lic, NOW), 'breach');
  assert.throws(() => resolveBreach(lic, lic.breaches[0].id, 'stop'), /already licensed/);
});

test('usage over the monthly cap is held, not billed', () => {
  const lic = make({ monthlyCapCents: 3000 });
  ingestUsage(lic, [ev('US-TX', 10000, 2), ev('US-TX', 10000, 1)], { now: NOW });
  const u = usageSummary(lic, NOW);
  assert.equal(u.costCents, 2500);
  assert.equal(u.heldImpressions, 10000);
  assert.equal(displayStatus(lic, NOW), 'cap_reached');
});

test('licensing a breach near the cap bills only up to the cap and holds the rest (c5)', () => {
  const lic = make({ monthlyCapCents: 3000 });
  ingestUsage(lic, [ev('US-TX', 10000, 2), ev('CA-TOR', 10000, 1)], { now: NOW }); // $25.00 billed, $5.00 headroom
  resolveBreach(lic, lic.breaches[0].id, 'license', { now: NOW });
  const u = usageSummary(lic, NOW);
  assert.equal(u.costCents, 3000); // never above the cap
  assert.equal(u.billedImpressions, 10000 + 1333); // $5.00 at $3.75 per 1k
  assert.equal(u.heldImpressions, 10000 - 1333);
  assert.equal(u.flaggedImpressions, 0);
  assert.equal(displayStatus(lic, NOW), 'cap_reached');
  assert.match(lic.history[0].text, /8,667 of its impressions are held, not billed: the monthly cap is reached \(clause c5\)/);
});

test('licensing a breach when the cap is already reached holds all of it', () => {
  const lic = make({ monthlyCapCents: 2500 });
  ingestUsage(lic, [ev('US-TX', 10000, 2), ev('US-TX', 1000, 2), ev('CA-TOR', 4000, 1)], { now: NOW });
  resolveBreach(lic, lic.breaches[0].id, 'license', { now: NOW });
  const u = usageSummary(lic, NOW);
  assert.equal(u.costCents, 2500);
  assert.equal(u.heldImpressions, 1000 + 4000);
});

test('metered license converts at base-term end and keeps billing', () => {
  const lic = make({}, ago(31));
  assert.equal(lic.lifecycle, 'metered');
  ingestUsage(lic, [ev('US-TX', 1000)], { now: NOW });
  assert.equal(usageSummary(lic, NOW).rows[0].clause, 'c4');
  assert.equal(checkRights(lic, { placement: 'reels', region: 'US-TX' }, NOW).verdict, 'allowed_metered');
});

test('fixed-term license: usage after the end is out of rights', () => {
  const lic = make({ onExpiry: 'end' }, ago(32));
  assert.equal(lic.lifecycle, 'ended');
  const c = ingestUsage(lic, [ev('US-TX', 5000)], { now: NOW });
  assert.equal(c.after_rights, 5000);
  assert.equal(displayStatus(lic, NOW), 'out_of_rights');
  assert.equal(needsAction(lic, NOW)[0].kind, 'out_of_rights');
  assert.equal(checkRights(lic, { placement: 'reels', region: 'US-TX' }, NOW).verdict, 'ended');
});

test('expiring within 7 days shows in needs action', () => {
  const lic = make({}, ago(26));
  assert.equal(displayStatus(lic, NOW), 'expiring');
  assert.match(needsAction(lic, NOW)[0].text, /4 days/);
  assert.equal(applyExpiry(lic, NOW), false);
});

test('rights check answers yes, no with a proposed rate, and future dates', () => {
  const lic = make({ onExpiry: 'end' });
  assert.equal(checkRights(lic, { placement: 'reels', region: 'UK-LDN' }, NOW).verdict, 'allowed');
  const no = checkRights(lic, { placement: 'stories', region: 'CA-TOR' }, NOW);
  assert.equal(no.verdict, 'not_licensed');
  assert.match(no.message, /clause c7/);
  assert.equal(checkRights(lic, { placement: 'reels', region: 'US-TX', date: new Date(NOW.getTime() + 40 * DAY).toISOString() }, NOW).verdict, 'out_of_rights');
});

test('region and placement parsing accepts names and codes', () => {
  assert.equal(parseRegion('toronto'), 'CA-TOR');
  assert.equal(parseRegion('uk-ldn'), 'UK-LDN');
  assert.equal(parseRegion('Paris'), null);
  assert.equal(parsePlacement('Stories'), 'stories');
  assert.equal(parsePlacement('reel'), 'reels');
});

test('contract review flags the sample contract, high risk first', () => {
  const flags = reviewContract(SAMPLE_CONTRACT);
  assert.ok(flags.length >= 4);
  assert.equal(flags[0].severity, 'high');
  assert.ok(flags.some((f) => /perpetuity/.test(f.clauseExcerpt)));
  assert.equal(reviewContract('1. Fee. Brand pays $500 within 30 days. 2. Term. Thirty days.').length, 0);
});

test('simulator is deterministic for a seed', () => {
  const args = { videoRef: 'summer_reel', placements: ['reels'], regions: ['US-TX'], end: NOW, days: 3, seed: 's' };
  assert.deepEqual(simulateDelivery(args), simulateDelivery(args));
  assert.equal(simulateDelivery(args).length, 3);
});

test('demo workspace covers expiring, out-of-rights and metered licenses', () => {
  const [summer, legDay, unboxing] = buildDemoLicenses(NOW);
  assert.equal(displayStatus(summer, NOW), 'expiring');
  assert.equal(displayStatus(legDay, NOW), 'out_of_rights');
  assert.ok(['metered', 'cap_reached'].includes(displayStatus(unboxing, NOW)));
});
