// Teamwork Graph: the goal an ad's work item contributes to. Read at request time, never stored.
import api, { route } from '@forge/api';
import { goalFromGraph, issueAri } from './domain/goals.js';

const GOAL_QUERY = `query cleared_workItemGoals($id: ID!) {
  jiraWorkItemGoals(id: $id, first: 5) {
    edges { node { __typename ... on AtlassianGoal { id name key url archived dueDateEndedAt } } }
  }
}`;

async function resolveIssueId(issueKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=id`);
  if (!res.ok) throw new Error(`Could not read ${issueKey} (${res.status}).`);
  return (await res.json()).id;
}

/**
 * The goal this work item contributes to, and whether it is still live.
 * Never throws: the panel must render whether or not the graph answers.
 */
export async function goalForWorkItem({ issueKey, issueId, cloudId }, now = new Date()) {
  try {
    const id = issueId ?? (issueKey ? await resolveIssueId(issueKey) : null);
    if (!id || !cloudId) return { linked: false, reason: 'no_context' };
    const ask = async () => {
      const r = await api.asUser().requestTeamworkGraph(GOAL_QUERY, { id: issueAri(cloudId, id) });
      return { res: r, body: await r.json().catch(() => null) };
    };
    let { res, body } = await ask();
    // The graph's permission service sometimes answers 503 "retry after a short delay"; retry once.
    if (body?.errors?.some((e) => e?.extensions?.retryable)) {
      await new Promise((ok) => setTimeout(ok, 400));
      ({ res, body } = await ask());
    }
    if (!res.ok && !body?.errors?.length) {
      console.warn(`Teamwork Graph answered ${res.status}.`);
      return { linked: false, reason: 'graph_error', message: `Graph answered ${res.status}.` };
    }
    if (body?.errors?.length) console.warn(`Teamwork Graph errors: ${JSON.stringify(body.errors).slice(0, 800)}`);
    return goalFromGraph(body, now);
  } catch (e) {
    console.warn(`Teamwork Graph call failed: ${e?.message ?? e}`);
    return { linked: false, reason: 'graph_error', message: e?.message ?? String(e) };
  }
}
