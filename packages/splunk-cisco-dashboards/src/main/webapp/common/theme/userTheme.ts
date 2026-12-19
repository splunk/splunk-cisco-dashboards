import { getThemeOptions, getUserTheme } from '@splunk/splunk-utils/themes';
import { getCurrentSplunkUsername, userScopedStorageKey } from '../config/insightsWorkspaces';

export type AppColorScheme = 'light' | 'dark';
export type AppThemeChoice = 'splunk' | AppColorScheme;

// Do not migrate the old, page-specific toggles. The default for every user
// remains their Splunk preference until they explicitly choose an app theme.
const APP_THEME_KEY = 'splunk-cisco-dashboards.appTheme.v1';

export function readAppThemeChoice(): AppThemeChoice {
    if (getCurrentSplunkUsername()) {
        try {
            const value = window.localStorage.getItem(userScopedStorageKey(APP_THEME_KEY));
            if (value === 'light' || value === 'dark') {
                return value;
            }
        } catch {
            // Browser storage can be unavailable in a restricted profile.
        }
    }
    return 'splunk';
}

export function saveAppThemeChoice(choice: AppThemeChoice): boolean {
    if (!getCurrentSplunkUsername()) {
        return false;
    }
    try {
        const key = userScopedStorageKey(APP_THEME_KEY);
        if (choice === 'splunk') {
            window.localStorage.removeItem(key);
        } else {
            window.localStorage.setItem(key, choice);
        }
        return window.localStorage.getItem(key) === (choice === 'splunk' ? null : choice);
    } catch {
        return false;
    }
}

interface SplunkShell {
    DASHBOARD_THEME?: string;
    $C?: { SPLUNK_UI_THEME?: string };
    matchMedia?: (query: string) => { matches: boolean };
}

// Simple XML has already loaded the matching navigation and control styles.
// Use the shell's result on those pages, including older Enterprise aliases.
export function shellColorScheme(
    shell: SplunkShell,
    name = shell.DASHBOARD_THEME || shell.$C?.SPLUNK_UI_THEME,
): AppColorScheme {
    if (!name || name === 'default_system_theme') {
        return shell.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return (getThemeOptions(name) as { colorScheme: AppColorScheme }).colorScheme;
}

// The native Layout API constructs navigation once. Resolve the viewer's
// preference before mounting it, then give the same value to the app. Older
// Splunk versions can leave the theme script pending indefinitely.
export async function resolveSplunkTheme(
    shell: SplunkShell = window,
    lookup: () => Promise<string> = getUserTheme,
): Promise<AppColorScheme> {
    const fallback = shellColorScheme(shell);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const name = await Promise.race([
            lookup(),
            new Promise<string>(resolve => {
                timer = setTimeout(() => resolve(fallback), 4000);
            }),
        ]);
        return name ? shellColorScheme(shell, name) : fallback;
    } catch {
        return fallback;
    } finally {
        clearTimeout(timer);
    }
}

// Resolve before both the React Layout API and Simple XML startup. Keep
// shellColorScheme independent so classic views can detect a stale shell.
export function resolveUserTheme(
    shell: SplunkShell = window,
    lookup: () => Promise<string> = getUserTheme,
): Promise<AppColorScheme> {
    const choice = readAppThemeChoice();
    return choice === 'splunk' ? resolveSplunkTheme(shell, lookup) : Promise.resolve(choice);
}
