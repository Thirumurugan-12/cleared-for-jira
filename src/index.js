// Resolver for the Rights Desk page and the license panel.
import Resolver from '@forge/resolver';
import {
  STATUS_META, acknowledgeAfterRights, createLicense, daysLeft, displayStatus, ingestUsage, needsAction,
  resolveBreach, usageSummary, log,
} from './domain/rights.js';
import { PLACEMENTS, REGIONS, placementLabel, regionLabel } from './domain/terms.js';
import { SAMPLE_CONTRACT, reviewContract } from './domain/redFlags.js';
import { simulateBreachRun, simulateDelivery } from './domain/simulator.js';
import { buildDemoLicenses } from './domain/demo.js';
import * as store from './store.js';
import { cloudIdOf } from './domain/goals.js';
import { goalForWorkItem } from './teamworkGraph.js';

const resolver = new Resolver();

const actorOf = (context) => context?.accountId ?? 'user';

function summary(lic, now = new Date()) {
  const status = displayStatus(lic, now);
  const usage = usageSummary(lic, now);
  return {
    id: lic.id, title: lic.title, creator: lic.creator, issueKey: lic.issueKey, kind: lic.kind, lifecycle: lic.lifecycle, demo: !!lic.demo,
    status, statusLabel: STATUS_META[status].label, statusAppearance: STATUS_META[status].appearance,
    daysLeft: daysLeft(lic, now), baseEndDate: lic.baseEndDate,
    regions: lic.terms.regions.map(regionLabel), placements: lic.terms.placements.map(placementLabel),
    costCents: usage.costCents, capCents: usage.capCents, impressions: usage.billedImpressions,
  };
}

function detail(lic) {
  const now = new Date();
  const breaches = lic.breaches.map((b) => ({ ...b, regionLabel: regionLabel(b.region), placementLabel: placementLabel(b.placement) }));
  return { ...summary(lic, now), terms: lic.terms, usage: usageSummary(lic, now), breaches,
    history: lic.history.slice(0, 15), needsAction: needsAction(lic, now) };
}

async function mustGet(id) {
  const lic = await store.getLicense(id);
  if (!lic) throw new Error('License not found.');
  return lic;
}

resolver.define('getOptions', () => ({
  placements: PLACEMENTS.map((p) => ({ value: p, label: placementLabel(p) })),
  regions: REGIONS.map((r) => ({ value: r.code, label: `${r.label} (${r.code})` })),
  sampleContract: SAMPLE_CONTRACT,
}));

resolver.define('getDesk', async () => {
  const now = new Date();
  const all = await store.listLicenses();
  const items = all.flatMap((l) => needsAction(l, now)).sort((a, b) => a.severity - b.severity);
  return {
    licenses: all.map((l) => summary(l, now)).sort((a, b) => a.title.localeCompare(b.title)),
    needsAction: items,
    totals: {
      licenses: all.length,
      monthCostCents: all.reduce((s, l) => s + usageSummary(l, now).costCents, 0),
      needsAction: items.length,
      urgent: items.filter((i) => i.severity === 1).length,
    },
  };
});

resolver.define('getLicense', async ({ payload }) => detail(await mustGet(payload.id)));

resolver.define('getForIssue', async ({ context }) => {
  const key = context.extension?.issue?.key;
  const lic = key ? await store.licenseForIssue(key) : null;
  const unlinked = lic ? [] : (await store.listLicenses()).filter((l) => !l.issueKey)
    .map((l) => ({ value: l.id, label: `${l.title} — ${l.creator}` }));
  // Campaign context from Teamwork Graph; never blocks the panel.
  const goal = key
    ? await goalForWorkItem({ issueKey: key, issueId: context.extension?.issue?.id, cloudId: cloudIdOf(context) })
    : { linked: false, reason: 'no_context' };
  return { issueKey: key, license: lic ? detail(lic) : null, unlinked, goal };
});

resolver.define('createLicense', async ({ payload, context }) => {
  const key = context.extension?.issue?.key ?? null;
  const lic = createLicense({ ...payload, issueKey: null });
  if (key) await store.linkIssue(lic, key);
  else await store.saveLicense(lic);
  return detail(lic);
});

resolver.define('attachLicense', async ({ payload, context }) => {
  const key = context.extension?.issue?.key;
  if (!key) throw new Error('Open a Jira work item to attach a license.');
  const lic = await mustGet(payload.id);
  log(lic, new Date(), actorOf(context), `Attached to ${key}.`);
  return detail(await store.linkIssue(lic, key));
});

resolver.define('detachLicense', async ({ payload }) => {
  const lic = await mustGet(payload.id);
  await store.unlinkIssue(lic);
  return { ok: true };
});

resolver.define('simulateDelivery', async ({ payload }) => {
  const lic = await mustGet(payload.id);
  const events = simulateDelivery({ videoRef: lic.videoRef || lic.title, placements: lic.terms.placements,
    regions: lic.terms.regions, end: new Date(), days: payload.days ?? 7, seed: `${lic.id}:${Date.now()}` });
  const counts = ingestUsage(lic, events);
  await store.saveLicense(lic);
  return { counts, license: detail(lic) };
});

resolver.define('simulateBreach', async ({ payload }) => {
  const lic = await mustGet(payload.id);
  const events = simulateBreachRun({ placement: payload.placement ?? lic.terms.placements[0],
    region: payload.region ?? 'CA-TOR', impressions: payload.impressions ?? 15000, seed: `${lic.id}:${Date.now()}` });
  const counts = ingestUsage(lic, events);
  await store.saveLicense(lic);
  return { counts, license: detail(lic) };
});

resolver.define('resolveBreach', async ({ payload, context }) => {
  const lic = await mustGet(payload.id);
  resolveBreach(lic, payload.breachId, payload.action, { actor: actorOf(context), note: payload.note ?? '' });
  await store.saveLicense(lic);
  return detail(lic);
});

resolver.define('acknowledgeAfterRights', async ({ payload, context }) => {
  const lic = await mustGet(payload.id);
  acknowledgeAfterRights(lic, payload.resolution, { actor: actorOf(context) });
  await store.saveLicense(lic);
  return detail(lic);
});

resolver.define('setCap', async ({ payload, context }) => {
  const lic = await mustGet(payload.id);
  const cap = payload.capCents ? Math.round(Number(payload.capCents)) : null;
  if (cap !== null && !(cap > 0)) throw new Error('Cap must be a positive amount.');
  lic.terms = { ...lic.terms, monthlyCapCents: cap };
  lic.capHeld = false; // held usage stays recorded; new usage is rated against the new cap
  log(lic, new Date(), actorOf(context), cap ? `Monthly cap set to $${(cap / 100).toFixed(2)}.` : 'Monthly cap removed.');
  await store.saveLicense(lic);
  return detail(lic);
});

resolver.define('reviewContract', ({ payload }) => ({ flags: reviewContract(payload.text ?? '') }));

resolver.define('loadDemo', async () => {
  const existing = await store.listLicenses();
  for (const l of existing.filter((x) => x.demo)) await store.deleteLicense(l.id);
  const demo = buildDemoLicenses();
  for (const l of demo) await store.saveLicense(l);
  return { created: demo.length };
});

resolver.define('deleteLicense', async ({ payload }) => {
  await store.deleteLicense(payload.id);
  return { ok: true };
});

export const handler = resolver.getDefinitions();
