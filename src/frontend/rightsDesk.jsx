import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Stack, Inline, Heading, Text, Button, ButtonGroup, DynamicTable, SectionMessage, Spinner, Pressable,
  Tabs, TabList, Tab, TabPanel, Lozenge, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { ContractReview, ErrorMessage, LicenseForm, LicenseView, StatusLozenge, money, num, useAction } from './components';

// Equal-size stat cards: same width, same three lines (label, value, detail).
const statCard = xcss({
  padding: 'space.200',
  borderRadius: 'border.radius.200',
  backgroundColor: 'elevation.surface.sunken',
  width: '220px',
});

// License title as a text link, not a grey button.
const titleLink = xcss({
  color: 'color.link',
  fontWeight: 'font.weight.medium',
  backgroundColor: 'color.background.neutral.subtle',
  padding: 'space.0',
  ':hover': { textDecoration: 'underline' },
});

function Stat({ label, value, detail }) {
  return (
    <Box xcss={statCard}>
      <Stack space="space.050">
        <Text size="small" color="color.text.subtle">{label}</Text>
        <Heading as="h2">{value}</Heading>
        <Text size="small" color="color.text.subtlest">{detail}</Text>
      </Stack>
    </Box>
  );
}

function NeedsAction({ items, open }) {
  if (!items.length) {
    return (
      <SectionMessage appearance="success" title="Nothing needs action">
        <Text>No ads running outside their license, and no rights ending this week.</Text>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.100">
      {items.map((it, i) => (
        <SectionMessage key={i} appearance={it.severity === 1 ? 'error' : 'warning'}>
          <Inline space="space.200" alignBlock="center" spread="space-between">
            <Text>{it.text}</Text>
            <Button appearance="subtle" onClick={() => open(it.licenseId)}>Open</Button>
          </Inline>
        </SectionMessage>
      ))}
    </Stack>
  );
}

/** Permanent delete, with an inline confirmation step. */
function DeleteLicense({ lic, onDeleted }) {
  const [confirming, setConfirming] = useState(false);
  const act = useAction(() => onDeleted());
  if (!confirming) {
    return <Inline><Button appearance="subtle" onClick={() => setConfirming(true)}>Delete license</Button></Inline>;
  }
  return (
    <SectionMessage appearance="warning" title={`Delete "${lic.title}"?`}>
      <Stack space="space.100">
        <Text>
          This permanently removes the license, its usage and its activity history
          {lic.issueKey ? `, and unlinks it from ${lic.issueKey}` : ''}. It can't be undone.
        </Text>
        <ErrorMessage error={act.error} />
        <Inline space="space.100">
          <Button appearance="danger" isDisabled={!!act.busy} onClick={() => act.run('deleteLicense', { id: lic.id })}>
            {act.busy ? 'Deleting…' : 'Delete permanently'}
          </Button>
          <Button appearance="subtle" isDisabled={!!act.busy} onClick={() => setConfirming(false)}>Cancel</Button>
        </Inline>
      </Stack>
    </SectionMessage>
  );
}

const termText = (l) =>
  l.lifecycle === 'metered' ? 'Metered' : l.daysLeft === null ? '—' : l.daysLeft > 0 ? `${l.daysLeft} days left` : 'Ended';

function Register({ licenses, open }) {
  const rows = licenses.map((l) => ({
    key: l.id,
    cells: [
      { key: 'title', content: <Pressable xcss={titleLink} onClick={() => open(l.id)}>{l.title}</Pressable> },
      { key: 'creator', content: <Text>{l.creator}</Text> },
      { key: 'status', content: <StatusLozenge lic={l} /> },
      { key: 'term', content: <Text>{termText(l)}</Text> },
      { key: 'where', content: <Text>{l.regions.join(', ')}</Text> },
      { key: 'cost', content: <Text>{money(l.costCents)}{l.capCents ? ` of ${money(l.capCents)}` : ''}</Text> },
      { key: 'issue', content: l.issueKey ? <Lozenge>{l.issueKey}</Lozenge> : <Text color="color.text.subtlest">—</Text> },
    ],
  }));
  return (
    <DynamicTable
      head={{ cells: ['License', 'Creator', 'Status', 'Term', 'Territories', 'This month', 'Work item']
        .map((c) => ({ key: c, content: c, isSortable: false })) }}
      rows={rows}
      emptyView="No licenses yet. Load the demo workspace or create one."
    />
  );
}

function App() {
  const [desk, setDesk] = useState(null);
  const [options, setOptions] = useState(null);
  const [selected, setSelected] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);
  const act = useAction(() => load());

  const load = async () => {
    try {
      const [d, o] = await Promise.all([invoke('getDesk'), options ? Promise.resolve(options) : invoke('getOptions')]);
      setDesk(d);
      setOptions(o);
    } catch (e) { setError(e?.message ?? String(e)); }
  };
  const open = async (id) => {
    try { setSelected(await invoke('getLicense', { id })); } catch (e) { setError(e?.message ?? String(e)); }
  };
  const back = () => { setSelected(null); setCreating(false); load(); };
  useEffect(() => { load(); }, []);

  if (error) return <ErrorMessage error={error} />;
  if (!desk || !options) return <Spinner label="Loading Rights Desk" />;

  if (selected || creating) {
    return (
      <Stack space="space.200">
        <Inline>
          <Button appearance="subtle" onClick={back}>← All licenses</Button>
        </Inline>
        {selected
          ? (
            <Stack space="space.300">
              <LicenseView lic={selected} onChange={(lic) => lic && setSelected(lic)} />
              <DeleteLicense lic={selected} onDeleted={back} />
            </Stack>
          )
          : <LicenseForm options={options} onCancel={back}
              onCreated={(lic) => { setCreating(false); setSelected(lic); }} />}
      </Stack>
    );
  }

  const t = desk.totals;
  const attached = desk.licenses.filter((l) => l.issueKey).length;
  const hasDemo = desk.licenses.some((l) => l.demo);

  return (
    <Stack space="space.300">
      <Inline space="space.200" alignBlock="center" spread="space-between" shouldWrap>
        <Stack space="space.050">
          <Text>Know, before you ship an ad, whether you still have the rights to run it.</Text>
          <Text size="small" color="color.text.subtlest">Demo data uses simulated Meta delivery.</Text>
        </Stack>
        <ButtonGroup>
          <Button isDisabled={!!act.busy} onClick={() => act.run('loadDemo', {}, 'demo')}>
            {act.busy === 'demo' ? 'Loading…' : hasDemo ? 'Reset demo' : 'Load demo workspace'}
          </Button>
          <Button appearance="primary" onClick={() => setCreating(true)}>New license</Button>
        </ButtonGroup>
      </Inline>
      <ErrorMessage error={act.error} />
      <Inline space="space.200" shouldWrap>
        <Stat label="Licenses" value={num(t.licenses)} detail={`${num(attached)} attached to work items`} />
        <Stat label="Need action" value={num(t.needsAction)} detail={t.urgent ? `${num(t.urgent)} urgent` : 'None urgent'} />
        <Stat label="Usage this month" value={money(t.monthCostCents)} detail="Across all licenses" />
      </Inline>
      <Tabs id="desk">
        <TabList>
          <Tab>Needs action</Tab>
          <Tab>All licenses</Tab>
          <Tab>Contract review</Tab>
        </TabList>
        <TabPanel><Box paddingBlock="space.200"><NeedsAction items={desk.needsAction} open={open} /></Box></TabPanel>
        <TabPanel><Box paddingBlock="space.200"><Register licenses={desk.licenses} open={open} /></Box></TabPanel>
        <TabPanel><Box paddingBlock="space.200"><ContractReview sample={options.sampleContract} /></Box></TabPanel>
      </Tabs>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
