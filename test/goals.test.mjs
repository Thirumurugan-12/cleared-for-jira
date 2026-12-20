import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cloudIdOf, goalFromGraph, goalSentence, issueAri } from '../src/domain/goals.js';

const NOW = new Date('2026-12-20T12:00:00Z');
const answer = (node) => ({ data: { jiraWorkItemGoals: { edges: node ? [{ node }] : [] } } });
const goal = (over = {}) => ({ __typename: 'AtlassianGoal', id: 'ari:g', name: 'Q1 Canada launch', key: 'GOAL-4',
  url: 'https://example.test/goal/4', archived: false, dueDateEndedAt: '2027-03-31T00:00:00Z', ...over });

test('a linked goal with a due date ahead is live', () => {
  const r = goalFromGraph(answer(goal()), NOW);
  assert.equal(r.linked, true);
  assert.equal(r.goal.live, true);
  assert.match(goalSentence(r), /still live, due 2027-03-31/);
});

test('an archived goal, or one past its due date, is no longer live', () => {
  assert.equal(goalFromGraph(answer(goal({ archived: true })), NOW).goal.live, false);
  const past = goalFromGraph(answer(goal({ dueDateEndedAt: '2026-11-30T00:00:00Z' })), NOW);
  assert.equal(past.goal.live, false);
  assert.match(goalSentence(past), /no longer live \(due date passed/);
});

test('a goal with no due date is live until archived', () => {
  assert.equal(goalFromGraph(answer(goal({ dueDateEndedAt: null })), NOW).goal.live, true);
});

test('an empty answer is no_goal and never claims certainty; errors are graph_error', () => {
  const none = goalFromGraph(answer(null), NOW);
  assert.deepEqual(none, { linked: false, reason: 'no_goal' });
  assert.match(goalSentence(none), /or the site has not granted/);
  assert.equal(goalFromGraph(null, NOW).reason, 'no_goal');
  assert.equal(goalFromGraph({ errors: [{ message: 'denied' }] }, NOW).reason, 'graph_error');
});

test('work item ARI and cloud ID from a resolver context', () => {
  assert.equal(issueAri('abc-123', '10001'), 'ari:cloud:jira:abc-123:issue/10001');
  assert.equal(cloudIdOf({ cloudId: 'c1' }), 'c1');
  assert.equal(cloudIdOf({ installContext: 'ari:cloud:jira::site/7607d59e-650b-4c16-adcf-c19d17c915ac' }), '7607d59e-650b-4c16-adcf-c19d17c915ac');
  assert.equal(cloudIdOf({}), null);
});
