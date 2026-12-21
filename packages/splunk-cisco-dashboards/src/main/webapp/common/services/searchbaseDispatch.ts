import { INSIGHTS_APP_ID } from '../lib/constants';

export interface SearchbaseAppContexts {
    ownerApp: string;
    catalogueApp: string;
    dispatchContextForce: boolean;
    dispatchContext: string;
}

/**
 * Keep source-app classification separate from the namespace used to execute
 * a Searchbase stanza. Splunk's force=0 contract means the owning app runs the
 * search even when `dispatch_context` names a different source app.
 */
export const resolveSearchbaseAppContexts = (
    ownerApp: string,
    configuredContext: string | undefined,
    dispatchContextForce: boolean,
    stanza?: { id: string; searchOrigin?: string; aclApp: string }
): SearchbaseAppContexts => {
    // Ask AI saves without an explicit context inherit Searchbase's default.
    // Attribute only our own unforced custom drafts to their verified owner.
    const inheritedDefault = configuredContext === 'searchbase' && !dispatchContextForce &&
        stanza?.aclApp === INSIGHTS_APP_ID && ownerApp === INSIGHTS_APP_ID &&
        stanza.searchOrigin === 'custom' && stanza.id.startsWith('ask_ai_');
    const catalogueApp = inheritedDefault ? ownerApp : configuredContext || ownerApp;
    return {
        ownerApp,
        catalogueApp,
        dispatchContextForce,
        dispatchContext: dispatchContextForce ? catalogueApp : ownerApp,
    };
};
