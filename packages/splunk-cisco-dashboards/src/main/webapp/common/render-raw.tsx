import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { prepareDashboardTheme } from './theme/classicTheme';
import { shellColorScheme } from './theme/userTheme';
import AppThemeProvider from '@/common/theme/AppThemeProvider';

/**
 * Mount helper for custom dashboard surfaces. These pages may own their
 * layout and visualization styling, but still receive the same Splunk-aware
 * theme provider and semantic token bridge as standard SUI pages.
 */
const MAX_RETRIES = 100;

export default function mountPageRaw(PageComponent: React.ComponentType): void {
    let reactRoot: Root | null = null;
    let attempts = 0;

    const tryMount = (): void => {
        const el = document.getElementById('scan-root');
        if (!el) {
            attempts += 1;
            if (attempts >= MAX_RETRIES) {
                return;
            }
            window.setTimeout(tryMount, 50);
            return;
        }
        if (!reactRoot) {
            reactRoot = createRoot(el);
        }
        reactRoot.render(
            <React.StrictMode>
                <AppThemeProvider colorScheme={shellColorScheme(window)}>
                    <PageComponent />
                </AppThemeProvider>
            </React.StrictMode>
        );
    };

    void prepareDashboardTheme().then(ready => {
        if (ready) {
            tryMount();
        }
    });
}
