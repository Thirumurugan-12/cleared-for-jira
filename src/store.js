// Persistence in Forge KVS.
//   lic:<id>        -> license document (see docs/SPEC.md §5)
//   issue:<KEY>     -> license id linked to a Jira work item
import { kvs, WhereConditions } from '@forge/kvs';
import { applyExpiry } from './domain/rights.js';

const licKey = (id) => `lic:${id}`;
const issueKey = (key) => `issue:${key}`;

export async function listLicenses() {
  const out = [];
  let cursor;
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith('lic:')).limit(50);
    if (cursor) q = q.cursor(cursor);
    const page = await q.getMany();
    out.push(...page.results.map((r) => r.value));
    cursor = page.nextCursor;
  } while (cursor);
  for (const lic of out) if (applyExpiry(lic)) await saveLicense(lic);
  return out;
}

/** Load a license and apply any pending expiry so every read sees the current lifecycle. */
export async function getLicense(id) {
  const lic = await kvs.get(licKey(id));
  if (!lic) return null;
  if (applyExpiry(lic)) await saveLicense(lic);
  return lic;
}

export async function saveLicense(lic) {
  lic.updatedAt = new Date().toISOString();
  await kvs.set(licKey(lic.id), lic);
  return lic;
}

export async function deleteLicense(id) {
  const lic = await kvs.get(licKey(id));
  if (lic?.issueKey) await kvs.delete(issueKey(lic.issueKey));
  await kvs.delete(licKey(id));
}

export async function licenseForIssue(key) {
  const id = await kvs.get(issueKey(key));
  return id ? getLicense(id) : null;
}

export async function linkIssue(lic, key) {
  const existing = await kvs.get(issueKey(key));
  if (existing && existing !== lic.id) throw new Error(`${key} already has a license attached.`);
  if (lic.issueKey && lic.issueKey !== key) await kvs.delete(issueKey(lic.issueKey));
  lic.issueKey = key;
  await kvs.set(issueKey(key), lic.id);
  return saveLicense(lic);
}

export async function unlinkIssue(lic) {
  if (lic.issueKey) await kvs.delete(issueKey(lic.issueKey));
  lic.issueKey = null;
  return saveLicense(lic);
}

/** Find a license by (fuzzy) title, for the Rovo actions. */
export async function findByTitle(title) {
  const all = await listLicenses();
  const t = String(title ?? '').trim().toLowerCase();
  return all.find((l) => l.title.toLowerCase() === t)
    ?? all.find((l) => l.title.toLowerCase().includes(t) || t.includes(l.title.toLowerCase()))
    ?? null;
}
