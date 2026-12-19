import type { AppColorScheme } from './userTheme';

/**
 * Cisco Cloud Control / Splunk 1CD visualization colors.
 *
 * These values are intentionally separate from product-brand accents. They
 * were sampled from the signed-in C3 Inventory, Topology, and Meraki views so
 * operational state reads consistently across our React tiles and Dashboard
 * Studio stories: blue for information, green for healthy, yellow/orange for
 * attention, and red for critical conditions. Lavender and purple are the
 * supporting comparison-series colors used by C3 data visualizations.
 */
export const C3_VISUALIZATION_COLORS = {
    info: '#649ef5',
    cyan: '#049fd9',
    cyanBright: '#00bceb',
    positive: '#4cbf7f',
    caution: '#f0c243',
    orange: '#f7782f',
    critical: '#fa5762',
    lavender: '#9ca6ff',
    purple: '#9b5ff5',
    neutral: '#a6adb6',
} as const;

export const LIGHT_SAFE_SERIES_COLORS: Readonly<Record<string, string>> = {
    [C3_VISUALIZATION_COLORS.info]: '#1d65b5',
    [C3_VISUALIZATION_COLORS.cyan]: '#006f8b',
    [C3_VISUALIZATION_COLORS.cyanBright]: '#007a99',
    [C3_VISUALIZATION_COLORS.positive]: '#137333',
    [C3_VISUALIZATION_COLORS.caution]: '#8a5d00',
    [C3_VISUALIZATION_COLORS.orange]: '#b54708',
    [C3_VISUALIZATION_COLORS.critical]: '#c52233',
    [C3_VISUALIZATION_COLORS.lavender]: '#5b5fc7',
    [C3_VISUALIZATION_COLORS.purple]: '#6d3cc7',
    [C3_VISUALIZATION_COLORS.neutral]: '#5f6873',
    // NetOps metric templates use these additional colors at 84–88% opacity.
    '#f97316': '#b54708',
    '#10b981': '#137333',
    '#14b8a6': '#006f68',
    '#f59e0b': '#8a5d00',
    '#0ea5e9': '#006f8b',
};

export const C3_SERIES_PALETTE = [
    C3_VISUALIZATION_COLORS.info,
    C3_VISUALIZATION_COLORS.positive,
    C3_VISUALIZATION_COLORS.caution,
    C3_VISUALIZATION_COLORS.critical,
    C3_VISUALIZATION_COLORS.lavender,
    C3_VISUALIZATION_COLORS.purple,
    C3_VISUALIZATION_COLORS.cyan,
    C3_VISUALIZATION_COLORS.cyanBright,
    C3_VISUALIZATION_COLORS.orange,
] as const;

export const resolveSeriesColor = (color: string, scheme: AppColorScheme): string =>
    scheme === 'light' ? (LIGHT_SAFE_SERIES_COLORS[color.toLowerCase()] ?? color) : color;

type VisualizationPalette = Record<keyof typeof C3_VISUALIZATION_COLORS, string>;

const lightPalette = Object.fromEntries(
    Object.entries(C3_VISUALIZATION_COLORS).map(([key, color]) => [key, resolveSeriesColor(color, 'light')])
) as VisualizationPalette;

export const visualizationPalette = (scheme: AppColorScheme): VisualizationPalette =>
    scheme === 'light' ? lightPalette : C3_VISUALIZATION_COLORS;
