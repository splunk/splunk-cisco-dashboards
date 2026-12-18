import React from 'react';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import Heading from '@splunk/react-ui/Heading';
import { variables } from '@splunk/themes';
import styled from 'styled-components';
import { SplSyntax } from '@/common/components/SplSyntax';
import type { AssistantAnswer } from '@/common/services/askAiToolkit';

const Body = styled.div`
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: ${variables.spacingMedium};
    line-height: ${variables.lineHeightNormal};
    overflow-wrap: anywhere;

    section {
        display: grid;
        gap: ${variables.spacingSmall};
        min-width: 0;
    }

    ul, ol {
        margin: 0;
        padding-inline-start: ${variables.spacingXLarge};
    }

    li + li { margin-top: ${variables.spacingSmall}; }
    li::marker { font-weight: ${variables.fontWeightSemiBold}; }

    code {
        font-family: ${variables.monoFontFamily};
        color: ${variables.syntaxColorDefault};
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    pre {
        padding: ${variables.spacingMedium};
        border-radius: ${variables.borderRadius};
        background: ${variables.backgroundColorSection};
    }

    dl, dd { margin: 0; }
    dd + dt { margin-top: ${variables.spacingSmall}; }
    dt code, ul[data-fields] code { color: ${variables.syntaxColorKeyword}; }

    & ul[data-fields] {
        display: flex;
        flex-wrap: wrap;
        gap: ${variables.spacingXSmall};
        padding: 0;
        list-style: none;

        li {
            min-width: 0;
            margin: 0;
            padding: 0 ${variables.spacingSmall};
            border-radius: ${variables.borderRadius};
            background: ${variables.backgroundColorSection};
        }
    }
`;

// Only recognize text formatting. Model content cannot create HTML, URLs,
// images, actions or styles. All SPL uses the same tokenizer as View SPL.
const inlineToken = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\b(?:timechart|appendpipe|eventstats|streamstats|eval|tstats|cont=false|\w*_\w+)\b)/g;

function inline(text: string) {
    let offset = 0;
    return text.split(inlineToken).map((part, i) => {
        const start = offset;
        offset += part.length;
        if (i % 2 === 0) {return part;}
        if (part.startsWith('**')) {return <strong key={start}>{part.slice(2, -2)}</strong>;}
        const spl = part.startsWith('`') ? part.slice(1, -1) : part;
        return <code key={start}><SplSyntax spl={spl} /></code>;
    });
}

function paragraphs(text: string) {
    const blocks: React.ReactNode[] = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i].trim();
        if (!line) {continue;}
        const start = i;
        if (/^```(?:spl|splunk)?$/i.test(line)) {
            const code: string[] = [];
            while (i + 1 < lines.length && lines[i + 1].trim() !== '```') {
                i += 1;
                code.push(lines[i]);
            }
            i += 1;
            blocks.push(<pre key={start} tabIndex={0} role="region" aria-label="SPL example"><code><SplSyntax spl={code.join('\n')} /></code></pre>);
        } else if (/^#{1,6}\s/.test(line)) {
            blocks.push(<Heading key={start} level={3} variant="title4">{inline(line.replace(/^#+\s+/, ''))}</Heading>);
        } else if (/^(?:[-*•]|\d+[.)])\s+/.test(line)) {
            const numbered = /^\d/.test(line);
            const marker = numbered ? /^\d+[.)]\s+/ : /^[-*•]\s+/;
            const items: React.ReactNode[] = [];
            while (i < lines.length && marker.test(lines[i].trim())) {
                items.push(<li key={i}>{inline(lines[i].trim().replace(marker, ''))}</li>);
                i += 1;
            }
            i -= 1;
            blocks.push(numbered ? <ol key={start} start={parseInt(line, 10)}>{items}</ol> : <ul key={start}>{items}</ul>);
        } else {
            blocks.push(<p key={start}>{inline(line)}</p>);
        }
    }
    return blocks;
}

export default function AskAiExplanation({ text, chart }: { text: string; chart?: AssistantAnswer['chart'] }) {
    if (!chart) {return <Body>{paragraphs(text)}</Body>;}
    // Sentence splitting can put an existing list number on its own line.
    const narrative = chart.narrative.replace(/^\s*\d+\.\s*\n/gm, '');
    const definitions: React.ReactNode[] = [];
    const limits: React.ReactNode[] = [];
    const lines: React.ReactNode[] = [];
    for (const match of narrative.matchAll(/\S[^\n]*/g)) {
        const line = match[0].replace(/^(?:\d+[.)]|[-*•])\s+/, '');
        // Only group definitions for a field we can identify in the SPL.
        const pair = line.match(/^(.+?)(?:\s*:\s*|\s+[–—-]\s+)(.+)$/);
        const field = pair?.[1].trim().replace(/^(`|\*\*|"|')(.+)\1$/, '$2');
        if (pair && field && chart.fields.includes(field)) {
            definitions.push(
                <React.Fragment key={match.index}>
                    <dt><code>{field}</code></dt>
                    <dd>{inline(pair[2])}</dd>
                </React.Fragment>
            );
        } else if (/^(?:limits?|limitations?|caveats?|notes?):/i.test(line)) {
            limits.push(<li key={match.index}>{inline(line)}</li>);
        } else {
            lines.push(lines.length ? <li key={match.index}>{inline(line)}</li> : <p key={match.index}>{inline(line)}</p>);
        }
    }
    const [overview, ...steps] = lines;
    if (!overview && !chart.fields.length) {return <Body>{paragraphs(text)}</Body>;}
    return (
        <Body>
            {overview}
            {chart.fields.length > 0 && (
                <section>
                    <Heading level={3} variant="title4">Output fields ({chart.fields.length})</Heading>
                    <ul data-fields="" aria-label="Output fields">
                        {chart.fields.map(field => <li key={field}><code>{field}</code></li>)}
                    </ul>
                    {definitions.length > 0 && (
                        <CollapsiblePanel appearance="subtle" inset={false} title="What the fields mean">
                            <dl>{definitions}</dl>
                        </CollapsiblePanel>
                    )}
                </section>
            )}
            {steps.length > 0 && (
                <section>
                    <Heading level={3} variant="title4">How it works</Heading>
                    <ol>{steps}</ol>
                </section>
            )}
            <CollapsiblePanel appearance="subtle" inset={false} title={chart.notes.length > 1 ? 'Time buckets and empty results' : 'Time buckets'}>
                <ul>{chart.notes.map(note => <li key={note}>{inline(note)}</li>)}{limits}</ul>
            </CollapsiblePanel>
        </Body>
    );
}
