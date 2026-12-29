import '@/common/shims/requirejs-emotion-shim';
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SplunkThemeProvider, unstable_splunk1cdThemeCustomizer as customizeTheme } from '@splunk/themes';
import PageThemeToggle from '@/common/components/PageThemeToggle';
import AskAiSetup from '@/common/components/AskAiSetup';

function registerControl(name: string, content: (host: HTMLElement) => React.ReactNode) {
    if (customElements.get(name)) {return;}
    customElements.define(name, class extends HTMLElement {
        static observedAttributes = ['data-color-scheme'];

        private root?: Root;

        connectedCallback() {
            this.root = createRoot(this);
            this.renderPanel();
        }

        disconnectedCallback() {
            this.root?.unmount();
            this.root = undefined;
        }

        attributeChangedCallback() {
            this.renderPanel();
        }

        private renderPanel() {
            this.root?.render(
                <SplunkThemeProvider family="prisma" density="comfortable"
                    colorScheme={this.dataset.colorScheme === 'light' ? 'light' : 'dark'}
                    customizeTheme={customizeTheme}>
                    {content(this)}
                </SplunkThemeProvider>
            );
        }
    });
}

registerControl('scd-setup-theme', () => <PageThemeToggle confirmReload />);
registerControl('scd-ask-ai-setup', host => (
    <AskAiSetup guidedSetup={host.dataset.guidedSetup === 'true'} />
));
