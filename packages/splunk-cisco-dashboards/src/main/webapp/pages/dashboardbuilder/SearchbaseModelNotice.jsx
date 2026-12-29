import React, { useEffect, useState } from 'react';
import Message from '@splunk/react-ui/Message';
import { checkModels, modelRequests } from './searchbaseModelCheck';

export function useModelCheck(entries) {
    // The picker recreates its arrays while filtering. Only a change to
    // selected dependencies should restart a check.
    const key = JSON.stringify(modelRequests(entries));
    const [result, setResult] = useState(null);
    useEffect(() => {
        setResult(null);
        if (key === '[]') return undefined;
        let active = true;
        const controller = new AbortController();
        const requests = JSON.parse(key);
        const deadline = setTimeout(() => {
            active = false;
            controller.abort();
            setResult({ key, issues: requests.map(item => ({ ...item, status: 'unknown' })) });
        }, 5000);
        const start = setTimeout(async () => {
            const issues = await checkModels(requests, controller.signal);
            clearTimeout(deadline);
            if (active) setResult({ key, issues });
        }, 200);
        return () => {
            active = false;
            clearTimeout(start);
            clearTimeout(deadline);
            controller.abort();
        };
    }, [key]);

    const pending = key !== '[]' && result?.key !== key;
    const issues = result?.key === key ? result.issues : [];
    return { pending, issues };
}

export function SearchbaseModelNotice({ pending, issues }) {
    if (pending) return <div role="status">Checking data model access…</div>;
    if (!issues.length) return null;
    return (
        <div style={{ maxHeight: '20vh', overflowY: 'auto', flexShrink: 0, overflowWrap: 'anywhere' }}>
            <Message type="warning" role="alert">
                {issues.map(({ context, model, searches, status }) => (
                    <div key={JSON.stringify([context, model])}>
                        <strong>{model}</strong>
                        {status === 'unavailable'
                            ? ` is unavailable to you in ${context}.`
                            : ` — could not verify access in ${context || 'this app'}.`}
                        {' '}{searches.join(', ')}
                    </div>
                ))}
                {issues.some(item => item.model === 'Cisco_ThousandEyes' && item.status === 'unavailable')
                    ? ' Check that the Cisco ThousandEyes App for Splunk is installed and your role can access the model.'
                    : ' Ask your administrator to check model availability and permissions.'}
                {' '}You can still add the selection, but affected panels may fail.
            </Message>
        </div>
    );
}
