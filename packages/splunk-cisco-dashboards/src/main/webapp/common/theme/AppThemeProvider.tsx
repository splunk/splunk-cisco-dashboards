import React, { useLayoutEffect } from 'react';
import {
    SplunkThemeProvider,
    unstable_splunk1cdThemeCustomizer as customizeSplunkTheme,
    useSplunkTheme,
} from '@splunk/themes';
import SemanticThemeStyles from './SemanticThemeStyles';
import type { AppColorScheme } from './userTheme';

export type { AppColorScheme } from './userTheme';

interface AppThemeProviderProps {
    children: React.ReactNode;
    colorScheme: AppColorScheme;
}

export function useAppThemeControls(): { colorScheme: AppColorScheme } {
    const { colorScheme } = useSplunkTheme();
    return { colorScheme };
}

/** Keep SUI, semantic utilities, portals and native controls in the shell's theme. */
export default function AppThemeProvider({
    children,
    colorScheme,
}: AppThemeProviderProps): JSX.Element {
    useLayoutEffect(() => {
        const mountRoot = document.getElementById('scan-root');
        const { body } = document;
        const previousRoot = mountRoot?.style.colorScheme ?? '';
        const previous = body.style.colorScheme;
        body.style.colorScheme = colorScheme;
        if (mountRoot) {
            mountRoot.dataset.appColorScheme = colorScheme;
            mountRoot.style.colorScheme = colorScheme;
        }
        return () => {
            if (mountRoot?.dataset.appColorScheme === colorScheme) {
                delete mountRoot.dataset.appColorScheme;
                mountRoot.style.colorScheme = previousRoot;
            }
            if (body.style.colorScheme === colorScheme) {
                body.style.colorScheme = previous;
            }
        };
    }, [colorScheme]);

    return (
        <SplunkThemeProvider
            family="prisma"
            colorScheme={colorScheme}
            density="comfortable"
            customizeTheme={customizeSplunkTheme}
        >
            <SemanticThemeStyles />
            {children}
        </SplunkThemeProvider>
    );
}
