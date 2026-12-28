import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import Button from '@splunk/react-ui/Button';
import Card from '@splunk/react-ui/Card';
import StepBar from '@splunk/react-ui/StepBar';
import Checkbox from '@splunk/react-ui/Checkbox';
import TabBar from '@splunk/react-ui/TabBar';
import Heading from '@splunk/react-ui/Heading';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Link from '@splunk/react-ui/Link';
import Message from '@splunk/react-ui/Message';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import LayersTriple from '@splunk/react-icons/LayersTriple';
import Cylinder from '@splunk/react-icons/Cylinder';
import RadioList from '@/common/components/RadioList';
import { ChoiceCards } from './assistant/Connection';
import { Action, Dialog, PageTitle, Row } from './assistant/surfaces';
import AskAiIcon from '@/common/components/AskAiIcon';
import { configureHostedModel, standaloneAccess } from '../services/standaloneGateway';
import {
    checkAskRole, checkAnalysisCommands, aiToolkitUrl, askAiSetupUrl, getAskAiSettings, isValidAiConnection, saveAskAiSettings, testAskAiConnection,
    type AskAiSettings, type AiProvider, type SampleField,
} from '../services/askAiToolkit';

const SetupSurface = styled.div`
    display: grid;
    gap: ${variables.spacingMedium};
    max-width: 100%;
    & section, & .ai-stack {
        min-width: 0;
        display: grid;
        gap: ${variables.spacingMedium};
    }
    & section {
        padding: ${variables.spacingLarge};
        border-radius: ${variables.borderRadius};
        background: ${variables.backgroundColorSection};
        border: 1px solid ${variables.borderColorWeak};
        overflow-wrap: anywhere;
    }
    & .ai-progress {
        display: flex;
        gap: ${variables.spacingMedium};
        flex-wrap: wrap;
        border-top: 1px solid ${variables.borderColorWeak};
        padding-top: ${variables.spacingMedium};
    }
    & .ai-progress strong, & .ai-current { color: ${variables.contentColorAccentStrong}; }
    & .ai-cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
        gap: ${variables.spacingMedium};
    }
    & .ai-card[data-active="true"] { border-color: ${variables.contentColorAccentStrong}; }
    & p {
        margin: 0;
        line-height: ${variables.lineHeightNormal};
    }
    & .ai-title { margin-inline-end: auto; }
    & .ai-steps {
        overflow-x: auto;
        min-width: 0;
    }

    /* The surrounding Splunk page applies its own paragraph color. */
    #scd-setup-root & p { color: ${variables.contentColorDefault}; }
    & form {
        min-width: 0;
        display: grid;
        gap: ${variables.spacingMedium};
    }
    & .ai-access-list {
        list-style: decimal;
        padding-inline-start: 1.5rem;
    }
    & .ai-access-list li + li { margin-top: ${variables.spacingMedium}; }
    & .ask-ai-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: ${variables.spacingMedium};
    }
    color: ${variables.contentColorDefault};

    & form > p, & #ask-ai-save-help, & .ai-access-list li {
        color: ${variables.contentColorActive};
        font-size: max(1rem, 16px);
        line-height: 1.55;
    }
    & code {
        background-color: ${variables.backgroundColorSection};
        color: ${variables.contentColorAccentStrong};
        border: 0;
        padding: 0.1em 0.3em;
        font-weight: ${variables.fontWeightSemiBold};
        font-size: 1em;
        overflow-wrap: anywhere;
    }
    & input[type="text"] {
        background-color: transparent;
        color: ${variables.contentColorActive};
        border: 0;
        margin: 0;
        padding: 0;
    }

    /* The Splunk UI Text wrapper draws the field border and focus ring. */
    & input[type="text"], & input[type="text"]:focus, #scd-setup-root & input[type="text"]:focus-visible {
        box-shadow: none;
        outline: none;
    }
    & input[type="text"]:disabled {
        color: ${variables.contentColorDisabled};
    }
`;

const ConnectionSteps = styled.ol`
    display: flex;
    list-style: none;
    align-items: center;
    gap: 12px;
    margin: 0;
    padding: 0;
    border-bottom: 1px solid var(--ai-rule);
    & li {
        padding-block-end: 20px;
        display: flex;
        gap: 8px;
        align-items: center;
        font-size: 13px;
        color: var(--ai-muted);
        line-height: 1.25;
    }
    & li:not(:last-child) { flex: 1; }
    & li:not(:last-child)::after {
        content: '';
        background: var(--ai-rule);
        height: 2px;
        flex: 1;
        margin-left: 5px;
    }
    & li[aria-current="step"] { color: var(--ai-text); }
    & span {
        background: var(--ai-model);
        border-radius: 5px;
        padding: 4px 7px;
        font-size: 12px;
    }
    & li[aria-current="step"] span {
        background: var(--ai-soft);
        color: var(--ai-link);
    }
    @media (width < 520px) {
        & li { flex-direction: column; }
        & li:last-child { flex: 1; }
        & li:not(:last-child)::after { content: none; }
    }
`;

const tabs = ['Setup', 'Connections', 'Access'];
// AiSetupWizard's endpoint and key steps are only needed for a new hosted
// connection. Toolkit manages both, and Ollama uses the search head loopback.
const wizardSteps = ['Welcome', 'Provider', 'Endpoint', 'Model', 'Key', 'Access', 'Test', 'Done'] as const;
type Step = typeof wizardSteps[number];

