import React, { useId, useLayoutEffect, useRef } from 'react';
import styled, { css } from 'styled-components';
import Button from '@splunk/react-ui/Button';
import Clickable from '@splunk/react-ui/Clickable';
import Heading from '@splunk/react-ui/Heading';
import Modal from '@splunk/react-ui/Modal';
import Cross from '@splunk/react-icons/Cross';
import { pick, variables } from '@splunk/themes';
import AskAiIcon from '@/common/components/AskAiIcon';

// The dock and its portaled dialogs share the design's two semantic palettes.
// Keep the overrides local so the workspace, map and glass rail stay untouched.
const surface = css`
    --ai-panel: ${pick({ dark: '#141e29', light: '#fff' })};
    --ai-edge: ${pick({ dark: '#445669', light: '#acbdcc' })};
    --ai-text: ${pick({ dark: '#f4f7fc', light: '#112338' })};
    --ai-soft: ${pick({ dark: '#153958', light: '#dfefff' })};
    --ai-link: ${pick({ dark: '#69bdff', light: '#0564ab' })};
    --ai-context: ${pick({ dark: '#1c2937', light: '#f3f6f9' })};
    --ai-muted: ${pick({ dark: '#b6c3d3', light: '#405366' })};
    --ai-subtle: ${pick({ dark: '#98aabd', light: '#526578' })};
    --ai-rule: ${pick({ dark: '#314150', light: '#d5dfe8' })};
    --ai-bubble: ${pick({ dark: '#213d59', light: '#e1f0ff' })};
    --ai-card: ${pick({ dark: '#182534', light: '#f8fafc' })};
    --ai-code: ${pick({ dark: '#0c151f', light: '#f2f6fa' })};
    --ai-primary: ${pick({ dark: '#309eff', light: '#066ac2' })};
    --ai-on-primary: ${pick({ dark: '#041b30', light: '#fff' })};
    --ai-input: ${pick({ dark: '#0e1722', light: '#f9fbfe' })};
    --ai-model: ${pick({ dark: '#202f40', light: '#e8eff5' })};
    --ai-ok: ${pick({ dark: '#57d7b2', light: '#006e52' })};
    --ai-chip: ${pick({ dark: '#243444', light: '#e1eaf2' })};
    --ai-number: ${pick({ dark: '#ffc15a', light: '#925100' })};
    --ai-fn: ${pick({ dark: '#baa5ff', light: '#6746bd' })};

    font-family: ${variables.fontFamily};
    font-size: 14px;
    line-height: 1.5;
    color: var(--ai-text);
    background: var(--ai-panel);
    border: 1px solid var(--ai-edge);
    border-radius: 12px;
    box-sizing: border-box;
    overflow-wrap: anywhere;
    min-width: 0;
    & h2, & h3, & h4, & p {
        margin: 0;
        color: inherit;
        line-height: inherit;
    }
    & small {
        color: var(--ai-muted);
        font-size: 12px;
        line-height: 17px;
    }
    & svg { flex-shrink: 0; }
    & :focus-visible { outline-color: var(--ai-link); }

    /* Splunk's page reset inherits the parent foreground on anchors. */
    :is(#scan-root, .scd-insights-layer-content) & a:not([data-tone="primary"]),
    &:is(#scan-root, .scd-insights-layer-content) a:not([data-tone="primary"]) {
        color: var(--ai-link);
    }
    :is(#scan-root, .scd-insights-layer-content) & a:hover,
    &:is(#scan-root, .scd-insights-layer-content) a:hover { text-decoration: underline; }
    :is(#scan-root, .scd-insights-layer-content) & a[data-tone="primary"],
    &:is(#scan-root, .scd-insights-layer-content) a[data-tone="primary"] {
        color: var(--ai-on-primary);
    }
    @media (forced-colors: active) {
        & :focus-visible { outline: 2px solid Highlight; }
        & [aria-pressed="true"], & [aria-checked="true"] { outline: 2px solid Highlight; }
    }
`;

export const Frame = styled.div`
    ${surface}
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: clip;
`;

export const Row = styled.div`
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    min-width: 0;
`;

export const Stack = styled.div`
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 16px;
    min-width: 0;
`;

export const Ellipsis = styled.span`
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
`;

