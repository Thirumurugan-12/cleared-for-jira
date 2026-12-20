# Cleared: creator ad rights for Jira

Know, before you ship an ad, whether you still have the rights to run it.

Cleared is a Forge app for brand marketing teams that run creator (UGC) videos as paid Meta ads. It keeps a rights register in Jira, puts the license on the ad's own work item, checks delivery against the terms, and answers "can we run this in Toronto?" with a yes or no, the rate, and the clause behind it.

**Judges: start with the 10-minute test path in [`docs/JUDGES.md`](docs/JUDGES.md).**

| | |
|---|---|
| Install (judges) | installation link from the Devpost submission |
| Demo video | YouTube link from the Devpost submission |
| Spec and design | [`docs/SPEC.md`](docs/SPEC.md) |
| Privacy · Terms | [`docs/PRIVACY.md`](docs/PRIVACY.md) · [`docs/TERMS.md`](docs/TERMS.md) |

Built for Codegeist 2026. Rebuilt on Forge from an earlier RoyaltyMeter prototype (FastAPI): only the domain rules and the ideas were ported, this is a new codebase.

## The problem

A creator video comes with a usage license: a fee, a base term of about 30 days, and named territories and placements. The license lives in a PDF or an email thread. The ad lives in an ads manager. Nothing connects them.

So on day 31 a team either pauses an ad that is working or keeps running it without the rights, and expanding a campaign into a new market breaks the territory terms quietly. Both are legal risk, a surprise invoice, and a damaged creator relationship.

## What it does

- **A rights register, not a spreadsheet.** Every license with a derived status (Active, Expiring, Metered, Cap reached, Breach, Out of rights, Ended), days left, territories and spend against its monthly cap, plus a Needs action list sorted by urgency.
- **The license on the ad's work item.** Attach a license to the Jira work item where the ad is planned. The panel shows this month's spend, the projection, the cap, the daily delivery and the clause behind every cost line.
- **Out-of-territory delivery flagged, never billed and never dropped.** Impressions in a market the license does not cover are held until a person decides: license that market at the contract's out-of-territory rate (clause c7), stop the ad there, or dispute it. The decision and who made it are recorded.
- **A monthly cap that holds.** Usage over the cap is held, not billed, so a working ad keeps running and no surprise invoice lands.
- **Rights that end are caught.** A daily check converts a metered license or ends a fixed-term one at the end of its base term, and comments on the linked work item 7 days before and on the day it happens.
- **Contract review without AI.** Paste a creator contract and get the clauses that cause disputes, each with the risk in plain language and a fairer wording to ask for. Rules, not a model.
- **Answers where people ask.** A Rovo agent and an MCP server answer from the same three read-only tools, in Jira, in Rovo, or from Claude Code and Cursor. The agent can also say which campaign goal an ad's work item contributes to and whether it is still live.
- **Campaign context from Teamwork Graph.** For an ad's work item, Cleared shows the goal it contributes to and whether that goal is still live, so a rights decision can say whether the campaign is still running.

## The 60-second tour

1. Install, then open **Apps → Rights Desk** and click **Load demo workspace**. Three licenses appear with delivery history and three items under Needs action.
2. Open **Leg Day Vlog**: a fixed-term license whose rights ended while the ad kept delivering, shown as Out of rights.
3. Open **Summer Reel** and click **Simulate a Toronto run**. Toronto is not in its territories, so the impressions are flagged and held.
4. License it at the c7 rate. The market joins the territories, the banner clears, spend rises, and the Activity tab records the decision and who made it.
5. On any work item, open **Apps → Content license** and attach Summer Reel to see the same numbers where the ad is planned.
6. Ask the Rovo agent "Can we run Summer Reel in Toronto on Reels?" and get a verdict, a rate and a clause.

## How it decides

Every impression ends in exactly one state, and every state traces to a clause.

| Delivery | State | Clause |
|---|---|---|
| Inside the licensed placement and territory, under the cap | Billed at the licensed rate | c2 |
| Inside the license, but the month's cap is reached | Held, not billed | c5 |
| Outside the licensed placement or territory | Flagged, attached to one open breach until someone decides | c7 |
| After a fixed-term license's base term ends | After-rights use, flagged for pause or renewal | c4 |
| After a metered license's base term ends | Billed at the agreed rates | c4 |

Status is derived from those facts on every read, never stored separately. One pure module (`src/domain`) serves the page, the issue panel, the scheduled trigger, the Rovo actions and the MCP tools, so no two surfaces can disagree. It has no Forge imports and is covered by `node --test`.

## Campaign context (Teamwork Graph)

