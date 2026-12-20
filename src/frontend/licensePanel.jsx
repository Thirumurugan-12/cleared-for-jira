import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Stack, Inline, Text, Button, Select, Label, Spinner, SectionMessage } from '@forge/react';
import { invoke } from '@forge/bridge';
import { ErrorMessage, GoalLine, LicenseForm, LicenseView } from './components';

function App() {
  const [state, setState] = useState(null);
  const [options, setOptions] = useState(null);
  const [mode, setMode] = useState('view');
  const [pick, setPick] = useState(null);
  const [error, setError] = useState(null);

  const load = async () => {
    try {
      const [s, o] = await Promise.all([invoke('getForIssue'), options ? Promise.resolve(options) : invoke('getOptions')]);
      setState(s);
      setOptions(o);
    } catch (e) {
      setError(e?.message ?? String(e));
    }
  };
  useEffect(() => { load(); }, []);

  if (error) return <ErrorMessage error={error} />;
  if (!state || !options) return <Spinner label="Loading license" />;

  if (state.license) {
    return (
      <LicenseView lic={state.license} goal={state.goal} onChange={(lic) => lic && setState((s) => ({ ...s, license: lic }))}
        extraActions={
          <Button appearance="subtle" onClick={async () => { await invoke('detachLicense', { id: state.license.id }); load(); }}>
            Detach from {state.issueKey}
          </Button>
        } />
    );
  }

  if (mode === 'create') {
    return <LicenseForm options={options} onCancel={() => setMode('view')}
      onCreated={(lic) => { setMode('view'); setState((s) => ({ ...s, license: lic })); }} />;
  }

  return (
    <Stack space="space.150">
      <SectionMessage appearance="information" title="No creator license on this work item">
        <Text>Attach the usage license for the creator video this ad uses, and Cleared tracks its term, territories and spend here.</Text>
      </SectionMessage>
      <GoalLine goal={state.goal} />
      {state.unlinked.length > 0 && (
        <Stack space="space.100">
          <Label labelFor="pick">Attach an existing license</Label>
          <Select id="pick" options={state.unlinked} value={pick} onChange={setPick} />
          <Inline><Button isDisabled={!pick} onClick={async () => {
            try {
              const lic = await invoke('attachLicense', { id: pick.value });
              setState((s) => ({ ...s, license: lic }));
            } catch (e) { setError(e?.message ?? String(e)); }
          }}>Attach</Button></Inline>
        </Stack>
      )}
      <Inline>
        <Button appearance="primary" onClick={() => setMode('create')}>Create a license</Button>
      </Inline>
      {state.unlinked.length === 0 && (
        <Text>Tip: open the Rights Desk page (Apps menu) and load the demo workspace to try it with sample licenses.</Text>
      )}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
