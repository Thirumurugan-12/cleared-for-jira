# Judges' test path (about 10 minutes)

Cleared tells a brand's marketing team, before they ship an ad, whether they still have the rights to run the creator video in it. Everything below works on a plain Jira Cloud site. Rovo is needed only for steps 6 and 7.

Usage numbers come from a built-in, clearly labelled **Meta delivery simulator**. The app does not connect to Meta.

**App ID:** `ari:cloud:ecosystem::app/286a70c4-b738-49d2-a625-75e8c76803c3`

## 0. Install (1 min)

1. Open the installation link given in the Devpost submission ("Installation link for the judges").
2. Pick your Jira site and approve. The app asks for `read:jira-work`, `write:jira-work` and `storage:app`. It sends no data outside Atlassian.

## 1. Load the demo (30 s)

1. In Jira, go to **Apps → Rights Desk**.
2. Click **Load demo workspace**.

You should see 3 licenses, **3 need action** (1 urgent), and roughly $900 of spend this month (figures shift a little day to day, because the simulated history is relative to today):

- **Leg Day Vlog**: fixed-term license, rights ended, but the ad is still delivering, so it shows *Out of rights* (red).
- **Summer Reel**: base term ends in 3 days, then converts to metered (amber).
- **Unboxing**: metered, at its $250 monthly cap, so extra usage is *held, not billed*.

## 2. The register (1 min)

Open the **All licenses** tab: status, days left, territories, spend against cap. Click **Summer Reel** to open it, then look at the **Terms** tab: the clauses c1–c7 every cost line traces back to.

## 3. Put a license on an ad's work item (2 min)

1. Create any work item, for example "Summer Reel — Meta ad".
2. On the work item, click the **Apps** icon under the title → **Content license**.
3. In the panel, pick **Summer Reel — Asha Rao** and click **Attach**.

The panel shows this month's spend, projection, cap and a daily impressions chart, right where the ad is managed.

## 4. Catch an out-of-territory run (2 min)

1. In the panel, click **Simulate a Toronto run**. Toronto is not in Summer Reel's territories.
2. A red **breach** banner appears. The impressions are **flagged, not billed**.
3. Click **License it at $3.75 per 1k** (clause c7, 1.5× the creator's rate). The banner clears, Toronto joins the territories, spend rises, and the **Activity** tab records who decided. You could instead choose **Stop the ad there** or **Dispute**.

## 5. Contract review, no AI (1 min)

Back on **Rights Desk**, open **Contract review**, click **Use a sample contract** and then **Review contract**. Rules (not a model) flag terms like *perpetual*, *worldwide* and *all media*, with suggested changes.

## 6. Ask the Rovo agent (1 min, needs Rovo)

Click **Ask Rovo**, switch to the **Rights Desk** agent, and try:

- "Can we run Summer Reel in Toronto on Reels?" (before step 4 it answers No and quotes the c7 rate; after it, Yes)
- "Which ads lose their rights this week?"
- "What's the cap on Unboxing, and how much have we spent?"

## 7. Use the same tools from Claude Code or Cursor (2 min, needs Rovo)

Cleared's three read-only tools are exposed as an MCP server.

1. A site admin allows them: **Atlassian Administration → Apps → Sites → your site → Connected apps → Cleared** and turn on the tools.
2. Connect a client:
   ```
   claude mcp add --transport http cleared https://mcp.atlassian.com/forge/286a70c4-b738-49d2-a625-75e8c76803c3
   ```
   Run `/mcp`, sign in to Atlassian and pick your site.
3. Ask: "Using Cleared, can we run Leg Day Vlog in London?"

[`skills/cleared-rights/SKILL.md`](../skills/cleared-rights/SKILL.md) tells any agent how to use the tools.

## Also running

A **daily check** converts licenses to metered at the end of the base term, ends fixed-term ones, and comments on the linked work item 7 days before rights end and on the day they end. It runs once a day, so you won't see it during a short test; the comments start with "Cleared:".

## Clean up

- **Reset demo** restores the three demo licenses. It also unlinks them from work items, so attach Summer Reel again if you want the panel back.
- To remove one license, open it on Rights Desk and use **Delete license** at the bottom (it asks you to confirm).
- Uninstalling the app deletes all of its data.