interface SetupDialog {
    startAtConnections?: boolean;
    close: (changed: boolean, writing?: Promise<void>) => void;
}

function RoleCheck({ provider }: { provider: AiProvider }) {
    const [role, setRole] = useState('');
    const [message, setMessage] = useState('');
    const [checking, setChecking] = useState(false);
    const pending = useRef<AbortController>();
    useEffect(() => () => pending.current?.abort(), []);
    async function check() {
        const controller = new AbortController();
        pending.current = controller;
        setChecking(true);
        setMessage('');
        try {
            const missing = await checkAskRole(role.trim(), provider,
                AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]));
            if (!controller.signal.aborted) {
                setMessage(missing.length ? `In Settings → Roles, review ${role.trim()} for missing capabilities · ${missing.join(', ')}.`
                    : `${role.trim()} has the required search and AI capabilities.`);
            }
        } catch {
            if (!controller.signal.aborted) {setMessage('Check the exact role name and your access to Settings → Roles.');}
        } finally {
            if (!controller.signal.aborted) {setChecking(false);}
        }
    }
    return <CollapsiblePanel title="Check a user role (optional)" appearance="subtle" inset={false}>
        <div className="ai-stack">
            <ControlGroup label="Splunk role" help="Checks direct and inherited capabilities. No permissions are changed.">
                <Text value={role} disabled={checking} placeholder="Enter a role name" onChange={(_, { value }) => {
                    setRole(value);
                    setMessage('');
                }} />
            </ControlGroup>
            <div><Button type="button" label={checking ? 'Checking…' : 'Check role'} disabled={!role.trim() || checking}
                onClick={() => { void check(); }} /></div>
            {message && <p role="status">{message}</p>}
            {provider === 'toolkit' && <p>Verify connection sharing separately in AI Toolkit → Connections → Edit permissions. Grant Read to the intended roles.</p>}
        </div>
    </CollapsiblePanel>;
}

