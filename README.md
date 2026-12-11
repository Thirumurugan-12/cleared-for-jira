# Cleared: creator ad rights for Jira (Codegeist 2026)

Know, before you ship an ad, whether you still have the rights to run it.

This is a Forge app for brand marketing teams that run creator (UGC) videos as Meta ads. It keeps a rights register in Jira, puts a license panel on each ad's work item, and runs deterministic trust rules: out-of-territory use is flagged, usage after the rights end is caught, and spend stays under a monthly cap. It also includes rules-based contract review and a Rovo agent that answers "can we run this in Toronto?".

- **Judges: start with the 10-minute test path in [`docs/JUDGES.md`](docs/JUDGES.md).**
- Spec and plan: [`docs/SPEC.md`](docs/SPEC.md)
- [Privacy policy](docs/PRIVACY.md) · [Terms of use](docs/TERMS.md)
- Rebuilt for Forge from our earlier RoyaltyMeter project (a FastAPI backend). Only the domain rules and ideas were ported; this is a new Forge codebase.

## Layout

```
manifest.yml               Forge modules: Jira global page, issue panel, scheduled trigger, Rovo agent, 3 actions, rovo:mcp server
src/domain/                Pure rights engine (no Forge imports), unit-tested
  terms.js                 terms, rate card, clauses c1–c7
  rights.js                status, usage ingest + trust rules, breaches, expiry, rights check
  redFlags.js              deterministic contract review
  simulator.js             labelled Meta delivery simulator
  demo.js                  one-click demo workspace
src/store.js               Forge KVS persistence
src/index.js               UI resolver
src/scheduled.js           daily expiry check + Jira comments
src/actions.js             Rovo actions / MCP tools: check-usage-rights, list-rights-needing-action, get-license-details
skills/cleared-rights/     Open-source SKILL.md for third-party agents (Claude Code, Cursor…) using the MCP tools
src/frontend/*.jsx         UI Kit: Rights Desk page, license panel
test/                      node --test suite
```

## Run it yourself

1. **Node:** the Forge CLI needs Node `^22.23.4`, `^24.22.1` or `>=26.12.1` (`.nvmrc` pins 22).
2. **CLI:** `npm install -g @forge/cli`, then check with `forge --version`.
3. **Developer site:** create a free Atlassian Cloud developer site at https://developer.atlassian.com/ (Jira, with Rovo if available).
4. **Log in:** `forge login` (create an API token at https://id.atlassian.com/manage-profile/security/api-tokens).
5. **Register:** `forge register`. This adds `app.id` to `manifest.yml`.
6. **Lint, deploy, install:**
   ```
   forge lint
   forge deploy
   forge install        # choose Jira and your dev site
   ```
7. **Try it:** in Jira, open **Apps → Rights Desk → Load demo workspace**. Then open any work item and attach "Summer Reel" in the **Content license** panel.
8. **Develop:** `forge tunnel` for live reload; `npm test` for the domain tests.

## MCP server (Atlassian MCP bonus)

The `rovo:mcp` module exposes the three read-only actions as MCP tools at
`https://mcp.atlassian.com/forge/286a70c4-b738-49d2-a625-75e8c76803c3`.

1. The site needs Rovo turned on. An admin then allows the app's tools for external MCP clients (Atlassian Administration → Apps → Sites → your site → Connected apps).
2. `claude mcp add --transport http cleared https://mcp.atlassian.com/forge/286a70c4-b738-49d2-a625-75e8c76803c3`, then `/mcp` to sign in.
3. Add `skills/cleared-rights/SKILL.md` to your agent's skills for usage guidance.

The manifest declares the `app.rovo` metadata (tag `cleared`) that Atlassian requires for `rovo:mcp` apps from 5 Jan 2027.

## Status

- [x] Rights engine with 13 unit tests (`npm test`)
- [x] Rights Desk page, Content license panel, contract review, daily check, one-click demo data
- [x] Rovo agent "Rights Desk" with 3 actions, tested end to end on a Rovo-enabled site
- [x] `rovo:mcp` server + `skills/cleared-rights/SKILL.md`
- [x] Deployed to production
- [ ] Demo video and Devpost submission

Usage data in the demo comes from a clearly labelled Meta delivery simulator. Live Meta Marketing API ingestion is on the roadmap.

## License

MIT, see [LICENSE](LICENSE).
