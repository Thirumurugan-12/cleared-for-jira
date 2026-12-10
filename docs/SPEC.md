# Cleared: creator ad rights for Jira — Codegeist 2026 spec

Registered Forge app name: "Cleared: creator ad rights for Jira". The Jira page and the Rovo agent are called "Rights Desk". Built on Atlassian Forge, rebuilt from our RoyaltyMeter project (Stripe "Make it Count", 5 Dec 2026).

- **Deadline:** Tue 22 Dec 2026, 12:00 PM Pacific (Wed 23 Dec, 01:30 AM IST). Aim to submit by 21 Dec.
- **Category:** Apps for Business Teams (marketing). Our competitor scan found 0 public Codegeist 2026 repos in marketing, campaigns or brand (`docs/research/competition.md`).
- **Bonus prize:** Best Agents — Rovo (`rovo:agent` + reusable actions). Stretch: Atlassian MCP (`rovo:mcp`) exposing the same actions.

## 1. One line

> **Know, before you ship an ad, whether you still have the rights to run it.**

Cleared gives a brand's marketing team a live rights register for the creator videos they run as ads. Every license sits next to the Jira work item for the ad. The app tracks term, territory, placements and spend. It catches the ad that runs past its rights or outside its territory, and it answers "can we run this in Canada?" in one line.

## 2. Problem and audience

**Who:** performance marketing and creative-ops teams at US/UK direct-to-consumer brands, and the agencies running ads for them. They run dozens to hundreds of creator (UGC) videos as Meta ads, and they already track creative work in Jira.

**Pain (first-hand, from our work at a creator-tech startup; see RoyaltyMeter `docs/pitch.md` for sources):**
- Creator usage licenses are flat-fee PDFs, typically **30 days**. The license lives in an email or a drive, and the ad lives in Ads Manager. Nobody connects them.
- At day 30 the team either **pauses its best-performing ad** or **keeps running it without rights**. That's legal and relationship risk, and often a surprise invoice later.
- Expanding to a new market (say, Toronto) quietly breaks territory terms.
- Contracts arrive with clauses nobody on the marketing team reads ("perpetual", "worldwide", "all media").

**What judges should take away:** this is a specific, real audience with a costly problem. It isn't another "AI summarises your Jira".

## 3. Theme fit

Brief: *"Give business teams the context to act decisively… with the right information in front of them."*
The decision is "ship, scale or pause this ad". The context is the license terms, rights status and usage, shown on the work item where that decision is made.

## 4. Scope

### Must ship (MVP, judged build)
1. **License register** (Jira global page "Rights Desk"):
   - Every license shows its status lozenge (Active, Expiring in N days, Metered, Out of rights, Breach, Cap reached, Ended).
   - Days left, territories and spend this month.
   - **Needs action** list at the top: breaches, rights ending within 7 days, ads past their rights.
2. **License panel on a Jira work item** (`jira:issuePanel`):
   - Attach an existing license, or create one from the standard creator license form.
   - Shows the terms as numbered clauses (c1–c7), a usage meter by placement × region, and the month's cost against the cap.
   - Breach banner with **License this region / Stop / Dispute** actions.
3. **Two kinds of license.** Both kinds already exist in our RoyaltyMeter code:
   - **Fixed term (legacy):** rights end at expiry. Usage after that is *Out of rights*, a breach.
   - **Metered (the RoyaltyMeter model):** at expiry the license converts to metered usage at the agreed rates, under a monthly cap.
4. **Trust rules enforced in code** (ported from `royaltymeter/backend/app/services.py`):
   - Out-of-territory usage is flagged. It's never silently billed and never silently dropped.
   - Usage that would exceed the monthly cap is held, not billed.
   - Every cost line traces to a clause (c2 rates, c4 after-term, c7 out-of-territory) and to logged usage.
