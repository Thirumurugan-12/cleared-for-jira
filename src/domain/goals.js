// Campaign goal for an ad's work item, read from Teamwork Graph (src/teamworkGraph.js).
// Pure: turns the graph's JSON answer into what the panel and the agent show.

// A work item ARI looks like ari:cloud:jira:<cloudId>:issue/<issueId>.
export const issueAri = (cloudId, issueId) => `ari:cloud:jira:${cloudId}:issue/${issueId}`;

/** The site's cloud ID, from a resolver context (cloudId, or the installContext site ARI). */
export function cloudIdOf(context) {
  if (context?.cloudId) return context.cloudId;
  const m = /site\/([0-9a-f-]+)/i.exec(context?.installContext ?? '');
  return m ? m[1] : null;
}

/**
 * Read a jiraWorkItemGoals answer.
 * An empty answer is ambiguous: no goal is linked, or the site has not granted graph access
 * (the API fails closed, with no error), so 'no_goal' must never be stated as certain.
 */
export function goalFromGraph(body, now = new Date()) {
  if (body?.errors?.length) {
    return { linked: false, reason: 'graph_error', message: String(body.errors[0]?.message ?? 'Graph query failed.') };
  }
  const goal = (body?.data?.jiraWorkItemGoals?.edges ?? []).map((e) => e?.node).find((n) => n?.name);
  if (!goal) return { linked: false, reason: 'no_goal' };
  const due = goal.dueDateEndedAt ? new Date(goal.dueDateEndedAt) : null;
  return {
    linked: true,
    goal: {
      name: goal.name, key: goal.key ?? null, url: goal.url ?? null, archived: !!goal.archived,
      dueDateEndedAt: goal.dueDateEndedAt ?? null,
      live: !goal.archived && (!due || due >= now),
    },
  };
}

/** One plain sentence for the agent and the panel. */
export function goalSentence(r) {
  if (r?.linked) {
    const g = r.goal;
    const due = g.dueDateEndedAt ? `, due ${String(g.dueDateEndedAt).slice(0, 10)}` : '';
    return g.live ? `This work item contributes to the goal "${g.name}", which is still live${due}.`
      : `This work item contributes to the goal "${g.name}", which is no longer live (${g.archived ? 'archived' : `due date passed${due}`}).`;
  }
  if (r?.reason === 'no_goal') return 'No goal is linked to this work item (or the site has not granted Cleared access to goals).';
  if (r?.reason === 'graph_error') return 'Teamwork Graph did not answer, so the campaign goal is unknown.';
  return 'The campaign goal is unknown for this work item.';
}
