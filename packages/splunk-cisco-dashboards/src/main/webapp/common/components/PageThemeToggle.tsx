import React, { useState } from 'react';
import Message from '@splunk/react-ui/Message';
import WorkspaceThemeToggle from '../../pages/executive_insights/WorkspaceThemeToggle';
import { useAppThemeControls } from '@/common/theme/AppThemeProvider';

export default function PageThemeToggle({ confirmReload = false }: { confirmReload?: boolean }) {
    const [error, setError] = useState('');
    const { colorScheme } = useAppThemeControls();
    const reload = () => {
        const url = new URL(window.location.href);
        url.searchParams.set('theme', colorScheme === 'dark' ? 'light' : 'dark');
        window.location.replace(url.href);
    };
    return (
        <>
            <WorkspaceThemeToggle pageMode assistantActive={confirmReload} restoreFocus={false}
                reload={reload} onError={setError} />
            {error && <Message type="error">{error}</Message>}
        </>
    );
}