5. **Usage source:**
   - A clearly labelled **Meta delivery simulator**, ported from `simulator.py`.
   - "Simulate 7 days" and "Simulate a Toronto run" buttons.
   - Real Meta Marketing API ingestion is roadmap and is stated as such in the video.
6. **Contract review:**
   - Paste contract text and get red flags (severity, explanation, suggested change) from the deterministic rules in `ai.py` (`RED_FLAG_RULES`).
   - This works with no AI at all, which matters because Rovo may be off on judges' sites.
7. **Daily check** (`scheduledTrigger`):
   - Converts metered licenses at base-term end.
   - Marks fixed licenses as ended.
   - Adds a Jira comment on the linked work item: "Rights for this ad end in 7 days / ended today".
8. **Rovo agent "Rights Desk"** (`rovo:agent`) with reusable actions:
   - `check-usage-rights(license, region, placement, date?)` → allowed / allowed at metered rate / not licensed (proposed rate) / out of rights.
   - `list-rights-needing-action()` → breaches and expiries.
   - Conversation starters: "Can we run Summer Reel in Toronto?", "Which ads lose their rights this week?"
9. **Demo data in one click:**
   - "Load demo workspace" seeds 3 licenses (Summer Reel, Leg Day Vlog, Unboxing) with simulated history.
   - Judges see a full app within 30 seconds of installing.

### Should ship (if days 10–14 allow)
- `rovo:mcp` module exposing `check-usage-rights` to Cursor or Claude, plus an open-source `skill.md`. This enters the MCP bonus.
- Confluence macro "License terms" that renders a license's clauses on a campaign brief page.
- Optional Forge LLM pass over contract text for flags the regexes miss. Deterministic flags stay the default.
- Renewal request: drafts the renewal terms (metered conversion) as a Jira comment or Confluence page for the creator.

### Won't ship (state as roadmap)
- Live Meta Ads API ingestion, payments (Stripe/Metronome), and creator-side login.
- Teamwork Graph connector. Revisit only if the EAP is open and time remains.

## 5. Architecture

| Piece | Forge module / tech |
|---|---|
| Rights Desk page | `jira:globalPage`, UI Kit (`@forge/react`), native look plus UI Kit charts |
| License panel | `jira:issuePanel`, UI Kit |
| Backend | One resolver function (`@forge/resolver`), Node.js 22 runtime |
| Storage | Forge KVS (`@forge/kvs`): `lic:<id>` documents, `issue:<KEY>` → license id index, `meta:*` |
| Daily check | `scheduledTrigger` (interval `day`) |
| Agent | `rovo:agent` + `action` modules backed by the same domain code |
| Domain logic | `src/domain/*`: pure JS, no Forge imports, unit-tested with `node --test` |

**Data model** (one KVS document per license, small enough to stay under value limits):

```
License {
  id, title, creator, videoRef, issueKey?, kind: 'fixed' | 'metered',
  lifecycle: 'active' | 'metered' | 'ended',
  startsAt, baseEndDate,
  terms: { placements[], regions[], rates[{placement,region,per1kCents}], baseFeeCents,
           baseTermDays, monthlyCapCents?, unlicensedMultiplier, onExpiry, clauses[c1..c7] },
  usage: [{ day, placement, region, impressions, status: billed|held|flagged|after_rights, rateCents, breachId? }],
  breaches: [{ id, placement, region, impressions, firstSeen, status: open|licensed|stopped|disputed, proposedRate }],
  history: [{ at, actor, text }]
}
```

**Status, derived not stored** (ported from `display_status`). The first match wins:
1. `ended`
2. `breach` (an open breach)
3. `out_of_rights` (a fixed license is past its end and its usage is still arriving)
4. `cap_reached`
5. `expiring` (fewer than 7 days left)
6. `metered`
7. `active`

**Permissions:** `read:jira-work`, `write:jira-work` (comments on linked items), `storage:app`. No external egress in the MVP.

## 6. Demo script (under 5 minutes; Presentation is 20% of the score)

