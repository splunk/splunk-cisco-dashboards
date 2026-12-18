import React from 'react';
import Badge from '@splunk/react-ui/Badge';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import Heading from '@splunk/react-ui/Heading';
import { variables } from '@splunk/themes';
import DOMPurify from 'dompurify';
import styled from 'styled-components';

import { ChevronDown } from '@/common/icons/SuiIcon';
import { cn } from '@/common/lib/utils';

export interface SearchbaseDrilldownMetadata {
    title: string;
    category: string;
    subCategory: string;
    description: string;
    explanation: string;
    solution: string;
    relatedInfo: string;
    executionPlan: string;
}

type GuidanceAppearance = 'manager' | 'workspace' | 'inline';

interface SearchbaseDrilldownGuidanceProps {
    metadata: SearchbaseDrilldownMetadata;
    appearance?: GuidanceAppearance;
    defaultExpanded?: boolean;
    heading?: string;
    summary?: string;
}

interface MetadataBlockProps {
    title: string;
    html: string;
    appearance: GuidanceAppearance;
}

const InlineGuidance = styled.div`
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: ${variables.spacingSmall};

    section {
        display: grid;
        gap: ${variables.spacingSmall};
        padding-block: ${variables.spacingSmall};
    }

    section + section {
        border-top: 1px solid ${variables.borderColorWeak};
        padding-top: ${variables.spacingMedium};
    }
`;

const InlineMetadataBody = styled.div`
    line-height: ${variables.lineHeightNormal};
    overflow-wrap: anywhere;

    strong, b {
        color: ${variables.contentColorDefault};
        font-weight: ${variables.fontWeightSemiBold};
    }

    code {
        color: ${variables.syntaxColorKeyword};
        font-family: ${variables.monoFontFamily};
        white-space: pre-wrap;
    }

    pre { white-space: pre-wrap; }

    p + p, li + li { margin-block-start: ${variables.spacingSmall}; }
    ul, ol {
        margin-block: 0;
        padding-inline-start: ${variables.spacingXLarge};
    }
    ul { list-style: disc; }
    ol { list-style: decimal; }
    li::marker {
        font-weight: ${variables.fontWeightSemiBold};
        color: ${variables.contentColorDefault};
    }
    a {
        color: ${variables.contentColorLink};
        text-decoration: underline;
    }
`;

// Older entries encode numbered instructions as one paragraph with line
// breaks. Only convert a complete sequence, before the normal sanitization.
function numberedGuidance(value: string, actions: boolean): string | undefined {
    const paragraph = /^<p>(.*?)<\/p>$/is.exec(value?.trim());
    if (!paragraph || /<\/?p\b/i.test(paragraph[1])) {return undefined;}
    const lines = paragraph[1].split(/<br\s*\/?\s*>/i);
    if (actions && !/^<b>Suggested Actions<\/b>$/i.test(lines.shift()?.trim() ?? '')) {return undefined;}
    const items = [];
    for (const line of lines) {
        const match = /^<b>(\d+)\.?<\/b>\s+(.+)$/is.exec(line.trim());
        if (!match || Number(match[1]) !== items.length + 1) {return undefined;}
        items.push(`<li>${match[2]}</li>`);
    }
    return items.length ? `<ol>${items.join('')}</ol>` : undefined;
}

const openMetadataLinksInNewTabs = (html: string): string => {
    if (!html || typeof document === 'undefined') {return html;}

    const template = document.createElement('template');
    template.innerHTML = html;
    template.content.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
        anchor.setAttribute('target', '_blank');
        anchor.setAttribute('rel', 'noopener noreferrer');
    });
    return template.innerHTML;
};

const sanitizeMetadataHtml = (value: string): string => {
    const sanitized = DOMPurify.sanitize(value || '', {
        USE_PROFILES: { html: true },
        ADD_ATTR: ['target'],
    });
    return openMetadataLinksInNewTabs(sanitized);
};

const MetadataBlock: React.FC<MetadataBlockProps> = ({ title, html, appearance }) => {
    if (!html) {return null;}

    if (appearance === 'inline') {
        return (
            <section>
                <Heading level={4} variant="title4">{title}</Heading>
                {/* eslint-disable-next-line react/no-danger */}
                <InlineMetadataBody dangerouslySetInnerHTML={{ __html: html }} />
            </section>
        );
    }

    if (appearance === 'manager') {
        return (
            <section className="dashboard-builder-drilldown-metadata-block">
                <h3>{title}</h3>
                {/* Searchbase metadata is sanitized before it reaches this renderer. */}
                {/* eslint-disable-next-line react/no-danger */}
                <div dangerouslySetInnerHTML={{ __html: html }} />
            </section>
        );
    }

    return (
        <section className="scd-workspace-modal-guidance-card min-w-0 rounded-lg border sui-border-weak p-4">
            <h4 className="mb-2 text-xs font-black uppercase tracking-[0.12em] sui-color-info">
                {title}
            </h4>
            {/* Searchbase metadata is sanitized before it reaches this renderer. */}
            <div
                className="sui-guidance-content text-sm leading-6 sui-color-default [&_a]:font-semibold [&_a]:underline [&_code]:rounded [&_code]:border [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_li]:mb-1.5 [&_ol]:ml-5 [&_ol]:list-decimal [&_p]:my-1.5 [&_ul]:ml-5 [&_ul]:list-disc"
                // eslint-disable-next-line react/no-danger -- The metadata parser sanitizes the Searchbase HTML before rendering.
                dangerouslySetInnerHTML={{ __html: html }}
            />
        </section>
    );
};

