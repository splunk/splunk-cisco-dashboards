// The build compiles this model from the packaged Studio views. Only Searchbase
// references and the app's own runtime-security pipelines enter the bundle.
export type CenterId = 'zta' | 'infrastructure' | 'segmentation' | 'firewall' | 'agentic';

export interface CenterPanel {
    id: string;
    title: string;
    description: string;
    kind: 'line' | 'area' | 'column' | 'bar' | 'table';
    searchId?: string;
    spl?: string;
    metric?: string;
    suffix?: string;
    precision?: number;
    sparkline?: string;
    x?: string;
    /** An empty list selects the dynamic series, excluding the x axis and named exclusions. */
    y: string[];
    exclude?: string[];
    stacked?: boolean;
    colors?: Record<string, string>;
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
    /** Same identifier as the original Dashboard Studio view. */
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
};

export const { centers, searchTitles } = PACKAGED_COMMAND_CENTERS;
