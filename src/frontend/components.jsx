import React, { useState } from 'react';
import {
  Box, Stack, Inline, Heading, Text, Strong, Em, Button, ButtonGroup, Lozenge, SectionMessage, DynamicTable,
  Select, Textfield, TextArea, Label, BarChart, Tabs, TabList, Tab, TabPanel, Link, User, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

export const money = (cents) =>
  cents === null || cents === undefined ? '—'
    : `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const num = (n) => Number(n ?? 0).toLocaleString('en-US');
// UI Kit renders in the user's browser, so these use the viewer's own time zone.
export const localDate = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
export const localDateTime = (iso) => new Date(iso).toLocaleString(undefined, {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

const card = xcss({ padding: 'space.200', borderRadius: 'border.radius', backgroundColor: 'elevation.surface.sunken' });

export function StatusLozenge({ lic }) {
  return <Lozenge appearance={lic.statusAppearance} isBold>{lic.statusLabel}</Lozenge>;
}

export function ErrorMessage({ error }) {
  if (!error) return null;
  return <SectionMessage appearance="error" title="Something went wrong"><Text>{error}</Text></SectionMessage>;
}

/** Runs a resolver call, tracking busy and error state. */
export function useAction(onResult) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const run = async (name, payload, label = name) => {
    setBusy(label);
    setError(null);
    try {
      const res = await invoke(name, payload);
      onResult?.(res, name);
      return res;
    } catch (e) {
      setError(e?.message ?? String(e));
      return null;
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, run };
}

function TermsLine({ lic }) {
  const left = lic.daysLeft;
  const when = lic.lifecycle === 'metered' ? 'Base term ended; metered at agreed rates'
    : left === null ? '' : left > 0 ? `${left} day${left === 1 ? '' : 's'} left in base term` : 'Base term ended';
  return (
    <Text>
      {lic.placements.join(', ')} · {lic.regions.join(', ')} · {lic.kind === 'metered' ? 'Converts to metered' : 'Fixed term'} · {when}
    </Text>
  );
}

/** The campaign goal this work item contributes to, from Teamwork Graph. Quiet when there is none. */
export function GoalLine({ goal }) {
  if (!goal) return null;
  if (goal.linked) {
    const g = goal.goal;
    return (
      <Inline space="space.075" alignBlock="center" shouldWrap>
        <Text>Campaign goal:</Text>
        <Text>{g.url ? <Link href={g.url} openNewTab>{g.name}</Link> : <Strong>{g.name}</Strong>}</Text>
        {g.live ? <Lozenge appearance="success">Still running</Lozenge> : <Lozenge appearance="moved">No longer live</Lozenge>}
        {g.dueDateEndedAt && <Text>· due {localDate(g.dueDateEndedAt)}</Text>}
      </Inline>
    );
  }
  if (goal.reason === 'no_goal') {
    return <Text><Em>No goal linked to this work item (or the site has not granted Cleared access to goals).</Em></Text>;
  }
  if (goal.reason === 'graph_error') return <Text><Em>Campaign goal unavailable: Teamwork Graph did not answer.</Em></Text>;
  return null;
}

function Breaches({ lic, act }) {
  const open = lic.breaches.filter((b) => b.status === 'open');
  if (!open.length) return null;
  return (
    <Stack space="space.100">
      {open.map((b) => (
        <SectionMessage key={b.id} appearance="error" title={`Running outside the license: ${b.regionLabel ?? b.region}`}>
          <Text>
            {num(b.impressions)} impressions on {b.placementLabel ?? b.placement} in {b.regionLabel ?? b.region} since {localDate(b.firstSeen)} (simulated delivery).
            Not billed and not dropped until someone decides (clause c7).
          </Text>
          <ButtonGroup>
            <Button appearance="primary" isDisabled={!!act.busy}
              onClick={() => act.run('resolveBreach', { id: lic.id, breachId: b.id, action: 'license' }, 'license')}>
              License it at {money(b.proposedRate)} per 1k
            </Button>
            <Button isDisabled={!!act.busy} onClick={() => act.run('resolveBreach', { id: lic.id, breachId: b.id, action: 'stop' }, 'stop')}>
              Stop the ad there
            </Button>
            <Button appearance="subtle" isDisabled={!!act.busy}
              onClick={() => act.run('resolveBreach', { id: lic.id, breachId: b.id, action: 'dispute' }, 'dispute')}>
              Dispute
            </Button>
          </ButtonGroup>
        </SectionMessage>
      ))}
    </Stack>
  );
}

function AfterRights({ lic, act }) {
  const n = lic.usage.afterRightsImpressions;
  if (!n || lic.status !== 'out_of_rights') return null;
  return (
    <SectionMessage appearance="error" title="This ad is running without rights">
      <Text>
        The fixed-term license ended on {localDate(lic.baseEndDate)}, and {num(n)} impressions have been
        delivered since (simulated delivery). Pause the ad or agree a renewal with {lic.creator}.
      </Text>
      <ButtonGroup>
        <Button appearance="primary" isDisabled={!!act.busy}
          onClick={() => act.run('acknowledgeAfterRights', { id: lic.id, resolution: 'paused' }, 'pause')}>Mark ad paused</Button>
        <Button isDisabled={!!act.busy}
          onClick={() => act.run('acknowledgeAfterRights', { id: lic.id, resolution: 'renewal_requested' }, 'renew')}>
          Renewal requested
        </Button>
      </ButtonGroup>
    </SectionMessage>
  );
}

function Meter({ lic }) {
  const u = lic.usage;
  const capPct = u.capCents ? Math.min(100, Math.round((u.costCents / u.capCents) * 100)) : null;
  const rows = u.rows.map((r, i) => ({
    key: `r${i}`,
    cells: [
      { key: 'cell', content: <Text>{r.placementLabel} · {r.regionLabel}</Text> },
      { key: 'impr', content: <Text>{num(r.impressions)}</Text> },
      { key: 'status', content: r.status === 'billed' ? <Lozenge appearance="success">Billed</Lozenge>
        : r.status === 'held' ? <Lozenge appearance="moved">Held · over cap</Lozenge>
        : r.status === 'flagged' ? <Lozenge appearance="removed">Unlicensed</Lozenge>
        : <Lozenge appearance="removed">After rights</Lozenge> },
      { key: 'rate', content: <Text>{r.status === 'billed' ? `${money(r.per1kCents)}/1k` : '—'}</Text> },
      { key: 'amount', content: <Text>{r.status === 'billed' ? money(r.amountCents) : '—'}</Text> },
      { key: 'clause', content: <Text>{r.clause ?? (r.status === 'flagged' ? 'c7' : r.status === 'held' ? 'c5' : 'c4')}</Text> },
    ],
  }));
  return (
    <Stack space="space.150">
      <Inline space="space.300" shouldWrap>
        <Box xcss={card}><Text>This month</Text><Heading as="h3">{money(u.costCents)}</Heading></Box>
        <Box xcss={card}><Text>Projected</Text><Heading as="h3">{money(u.projectedCents)}</Heading></Box>
        <Box xcss={card}>
          <Text>Monthly cap</Text>
          <Heading as="h3">{u.capCents ? `${money(u.capCents)} · ${capPct}%` : 'None'}</Heading>
        </Box>
        <Box xcss={card}><Text>Billable impressions</Text><Heading as="h3">{num(u.billedImpressions)}</Heading></Box>
      </Inline>
      {u.simulated && <Text><Em>Delivery data is simulated (Meta delivery simulator).</Em></Text>}
      {u.daily.length > 1 && (
        <BarChart data={u.daily.map((d) => ({ day: d.day.slice(5), impressions: d.impressions }))}
          xAccessor="day" yAccessor="impressions" title="Impressions per day (simulated)" />
      )}
      <DynamicTable
        head={{ cells: ['Placement · region', 'Impressions', 'Status', 'Rate', 'Amount', 'Clause']
          .map((c) => ({ key: c, content: c })) }}
        rows={rows}
        emptyView="No usage this month yet. Use “Simulate 7 days of delivery”."
      />
    </Stack>
  );
}

function Clauses({ lic }) {
  return (
    <Stack space="space.100">
      {lic.terms.clauses.map((c) => (
        <Text key={c.id}><Strong>{c.id.toUpperCase()} · {c.title}.</Strong> {c.text}</Text>
      ))}
    </Stack>
  );
}

// History actors are 'system', 'user', 'agent', or the Atlassian account ID of the person who decided.
const isAccountId = (actor) => !!actor && !['system', 'user', 'agent'].includes(actor);

function History({ lic }) {
  if (!lic.history.length) return <Text>No activity yet.</Text>;
  return (
    <Stack space="space.075">
      {lic.history.map((h, i) => (
        <Inline key={i} space="space.075" alignBlock="center" shouldWrap>
          <Text><Strong>{localDateTime(h.at)}</Strong> · {h.text}</Text>
          {isAccountId(h.actor) && <User accountId={h.actor} />}
        </Inline>
      ))}
    </Stack>
  );
}

/** The full license view used by the issue panel and the Rights Desk detail. */
export function LicenseView({ lic, onChange, extraActions, goal }) {
  const act = useAction((res) => onChange?.(res?.license ?? res));
  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Heading as="h2">{lic.title}</Heading>
        <StatusLozenge lic={lic} />
        <Text>by {lic.creator}</Text>
      </Inline>
      <TermsLine lic={lic} />
      <GoalLine goal={goal} />
      <ErrorMessage error={act.error} />
      <Breaches lic={lic} act={act} />
      <AfterRights lic={lic} act={act} />
      <Tabs id={`lic-${lic.id}`}>
        <TabList>
          <Tab>Usage</Tab>
          <Tab>Terms</Tab>
          <Tab>Activity</Tab>
        </TabList>
        <TabPanel><Box paddingBlock="space.150"><Meter lic={lic} /></Box></TabPanel>
        <TabPanel><Box paddingBlock="space.150"><Clauses lic={lic} /></Box></TabPanel>
        <TabPanel><Box paddingBlock="space.150"><History lic={lic} /></Box></TabPanel>
      </Tabs>
      <Inline space="space.100" shouldWrap>
        <Button isDisabled={!!act.busy} onClick={() => act.run('simulateDelivery', { id: lic.id, days: 7 }, 'sim')}>
          {act.busy === 'sim' ? 'Simulating…' : 'Simulate 7 days of delivery'}
        </Button>
        <Button isDisabled={!!act.busy}
          onClick={() => act.run('simulateBreach', { id: lic.id, region: 'CA-TOR' }, 'breach')}>
          {act.busy === 'breach' ? 'Simulating…' : 'Simulate a Toronto run'}
        </Button>
        {extraActions}
      </Inline>
    </Stack>
  );
}

const DEFAULT_FORM = {
  title: '', creator: '', placements: [{ value: 'reels', label: 'Reels' }], regions: [], rate: '3.00',
  baseFee: '500', baseTermDays: '30', cap: '', onExpiry: { value: 'convert_to_metered', label: 'Convert to metered usage' },
};

/** Standard creator license form (clauses c1–c7). */
export function LicenseForm({ options, onCreated, onCancel }) {
  const [f, setF] = useState(DEFAULT_FORM);
  const act = useAction((res) => onCreated?.(res));
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const val = (k) => (e) => set(k)(e.target.value);
  const cents = (s) => Math.round(Number(String(s).replace(/[$,]/g, '')) * 100);
  const submit = () => {
    const placements = (f.placements ?? []).map((o) => o.value);
    const regions = (f.regions ?? []).map((o) => o.value);
    act.run('createLicense', {
      title: f.title, creator: f.creator, videoRef: f.title.toLowerCase().replace(/\W+/g, '_'),
      terms: {
        placements, regions, baseFeeCents: cents(f.baseFee), baseTermDays: Number(f.baseTermDays),
        monthlyCapCents: f.cap ? cents(f.cap) : null, onExpiry: f.onExpiry.value,
        rates: placements.flatMap((p) => regions.map((r) => ({ placement: p, region: r, per1kCents: cents(f.rate) }))),
      },
    }, 'create');
  };
  return (
    <Stack space="space.150">
      <Heading as="h3">New creator license</Heading>
      <ErrorMessage error={act.error} />
      <Inline space="space.200" shouldWrap>
        <Stack><Label labelFor="t">Video / license title</Label><Textfield id="t" value={f.title} onChange={val('title')} /></Stack>
        <Stack><Label labelFor="c">Creator</Label><Textfield id="c" value={f.creator} onChange={val('creator')} /></Stack>
      </Inline>
      <Label labelFor="p">Placements</Label>
      <Select id="p" isMulti options={options.placements} value={f.placements} onChange={set('placements')} />
      <Label labelFor="r">Licensed regions</Label>
      <Select id="r" isMulti options={options.regions} value={f.regions} onChange={set('regions')} />
      <Inline space="space.200" shouldWrap>
        <Stack><Label labelFor="rate">Rate per 1,000 impressions ($)</Label><Textfield id="rate" value={f.rate} onChange={val('rate')} /></Stack>
        <Stack><Label labelFor="fee">Base fee ($)</Label><Textfield id="fee" value={f.baseFee} onChange={val('baseFee')} /></Stack>
        <Stack><Label labelFor="days">Base term (days)</Label><Textfield id="days" value={f.baseTermDays} onChange={val('baseTermDays')} /></Stack>
        <Stack><Label labelFor="cap">Monthly cap ($, optional)</Label><Textfield id="cap" value={f.cap} onChange={val('cap')} /></Stack>
      </Inline>
      <Label labelFor="exp">When the base term ends</Label>
      <Select id="exp" value={f.onExpiry} onChange={set('onExpiry')} options={[
        { value: 'convert_to_metered', label: 'Convert to metered usage' },
        { value: 'end', label: 'Rights end (fixed term)' },
      ]} />
      <Inline space="space.100">
        <Button appearance="primary" isDisabled={!!act.busy} onClick={submit}>{act.busy ? 'Creating…' : 'Create license'}</Button>
        {onCancel && <Button appearance="subtle" onClick={onCancel}>Cancel</Button>}
      </Inline>
    </Stack>
  );
}

/** Paste a contract, get deterministic red flags. */
export function ContractReview({ sample }) {
  const [text, setText] = useState('');
  const [flags, setFlags] = useState(null);
  const act = useAction((res) => setFlags(res.flags));
  return (
    <Stack space="space.150">
      <Text>Paste a creator license or brand contract. Clauses that commonly cause disputes with creators are flagged, with a suggested fix. Rules-based: no AI needed.</Text>
      <TextArea value={text} onChange={(e) => setText(e.target.value)} minimumRows={8} resize="vertical"
        placeholder="1. Grant. Creator grants Brand…" />
      <Inline space="space.100">
        <Button appearance="primary" isDisabled={!text.trim() || !!act.busy} onClick={() => act.run('reviewContract', { text })}>
          {act.busy ? 'Reviewing…' : 'Review contract'}
        </Button>
        <Button appearance="subtle" onClick={() => setText(sample)}>Use a sample contract</Button>
      </Inline>
      <ErrorMessage error={act.error} />
      {flags && !flags.length && <SectionMessage appearance="success" title="No red flags found" />}
      {flags?.map((fl, i) => (
        <SectionMessage key={i} appearance={fl.severity === 'high' ? 'error' : 'warning'}
          title={`${fl.severity === 'high' ? 'High' : 'Medium'} risk: “${fl.clauseExcerpt}”`}>
          <Text>{fl.explanation}</Text>
          <Text><Strong>Suggested change:</Strong> {fl.suggestedChange}</Text>
        </SectionMessage>
      ))}
    </Stack>
  );
}
