// Compiled exclusively from maintained search definitions and app-owned pipelines.
export type CenterId = 'zta' | 'infrastructure' | 'segmentation' | 'firewall' | 'agentic'
    | 'security' | 'workplace' | 'readiness' | 'inventory';

export interface CenterPanel {
    id: string;
    title: string;
    description: string;
    kind: 'line' | 'area' | 'column' | 'bar' | 'table' | 'scatter' | 'map' | 'linkgraph' | 'sankey' | 'punchcard';
    sourceView?: string;
    summaryOnly?: boolean;
    pivot?: [string, 'issue' | 'client' | 'readinessSite' | 'verdict' | 'thousandeyes'];
    searchId?: string;
    spl?: string;
    metric?: string;
    suffix?: string;
    seriesUnit?: string;
    precision?: number;
    sparkline?: string;
    studioBands?: { bounds: [number, number]; labels: ('Healthy' | 'Warning' | 'Critical' | null)[] };
    x?: string;
    /** An empty list selects the dynamic series, excluding the x axis and named exclusions. */
    y: string[];
    exclude?: string[];
    stacked?: boolean;
    colors?: Record<string, string>;
    overlayFields?: string[];
    columns?: string[];
    drilldownIds: string[];
}

export interface CenterSection {
    id: string;
    label: string;
    panels: CenterPanel[];
    relatedIds?: string[];
}

export interface CenterTab {
    /** The original pillar tab IDs are stable bookmark keys. */
    id: string;
    label: string;
    title: string;
    description: string;
    sections: CenterSection[];
}

export interface Center {
    id: CenterId;
    title: string;
    tabs: CenterTab[];
}

declare const PACKAGED_COMMAND_CENTERS: {
    centers: Record<CenterId, Center>;
    searchTitles: Record<string, string>;
    references: Record<string, { title: string; topics: { title: string; lines: string[] }[] }>;
    filters: Record<string, { label: string; value: string }[]>;
};

export const { centers, searchTitles, filters, references } = PACKAGED_COMMAND_CENTERS;
