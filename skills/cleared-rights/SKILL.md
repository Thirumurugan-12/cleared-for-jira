---
name: cleared-rights
description: Check whether a brand may run a creator (UGC) video as a paid ad in a given region and placement, list ads whose usage rights need action, and explain a creator license's terms and spend. Use when someone asks "can we run <video> in <place>?", "which ads lose their rights this week?", or about a creator license's terms, territories, rates, cap or expiry. Requires the Cleared MCP server (Atlassian Forge app "Cleared: creator ad rights for Jira").
allowed-tools: check-usage-rights list-rights-needing-action get-license-details
---

# Cleared: creator ad rights

Cleared tracks the usage licenses behind creator videos that a brand runs as Meta ads: territories, placements, base term, rates per 1,000 impressions, monthly cap, and clauses c1–c7. These tools read that data from the brand's Jira site. They never change a license.

## Connect

Cleared exposes these tools through the Atlassian MCP server:

```
claude mcp add --transport http cleared https://mcp.atlassian.com/forge/286a70c4-b738-49d2-a625-75e8c76803c3
```

Then run `/mcp` in Claude Code and finish the Atlassian sign-in, picking the site where Cleared is installed. A site or org admin must first allow the app's tools for external MCP clients (Atlassian Administration → Apps → Sites → your site → Connected apps). Tools run with the signed-in user's permissions on that site.

## Tools

| Tool | Use it for | Inputs |
|---|---|---|
| `check-usage-rights` | "Can we run X in Y?" Returns a verdict and the clause behind it | `video` (title), `region` (name like "Toronto" or code like "CA-TOR"), optional `placement` (Reels, Stories, Feed; default Reels), optional `date` (YYYY-MM-DD) |
| `list-rights-needing-action` | "What needs attention?" Lists out-of-territory use, ads running after their rights ended, rights ending within 7 days, capped usage | none |
| `get-license-details` | Terms, dates, rates, cap, clauses and this month's usage for one license | `video` (title) |

Verdicts from `check-usage-rights`:

- `allowed`: licensed, at the quoted rate (clause c2).
- `allowed_metered`: base term is over, but the license converted to metered usage (clause c4); quote the rate and cap.
- `not_licensed`: that region or placement isn't in the license. Quote the proposed rate (clause c7) and say it needs the creator's agreement.
- `out_of_rights` / `ended`: a fixed-term license has ended. Running the ad needs a renewal.
- `unknown_license` / `unknown_region` / `unknown_placement` / `bad_date`: ask the user to correct the input; the message lists valid values.

## How to answer

1. Lead with **Yes** or **No**, then the reason and the clause (c1–c7) it rests on.
2. Never guess terms, dates or rates: call a tool. If a license isn't found, show the known titles the tool returns.
3. Usage figures in the demo come from a **simulated** Meta delivery feed. Say "simulated" when you quote them.
4. You can't change licenses. To license a new region, stop an ad or dispute use, point the user to the **Content license** panel on the Jira work item, or the **Rights Desk** page in Jira.

## Examples

- "Can we run Summer Reel in Toronto on Reels?" → `check-usage-rights { video: "Summer Reel", region: "Toronto", placement: "Reels" }`
- "Which ads lose their rights this week?" → `list-rights-needing-action {}`
- "What's the cap on Unboxing, and how much have we spent?" → `get-license-details { video: "Unboxing" }`
- "Before I add Sydney to the campaign: which videos can run there?" → `get-license-details` for each candidate, then `check-usage-rights` with `region: "Sydney"`.
