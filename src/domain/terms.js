// Terms model: placements, regions, rate card and standard clauses.
// Ported from royaltymeter/backend/app/common.py (normalize_terms, standard_clauses).

export const PLACEMENTS = ['reels', 'stories', 'feed'];
export const PLACEMENT_LABEL = { reels: 'Reels', stories: 'Stories', feed: 'Feed' };

export const REGIONS = [
  { code: 'US-TX', label: 'Texas', country: 'US' },
  { code: 'US-CA', label: 'California', country: 'US' },
  { code: 'US-NY', label: 'New York', country: 'US' },
  { code: 'US-FL', label: 'Florida', country: 'US' },
  { code: 'UK-LDN', label: 'London', country: 'UK' },
  { code: 'UK-MAN', label: 'Manchester', country: 'UK' },
  { code: 'CA-TOR', label: 'Toronto', country: 'CA' },
  { code: 'CA-VAN', label: 'Vancouver', country: 'CA' },
  { code: 'AU-SYD', label: 'Sydney', country: 'AU' },
];
const REGION_LABEL = Object.fromEntries(REGIONS.map((r) => [r.code, r.label]));

export const regionLabel = (code) => REGION_LABEL[code] ?? code;
export const placementLabel = (p) => PLACEMENT_LABEL[p] ?? p;

/** Accepts a region code ("CA-TOR") or a label ("Toronto", "toronto"). */
export function parseRegion(input) {
  const s = String(input ?? '').trim();
  if (!s) return null;
  const up = s.toUpperCase();
  if (REGION_LABEL[up]) return up;
  const hit = REGIONS.find((r) => r.label.toLowerCase() === s.toLowerCase());
  return hit ? hit.code : null;
}

export function parsePlacement(input) {
  const s = String(input ?? '').trim().toLowerCase().replace(/s?$/, '');
  return PLACEMENTS.find((p) => p.replace(/s$/, '') === s) ?? null;
}

export const money = (cents) =>
  `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const rateKey = (placement, region) => `${placement}|${region}`;

export function rateLookup(terms) {
  const out = new Map();
  for (const r of terms.rates ?? []) out.set(rateKey(r.placement, r.region), Number(r.per1kCents));
  return out;
}

export const isLicensed = (terms, placement, region) =>
  (terms.placements ?? []).includes(placement) && (terms.regions ?? []).includes(region);

export function standardClauses(t) {
  const pl = t.placements.map(placementLabel).join(', ') || 'none';
  const rg = t.regions.map(regionLabel).join(', ') || 'none';
  const rates = t.rates
    .map((r) => `${placementLabel(r.placement)} in ${regionLabel(r.region)}: ${money(r.per1kCents)} per 1,000 impressions`)
    .join('; ');
  const cap = t.monthlyCapCents;
  const metered = t.onExpiry === 'convert_to_metered';
  return [
    { id: 'c1', title: 'Grant of rights',
      text: `The creator grants the brand the right to run the video as paid Meta ads in ${pl}, in these territories only: ${rg}.` },
    { id: 'c2', title: 'Usage rates',
      text: `Licensed usage is billed per 1,000 delivered impressions: ${rates || 'as listed'}.` },
    { id: 'c3', title: 'Base fee and term',
      text: `The brand pays a base fee of ${money(t.baseFeeCents)} for a base term of ${t.baseTermDays} days.` },
    { id: 'c4', title: 'Usage after base term',
      text: metered
        ? 'When the base term ends the license does not lapse: it converts to metered usage at the rates in clause c2 and the ad may keep running.'
        : 'When the base term ends the rights end. Any further use needs a renewal agreed with the creator.' },
    { id: 'c5', title: 'Monthly cap',
      text: cap ? `Billable usage is capped at ${money(cap)} per calendar month. At the cap, billing stops until the brand raises the cap.`
        : 'No monthly cap applies.' },
    { id: 'c6', title: 'Prepaid commit',
      text: t.prepaidCommitCents ? `The brand prepays ${money(t.prepaidCommitCents)}, drawn down by usage before any further charge.`
        : 'No prepaid commit.' },
    { id: 'c7', title: 'Out-of-territory use',
      text: `Use outside the licensed placements or territories is flagged. The brand may license it at ${t.unlicensedMultiplier}x the creator's rate, stop, or dispute it.` },
  ];
}

const DEFAULT_RATE_CENTS = 300;

/**
 * Validate and complete terms: every licensed placement x region gets a rate (given, or the
 * cheapest given rate for that placement, or $3.00), and clauses are generated.
 * Throws Error with a readable message on invalid input.
 */
export function normalizeTerms(raw = {}) {
  const placements = [...new Set((raw.placements ?? []).map((p) => String(p).trim().toLowerCase()))];
  for (const p of placements) if (!PLACEMENTS.includes(p)) throw new Error(`Unknown placement "${p}".`);
  const regions = [...new Set((raw.regions ?? []).map((r) => String(r).trim().toUpperCase()).filter(Boolean))];
  const int = (v, d, name, max = Number.MAX_SAFE_INTEGER) => {
    if (v === undefined || v === null || v === '') return d;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`Invalid ${name}.`);
    return Math.round(n);
  };
  const onExpiry = raw.onExpiry ?? 'convert_to_metered';
  if (!['convert_to_metered', 'end'].includes(onExpiry)) throw new Error('onExpiry must be convert_to_metered or end.');
  const mult = raw.unlicensedMultiplier === undefined ? 1.5 : Number(raw.unlicensedMultiplier);
  if (!(mult >= 1 && mult <= 10)) throw new Error('unlicensedMultiplier must be between 1 and 10.');

  const given = new Map();
  for (const r of raw.rates ?? []) {
    given.set(rateKey(String(r.placement).toLowerCase(), String(r.region).toUpperCase()), int(r.per1kCents, 0, 'rate'));
  }
  const rates = [];
  for (const p of placements) {
    for (const r of regions) {
      let price = given.get(rateKey(p, r));
      if (price === undefined) {
        const same = [...given.entries()].filter(([k]) => k.startsWith(`${p}|`)).map(([, v]) => v);
        price = same.length ? Math.min(...same) : DEFAULT_RATE_CENTS;
      }
      rates.push({ placement: p, region: r, per1kCents: price });
    }
  }
  for (const [k, v] of given) {
    const [p, r] = k.split('|');
    if (!rates.some((x) => x.placement === p && x.region === r)) rates.push({ placement: p, region: r, per1kCents: v });
  }

  const t = {
    placements, regions, rates,
    baseFeeCents: int(raw.baseFeeCents, 0, 'base fee'),
    baseTermDays: int(raw.baseTermDays, 30, 'base term', 3650),
    monthlyCapCents: raw.monthlyCapCents ? int(raw.monthlyCapCents, null, 'monthly cap') : null,
    prepaidCommitCents: int(raw.prepaidCommitCents, 0, 'prepaid commit'),
    unlicensedMultiplier: mult,
    onExpiry,
  };
  t.clauses = standardClauses(t);
  return t;
}
