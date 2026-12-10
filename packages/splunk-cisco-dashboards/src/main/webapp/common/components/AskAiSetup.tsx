import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Link from '@splunk/react-ui/Link';
import Message from '@splunk/react-ui/Message';
import Text from '@splunk/react-ui/Text';
import {
    aiToolkitUrl, getAskAiSettings, isValidAiConnection, saveAskAiSettings, testAskAiConnection,
    type AskAiSettings,
} from '../services/askAiToolkit';

const SetupSurface = styled.main`
    background-color: ${variables.backgroundColorPage};
    color: ${variables.contentColorDefault};

    & > p, & form > p, & li, & code {
        color: ${variables.contentColorDefault};
    }
    & code {
        background-color: ${variables.backgroundColorSection};
    }
    & input[type="text"] {
        background-color: transparent;
        color: ${variables.contentColorActive};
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
    const backUrl = `${window.location.pathname}?setup=1&step=3`;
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

    return <SetupSurface className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
        <Heading level={1}>Set up Ask AI</Heading>
        <p>Ask AI is optional. Find searches is available whether Ask AI is on or off.</p>
        <ol className="list-decimal space-y-2 pl-6">
            <li>Install Splunk AI Toolkit if needed, then create or choose an approved LLM connection in AI Toolkit.</li>
            <li>In AI Toolkit Connections, open the model connection’s <strong>Edit permissions</strong> menu item. Set sharing to <strong>App</strong>, select <strong>Read</strong> for each role that will use Ask AI, and save.</li>
            <li>In Splunk Settings → Roles, grant those roles the <code>apply_ai_commander_command</code> capability.</li>
            <li>Enter the connection name and select Test and enable. The test sends a sample prompt without catalog or customer data.</li>
        </ol>
        <div className="flex flex-wrap items-center gap-3">
            <Link appearance="standalone" to={aiToolkitUrl()} openInNewContext>Open AI Toolkit</Link>
            <Link to="https://splunkbase.splunk.com/app/2890" openInNewContext>Get AI Toolkit on Splunkbase</Link>
        </div>
        <p>Ask AI sends the user’s question and selected search definitions to the approved model. Indexed events stay in Splunk.</p>
        {error && <Message type="error" role="alert">{error}</Message>}
        {notice && <Message type="success" role="status">{notice}</Message>}
        {!settings && !error && <p role="status">Loading Ask AI settings…</p>}
        {settings && <form onSubmit={(event) => { event.preventDefault(); void update(true); }} className="flex flex-col gap-3">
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
            <div className="flex flex-wrap gap-2">
                <Button appearance="primary" label={busy ? 'Working…' : 'Test and enable'} type="submit"
                    disabled={busy || !settings.writable || !settings.canUseModel || !isValidAiConnection(connection.trim())} />
                {settings.enabled && <Button appearance="secondary" label="Disable Ask AI" elementRef={disableButton} disabled={busy || !settings.writable}
                    onClick={() => { void update(false); }} />}
            </div>
        </form>}
        <div><Link appearance="standalone" to={backUrl}>Back to Review packages</Link></div>
    </SetupSurface>;
}
