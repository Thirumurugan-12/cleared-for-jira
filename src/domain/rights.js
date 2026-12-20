// The rights engine: status, usage ingest with trust rules, breaches, expiry, rights checks.
// Ported from royaltymeter/backend/app/services.py and billing/rating.py.
// Pure functions over a plain license object; persistence lives in src/store.js.

import { isLicensed, money, normalizeTerms, placementLabel, rateKey, rateLookup, regionLabel } from './terms.js';

const DAY_MS = 86_400_000;
export const EXPIRING_DAYS = 7;

const dayOf = (iso) => String(iso).slice(0, 10);
const monthOf = (iso) => String(iso).slice(0, 7);

export function daysLeft(license, now = new Date()) {
  if (!license.baseEndDate) return null;
  return Math.ceil((new Date(license.baseEndDate).getTime() - now.getTime()) / DAY_MS);
}

export const openBreaches = (license) => (license.breaches ?? []).filter((b) => b.status === 'open');

/** Lifecycle transition at the end of the base term (flow E). Returns true if it changed. */
export function applyExpiry(license, now = new Date()) {
  if (license.lifecycle !== 'active' || !license.baseEndDate) return false;
  if (new Date(license.baseEndDate) > now) return false;
  license.lifecycle = license.terms.onExpiry === 'convert_to_metered' ? 'metered' : 'ended';
  log(license, now, 'system',
    license.lifecycle === 'metered'
      ? 'Base term ended. License converted to metered usage (clause c4).'
      : 'Base term ended. Rights for this video have ended (clause c4).');
  return true;
}

/** Display status, derived from lifecycle plus overlays. First match wins. */
export function displayStatus(license, now = new Date()) {
  const hasAfterRights = (license.usage ?? []).some(
    (u) => u.status === 'after_rights' && !u.resolved);
  if (openBreaches(license).length) return 'breach';
  if (hasAfterRights) return 'out_of_rights';
  if (license.lifecycle === 'ended') return 'ended';
  if (license.capHeld) return 'cap_reached';
  const left = daysLeft(license, now);
  if (license.lifecycle === 'active' && left !== null && left <= EXPIRING_DAYS) return 'expiring';
  return license.lifecycle;
}

export const STATUS_META = {
  active: { label: 'Active', appearance: 'success' },
  expiring: { label: 'Expiring', appearance: 'moved' },
  metered: { label: 'Metered', appearance: 'inprogress' },
  cap_reached: { label: 'Cap reached', appearance: 'moved' },
  breach: { label: 'Breach', appearance: 'removed' },
  out_of_rights: { label: 'Out of rights', appearance: 'removed' },
  ended: { label: 'Ended', appearance: 'default' },
};

export function log(license, now, actor, text) {
  license.history = license.history ?? [];
  license.history.unshift({ at: now.toISOString(), actor, text });
  license.history = license.history.slice(0, 50);
}

function monthBilledCents(license, month) {
  return (license.usage ?? [])
    .filter((u) => u.status === 'billed' && monthOf(u.day) === month)
    .reduce((s, u) => s + (u.impressions * u.rateCents) / 1000, 0);
}

export function proposedBreachRate(license, placement, region) {
  const rates = rateLookup(license.terms);
  let base = rates.get(rateKey(placement, region));
  if (base === undefined) {
    const same = license.terms.rates.filter((r) => r.placement === placement).map((r) => r.per1kCents);
    base = same.length ? Math.min(...same) : Math.min(...license.terms.rates.map((r) => r.per1kCents), 300);
  }
  return Math.round(base * (license.terms.unlicensedMultiplier ?? 1.5));
}