export const Action = styled(Button)`
    && {
        font-size: 13px;
        font-weight: ${variables.fontWeightSemiBold};
        padding-inline: 10px;
        border-radius: 6px;
        min-height: 34px;
        min-width: 66px;
        box-sizing: border-box;
        margin: 0;
        max-width: 100%;
    }
    &&:not(:hover, :active, :disabled, [aria-disabled="true"]) {
        color: var(--ai-text);
        border-color: var(--ai-edge);
        background: transparent;
    }
    &&[data-tone="primary"]:not(:hover, :active, :disabled, [aria-disabled="true"]) {
        color: var(--ai-on-primary);
        border-color: var(--ai-primary);
        background: var(--ai-primary);
    }
    &&[data-tone="soft"] {
        min-height: 32px;
        color: var(--ai-link);
        background: var(--ai-soft);
        border-color: transparent;
    }
    &&[data-tone="soft"]:hover { border-color: var(--ai-link); }
`;

export const IconAction = styled(Button)`
    && {
        flex: none;
        min-height: 28px;
        height: 28px;
        min-width: 28px;
        width: 28px;
        margin: 0;
        padding: 0;
        border-radius: 6px;
        color: var(--ai-muted);
    }
    &&:hover {
        background: var(--ai-soft);
        color: var(--ai-link);
    }
`;

export const TextAction = styled(Clickable)`
    &&:focus-visible { box-shadow: ${variables.focusShadow}; }
    && {
        display: inline-flex;
        gap: 7px;
        align-items: center;
        text-align: start;
        max-width: 100%;
        min-height: 27px;
        font-size: 13px;
        font-weight: 500;
        line-height: 1.4;
        color: var(--ai-link);
        border-radius: 4px;
        white-space: normal;
    }
    &&:hover { text-decoration: underline; }
`;

export const CardAction = styled(Clickable)`
    &&:focus-visible { box-shadow: ${variables.focusShadow}; }
    && {
        display: flex;
        align-items: center;
        gap: 10px;
        text-align: start;
        color: var(--ai-text);
        background: var(--ai-card);
        padding: 12px 13px;
        min-height: 47px;
        min-width: 0;
        width: 100%;
        border: 1px solid var(--ai-rule);
        border-radius: 8px;
        font-weight: 500;
        line-height: 1.5;
        font-size: 13px;
        box-sizing: border-box;
        white-space: normal;
    }
    &&:hover, &&[aria-current="true"] {
        border-color: var(--ai-link);
        background: var(--ai-soft);
    }
    && > svg { color: var(--ai-link); }
    && > svg:last-child {
        margin-inline-start: auto;
        color: var(--ai-subtle);
    }
`;

export const PageTitle = styled(Heading)`
    && {
        font-size: 20px;
        line-height: 26px;
        font-weight: ${variables.fontWeightSemiBold};
    }
`;

const DialogSurface = styled(Modal)`
    && {
        ${surface}
        border-radius: 14px;
        max-width: calc(100vw - 32px);
        max-height: calc(100dvh - 48px);
        overflow: hidden;
    }
`;

const DialogHeader = styled(Row)`
    padding: 24px 24px 0;
    flex-wrap: nowrap;
    gap: 8px;
    h2 { flex: 1; }
`;

const DialogBody = styled(Modal.Body)`
    && {
        padding: 16px 24px 24px;
        min-width: 0;
        overflow-y: auto;
    }
`;

export function Dialog({ title, width, close, busy, children }: {
    title: string;
    width: number;
    close: () => void;
    busy?: boolean;
    children: React.ReactNode;
}) {
    const id = useId();
    const origin = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const heading = useRef<HTMLHeadingElement>(null);
    const previousTitle = useRef(title);
    useLayoutEffect(() => {
        if (previousTitle.current !== title) {
            previousTitle.current = title;
            heading.current?.focus();
        }
    }, [title]);
    return <DialogSurface open className="scd-insights-layer-content" aria-modal="true" aria-labelledby={id}
        aria-describedby={undefined} style={{ width }} returnFocus={origin} divider="none"
        closeOnClickAway={false} onRequestClose={close}>
        <DialogHeader>
            <AskAiIcon size={25} />
            <PageTitle id={id} elementRef={heading} tabIndex={-1} level={2} variant="title2">{title}</PageTitle>
            <IconAction appearance="subtle" label="Close dialog" hideLabel icon={<Cross width={16} height={16} />}
                onClick={close} />
        </DialogHeader>
        <DialogBody aria-busy={busy}><Stack>{children}</Stack></DialogBody>
    </DialogSurface>;
}
