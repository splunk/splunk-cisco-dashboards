// Install compatibility before the Layout API can start the C3 header.
import '@/common/shims/requirejs-emotion-shim';

import React from 'react';
import { renderAsPage } from '@/common/render';
import ExecutiveInsightsPage from '../executive_insights';
import '@/common/styles/tailwind.css';

void renderAsPage(
    <div id="main" tabIndex={-1}>
        <div id="scan-root">
            <ExecutiveInsightsPage />
        </div>
    </div>,
    {
        pageTitle: 'SSNE | Insights Workspace',
        onLayoutStart: ({ bodyContainer }: { bodyContainer: HTMLDivElement }) => {
            // Allow the native flex item to shrink beside the side navigation.
            // Otherwise max-content charts can widen it and make skip-link
            // focus scroll the document horizontally.
            Object.assign(bodyContainer.style, { minWidth: '0' });
        },
    },
);
