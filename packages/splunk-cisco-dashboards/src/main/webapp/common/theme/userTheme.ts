import { getThemeOptions, getUserTheme } from '@splunk/splunk-utils/themes';

export type AppColorScheme = 'light' | 'dark';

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
export async function resolveUserTheme(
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
