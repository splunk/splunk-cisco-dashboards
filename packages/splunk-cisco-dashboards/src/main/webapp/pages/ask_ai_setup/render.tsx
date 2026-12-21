import '@/common/shims/requirejs-emotion-shim';
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SplunkThemeProvider, unstable_splunk1cdThemeCustomizer as customizeTheme } from '@splunk/themes';
import AskAiSetup from '@/common/components/AskAiSetup';

class AskAiSetupElement extends HTMLElement {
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
                <AskAiSetup guidedSetup={this.dataset.guidedSetup === 'true'} />
            </SplunkThemeProvider>
        );
    }
}

if (!customElements.get('scd-ask-ai-setup')) {
    customElements.define('scd-ask-ai-setup', AskAiSetupElement);
}
