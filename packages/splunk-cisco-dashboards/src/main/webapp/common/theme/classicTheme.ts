import { createStaticURL } from '@splunk/splunk-utils/url';
import { themeDashboardLinks } from './navigationTheme';
import { resolveUserTheme, shellColorScheme } from './userTheme';

type NativeThemeApi = { getTheme: () => Promise<string> };

interface DashboardShell extends Window {
    DASHBOARD_THEME?: string;
    scdThemeReady?: Promise<boolean>;
    requirejs?: (paths: string[], success: (api: NativeThemeApi) => void, fail: (error: unknown) => void) => void;
}

// Simple XML already uses RequireJS. Load Splunk's theme API through that
// loader so the anonymous AMD module cannot collide with dashboard bundles.
function dashboardTheme(shell: DashboardShell) {
    return new Promise<string>((resolve, reject) => {
        if (!shell.requirejs) {
            reject(new Error('The dashboard loader is unavailable.'));
            return;
        }
        shell.requirejs([createStaticURL('build/api/get_theme.js')], (api) => {
            Promise.resolve().then(() => api.getTheme()).then(resolve, reject);
        }, reject);
    });
}

// On Enterprise some dashboard routes render the light shell even when the
// app supports both themes. Align the server-rendered navigation and CSS
// before the view starts any discovery or search. A server ignoring the
// explicit theme must never cause another redirect.
export function prepareDashboardTheme(runtime?: DashboardShell): Promise<boolean> {
    const shell: DashboardShell = runtime ?? window;
    if (!shell.DASHBOARD_THEME) {
        return Promise.resolve(true);
    }
    if (!shell.scdThemeReady) {
        shell.scdThemeReady = resolveUserTheme(shell, () => dashboardTheme(shell)).then((scheme) => {
            const url = new URL(shell.location.href);
            if (scheme === shellColorScheme(shell) || url.searchParams.get('theme') === scheme) {
                themeDashboardLinks(shellColorScheme(shell));
                return true;
            }
            url.searchParams.set('theme', scheme);
            shell.location.replace(url.href);
            return false;
        }).catch(() => true);
    }
    return shell.scdThemeReady;
}
