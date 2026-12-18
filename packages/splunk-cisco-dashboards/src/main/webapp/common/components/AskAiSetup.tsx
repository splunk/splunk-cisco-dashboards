import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Link from '@splunk/react-ui/Link';
import Message from '@splunk/react-ui/Message';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import { standaloneAccess } from '../services/standaloneGateway';
import {
    aiToolkitUrl, getAskAiSettings, isValidAiConnection, saveAskAiSettings, testAskAiConnection,
    type AskAiSettings, type AiProvider,
} from '../services/askAiToolkit';

const SetupSurface = styled.div`
    display: grid;
    gap: ${variables.spacingLarge};
    max-width: 76ch;
    padding: ${variables.spacingLarge} 0;
    & form {
        display: grid;
        gap: ${variables.spacingMedium};
    }
    & ol {
        list-style: decimal;
        padding-inline-start: 1.5rem;
    }
    & li + li { margin-top: ${variables.spacingMedium}; }
    & .ask-ai-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: ${variables.spacingMedium};
    }
    & .ask-ai-links { column-gap: ${variables.spacingLarge}; }
    & .ask-ai-links a {
        color: ${variables.contentColorAccentStrong};
        font-size: max(1rem, 16px);
        font-weight: 600;
        padding-block: 0.375em;
    }
    & .ask-ai-links a span.link-label {
        text-decoration: underline;
        text-underline-offset: 0.18em;
    }
    & .ask-ai-links a:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 2px;
    }
    color: ${variables.contentColorDefault};

    & .ask-ai-instructions p, & form > p, & #ask-ai-save-help, & li {
        color: ${variables.contentColorActive};
        font-size: max(1rem, 16px);
        line-height: 1.55;
    }
    & code {
        background-color: ${variables.backgroundColorSection};
        color: ${variables.contentColorAccentStrong};
        border: 0;
        padding: 0.1em 0.3em;
        font-weight: 600;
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

export default function AskAiSetup() {
    const [settings, setSettings] = useState<AskAiSettings>();
    const [names, setNames] = useState(['']);
    const [connection] = names;
    const [provider, setProvider] = useState<AiProvider>('toolkit');
    const [standaloneId, setStandaloneId] = useState('');
    const [models, setModels] = useState<string[]>();
    const [accessError, setAccessError] = useState('');
    const probe = useRef<AbortController>();
    const [busy, setBusy] = useState(false);
    const updating = useRef(false);
    const providerButton = useRef<HTMLButtonElement>(null);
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
        if (toolkit) {return undefined;}
        const controller = new AbortController();
        setModels(undefined);
        setAccessError('');
        standaloneAccess(AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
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
    }, [toolkit]);
    const name = toolkit ? connection.trim() : standaloneId;
    const approved = names.map(item => item.trim());
    const valid = approved.every(isValidAiConnection) && new Set(approved).size === approved.length;
    const clearMessages = () => {
        setNotice('');
        setError('');
    };
    const ready = toolkit ? settings?.canUseToolkit && valid : models?.includes(name);

    async function update(enable: boolean) {
        if (updating.current || !settings?.writable || (enable && !ready)) {return;}
        const controller = new AbortController();
        probe.current = controller;
        let testing = enable;
        let testingName = '';
        const disablingFromButton = !enable && document.activeElement === disableButton.current;
        updating.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            if (enable) {
                for (const candidate of toolkit ? approved : [name]) {
                    testingName = candidate;
                    setNotice(`Testing ${candidate}…`);
                    // eslint-disable-next-line no-await-in-loop -- Limit inference to one request and stop at the first failure.
                    await testAskAiConnection({ provider, connection: toolkit ? candidate : connection.trim(), standaloneId },
                        AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]));
                    if (controller.signal.aborted) {return;}
                }
                testing = false;
            }
            if (toolkit && enable) {
                await saveAskAiSettings(provider, name, true, approved.slice(1));
                setNames(approved);
            } else {
                await saveAskAiSettings(provider, name, enable);
            }
            setSettings(enable ? {
                ...settings, enabled: true, provider, canUseModel: true,
                connection: toolkit ? name : settings.connection,
                additional: toolkit ? approved.slice(1) : settings.additional,
                standaloneId: toolkit ? settings.standaloneId : name,
            } : { ...settings, enabled: false });
            const success = toolkit && names.length > 1 ? `Verified ${names.length} connections. Ask AI is enabled.` : 'Connection verified. Ask AI is enabled.';
            setNotice(enable ? success : 'Ask AI is disabled. Find searches remains available.');
            if (disablingFromButton) {
                requestAnimationFrame(() => {
                    if (document.activeElement === document.body) {providerButton.current?.focus();}
                });
            }
        } catch {
            setNotice('');
            setError(testing
                ? `The model test failed for ${testingName}. Check availability and access. The settings are unchanged.`
                : 'Could not confirm the change. Refresh this page to check your settings and permissions.');
        } finally {
            updating.current = false;
            setBusy(false);
        }
    }

    return <SetupSurface>
        {(settings || error) && <CollapsiblePanel key={settings?.enabled ? 'configured' : 'first-time'}
            title="Setup instructions" defaultOpen={!settings?.enabled}>
            <div className="ask-ai-instructions">
                <p>Ask AI is optional. Find searches is available whether Ask AI is on or off.</p>
                {toolkit ? <>
                <ol>
                    <li><strong>Choose a model.</strong> Install Splunk AI Toolkit if needed. In Connections, create or select an approved LLM connection.</li>
                    <li><strong>Share the connection.</strong> Open Edit permissions, set sharing to <strong>App</strong>, grant <strong>Read</strong> to each role that needs Ask AI, and save.</li>
                    <li><strong>Grant the command capability.</strong> In Splunk Settings → Roles, give those roles <code>apply_ai_commander_command</code>.</li>
                    <li><strong>Test the connection.</strong> Choose a default and add any other approved connections. Configure the model and reasoning effort in AI Toolkit for each connection. Select Test and enable. The sample prompt contains no catalog or customer data.</li>
                </ol>
                <div className="ask-ai-actions ask-ai-links">
                    <Link appearance="standalone" to={aiToolkitUrl()} openInNewContext><span className="link-label">Open AI Toolkit</span></Link>
                    <Link appearance="standalone" to="https://splunkbase.splunk.com/app/2890" openInNewContext><span className="link-label">Get AI Toolkit on Splunkbase</span></Link>
                </div>
                </> : <p>Use a local Ollama model on the search head or an administrator-configured OpenAI-compatible endpoint.
                    Grant the <code>ssne_use_ask_ai</code> capability to roles that need access.
                    Select a model below and choose Test and enable.</p>}
                <p>Ask AI sends your question, recent conversation, workspace name, time range, selected search definitions and relevant index, sourcetype and field names
                    to the chosen model. A syntax error can trigger one correction request. Indexed events stay in Splunk.</p>
            </div>
        </CollapsiblePanel>}
        {error && <Message type="error" role="alert">{error}</Message>}
        {notice && <Message type={busy ? "info" : "success"} role="status">{notice}</Message>}
        {!settings && !error && <p role="status">Loading Ask AI settings…</p>}
        {settings && <form onSubmit={(event) => { event.preventDefault(); void update(true); }}>
            <p role="status"><strong>Workspace connection</strong><br />
                {settings.enabled ? <>Ask AI is enabled with {settings.provider === 'toolkit' ? 'AI Toolkit' : 'Standalone AI'} using <code>{settings.provider === 'toolkit' ? settings.connection : settings.standaloneId}</code>.</> : 'Ask AI is off.'}
            </p>
            <ControlGroup label="AI provider" help="Only the selected provider receives requests after a successful test.">
                <Select value={provider} disabled={busy || !settings.writable} elementRef={providerButton}
                    onChange={(_, { value }) => {
                        clearMessages();
                        setModels(undefined);
                        setAccessError('');
                        setProvider(value === 'standalone' ? 'standalone' : 'toolkit');
                    }}>
                    <Select.Option value="toolkit" label="Splunk AI Toolkit" />
                    <Select.Option value="standalone" label="Standalone AI" />
                </Select>
            </ControlGroup>
            {toolkit && <p><strong>Your account access</strong><br />
                {settings.canUseToolkit
                    ? 'You have permission to run the AI Toolkit command. To use a model, you also need access to its connection in AI Toolkit.'
                    : <>Your account is missing the <code>apply_ai_commander_command</code> capability. Ask your administrator to grant it to your role and confirm that your role has Read access to the model connection in AI Toolkit.</>}
            </p>}
            {!settings.writable && <p>Only an app administrator can change these settings.</p>}
            {toolkit ? <>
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
                <div className="ask-ai-actions">
                    <Button type="button" appearance="secondary" label="Add connection" disabled={busy || !settings.writable || !valid ||
                        Boolean(settings.available?.length && settings.available.every(item => approved.includes(item.name)))}
                        onClick={() => { clearMessages(); setNames([...names, '']); }} />
                    {settings.writable && settings.enabled && <Link appearance="standalone" to={aiToolkitUrl()} openInNewContext>Manage connections in AI Toolkit</Link>}
                </div>
            </> : <>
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
            </>}

            <div className="ask-ai-actions">
                <Button appearance="primary" aria-describedby="ask-ai-save-help" label={busy ? 'Working…' : 'Test and enable'} type="submit"
                    disabled={busy || !settings.writable || !ready} />
                <span id="ask-ai-save-help">Sends a sample prompt to each selection. Settings apply to all workspaces only after every test passes.</span>
            </div>
            {settings.enabled && <div className="ask-ai-actions"><Button type="button" appearance="secondary" label="Disable Ask AI" elementRef={disableButton} disabled={busy || !settings.writable}
                    onClick={() => { void update(false); }} /></div>}
        </form>}
    </SetupSurface>;
}