/**
 * Shared Searchbase guidance used by Dashboard Manager and Insights Workspace.
 * It renders metadata already present in the loaded catalogue and never
 * dispatches a search or performs a second catalogue request.
 */
export const SearchbaseDrilldownGuidance: React.FC<SearchbaseDrilldownGuidanceProps> = ({
    metadata,
    appearance = 'workspace',
    defaultExpanded = true,
    heading = 'Search guidance',
    summary = 'Description, explanation, remediation, and references',
}) => {
    const [expanded, setExpanded] = React.useState(defaultExpanded);
    const guidanceId = React.useId();
    const { sanitized, solutionTitle } = React.useMemo(
        () => {
            const actions = appearance === 'inline' && numberedGuidance(metadata.solution, true);
            const steps = appearance === 'inline' && numberedGuidance(metadata.executionPlan, false);
            return {
                solutionTitle: actions ? 'Suggested actions' : 'Solution',
                sanitized: {
                    description: sanitizeMetadataHtml(metadata.description),
                    explanation: sanitizeMetadataHtml(metadata.explanation),
                    solution: sanitizeMetadataHtml(actions || metadata.solution),
                    relatedInfo: sanitizeMetadataHtml(metadata.relatedInfo),
                    executionPlan: sanitizeMetadataHtml(steps || metadata.executionPlan),
                },
            };
        },
        [metadata, appearance]
    );
    const sectionCount = Object.values(sanitized).filter(Boolean).length;

    if (sectionCount === 0) {return null;}

    if (appearance === 'inline') {
        const sections = [
            ['Description', sanitized.description],
            ['Explanation', sanitized.explanation],
            [solutionTitle, sanitized.solution],
        ];
        const supplementary = [
            ['Related information', sanitized.relatedInfo],
            ['Execution plan', sanitized.executionPlan],
        ];
        return (
            <InlineGuidance>
                {sections.map(([title, html]) => (
                    <MetadataBlock key={title} title={title} html={html} appearance={appearance} />
                ))}
                {supplementary.filter(([, html]) => html).map(([title, html]) => (
                    <CollapsiblePanel key={title} title={title} appearance="subtle" inset={false}>
                        {/* eslint-disable-next-line react/no-danger */}
                        <InlineMetadataBody dangerouslySetInnerHTML={{ __html: html }} />
                    </CollapsiblePanel>
                ))}
            </InlineGuidance>
        );
    }

    const columns = (
        <>
            <div>
                <MetadataBlock
                    title="Description"
                    html={sanitized.description}
                    appearance={appearance}
                />
                <MetadataBlock
                    title="Explanation"
                    html={sanitized.explanation}
                    appearance={appearance}
                />
                <MetadataBlock
                    title="Related information"
                    html={sanitized.relatedInfo}
                    appearance={appearance}
                />
            </div>
            <div>
                <MetadataBlock
                    title="Solution"
                    html={sanitized.solution}
                    appearance={appearance}
                />
                <MetadataBlock
                    title="Execution plan"
                    html={sanitized.executionPlan}
                    appearance={appearance}
                />
            </div>
        </>
    );

    if (appearance === 'manager') {
        return (
            <div
                className="dashboard-builder-drilldown-metadata"
                data-searchbase-drilldown-guidance="manager"
            >
                {columns}
            </div>
        );
    }

    return (
        <section
            className={cn(
                'scd-workspace-modal-guidance border-t sui-border-weak',
                expanded ? 'flex min-h-[120px] flex-1 flex-col' : 'shrink-0'
            )}
            data-searchbase-drilldown-guidance="workspace"
        >
            <button
                type="button"
                aria-expanded={expanded}
                aria-controls={guidanceId}
                onClick={() => setExpanded((current) => !current)}
                className="flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-left transition-colors sui-hover-bg-section focus:outline-none focus-visible:ring-2 focus-visible:ring-inset sui-focus-visible-ring"
            >
                <span className="m-0 text-sm font-black uppercase tracking-[0.1em] sui-color-default">
                    {heading}
                </span>
                <span className="text-sm sui-color-muted">
                    {summary}
                </span>
                <span className="ml-auto">
                    <Badge label={`${sectionCount} sections`} />
                </span>
                <ChevronDown
                    className={cn(
                        'h-3.5 w-3.5 sui-color-default transition-transform',
                        expanded && 'rotate-180'
                    )}
                    aria-hidden="true"
                />
            </button>
            {expanded && (
                <div
                    id={guidanceId}
                    className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto overscroll-contain border-t sui-border-weak p-3 lg:grid-cols-2"
                >
                    {columns}
                </div>
            )}
        </section>
    );
};

export default SearchbaseDrilldownGuidance;
