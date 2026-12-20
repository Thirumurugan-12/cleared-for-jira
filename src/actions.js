// Rovo actions. Reusable by any agent; they share the domain layer with the UI.
import { STATUS_META, checkRights, daysLeft, displayStatus, needsAction, openBreaches, usageSummary } from './domain/rights.js';
import { money, parsePlacement, parseRegion, placementLabel, regionLabel, REGIONS } from './domain/terms.js';
import { findByTitle, listLicenses } from './store.js';
import { cloudIdOf, goalSentence } from './domain/goals.js';
import { goalForWorkItem } from './teamworkGraph.js';

const inputs = (payload) => payload?.inputs ?? payload ?? {};

export async function checkUsageRights(payload) {
  const { video, region, placement, date } = inputs(payload);
  const lic = await findByTitle(video);
  if (!lic) {
    const titles = (await listLicenses()).map((l) => l.title);
    return { verdict: 'unknown_license',
      message: `No license found for "${video}". Known licenses: ${titles.join(', ') || 'none yet (load the demo workspace on the Rights Desk page)'}.` };
  }
  const reg = parseRegion(region);
  if (!reg) return { verdict: 'unknown_region', message: `Unknown region "${region}". Known regions: ${REGIONS.map((r) => r.label).join(', ')}.` };
  const pl = parsePlacement(placement || 'reels');
  if (!pl) return { verdict: 'unknown_placement', message: `Unknown placement "${placement}". Use Reels, Stories or Feed.` };
  if (date && Number.isNaN(new Date(date).getTime())) return { verdict: 'bad_date', message: `"${date}" is not a date. Use YYYY-MM-DD.` };
  const result = checkRights(lic, { placement: pl, region: reg, date });
  return { license: lic.title, creatorName: lic.creator, issueKey: lic.issueKey, placement: pl, region: reg,
    assumedPlacement: !placement, ...result };
}

export async function listNeedsAction() {
  const now = new Date();
  const items = (await listLicenses()).flatMap((l) => needsAction(l, now).map((i) => ({ ...i, issueKey: l.issueKey })))
    .sort((a, b) => a.severity - b.severity);
  return { count: items.length, items: items.map(({ kind, text, issueKey }) => ({ kind, text, issueKey })),
    note: 'Usage figures come from simulated Meta delivery in this demo.' };
}

/** Full terms and this month's usage for one license, so an agent can explain or plan around it. */
export async function getLicenseDetails(payload) {
  const { video } = inputs(payload);
  const lic = await findByTitle(video);
  if (!lic) {
    const titles = (await listLicenses()).map((l) => l.title);
    return { found: false, message: `No license found for "${video}". Known licenses: ${titles.join(', ') || 'none yet'}.` };
  }
  const now = new Date();
  const status = displayStatus(lic, now);
  const u = usageSummary(lic, now);
  const t = lic.terms;
  return {
    found: true,
    license: lic.title, creatorName: lic.creator, issueKey: lic.issueKey,
    status: STATUS_META[status].label,
    kind: lic.kind === 'metered' ? 'Converts to metered usage after the base term' : 'Fixed term: rights end after the base term',
    baseTermStart: lic.startsAt.slice(0, 10), baseTermEnd: lic.baseEndDate.slice(0, 10), daysLeft: daysLeft(lic, now),
    placements: t.placements.map(placementLabel), regions: t.regions.map(regionLabel),
    ratesPer1kImpressions: t.rates.map((r) => `${placementLabel(r.placement)} · ${regionLabel(r.region)}: ${money(r.per1kCents)}`),
    monthlyCap: t.monthlyCapCents ? money(t.monthlyCapCents) : 'none',
    clauses: t.clauses.map((c) => `${c.id.toUpperCase()} ${c.title}: ${c.text}`),
    thisMonth: {
      billed: money(u.costCents), projected: money(u.projectedCents),
      billedImpressions: u.billedImpressions, heldOverCapImpressions: u.heldImpressions,
      unlicensedImpressions: u.flaggedImpressions, afterRightsImpressions: u.afterRightsImpressions,
      simulated: u.simulated,
    },
    openBreaches: openBreaches(lic).map((b) => ({
      where: `${placementLabel(b.placement)} in ${regionLabel(b.region)}`, impressions: b.impressions,
      proposedRate: `${money(b.proposedRate)} per 1k (clause c7)`,
    })),
  };
}

/** The goal the ad's work item contributes to, from Teamwork Graph, and whether it is still live. */
export async function getCampaignGoal(payload, context) {
  // Rovo puts the site and the open work item in payload.context; inputs come from the model, so check them.
  const where = payload?.context ?? {};
  const given = String(inputs(payload).issueKey ?? '').trim().toUpperCase();
  const issueKey = /^[A-Z][A-Z0-9_]*-\d+$/.test(given) ? given : String(where.jira?.issueKey ?? '').toUpperCase();
  if (!issueKey) return { linked: false, reason: 'no_issue', message: 'Give the ad\'s Jira work item key, for example ADS-1.' };
  const issueId = where.jira?.issueKey && String(where.jira.issueKey).toUpperCase() === issueKey ? where.jira.issueId : undefined;
  const r = await goalForWorkItem({ issueKey, issueId, cloudId: where.cloudId ?? cloudIdOf(context) });
  return { issueKey, ...r, message: goalSentence(r) };
}