1. **0:00** Problem. "A brand runs 120 creator ads. Which ones can it still legally run?"
2. **0:30** Rights Desk. The "Needs action" list shows 1 breach (Toronto) and 1 license ending in 3 days.
3. **1:00** Open the Jira work item for the "Summer Reel" ad. The panel shows terms, a live meter, and the cost against the cap.
4. **1:40** Simulate a Toronto run (labelled simulated). A red banner appears. Click "License Toronto at $X per 1k". The banner clears, the cost line cites clause c7, and history records who decided.
5. **2:30** Contract review: paste a brand-drafted contract. Four red flags appear ("perpetual", "worldwide", …) with suggested fixes.
6. **3:10** Rovo: "Can we run Leg Day Vlog in Sydney on Stories next week?" → "Not licensed. Proposed rate $4.50 per 1k (1.5× the creator's rate); licensing needs the creator's consent." Then "Which ads lose their rights this week?"
7. **4:00** Daily check: show the auto-comment on the work item. Close on the line "If your content keeps working, you should keep earning."

## 7. How each judging criterion is covered

| Criterion (20% each) | Answer |
|---|---|
| Technological implementation | Deterministic rights engine with unit tests, scheduled trigger, KVS index, agent actions sharing one domain layer. No single hardcoded path: judges can create their own licenses. |
| Design | Native UI Kit, one coherent flow from register to work item to agent, honest "simulated" labels, empty states, one-click demo data. |
| Potential impact | Named audience (DTC performance marketing teams), first-hand pain, concrete money at stake. Sources come from RoyaltyMeter's researched pitch; no invented customers. |
| Innovation | The only marketing / content-rights app found among 615 public Codegeist 2026 repos. License-to-meter conversion is a new idea in Atlassian's ecosystem. |
| Presentation | Story-led 4-minute video from the script above. |

## 8. Plan (16 days)

| Days | Dates | Work |
|---|---|---|
| 1–2 | Dec 6–7 | Forge login/register/deploy; scaffold (done); domain port and tests (done in scaffold); KVS store |
| 3–5 | Dec 8–10 | License panel: create/attach, terms, meter, breach actions |
| 6–7 | Dec 11–12 | Rights Desk page, Needs-action list, demo loader |
| 8 | Dec 13 | Scheduled trigger and Jira comments |
| 9–10 | Dec 14–15 | Rovo agent and actions; test on a dev site with Rovo (`forge site provision` or a dev site with Rovo enabled) |
| 11 | Dec 16 | Contract review UI |
| 12–13 | Dec 17–18 | Polish, empty states, install from the sharing link on a fresh site; stretch: `rovo:mcp` |
| 14 | Dec 19 | Record video, write Devpost text |
| 15 | Dec 20 | Buffer; fresh-site install test |
| 16 | Dec 21 | Submit |

## 9. Risks

| Risk | Mitigation |
|---|---|
| Rovo off on judges' site | Core value (register, panel, breaches, contract review) needs no Rovo. Agent is an extra, shown in the video. |
| Rules: an existing project must be rebuilt in Forge after 27 Oct | This is a new Forge codebase with a manifest and several modules. Only the domain logic and ideas are ported, by us. |
| Stripe event rules on reuse | **Owner to check** the Make it Count rules for anything on IP or reuse. |
| Judges' install friction | Sharing link, one-click demo data, setup steps in the submission. |
| Forge module syntax drift (Rovo modules are newer) | `forge lint` on every change; check developer.atlassian.com before day 9. |
| Simulated data looks fake | Label it everywhere and explain the real Meta API path as roadmap. |

## 10. Open decisions (owner: team)
- ~~Final name~~ Decided 6 Dec: **Cleared** (agent and page: Rights Desk).
- Solo or team? This affects whether the "should ship" items are realistic.
- Marketplace listing (a separate bonus prize) instead of MCP as the stretch?