On a work item, the panel asks Teamwork Graph which goal the work item contributes to (`jiraWorkItemGoals`) and whether that goal is still live: not archived, and either with no due date or a due date still ahead. It is one extra line in the panel, and it is what lets an answer say "this campaign is still running" rather than guessing.

Goals need Atlassian Goals on the site. If a work item has no linked goal, or the site has none, the panel says so and everything else works unchanged.

## Permissions and data

| Scope | Why |
|---|---|
| `read:jira-work` | Read the work items a license is attached to, and one work item's ID when resolving its goal |
| `write:jira-work` | Post one comment on a linked work item when its rights are about to end or have ended |
| `storage:app` | License records, usage rows and activity history, in Forge key-value storage |
| `read:graph:issue:jira` | Read the work item node in Teamwork Graph to find its goal |
| `read:graph:goal:atlassian` | Read that goal's name, URL, archived flag and due date |

No external egress: every call goes to Atlassian APIs, and all data stays in Forge storage. The goal is read from Teamwork Graph when the panel opens and is not stored. Every agent action and MCP tool is read-only; licenses change only through the app's own UI, which records who decided.

## Run it yourself

1. **Node:** the Forge CLI needs Node `^22.23.4`, `^24.22.1` or `>=26.12.1`.
2. **CLI:** `npm install -g @forge/cli`, then `forge --version`.
3. **Developer site:** create a free Atlassian Cloud developer site at https://developer.atlassian.com/ (Jira, with Rovo if you want the agent and MCP steps).
4. **Log in:** `forge login` (create an API token at https://id.atlassian.com/manage-profile/security/api-tokens).
5. **Register:** `forge register` if you are running your own copy; it writes `app.id` into `manifest.yml`.
6. **Lint, deploy, install:**
   ```
   npm install
   npm test
   forge lint
   forge deploy
   forge install        # choose Jira and your dev site
   ```
7. **Develop:** `forge tunnel` for live reload.

## Rovo agent and MCP

The `rovo:agent` module gives Jira a "Rights Desk" agent with four read-only actions: the three below plus the campaign goal. The `rovo:mcp` module exposes the three read tools as MCP tools:

```
https://mcp.atlassian.com/forge/286a70c4-b738-49d2-a625-75e8c76803c3
```

1. The site needs Rovo turned on. An admin then allows the app's tools for external MCP clients (Atlassian Administration → Apps → Sites → your site → Connected apps).
2. `claude mcp add --transport http cleared https://mcp.atlassian.com/forge/286a70c4-b738-49d2-a625-75e8c76803c3`, then `/mcp` to sign in.
3. Add `skills/cleared-rights/SKILL.md` to your agent's skills for usage guidance.

The manifest declares the `app.rovo` metadata (tag `cleared`) that Atlassian requires for `rovo:mcp` apps from 5 January 2027.

## Tests

```
npm test        # node --test test/*.test.mjs
```

The suite covers the rights engine: rating, the cap hold, out-of-territory flagging and the c7 multiplier, after-rights detection, expiry, breach resolution, and reading the campaign goal from a Teamwork Graph answer.

## Limits

- **No Meta connection yet.** Delivery checks (out-of-territory flagging, the monthly cap, after-rights use and spend) need ad delivery data. This version has no Meta connection, so that data comes only from the built-in, labelled simulator. A live Meta Marketing API feed is the next step. The register, rights checks, expiry alerts, contract review and campaign goal work on real licenses today.
- Rovo is not on every site, so everything a judge needs works without it: register, panel, breaches, contract review, daily check.
- Verdicts and contract flags are aids, not legal advice. They are only as good as the terms entered.
- Single-tenant by design: anyone who can open the app sees every license on the site.

## Layout

```
manifest.yml               Forge modules: Jira global page, issue panel, scheduled trigger,
                           Rovo agent, 4 read-only actions, rovo:mcp server (3 tools)
src/domain/                Pure rights engine, no Forge imports, unit-tested
  terms.js                 Placements, regions, rate card, clauses c1-c7
  rights.js                Status, usage ingest and trust rules, breaches, expiry, licensing a market
  redFlags.js              Deterministic contract review
  simulator.js             Labelled Meta delivery simulator
  demo.js                  One-click demo workspace
  goals.js                 Reads a Teamwork Graph goal answer: linked, live or not
src/teamworkGraph.js       Goal linked to a work item, and whether it is still live
src/store.js               Forge KVS persistence
src/index.js               UI resolver
src/scheduled.js           Daily expiry check and Jira comments
src/actions.js             Rovo actions and MCP tools
skills/cleared-rights/     Open SKILL.md for third-party agents using the MCP tools
src/frontend/*.jsx         UI Kit: Rights Desk page, license panel
test/                      node --test suite
```

## License

MIT, see [LICENSE](LICENSE).
