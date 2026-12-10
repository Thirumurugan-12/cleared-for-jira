// Daily check: apply base-term expiry and warn on the linked Jira work item.
import api, { route } from '@forge/api';
import { applyExpiry, daysLeft, log } from './domain/rights.js';
import { listLicenses, saveLicense } from './store.js';

const adf = (text) => ({
  type: 'doc', version: 1,
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

async function comment(issueKey, text) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: adf(text) }),
  });
  if (!res.ok) console.warn(`Comment on ${issueKey} failed: ${res.status}`);
}

export async function run() {
  const now = new Date();
  let changed = 0;
  for (const lic of await listLicenses()) {
    let dirty = false;
    if (applyExpiry(lic, now)) {
      dirty = true;
      if (lic.issueKey) {
        await comment(lic.issueKey, lic.lifecycle === 'metered'
          ? `Cleared: the base term for "${lic.title}" ended today. The license is now metered at the agreed rates (clause c4); the ad can keep running.`
          : `Cleared: rights for "${lic.title}" ended today (clause c4). Pause the ad or agree a renewal with ${lic.creator}.`);
      }
    }
    const left = daysLeft(lic, now);
    const warnKey = `warned7:${lic.baseEndDate}`;
    if (lic.lifecycle === 'active' && left !== null && left <= 7 && left > 0 && lic.lastWarning !== warnKey) {
      lic.lastWarning = warnKey;
      dirty = true;
      log(lic, now, 'system', `Rights reminder: ${left} day${left === 1 ? '' : 's'} left in the base term.`);
      if (lic.issueKey) {
        await comment(lic.issueKey, lic.terms.onExpiry === 'convert_to_metered'
          ? `Cleared: "${lic.title}" has ${left} day(s) left in its base term, then it converts to metered usage.`
          : `Cleared: rights for "${lic.title}" end in ${left} day(s). Renew with ${lic.creator} or plan to pause the ad.`);
      }
    }
    if (dirty) { await saveLicense(lic); changed++; }
  }
  console.log(`Daily rights check: ${changed} license(s) updated.`);
}
