# Privacy policy: Cleared: creator ad rights for Jira

Last updated: 20 December 2026

Cleared is an Atlassian Forge app for Jira. It was built for the Codegeist 2026 hackathon and is provided free, as is. This policy explains what data the app handles, where that data is kept, and what it is used for.

## Who is responsible

The app is published by its developer, the GitHub user Thirumurugan-12. For privacy questions or requests, open an issue at https://github.com/Thirumurugan-12/cleared-for-jira/issues. Mark the issue "privacy" and do not include personal data in it; we will reply and arrange a private channel if needed.

## What the app stores

When people use Cleared on your Jira site, the app stores:

| Data | Example | Why |
|---|---|---|
| License records your users create | video title, creator name, territories, placements, rates, monthly cap, dates, clauses | To show the rights register and check whether an ad may run |
| Usage figures | impressions per day, placement and region | To work out spend and catch out-of-territory use. In this version they come from a built-in simulator, not from Meta |
| Links between licenses and Jira work items | `ADS-1` → license | To show the license panel on the right work item |
| An activity history on each license | time, the Atlassian account ID of the user who acted, and what they did (for example "Licensed Toronto at $3.75 per 1k") | So the team can see who made each decision |

Creator names, and any notes users type, are personal data about people outside your organization. Enter only what your team needs to manage the license.

The app does not collect names, email addresses, passwords or payment details of Jira users. It does not use cookies or tracking, and it does not run analytics.

## Where the data is kept

All app data is stored in Forge storage, which Atlassian hosts on its own cloud platform. The app makes no calls to servers outside Atlassian: it declares no external egress. Data stays in the Atlassian environment that hosts your site, under Atlassian's own security and data-residency arrangements (see https://www.atlassian.com/trust).

Contract text pasted into **Contract review** is checked by the app's own Forge function against fixed rules (no AI model) and returned to the screen. It is not stored.

## What the app does in your Jira site

- It reads work items you attach licenses to (`read:jira-work`).
- When a license panel opens, or the Rovo agent is asked about a campaign, it asks Teamwork Graph which Atlassian goal that work item contributes to, and reads the goal's name, link, archived flag and due date (`read:graph:issue:jira`, `read:graph:goal:atlassian`). This runs as the person viewing, so it returns only goals they can already see. The goal is shown and not stored.
- Once a day it adds a comment to a linked work item when that ad's rights are about to end or have ended (`write:jira-work`). The comment is posted by the app, not as any user.
- Rovo agent actions and MCP tools are **read-only**: the three MCP tools, and the agent's fourth action, which reads the campaign goal described above. They return license data to the person asking. License data is shared across the site: anyone who can open the app, use its Rovo agent or connect an allowed MCP client can read every license. When someone uses the Rovo agent, or connects an MCP client, the question and the answer are processed by Rovo or by that client under their own terms.

## Sharing

We do not sell, rent or share app data with anyone. We cannot see your site's app data in the normal course of running the app. Atlassian, as the hosting platform, processes it on your behalf.

## Retention and deletion

Data stays in your site's Forge storage until someone deletes it:

- **Delete license** (on the license, in Rights Desk) permanently removes that license, its usage and its activity history, including any creator name and account IDs in it.
- **Reset demo** replaces the demo licenses and their history.
- **Uninstall the app** and Atlassian deletes all of the app's stored data under its Forge data-retention rules.

If an Atlassian user closes their account, their account ID may remain in license histories until the license is deleted.

## Children

The app is a business tool and is not meant for children.

## Changes

If this policy changes, we update the date above and the file in the public repository.