let seq = 0;
const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${(seq++).toString(36)}`;

/**
 * Apply the trust rules to delivery events and store them on the license (aggregated by day x cell x status).
 *  - outside placements/territories -> flagged, attached to one open breach per cell (never silently billed or dropped)
 *  - fixed-term license past its end   -> after_rights (the ad is running without rights)
 *  - over the monthly cap              -> held (never billed above the cap)
 *  - otherwise                         -> billed at the clause c2 rate
 */
export function ingestUsage(license, events, { now = new Date(), simulated = true } = {}) {
  const rates = rateLookup(license.terms);
  const cap = license.terms.monthlyCapCents;
  const monthCost = new Map();
  const counts = { billed: 0, held: 0, flagged: 0, after_rights: 0 };
  license.usage = license.usage ?? [];
  license.breaches = license.breaches ?? [];
  const end = license.baseEndDate ? new Date(license.baseEndDate) : null;

  for (const ev of [...events].sort((a, b) => String(a.ts).localeCompare(String(b.ts)))) {
    const day = dayOf(ev.ts);
    const month = monthOf(ev.ts);
    let status;
    let rateCents = 0;
    let breachId;
    if (!isLicensed(license.terms, ev.placement, ev.region)) {
      status = 'flagged';
      let b = license.breaches.find((x) => x.status === 'open' && x.placement === ev.placement && x.region === ev.region);
      if (!b) {
        b = { id: newId('b'), placement: ev.placement, region: ev.region, impressions: 0, firstSeen: ev.ts,
          status: 'open', proposedRate: proposedBreachRate(license, ev.placement, ev.region) };
        license.breaches.push(b);
        log(license, now, 'system',
          `Out-of-territory use detected: ${placementLabel(ev.placement)} in ${regionLabel(ev.region)} (clause c7).`);
      }
      b.impressions += ev.impressions;
      if (ev.ts < b.firstSeen) b.firstSeen = ev.ts;
      breachId = b.id;
    } else if (license.terms.onExpiry === 'end' && end && new Date(ev.ts) >= end) {
      status = 'after_rights';
    } else {
      rateCents = rates.get(rateKey(ev.placement, ev.region)) ?? 0;
      const amount = (ev.impressions * rateCents) / 1000;
      if (!monthCost.has(month)) monthCost.set(month, monthBilledCents(license, month));
      if (license.capHeld || (cap && monthCost.get(month) + amount > cap + 1e-9)) {
        status = 'held';
        license.capHeld = true;
      } else {
        status = 'billed';
        monthCost.set(month, monthCost.get(month) + amount);
      }
    }
    counts[status] += ev.impressions;
    const row = license.usage.find((u) => u.day === day && u.placement === ev.placement && u.region === ev.region
      && u.status === status && u.rateCents === rateCents && u.breachId === breachId);
    if (row) row.impressions += ev.impressions;
    else license.usage.push({ day, placement: ev.placement, region: ev.region, impressions: ev.impressions,
      status, rateCents, breachId, simulated });
  }
  if (counts.after_rights) {
    log(license, now, 'system',
      `${counts.after_rights.toLocaleString('en-US')} impressions delivered after the rights ended. Pause the ad or renew.`);
  }
  return counts;
}

/** Resolve an open breach: license the cell at the proposed rate, stop, or dispute. */
export function resolveBreach(license, breachId, action, { actor = 'user', note = '', now = new Date() } = {}) {
  const b = (license.breaches ?? []).find((x) => x.id === breachId);
  if (!b) throw new Error('Breach not found.');
  if (b.status !== 'open') throw new Error(`This breach is already ${b.status}.`);
  if (!['license', 'stop', 'dispute'].includes(action)) throw new Error('Action must be license, stop or dispute.');
  b.resolvedAt = now.toISOString();
  b.note = note;
  const where = `${placementLabel(b.placement)} in ${regionLabel(b.region)}`;
  if (action === 'license') {
    const t = license.terms;
    const rates = t.rates.filter((r) => !(r.placement === b.placement && r.region === b.region));
    rates.push({ placement: b.placement, region: b.region, per1kCents: b.proposedRate });
    license.terms = normalizeTerms({
      ...t,
      placements: t.placements.includes(b.placement) ? t.placements : [...t.placements, b.placement],
      regions: t.regions.includes(b.region) ? t.regions : [...t.regions, b.region],
      rates,
    });
    // Re-rate the held impressions at the c7 rate, still under the monthly cap (c5):
    // bill up to the cap's headroom in each month and hold the rest, never bill above it.
    const cap = license.terms.monthlyCapCents;
    const billedIn = new Map();
    let held = 0;
    const rows = license.usage.filter((u) => u.breachId === b.id).sort((x, y) => x.day.localeCompare(y.day));
    for (const u of rows) {
      const month = monthOf(u.day);
      if (!billedIn.has(month)) billedIn.set(month, monthBilledCents(license, month));
      const room = cap ? Math.max(0, cap - billedIn.get(month)) : Infinity;
      const fits = license.capHeld ? 0 : Math.min(u.impressions, Math.floor((room * 1000) / b.proposedRate + 1e-9));
      const over = u.impressions - fits;
      u.rateCents = b.proposedRate;
      u.fromBreach = true;
      if (fits > 0) {
        u.status = 'billed';
        u.impressions = fits;
        billedIn.set(month, billedIn.get(month) + (fits * b.proposedRate) / 1000);
        if (over > 0) license.usage.push({ ...u, status: 'held', impressions: over });
      } else {
        u.status = 'held';
      }
      if (over > 0) { held += over; license.capHeld = true; }
    }
    b.status = 'licensed';
    log(license, now, actor, `Licensed ${where} at ${money(b.proposedRate)} per 1k (clause c7).${held
      ? ` ${held.toLocaleString('en-US')} of its impressions are held, not billed: the monthly cap is reached (clause c5).` : ''}`);
  } else {
    b.status = action === 'stop' ? 'stopped' : 'disputed';
    log(license, now, actor, `${action === 'stop' ? 'Stopped' : 'Disputed'} out-of-territory use in ${where}.${note ? ` Note: ${note}` : ''}`);
  }
  return b;
}

/** Mark after-rights usage as handled (ad paused, or renewal agreed outside the app). */
export function acknowledgeAfterRights(license, resolution, { actor = 'user', now = new Date() } = {}) {
  let n = 0;
  for (const u of license.usage ?? []) if (u.status === 'after_rights' && !u.resolved) { u.resolved = resolution; n += u.impressions; }
  if (n) log(license, now, actor, resolution === 'paused' ? 'Ad paused after the rights ended.' : 'Renewal requested from the creator.');
  return n;
}

/** Usage meter for the current month, by cell, with cap and projection. Ported from usage_summary. */
export function usageSummary(license, now = new Date()) {
  const month = now.toISOString().slice(0, 7);
  const inMonth = (license.usage ?? []).filter((u) => monthOf(u.day) === month);
  const cells = new Map();
  for (const u of inMonth) {
    const k = `${u.placement}|${u.region}|${u.status}|${u.rateCents}`;
    const c = cells.get(k) ?? { placement: u.placement, region: u.region, status: u.status, per1kCents: u.rateCents,
      impressions: 0, fromBreach: !!u.fromBreach };
    c.impressions += u.impressions;
    cells.set(k, c);
  }
  const rows = [...cells.values()].map((c) => ({
    ...c,
    regionLabel: regionLabel(c.region),
    placementLabel: placementLabel(c.placement),
    amountCents: c.status === 'billed' ? Math.round((c.impressions * c.per1kCents) / 1000) : 0,
    clause: c.status === 'billed' ? (c.fromBreach ? 'c7' : license.lifecycle === 'metered' ? 'c4' : 'c2') : null,
  })).sort((a, b) => b.impressions - a.impressions);
  const cost = rows.reduce((s, r) => s + r.amountCents, 0);
  const sum = (st) => rows.filter((r) => r.status === st).reduce((s, r) => s + r.impressions, 0);
  const daysIn = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const elapsed = Math.max(1, now.getUTCDate());
  let projected = cost ? Math.round((cost / elapsed) * daysIn) : 0;
  if (license.terms.monthlyCapCents) projected = Math.min(projected, license.terms.monthlyCapCents);
  const daily = new Map();
  for (const u of inMonth) daily.set(u.day, (daily.get(u.day) ?? 0) + u.impressions);
  return {
    month, rows, costCents: cost, projectedCents: Math.max(projected, cost),
    capCents: license.terms.monthlyCapCents,
    billedImpressions: sum('billed'), heldImpressions: sum('held'),
    flaggedImpressions: sum('flagged'), afterRightsImpressions: sum('after_rights'),
    daily: [...daily.entries()].sort().map(([day, impressions]) => ({ day, impressions })),
    simulated: inMonth.some((u) => u.simulated),
  };
}

/**
 * Answer "can we run <license> in <region> on <placement> on <date>?".
 * verdict: allowed | allowed_metered | not_licensed | out_of_rights | ended
 */
export function checkRights(license, { placement, region, date } = {}, now = new Date()) {
  const when = date ? new Date(date) : now;
  const t = license.terms;
  const where = `${placementLabel(placement)} in ${regionLabel(region)}`;
  if (license.lifecycle === 'ended' && t.onExpiry !== 'convert_to_metered') {
    return { verdict: 'ended', message: `No. Rights for "${license.title}" have ended (clause c4). A renewal with ${license.creator} is needed.` };
  }
  if (!isLicensed(t, placement, region)) {
    const rate = proposedBreachRate(license, placement, region);
    return { verdict: 'not_licensed', proposedRateCents: rate,
      message: `No. ${where} is not licensed for "${license.title}". Under clause c7 the brand can license it at ${money(rate)} per 1,000 impressions (${t.unlicensedMultiplier}x the creator's rate); that needs ${license.creator}'s agreement.` };
  }
  const rate = rateLookup(t).get(rateKey(placement, region));
  const end = license.baseEndDate ? new Date(license.baseEndDate) : null;
  if (end && when >= end) {
    if (t.onExpiry === 'convert_to_metered') {
      return { verdict: 'allowed_metered', rateCents: rate,
        message: `Yes. After the base term "${license.title}" is metered (clause c4): ${where} is billed at ${money(rate)} per 1,000 impressions${t.monthlyCapCents ? `, capped at ${money(t.monthlyCapCents)} a month` : ''}.` };
    }
    return { verdict: 'out_of_rights', message: `No. Rights for "${license.title}" end on ${dayOf(license.baseEndDate)}. Running it after that needs a renewal with ${license.creator}.` };
  }
  // A placement/region added by licensing an out-of-territory run rests on clause c7, not c2.
  const viaBreach = (license.breaches || []).some((b) => b.status === 'licensed'
    && b.placement === placement && b.region === region);
  const until = !end ? 'until further notice'
    : t.onExpiry === 'convert_to_metered'
      ? `in its base term until ${dayOf(license.baseEndDate)}, then metered (clause c4)`
      : `until ${dayOf(license.baseEndDate)}`;
  return { verdict: 'allowed', rateCents: rate,
    message: `Yes. ${where} is licensed for "${license.title}" ${until}, at ${money(rate)} per 1,000 impressions (clause ${viaBreach ? 'c7' : 'c2'}).` };
}

/** Items for the "Needs action" list. */
export function needsAction(license, now = new Date()) {
  const items = [];
  for (const b of openBreaches(license)) {
    items.push({ kind: 'breach', severity: 1, licenseId: license.id, breachId: b.id,
      text: `${license.title}: running in ${regionLabel(b.region)} (${placementLabel(b.placement)}) without a license — ${b.impressions.toLocaleString('en-US')} impressions.` });
  }
  const after = (license.usage ?? []).filter((u) => u.status === 'after_rights' && !u.resolved)
    .reduce((s, u) => s + u.impressions, 0);
  if (after) {
    items.push({ kind: 'out_of_rights', severity: 1, licenseId: license.id,
      text: `${license.title}: ${after.toLocaleString('en-US')} impressions after the rights ended.` });
  }
  const left = daysLeft(license, now);
  if (license.lifecycle === 'active' && left !== null && left <= EXPIRING_DAYS) {
    items.push({ kind: 'expiring', severity: 2, licenseId: license.id,
      text: license.terms.onExpiry === 'convert_to_metered'
        ? `${license.title}: base term ends in ${left} day${left === 1 ? '' : 's'}, then converts to metered.`
        : `${license.title}: rights end in ${left} day${left === 1 ? '' : 's'}. Renew or plan to pause the ad.` });
  }
  if (license.capHeld) {
    items.push({ kind: 'cap', severity: 3, licenseId: license.id, text: `${license.title}: monthly cap reached; usage above it is held.` });
  }
  return items;
}

/** Create a license document from form input. */
export function createLicense({ title, creator, videoRef, issueKey, startsAt, terms }, now = new Date()) {
  if (!title?.trim()) throw new Error('Title is required.');
  if (!creator?.trim()) throw new Error('Creator is required.');
  const t = normalizeTerms(terms);
  if (!t.placements.length || !t.regions.length) throw new Error('Pick at least one placement and one region.');
  const start = startsAt ? new Date(startsAt) : now;
  const lic = {
    id: newId('l'), title: title.trim(), creator: creator.trim(), videoRef: videoRef ?? '', issueKey: issueKey ?? null,
    kind: t.onExpiry === 'end' ? 'fixed' : 'metered', lifecycle: 'active',
    startsAt: start.toISOString(), baseEndDate: new Date(start.getTime() + t.baseTermDays * DAY_MS).toISOString(),
    terms: t, usage: [], breaches: [], history: [], capHeld: false, createdAt: now.toISOString(),
  };
  log(lic, now, 'user', `License created: ${t.placements.map(placementLabel).join(', ')} in ${t.regions.map(regionLabel).join(', ')}.`);
  applyExpiry(lic, now);
  return lic;
}
