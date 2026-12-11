import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Link from '@splunk/react-ui/Link';
import Message from '@splunk/react-ui/Message';
import Text from '@splunk/react-ui/Text';
import {
    aiToolkitUrl, getAskAiSettings, isValidAiConnection, saveAskAiSettings, testAskAiConnection,
    type AskAiSettings,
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
    const [connection, setConnection] = useState('');
    const [busy, setBusy] = useState(false);
    const updating = useRef(false);
    const connectionInput = useRef<HTMLInputElement>(null);
    const disableButton = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        let mounted = true;
        getAskAiSettings().then((current) => {
            if (!mounted) {
                return;
            }
            setSettings(current);
            setConnection(current.connection);
        }).catch(() => {
            if (mounted) {setError('Ask AI settings could not be loaded. Refresh this page to retry.');}
        });
        return () => { mounted = false; };
    }, []);

    async function update(enable: boolean) {
        const name = connection.trim();
        if (updating.current || !settings?.writable ||
            (enable && (!settings.canUseModel || !isValidAiConnection(name)))) {return;}
        const disablingFromButton = !enable && document.activeElement === disableButton.current;
        updating.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            if (enable) {await testAskAiConnection(name);}
            await saveAskAiSettings(enable ? name : settings?.connection || '', enable);
            setSettings((current) => current && ({ ...current, enabled: enable, connection: enable ? name : current.connection }));
            setNotice(enable ? 'Connection verified. Ask AI is enabled.' : 'Ask AI is disabled. Find searches remains available.');
            if (disablingFromButton) {
                requestAnimationFrame(() => {
                    if (document.activeElement === document.body) {connectionInput.current?.focus();}
                });
            }
        } catch {
            setError(enable
                ? 'Ask AI could not be enabled. Check the AI Toolkit connection name, model availability, and your permissions.'
                : 'Ask AI could not be disabled. Check your Splunk permissions.');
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
                <ol>
                    <li><strong>Choose a model.</strong> Install Splunk AI Toolkit if needed. In Connections, create or select an approved LLM connection.</li>
                    <li><strong>Share the connection.</strong> Open Edit permissions, set sharing to <strong>App</strong>, grant <strong>Read</strong> to each role that needs Ask AI, and save.</li>
                    <li><strong>Grant the command capability.</strong> In Splunk Settings → Roles, give those roles <code>apply_ai_commander_command</code>.</li>
                    <li><strong>Test the connection.</strong> Enter its name below and select Test and enable. The sample prompt contains no catalog or customer data.</li>
                </ol>
                <div className="ask-ai-actions ask-ai-links">
                    <Link appearance="standalone" to={aiToolkitUrl()} openInNewContext><span className="link-label">Open AI Toolkit</span></Link>
                    <Link appearance="standalone" to="https://splunkbase.splunk.com/app/2890" openInNewContext><span className="link-label">Get AI Toolkit on Splunkbase</span></Link>
                </div>
                <p>Ask AI sends the user’s question and selected search definitions to the approved model. Indexed events stay in Splunk.</p>
            </div>
        </CollapsiblePanel>}
        {error && <Message type="error" role="alert">{error}</Message>}
        {notice && <Message type="success" role="status">{notice}</Message>}
        {!settings && !error && <p role="status">Loading Ask AI settings…</p>}
        {settings && <form onSubmit={(event) => { event.preventDefault(); void update(true); }}>
            <p role="status"><strong>Workspace connection</strong><br />
                {settings.enabled ? <>Ask AI is enabled with <code>{settings.connection}</code>.</> : 'Ask AI is off for this workspace.'}
            </p>
            <p><strong>Your account access</strong><br />
                {settings.canUseModel
                    ? 'You have permission to run the AI Toolkit command. To use a model, you also need access to its connection in AI Toolkit.'
                    : <>Your account is missing the <code>apply_ai_commander_command</code> capability. Ask your administrator to grant it to your role and confirm that your role has Read access to the model connection in AI Toolkit.</>}
            </p>
            {!settings.writable && <p>Only an app administrator can change these settings.</p>}
            <ControlGroup label="AI Toolkit connection name" help="Enter the name as it appears in AI Toolkit Connections.">
                <Text inputRef={connectionInput} value={connection} onChange={(_, { value }) => setConnection(value)} disabled={busy || !settings.writable} />
            </ControlGroup>

            <div className="ask-ai-actions">
                <Button appearance="primary" aria-describedby="ask-ai-save-help" label={busy ? 'Working…' : 'Test and enable'} type="submit"
                    disabled={busy || !settings.writable || !settings.canUseModel || !isValidAiConnection(connection.trim())} />
                <span id="ask-ai-save-help">Saves immediately after a successful test.</span>
            </div>
            {settings.enabled && <div className="ask-ai-actions"><Button appearance="secondary" label="Disable Ask AI" elementRef={disableButton} disabled={busy || !settings.writable}
                    onClick={() => { void update(false); }} /></div>}
        </form>}
    </SetupSurface>;
}
