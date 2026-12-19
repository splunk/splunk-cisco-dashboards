import { workspaceStorageKey } from '@/common/config/insightsWorkspaces';
import type { TimeRange } from '@/common/hooks/useMetric';

// Splunk builds native navigation once. Keep only the time controls on this
// history entry for the one reload that changes the shell, never the chat.
function reloadKey(workspaceId: string) {
    return workspaceStorageKey('splunk-cisco-dashboards.themeReload', workspaceId);
}

export function reloadWithTheme(workspaceId: string, range: TimeRange, refresh: number) {
    const { history, location } = window;
    try {
        const { earliest, latest } = range;
        history.replaceState({ ...history.state, [reloadKey(workspaceId)]: { earliest, latest, refresh } }, '');
    } catch {
        // A restricted history API must not leave the shell in the old theme.
    }
    location.reload();
}

export function themeReloadSettings(workspaceId: string) {
    const data = window.history.state?.[reloadKey(workspaceId)];
    const { earliest, latest, refresh } = data ?? {};
    if (typeof earliest !== 'string' || typeof latest !== 'string' || typeof refresh !== 'number') {
        return undefined;
    }
    return { earliest, latest, refresh };
}

export function clearThemeReloadSettings(workspaceId: string) {
    const { history } = window;
    const next = { ...history.state };
    delete next[reloadKey(workspaceId)];
    try {
        history.replaceState(next, '');
    } catch {
        // Keep the current route even when replacing history is blocked.
    }
}
