// Deterministic contract review. Ported from royaltymeter/backend/app/ai.py (RED_FLAG_RULES).
// Works with no AI, so contract review still runs on sites where Rovo or Forge LLMs are off.
// Written from the brand's side: what each clause means for the team running the ad, and the creator relationship.

const RULES = [
  [/in perpetuity|perpetual(ly)?/i, 'high',
    'Perpetual rights for a one-time fee: creators increasingly refuse these or demand far higher fees, and they leave nothing to renew on fair terms.',
    'Limit the base term to 30 days; after that convert to metered usage per 1k impressions.'],
  [/world\s*-?\s*wide|throughout the (world|universe)|any territory/i, 'high',
    'Worldwide rights hide which markets you actually pay for and invite disputes when you expand.',
    'List the licensed territories (e.g. US-TX, UK-LDN). Other regions are licensed separately at the creator\'s rate.'],
  [/all media|any (and all )?media|now known or hereafter devised|any format/i, 'high',
    '"All media" covers TV, billboards and platforms nobody priced; creators often contest it.',
    'License only the placements agreed (e.g. Meta Reels and Stories).'],
  [/irrevocabl[ey]/i, 'high',
    'Irrevocable rights cannot be withdrawn even for non-payment, which creators push back on hard.',
    'Make the license revocable for non-payment or breach, with a 7-day cure period.'],
  [/exclusiv(e|ity)/i, 'medium',
    'Exclusivity usually needs extra pay; without it the clause is likely unenforceable or resented.',
    'Remove exclusivity, or price it separately for a fixed category and period.'],
  [/modif(y|ication)|\bedit\b|alter|derivative works?/i, 'medium',
    'Unlimited edits can misrepresent the creator and trigger takedown requests.',
    'Allow cropping and captions only; other edits need the creator\'s written approval.'],
  [/without (further )?(compensation|payment)|no additional (fee|compensation)|royalty[- ]free/i, 'high',
    'No pay for continued use is the main reason creators refuse renewals or go public about a brand.',
    'After the base term, bill usage per 1k impressions by placement and region, within a monthly cap.'],
  [/sub-?licen[cs]e|assign(able|ment)?/i, 'medium',
    'Sublicensing lets the video pass to other companies; agencies and creators both object.',
    'No sublicensing or assignment without the creator\'s written consent.'],
  [/waive[sd]? .{0,40}(moral|rights|claims)/i, 'medium',
    'Broad waivers are often unenforceable and damage the relationship.',
    'Keep moral rights; grant only the specific usage rights listed.'],
];

function clauses(text) {
  const flat = String(text ?? '').split(/\s+/).join(' ').trim();
  if (!flat) return [];
  let parts = flat.split(/\s(?=\d{1,2}\.\s+[A-Z])/);
  if (parts.length < 3) parts = flat.split(/(?<=[.;])\s+(?=[A-Z])/);
  return parts.map((p) => p.trim()).filter(Boolean);
}

const body = (c) => c.replace(/^\d{1,2}\.\s+[A-Z][A-Za-z ]{0,40}\.\s+/, '');
const trim = (c, n = 300) => (c.length <= n ? c : `${c.slice(0, n).replace(/\s+\S*$/, '')}…`);
const ORDER = { high: 0, medium: 1, low: 2 };

/** One flag per offending clause; several issues in one clause are combined. */
export function reviewContract(text) {
  const flags = [];
  for (const clause of clauses(text)) {
    const hits = RULES.filter(([re]) => re.test(clause));
    if (!hits.length) continue;
    const severity = hits.some((h) => h[1] === 'high') ? 'high' : hits[0][1];
    const top = hits.filter((h) => h[1] === severity);
    flags.push({
      clauseExcerpt: trim(body(clause)),
      severity,
      explanation: [...new Set(top.slice(0, 3).map((h) => h[2]))].join(' '),
      suggestedChange: top.length === 1 ? top[0][3]
        : '30 days included, then metered per 1k impressions by placement and region, licensed territories and placements only, revocable for non-payment.',
    });
  }
  return flags.sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}

export const SAMPLE_CONTRACT = `1. Grant. Creator grants Brand an irrevocable, worldwide license to use the Video in all media now known or hereafter devised.
2. Term. The license is granted in perpetuity.
3. Fee. Brand pays Creator $500. No additional compensation is due for any use of the Video.
4. Edits. Brand may edit, alter or create derivative works of the Video.
5. Assignment. Brand may sublicense or assign this license to its affiliates and agencies.
6. Payment. Payment is due within 30 days of delivery.`;
