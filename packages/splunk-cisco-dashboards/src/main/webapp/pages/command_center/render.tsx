import '@/common/shims/requirejs-emotion-shim';

import React from 'react';
import Message from '@splunk/react-ui/Message';
import { renderAsPage } from '@/common/render';
import { centerBookmark } from '@/common/lib/centerBookmarks';
import { centers } from './catalog';
import CommandCenter from './CommandCenter';
import '@/common/styles/tailwind.css';
import './command-center.css';

const view = window.location.pathname.split('/').filter(Boolean).pop();
const center = Object.values(centers).find(item => view === `command_center_${item.id}`);

const redirect = view && centerBookmark(view, window.location.search);
if (redirect) {
    window.location.replace(redirect);
} else {
    void renderAsPage(
        <div id="main" tabIndex={-1}>
            <div id="scan-root">
                {center ? <CommandCenter center={center} /> :
                    <Message type="error">Open a Command Center from the app menu.</Message>}
            </div>
        </div>,
        {
            pageTitle: center ? `${center.title} | Command Center` : 'Command Center',
            onLayoutStart: ({ bodyContainer }: { bodyContainer: HTMLDivElement }) => {
                Object.assign(bodyContainer.style, { minWidth: '0' });
            },
        },
    );
}