export default function AskAiSetup({ dialog, guidedSetup = false }: { dialog?: SetupDialog; guidedSetup?: boolean } = {}) {
    const [tab, setTab] = useState('Setup');
    const firstStep = dialog?.startAtConnections ? 'Model' : 'Provider';
    const [step, setStep] = useState<Step | undefined>(dialog ? firstStep : undefined);
    const [hosted, setHosted] = useState(false);
    const [host, setHost] = useState('');
    const [model, setModel] = useState('');
    const [secretInput, setSecretInput] = useState('');
    const secure = window.location.protocol === 'https:';
    const steps: Step[] = guidedSetup ? ['Provider', 'Test', 'Done'] : wizardSteps.filter(item => hosted || (item !== 'Endpoint' && item !== 'Key'));
    const [consent, setConsent] = useState(false);
    const [tested, setTested] = useState(false);
    const [verified, setVerified] = useState(false);
    const panel = useRef<HTMLDivElement>(null);
    const wizard = useRef<HTMLElement>(null);
    const launch = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
    const [settings, setSettings] = useState<AskAiSettings>();
    const [names, setNames] = useState(['']);
    const [connection] = names;
    const [provider, setProvider] = useState<AiProvider>('toolkit');
    const [standaloneId, setStandaloneId] = useState('');
    const [models, setModels] = useState<string[]>();
    const [accessError, setAccessError] = useState('');
    const [analytics, setAnalytics] = useState<boolean>();
    const [scan, setScan] = useState(0);
    const [field, setField] = useState<SampleField>('host');
    const [passed, setPassed] = useState<string[]>([]);
    const probe = useRef<AbortController>();
    const [busy, setBusy] = useState(false);
    const updating = useRef(false);
    const writing = useRef<Promise<void>>();
    const disableButton = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        let mounted = true;
        getAskAiSettings(true).then((current) => {
            if (!mounted) {
                return;
            }
            setSettings(current);
            setNames([current.connection, ...(current.additional ?? [])]);
            setStandaloneId(current.standaloneId);
            setProvider(current.provider);
        }).catch(() => {
            if (mounted) {setError('Ask AI settings could not be loaded. Refresh this page to retry.');}
        });
        return () => { mounted = false; probe.current?.abort(); };
    }, []);

    const toolkit = provider === 'toolkit';
    useEffect(() => {
        if (!settings?.writable) {return undefined;}
        const controller = new AbortController();
        setModels(undefined);
        setAccessError('');
        setAnalytics(undefined);
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
        checkAnalysisCommands(signal).catch(() => false).then(available => {
            if (!controller.signal.aborted) {setAnalytics(available);}
        });
        standaloneAccess(signal)
            .then(({ ids }) => {
                if (!controller.signal.aborted) {
                    setModels(ids);
                    setStandaloneId((current) => ids.includes(current) ? current : '');
                }
            }).catch((reason) => {
                if (!controller.signal.aborted) {
                    if (reason instanceof Error && reason.name === 'AccessDenied') {
                        setAccessError('Access denied. Ask a Splunk administrator to check your search and ssne_use_ask_ai capabilities.');
                    } else if (reason instanceof Error && reason.name === 'MissingEndpoint') {
                        setAccessError('Splunk could not find the Standalone AI endpoint. Ask your administrator to check whether Splunk needs a restart after installation.');
                    } else {
                        setAccessError('Could not reach Standalone AI. Check that Ollama is running on the search head or configure an HTTPS endpoint.');
                    }
                }
            });
        return () => controller.abort();
    }, [settings?.writable, scan]);
    const endpointValid = host.length <= 253 && /^(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}$/.test(host);
    const modelValid = /^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,150}$/.test(model);
    const keyValid = secure && /^[!-~]{1,4096}$/.test(secretInput);
    const modelId = hosted ? `openai:${host}:${model}` : standaloneId;
    const name = toolkit ? connection.trim() : modelId;
    const approved = names.map(item => item.trim());
    const valid = approved.every(isValidAiConnection) && new Set(approved).size === approved.length;
    const clearMessages = () => {
        setPassed([]);
        setTested(false);
        setConsent(false);
        setNotice('');
        setError('');
    };
    const standaloneReady = hosted ? endpointValid && modelValid && keyValid : models?.includes(name);
    const ready = toolkit ? settings?.canUseToolkit && valid && (!settings.available?.length || approved.every(id => settings.available?.some(item => item.name === id))) : standaloneReady;

    async function update(enable: boolean, testOnly = false) {
        if (updating.current || !settings?.writable || (enable && (!ready || !consent))) {return;}
        const controller = new AbortController();
        probe.current = controller;
        let testing = enable;
        if (enable && !tested) {setPassed([]);}
        let testingName = '';
        const disablingFromButton = !enable && document.activeElement === disableButton.current;
        updating.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            if (hosted && enable) {
                testingName = host;
                setNotice(testOnly ? 'Testing the endpoint…' : 'Verifying the connection and storing the key…');
                await configureHostedModel(host, model, secretInput, !testOnly,
                    AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]), field);
                if (controller.signal.aborted) {return;}
                if (testOnly) {
                    setTested(true);
                    setPassed([name]);
                    setNotice('Sample passed. Finish setup to verify again and store the new key in Splunk.');
                    return;
                }
                setSecretInput('');
            } else if (enable && !tested) {
                for (const candidate of toolkit ? approved : [name]) {
                    testingName = candidate;
                    setNotice(`Testing ${candidate}…`);
                    // eslint-disable-next-line no-await-in-loop -- Limit inference to one request and stop at the first failure.
                    await testAskAiConnection({ provider, connection: toolkit ? candidate : connection.trim(), standaloneId },
                        AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]), field);
                    if (controller.signal.aborted) {return;}
                    setPassed(previous => [...previous, candidate]);
                }
                if (testOnly) {
                    setTested(true);
                    setNotice('All selected connections responded. Select Finish setup to enable Ask AI for all workspaces.');
                    return;
                }
            }
            testing = false;
            // Dismissing a test cancels it. A settings write already sent to Splunk
            // must finish and refresh the originating workspace, even after dismissal.
            writing.current = toolkit && enable
                ? saveAskAiSettings(provider, name, true, approved.slice(1))
                : saveAskAiSettings(provider, name, enable);
            await writing.current;
            if (controller.signal.aborted) {return;}
            if (toolkit && enable) {setNames(approved);}
            setSettings(enable ? {
                ...settings, enabled: true, provider, canUseModel: true,
                connection: toolkit ? name : settings.connection,
                additional: toolkit ? approved.slice(1) : settings.additional,
                standaloneId: toolkit ? settings.standaloneId : name,
            } : { ...settings, enabled: false });
            if (hosted) {
                setStandaloneId(name);
                setHosted(false);
                setScan(n => n + 1);
            }
            setVerified(enable);
            setTested(false);
            setConsent(false);
            if (step && enable) {
                setStep('Done');
                requestAnimationFrame(() => (dialog ? panel : wizard).current?.focus());
            }
            const success = toolkit && names.length > 1 ? `Verified ${names.length} connections. Ask AI is enabled.` : 'Connection verified. Ask AI is enabled.';
            setNotice(enable ? success : 'Ask AI is disabled. Find searches remains available.');
            if (disablingFromButton) {
                requestAnimationFrame(() => {
                    if (document.activeElement === document.body) {panel.current?.focus();}
                });
            }
        } catch (reason) {
            if (controller.signal.aborted) {return;}
            if (reason instanceof Error && reason.name === 'SampleMismatch') {
                setNotice('');
                setTested(false);
                setPassed(previous => previous.filter(item => item !== name || !hosted));
                setError(`${testingName} responded but did not return the expected count by ${field}. Retry or choose another model. Nothing was saved.`);
                return;
            }
            setNotice('');
            if (hosted && !testOnly) {
                setTested(false);
                setSecretInput('');
                setError(testing ? 'Could not verify the endpoint or create its key. Check your access and whether a key already exists for this host.'
                    : 'The new key was stored, but enabling the connection could not be confirmed. Check your settings before retrying.');
                return;
            }
            const advice = toolkit ? 'Check connection sharing and credentials in AI Toolkit.' :
                'Check the model service and your access to the endpoint.';
            setError(testing
                ? `The model test failed for ${testingName}. ${advice} The settings are unchanged.`
                : 'Could not confirm the change. Refresh this page to check your settings and permissions.');
        } finally {
            writing.current = undefined;
            updating.current = false;
            setBusy(false);
        }
    }

    // Adapted from AiSetupWizard and SetupOverview in Insights Suite. The
    // authority for keys and grants here is Splunk or Toolkit, never the browser.
    const move = (next: Step) => {
        clearMessages();
        setStep(next);
        requestAnimationFrame(() => (dialog ? panel : wizard).current?.focus());
    };
    const resetDraft = () => {
        if (!settings) {return;}
        setNames([settings.connection, ...(settings.additional ?? [])]);
        setStandaloneId(settings.standaloneId);
        setProvider(settings.provider);
    };
    const navigate = (next: string, focus = true) => {
        if (updating.current) {return;}
        clearMessages();
        if (next !== 'Connections') {resetDraft();}
        setStep(undefined);
        setHosted(false);
        setSecretInput('');
        setTab(next);
        if (focus) {requestAnimationFrame(() => panel.current?.focus());}
    };
    const closeWizard = () => {
        navigate('Setup', false);
        requestAnimationFrame(() => {
            (launch.current ?? panel.current)?.focus({ preventScroll: true });
            panel.current?.closest('.scd-setup__content')?.scrollTo({ top: 0 });
        });
    };
    if (!settings) {
        const pending = error ? <Message type="error" role="alert">{error}</Message>
            : <p role="status">Loading Ask AI settings…</p>;
        if (dialog) {
            return <Dialog title="Set up Ask AI" width={628} close={() => dialog.close(false)}>{pending}</Dialog>;
        }
        return <SetupSurface>{pending}</SetupSurface>;
    }
    const { writable, enabled } = settings;
    const saved = settings.provider === 'toolkit'
        ? [settings.connection, ...(settings.additional ?? [])].filter(Boolean)
        : [settings.standaloneId].filter(Boolean);
    const describes = (id: string) => {
        const option = settings.available?.find(item => item.name === id);
        return option ? [option.provider, option.model, option.effort].filter(Boolean).join(' · ') : id;
    };
    const sessionAllowed = settings.canUseModel && (settings.provider !== 'toolkit'
        || !settings.available || settings.available.some(item => saved.includes(item.name)));
    const selected = toolkit ? approved : [name];
    const accessLabel = sessionAllowed ? 'Your session has access' : 'Check access';
    const enabledLabel = verified ? 'Test passed' : 'Enabled';
    const connectionState = (index: number) => {
        if (!enabled) {return 'Disabled';}
        return index === 0 ? 'Default' : 'Available in Ask AI';
    };
    const progress = [
        { label: 'Connect', text: `${saved.length} saved connection${saved.length === 1 ? '' : 's'}` },
        { label: 'Authorize', text: enabled ? accessLabel : 'Pending' },
        { label: 'Ready', text: enabled ? enabledLabel : 'Off' },
    ];
    const notifications = <>
        {error && <Message type="error" role="alert">{error}</Message>}
        {notice && <Message type={busy ? 'info' : 'success'} role="status">{notice}</Message>}
    </>;
    const refreshConnections = async () => {
        if (updating.current) {return;}
        updating.current = true;
        setBusy(true);
        clearMessages();
        try {
            const current = await getAskAiSettings(true);
            setSettings(current);
            setScan(n => n + 1);
            setNotice(current.available?.length ? 'AI Toolkit connections refreshed.' : 'No Toolkit connections listed. Check access in AI Toolkit.');
        } catch {
            setError('Could not refresh AI Toolkit connections. Try again.');
        } finally {
            writing.current = undefined;
            updating.current = false;
            setBusy(false);
        }
    };
    const allSelected = Boolean(settings.available?.length && settings.available.every(item => approved.includes(item.name)));
    const connectionFields = toolkit ? <>
                {settings.available?.length === 0 && <p>No connections found. Open AI Toolkit → Connections, create or share a model connection, then refresh this list.</p>}
                <p>Choose a default connection. For each model or reasoning level you want to offer, add a separate connection from AI Toolkit.</p>
                {names.map((value, index) => {
                    const duplicate = approved.indexOf(approved[index]) !== index;
                    const disabled = busy || !settings.writable;
                    const change = (next: string) => {
                        clearMessages();
                        setNames(names.map((item, i) => i === index ? next : item));
                    };
                    const options = settings.available;
                    const invalidName = value && !isValidAiConnection(value.trim());
                    const nameError = invalidName ? 'Start with a letter or number. Use up to 80 letters, numbers, spaces, periods, underscores or hyphens.' : undefined;
                    // eslint-disable-next-line react/no-array-index-key -- Keep each input mounted while its connection name is edited.
                    return <div key={index}>
                        <ControlGroup label={index ? `Connection ${index + 1}` : 'Default AI Toolkit connection'}
                            help={options?.length ? undefined : 'Enter the exact connection name from AI Toolkit.'}
                            error={duplicate ? 'Choose a different connection.' : nameError}>
                            {options?.length ? <Select value={value} disabled={disabled}
                                onChange={(_, data) => change(String(data.value))}>
                                <Select.Option value="" label="Choose a connection" />
                                {value && !options.some(item => item.name === value) &&
                                    <Select.Option value={value} label={`${value} (unlisted)`} />}
                                {options.map(item => <Select.Option key={item.name} value={item.name} label={item.name}
                                    disabled={item.name !== value && approved.includes(item.name)}
                                    description={[item.provider, item.model, item.effort].filter(Boolean).join(' · ')} descriptionPosition="bottom" />)}
                            </Select> : <Text value={value} disabled={disabled} onChange={(_, data) => change(data.value)} />}
                        </ControlGroup>
                        {index > 0 && <div className="ask-ai-actions">
                            <Button type="button" appearance="subtle" label="Make default" disabled={disabled || !valid}
                                onClick={() => { clearMessages(); setNames([value, ...names.filter((_, i) => i !== index)]); }} />
                            <Button type="button" appearance="subtle" label="Remove" disabled={disabled}
                                onClick={() => { clearMessages(); setNames(names.filter((_, i) => i !== index)); }} />
                        </div>}
                    </div>;
                })}
                {writable && allSelected && <p>To add another model or reasoning level, create a connection in AI Toolkit, then refresh this list.</p>}
                <div className="ask-ai-actions">
                    {(!guidedSetup || !allSelected) && <Button type="button" appearance="secondary" label="Add connection" disabled={busy || !settings.writable || !valid || allSelected}
                        onClick={() => { clearMessages(); setNames([...names, '']); }} />}
                    {writable && <Link appearance="standalone" to={aiToolkitUrl()} openInNewContext>Open AI Toolkit</Link>}
                    {writable && <Button label="Refresh list" appearance="subtle" type="button" disabled={busy} onClick={() => { void refreshConnections(); }} />}
                    {writable && !settings.available?.length && <Link appearance="standalone" to="https://splunkbase.splunk.com/app/2890" openInNewContext>Get AI Toolkit on Splunkbase</Link>}
                </div>
            </> : <>
                {standaloneId.startsWith('ollama:') && <p>Local Ollama on this search head. {standaloneId.startsWith('ollama:gpt-oss:') && 'Choose Low, Medium or High reasoning per question.'}</p>}
                {standaloneId.startsWith('openai:') && <p>Prompts go to {standaloneId.split(':')[1]} over HTTPS. The provider controls reasoning.</p>}
                {!accessError && <p role="status">
                    {!models && 'Checking Standalone AI access…'}
                    {models?.length === 0 && 'No models are available to your account. Check your model configuration and access.'}
                    {models && models.length > 0 && `${models.length} ${models.length === 1 ? 'model is' : 'models are'} available. Choose a model to test.`}
                </p>}
                {accessError && <Message role="alert" type="warning">{accessError}</Message>}
                {models && models.length > 0 && <ControlGroup label="Standalone AI model" help="Ollama runs locally on the search head. OpenAI-compatible models use the configured HTTPS host.">
                    <Select value={standaloneId} disabled={busy || !settings.writable}
                        onChange={(_, { value }) => { clearMessages(); setStandaloneId(String(value)); }}>
                        <Select.Option value="" label="Choose a model" />
                        {models.map((id) => <Select.Option key={id} value={id} label={id} />)}
                    </Select>
                </ControlGroup>}
            </>;
    const access = <div className="ai-stack">
        <Heading level={3} variant="title3">Who can use Ask AI?</Heading>
        {toolkit ? <>
            <p>{settings.canUseToolkit ? 'You can run the AI Toolkit command.' : 'Your account needs permission to run the AI Toolkit command.'}
                {' '}Each user also needs read access to the selected connection.</p>
            <ol className="ai-access-list">
                <li>In AI Toolkit, open Connections → Edit permissions. Choose App sharing and grant Read to the intended roles.</li>
                <li>In Splunk Settings → Roles, grant those roles <code>apply_ai_commander_command</code>.</li>
            </ol>
            <Link appearance="standalone" to={aiToolkitUrl()} openInNewContext>Open AI Toolkit</Link>
        </> : <p>In Splunk Settings → Roles, grant <code>search</code> and <code>ssne_use_ask_ai</code> to the intended roles.
            Only administrators can discover and test Standalone AI models.</p>}
        <p>Access to indexed data stays subject to each user’s Splunk permissions. Connecting a model does not grant new permissions.</p>
    </div>;
    const local = models?.filter(id => id.startsWith('ollama:')) ?? [];
    const remote = models?.filter(id => id.startsWith('openai:')) ?? [];
    const count = settings.available?.length;
    const toolkitInfo = count === undefined ? 'List unavailable. Check access or enter a connection name.' :
        `${count} visible connection${count === 1 ? '' : 's'} · Model and reasoning set in Toolkit`;
    const modelInfo = models ? `${local.length} local Ollama · ${remote.length} configured HTTPS` : accessError || 'Checking available models…';
    const recommendToolkit = Boolean(settings.canUseToolkit && count);
    const suggestedModel = local.find(id => id === 'ollama:gpt-oss:20b') ?? local[0] ?? remote[0];
    const preferred = settings.available?.find(item => item.effort === 'Low') ?? settings.available?.[0];
    const suggested = recommendToolkit ? preferred?.name : suggestedModel;
    const discovery = <div className="ai-stack">
        {!saved.length && suggested && <div className="ask-ai-actions">
            <span><strong>Suggested</strong> · {suggested} {recommendToolkit && preferred && `· ${describes(preferred.name)}`}</span>
            <Button type="button" label="Use suggestion" disabled={busy} onClick={() => {
                clearMessages();
                setHosted(false);
                setSecretInput('');
                setProvider(recommendToolkit ? 'toolkit' : 'standalone');
                if (recommendToolkit) {setNames([suggested]);} else {setStandaloneId(suggested);}
            }} />
        </div>}
        {!saved.length && !suggested && (models || accessError) && <p>No ready model found. Create a connection in AI Toolkit or ask your administrator for an approved HTTPS service. Find searches works without AI.</p>}
        <div className="ask-ai-actions">
            <Button type="button" label="Check again" appearance="subtle" disabled={busy} onClick={() => {void refreshConnections();}} />
            {dialog && <Link appearance="standalone" to={askAiSetupUrl()} openInNewContext>Set up a new HTTPS endpoint</Link>}
        </div>
    </div>;
    const readiness = <>
        <p><strong>Optional analytics</strong> · {analytics === undefined && 'Checking Splunk commands…'}
            {analytics === true && 'Splunk lists fit and apply. Model access and data coverage are checked when you run an analysis.'}
            {analytics === false && 'Could not verify fit and apply. Check AI Toolkit installation and permissions. Historical comparisons still work without them.'}</p>
        <RoleCheck key={provider} provider={provider} />
    </>;
    const approval = <>
        <div className="ai-stack">
            <strong>Try a question before saving</strong>
            <ControlGroup label="Sample question" hideLabel>
                <Select value={field} disabled={busy} onChange={(_, { value }) => {
                    clearMessages();
                    setField(value as SampleField);
                }}>
                    {['host', 'source', 'sourcetype'].map(option =>
                        <Select.Option key={option} value={option} label={`How many events did each ${option} report?`} />)}
                </Select>
            </ControlGroup>
            {passed.length > 0 && <>
                <p role="status">Connection and SPL sample passed · {passed.join(', ')}</p>
                <code>index=demo | stats count by {field}</code>
                <p>This search counts events for each {field}. The test checks the SPL without running it.</p>
            </>}
        </div>
        <p id="ask-ai-save-help">The test uses a fictional demo index. Each selected model receives only the sample task.
            Settings apply to all workspaces after every test succeeds and you save.</p>
        <ControlGroup label="Endpoint approval" hideLabel>
            <Checkbox checked={consent} disabled={busy} onChange={() => {
                setPassed([]);
                setConsent(!consent);
                setTested(false);
                setNotice('');
            }}>My organization approves these connections for the data Ask AI sends.</Checkbox>
        </ControlGroup>
    </>;
    const stepIndex = step ? steps.indexOf(step) : -1;
    const selectedModel = hosted ? modelValid : Boolean(ready);
    const chosen = toolkit ? valid && (!settings.available?.length ||
        approved.every(id => settings.available?.some(item => item.name === id))) : selectedModel;
    const canContinue = (step !== 'Model' || chosen) && (step !== 'Access' || ready)
        && (step !== 'Endpoint' || endpointValid) && (step !== 'Key' || keyValid);
    const selectProvider = (value: AiProvider, newHosted = false) => {
        setSecretInput('');
        setHosted(newHosted);
        clearMessages();
        setProvider(value);
    };
    if (dialog) {
        const close = () => dialog.close(verified, writing.current);
        const screens = ['Provider', 'Connections', 'Test and enable'];
        const current = Math.max(0, ['Provider', 'Model', 'Test', 'Done'].indexOf(step ?? 'Provider'));
        const done = step === 'Done';
        return <Dialog title="Set up Ask AI" width={628} close={close} busy={busy}>
            <SetupSurface>
                <ConnectionSteps aria-label="Connection steps">
                    {screens.map((item, index) => <li key={item} aria-current={Math.min(current, 2) === index ? 'step' : undefined}>
                        <span>{index + 1}</span>{item}
                    </li>)}
                </ConnectionSteps>
                {!writable && <p>Only an app administrator can change these settings.</p>}
                <div ref={panel} tabIndex={-1} className="ai-stack" key={step}>
                    {step === 'Provider' && <>
                        <PageTitle level={3} variant="title2">Choose a provider</PageTitle>
                        <p>You can skip setup and use Find searches without a model.</p>
                        <ChoiceCards aria-label="AI provider" value={provider} disabled={!writable}
                            onChange={(_, { value }) => selectProvider(value === 'toolkit' ? 'toolkit' : 'standalone')}>
                            <RadioList.Option value="toolkit">
                                <span>Splunk AI Toolkit<small>{toolkitInfo}</small></span>
                                <LayersTriple width={21} height={21} />
                            </RadioList.Option>
                            <RadioList.Option value="standalone">
                                <span>Standalone AI<small>{modelInfo}</small></span>
                                <Cylinder width={21} height={21} />
                            </RadioList.Option>
                        </ChoiceCards>
                        {discovery}
                    </>}
                    {step === 'Model' && <>
                        <PageTitle level={3} variant="title2">{toolkit ? 'Choose connections' : 'Choose a model'}</PageTitle>
                        {connectionFields}
                        {toolkit && !settings.canUseToolkit && access}
                        <Link appearance="standalone" to={askAiSetupUrl()} openInNewContext>Advanced setup and permissions</Link>
                    </>}
                    {step === 'Test' && <>
                        <PageTitle level={3} variant="title2">Test and enable</PageTitle>
                        {selected.map(id => <p key={id}>{id}{describes(id) !== id && ` · ${describes(id)}`}</p>)}
                        {readiness}
                        <p>Questions, recent replies, selected SPL and source names can leave your environment.
                            Event results stay in Splunk. Saving starts a new chat and clears unsaved drafts.</p>
                        {approval}
                    </>}
                    {notifications}
                </div>
                <Row style={{ justifyContent: 'space-between', borderTop: '1px solid var(--ai-rule)', paddingTop: 16 }}>
                    {!done && (step === 'Provider'
                        ? <Button label="Skip for now" appearance="subtle" onClick={close} />
                        : <Button label="Back" disabled={busy} onClick={() => move(step === 'Model' ? 'Provider' : 'Model')} />)}
                    {step === 'Test' && <Action appearance="primary" data-tone="primary" label={tested ? 'Finish setup' : 'Run first test'}
                        disabled={busy || !writable || !consent || !ready} onClick={() => { void update(true, !tested); }} />}
                    {!done && step !== 'Test' && <Action appearance="primary" data-tone="primary" label="Continue"
                        disabled={busy || !writable || (step === 'Model' && !ready)}
                        onClick={() => move(step === 'Provider' ? 'Model' : 'Test')} />}
                    {done && <Action appearance="primary" data-tone="primary" label="Done" onClick={close} />}
                </Row>
            </SetupSurface>
        </Dialog>;
    }
    const addConnection = () => {
        resetDraft();
        if (!guidedSetup && settings.provider === 'toolkit' && settings.connection &&
            (!settings.available || settings.available.some(item => !saved.includes(item.name)))) {
            setNames([...saved, '']);
        }
        move(guidedSetup ? 'Provider' : 'Welcome');
    };
    const sectionLabel = step === 'Provider' ? 'Connection settings' : step;
    const inlineFields = guidedSetup && step === 'Provider';
    const overview = guidedSetup ? <section className="ai-stack">
        <Heading level={2} variant="title2">{enabled ? 'Ask AI is enabled' : 'Ask AI is off'}</Heading>
        {saved.map((id, index) => <p key={id}>
            <strong>{id}</strong>{index === 0 && ' (default)'}{describes(id) !== id && ` · ${describes(id)}`}
        </p>)}
        <p>{enabled ? `${accessLabel}.` : 'You can still use Find searches.'} Select <strong>Continue to Configure data</strong> to keep these settings.</p>
        <div className="ask-ai-actions">
            {writable && <Button label={saved.length ? 'Change connection' : 'Connect Ask AI'}
                elementRef={launch} onClick={addConnection} />}
            <Button label="Review access" appearance="subtle" onClick={() => navigate('Access')} />
        </div>
    </section> : <section>
        <div className="ask-ai-actions">
            <AskAiIcon />
            <div className="ai-title">
                <Heading level={2} variant="title2">{enabled ? <>Ask AI is enabled with {settings.provider === 'toolkit' ? 'AI Toolkit' : 'Standalone AI'} using <span className="ai-current">{saved[0]}</span>.</> : 'Set up Ask AI'}</Heading>
                <p>{enabled ? 'Choose a model in Ask AI to change it for your chat.' : 'Connect a model now or skip this step and use Find searches.'}</p>
            </div>
            <Button label="Set up access" appearance={enabled ? 'primary' : 'secondary'} onClick={() => navigate('Access')} />
            {writable && <Button label={saved.length ? 'Add a connection' : 'Get started'} appearance={enabled ? 'secondary' : 'primary'}
                elementRef={launch} onClick={addConnection} />}
            <Button label="Manage connections" appearance="subtle" onClick={() => navigate('Connections')} />
        </div>
        <div className="ai-progress" role="group" aria-label="Setup progress">
            {progress.map(item => <span key={item.label}><strong>{item.label}</strong> · {item.text}</span>)}
        </div>
        {saved.length > 0 && <div className="ai-cards" role="group" aria-label="Saved AI connections">
            {saved.map((id, i) => <Card key={id} className="ai-card" data-active={enabled && i === 0}><Card.Body>
                <strong>{id}</strong>
                <p>{describes(id) !== id && describes(id)}</p>
                <span className="ai-current">{connectionState(i)}</span>
                {writable && i > 0 && <Button label={`Make ${id} default`} appearance="subtle" onClick={() => {
                    resetDraft();
                    setNames([id, ...saved.filter(value => value !== id)]);
                    navigate('Connections');
                }} />}
            </Card.Body></Card>)}
        </div>}
    </section>;

    return <SetupSurface>
        <TabBar aria-label="Ask AI sections" activeTabId={tab} autoActivate={false}
            onChange={(_, data) => { if (data.selectedTabId) {navigate(data.selectedTabId, false);} }}>
            {tabs.map(item => <TabBar.Tab key={item} id={`ai-tab-${item}`} tabId={item}
                label={item} ariaControls="ai-panel" disabled={busy} />)}
        </TabBar>
        <Message type="warning" role="note"><strong>Protect confidential company data.</strong> Use an approved endpoint.
            Your question, recent replies, workspace and time range, selected SPL and source names can leave your environment.
            Indexed event results stay in Splunk.</Message>
        {!writable && <p>Only an app administrator can change these settings.</p>}
        <div role="tabpanel" id="ai-panel" aria-labelledby={`ai-tab-${tab}`} ref={panel} tabIndex={0} className="ai-stack">
            {tab === 'Setup' && !step && overview}
            {tab === 'Setup' && step && <section ref={wizard} tabIndex={-1} aria-label={guidedSetup ? sectionLabel : `Step ${stepIndex + 1} of ${steps.length}, ${step}`}>
                <div className="ask-ai-actions">
                    <div className="ai-title"><Heading level={2} variant="title2">{step === 'Done' ? 'Setup complete' : 'Connect Ask AI'}</Heading></div>
                    {!guidedSetup && step !== 'Done' && !hosted && <Button label="Skip to advanced" disabled={busy} onClick={() => navigate('Connections')} />}
                    <Button label={guidedSetup ? 'Return to overview' : 'Close wizard'} appearance="subtle" disabled={busy} onClick={closeWizard} />
                </div>
                {!guidedSetup && <div className="ai-steps">
                    <StepBar activeStepId={stepIndex} aria-label="Connection steps">
                        {steps.map((item, index) => <StepBar.Step key={item} stepId={index}>{item}</StepBar.Step>)}
                    </StepBar>
                </div>}
                {step === 'Welcome' && <>
                    <Heading level={3} variant="title3">Welcome to Ask AI</Heading>
                    <p>Choose a provider, review who has access, and run a first test. Your current settings stay in place until you finish.</p>
                </>}
                {step === 'Provider' && <>
                    <Heading level={3} variant="title3">Choose your provider</Heading>
                    <ControlGroup label="AI provider" hideLabel>
                        <RadioList value={hosted ? 'hosted' : provider} onChange={(_, { value }) =>
                            selectProvider(value === 'toolkit' ? 'toolkit' : 'standalone', value === 'hosted')}>
                            <RadioList.Option value="toolkit" description={toolkitInfo}>Splunk AI Toolkit</RadioList.Option>
                            <RadioList.Option value="standalone" description={modelInfo}>Standalone AI</RadioList.Option>
                            <RadioList.Option value="hosted" disabled={!secure} description={secure ? 'Add a new hosted Standalone AI endpoint and key.' : 'Open Splunk Web over HTTPS to enter a new provider key.'}>OpenAI-compatible API</RadioList.Option>
                        </RadioList>
                    </ControlGroup>
                    {discovery}
                </>}
                {(step === 'Endpoint' || (inlineFields && hosted)) && <ControlGroup label="Endpoint hostname"
                    help="Enter a public DNS hostname only. Ask AI uses HTTPS on port 443 and /v1/chat/completions."
                    error={host && !endpointValid ? 'Enter a hostname without a protocol, path or port.' : undefined}>
                    <Text error={Boolean(host && !endpointValid)} value={host} placeholder="api.example.com" onChange={(_, { value }) => {
                        setHost(value.trim().toLowerCase());
                        setSecretInput('');
                    }} />
                </ControlGroup>}
                {(step === 'Model' || inlineFields) && (hosted ? <ControlGroup label="Default model" help="Enter the exact model ID from your provider."
                    error={model && !modelValid ? 'Enter a valid model ID.' : undefined}>
                    <Text error={Boolean(model && !modelValid)} value={model} onChange={(_, { value }) => setModel(value.trim())} />
                </ControlGroup> : connectionFields)}
                {(step === 'Key' || (inlineFields && hosted)) && <ControlGroup label="Provider key"
                    error={secretInput && !keyValid ? 'Use up to 4,096 printable ASCII characters without spaces or line breaks.' : undefined}
                    help={`This key is only sent to ${host}. Finish setup stores it in Splunk credential storage. Existing keys cannot be replaced here.`}>
                    <Text error={Boolean(secretInput && !keyValid)} type="password" autoComplete="new-password" value={secretInput} placeholder="Paste provider key or token"
                        onChange={(_, { value }) => setSecretInput(value)} />
                </ControlGroup>}
                {inlineFields && toolkit && !settings.canUseToolkit && access}
                {(step === 'Access' || (guidedSetup && step === 'Test')) && access}
                {step === 'Test' && <>
                    <Heading level={3} variant="title3">Run a first test</Heading>
                    {readiness}
                    {selected.map(id => <p key={id}>{id}{describes(id) !== id && ` · ${describes(id)}`}</p>)}
                    {approval}
                </>}
                {notifications}
                {step === 'Done' && <p>{guidedSetup ? 'Ask AI is enabled. Continue to Configure data.' : 'Return to the workspace and open Ask AI. Choose a model below your message.'}</p>}
                <div className="ask-ai-actions">
                    {step !== 'Done' && (!guidedSetup || stepIndex > 0) && <Button label="Back" disabled={busy || !stepIndex} onClick={() => move(steps[stepIndex - 1])} />}
                    {step === 'Test' && <Button appearance="primary" label={tested ? 'Finish setup' : 'Run first test'}
                        disabled={busy || !consent || !ready} onClick={() => { void update(true, !tested); }} />}
                    {step !== 'Done' && step !== 'Test' && <Button appearance="primary" label={guidedSetup ? 'Review and test' : 'Continue'}
                        disabled={busy || (guidedSetup ? !ready : !canContinue)} onClick={() => move(steps[stepIndex + 1])} />}
                    {step === 'Done' && <Button label="View connections" appearance="primary" onClick={() => navigate('Connections')} />}
                </div>
            </section>}
            {tab === 'Access' && <section>{access}{writable && readiness}</section>}
            {tab === 'Connections' && <section>
                <Heading level={2} variant="title2">Manage connections</Heading>
                <form onSubmit={event => {event.preventDefault(); void update(true);}}>
                    <ControlGroup label="AI provider" help="Only the selected provider receives requests after you enable it.">
                        <Select value={provider} disabled={busy || !writable} onChange={(_, { value }) => selectProvider(value === 'standalone' ? 'standalone' : 'toolkit')}>
                            <Select.Option value="toolkit" label="Splunk AI Toolkit" />
                            <Select.Option value="standalone" label="Standalone AI" />
                        </Select>
                    </ControlGroup>
                    {connectionFields}
                    {toolkit && !settings.canUseToolkit && <p>Check your command permissions under Access.</p>}
                    {writable && readiness}
                    {writable && approval}
                    {notifications}
                    <div className="ask-ai-actions">
                        <Button appearance="primary" aria-describedby="ask-ai-save-help" label={busy ? 'Working…' : 'Test and enable'} type="submit"
                            disabled={busy || !writable || !ready || !consent} />
                        <Button label="Cancel" type="button" disabled={busy} onClick={closeWizard} />
                        {enabled && writable && <Button type="button" appearance="secondary" label="Disable Ask AI" elementRef={disableButton} disabled={busy}
                            onClick={() => { void update(false); }} />}
                    </div>
                </form>
            </section>}
        </div>
    </SetupSurface>;
}
