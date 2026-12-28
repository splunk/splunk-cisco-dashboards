import React, { useMemo, useRef, useState } from 'react';
import Button from '@splunk/react-ui/Button';
import Checkbox from '@splunk/react-ui/Checkbox';
import Modal from '@splunk/react-ui/Modal';
import RadioBar from '@splunk/react-ui/RadioBar';
import { variables } from '@splunk/themes';
import styled from 'styled-components';
import { SplSyntax } from './SplSyntax';
import { formatSpl } from './formatSpl';

const Viewer = styled.div`
    min-width: 0;
    margin-block: ${variables.spacingSmall};
    color: ${variables.contentColorDefault};
    & > div {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: ${variables.spacingXSmall};
        margin-bottom: ${variables.spacingSmall};
    }
    &&& pre {
        margin: 0;
        max-height: min(48vh, 480px);
        padding: ${variables.spacingSmall};
        overflow: auto;
        overscroll-behavior: contain;
        background: ${variables.backgroundColorPage};
        border: 1px solid ${variables.borderColor};
        border-radius: ${variables.borderRadius};
        font: ${variables.fontSize}/${variables.lineHeightRelaxed} ${variables.monoFontFamily};
        white-space: pre;
        overflow-wrap: normal;
        word-break: normal;
        text-shadow: none;
        color: ${variables.syntaxColorDefault};
        tab-size: 4;
    }
    &&& pre[data-expanded] { max-height: 65vh; }
    &&& pre[data-wrap] { white-space: pre-wrap; overflow-wrap: break-word; }
    &&& [data-numbered] {
        display: inline-block;
        min-height: 1lh;
        vertical-align: top;
        box-sizing: border-box;
        position: relative;
        padding-left: 5ch;
        font: inherit;
    }
    &&& pre[data-wrap] [data-numbered] { width: 100%; }
    &&& [data-numbered]::before {
        position: absolute;
        left: 0;
        width: 3.5ch;
        text-align: right;
        content: attr(data-numbered);
        color: ${variables.contentColorMuted};
        user-select: none;
    }
`;

export async function copySpl(spl: string, button: HTMLElement) {
    if (await navigator.clipboard?.writeText(spl).then(() => true, () => false)) {return;}
    // Splunk Enterprise over HTTP may not expose the async clipboard API.
    const previousFocus = document.activeElement;
    const field = document.createElement('textarea');
    field.value = spl;
    field.style.position = 'fixed';
    field.style.opacity = '0';
    button.parentElement?.appendChild(field);
    try {
        field.select();
        if (!document.execCommand('copy')) {throw new Error('Copy failed');}
    } finally {
        field.remove();
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
            previousFocus.focus({ preventScroll: true });
        }
    }
}

interface ViewerProps {
    spl: string;
    label?: string;
    searchUrl?: string;
    onOpen?: () => void;
    onExpandChange?: (expanded: boolean) => void;
    externalActions?: boolean;
}

export function SplViewer({ spl, label = 'SPL', searchUrl, onOpen, onExpandChange, externalActions }: ViewerProps) {
    const [formatted, setFormatted] = useState(true);
    const [wrap, setWrap] = useState(true);
    const [expanded, setExpanded] = useState(false);
    const [status, setStatus] = useState('');
    const opener = useRef<HTMLElement | null>(null);
    const lines = useMemo(() => {
        let offset = 0;
        return (formatted ? formatSpl(spl) : spl).split('\n').map((line, index, all) => {
            const start = offset;
            offset += line.length + 1;
            return <React.Fragment key={start}><span data-numbered={index + 1}><SplSyntax spl={line} /></span>
                {index < all.length - 1 && '\n'}</React.Fragment>;
        });
    }, [formatted, spl]);

    const expand = (value: boolean) => {
        setStatus('');
        setExpanded(value);
        onExpandChange?.(value);
    };
    const body = (large: boolean) => (
        <Viewer>
            <div>
                <RadioBar aria-label="SPL display" value={formatted ? 'formatted' : 'original'}
                    onChange={(_, { value }) => setFormatted(value === 'formatted')}>
                    <RadioBar.Option value="formatted" label="Formatted" />
                    <RadioBar.Option value="original" label="Original" />
                </RadioBar>
                <Checkbox checked={wrap} onChange={() => setWrap(!wrap)}>Wrap lines</Checkbox>
                <Button appearance="secondary" label="Copy SPL" disabled={!spl.trim()} onClick={event => {
                    copySpl(spl, event.currentTarget).then(() => setStatus('Original SPL copied.'), () => {
                        setFormatted(false);
                        setStatus('Select the original SPL and copy it manually.');
                    });
                }} />
                {(!externalActions || large) && (searchUrl || onOpen) && <Button appearance="secondary" label="Open in Search"
                    to={searchUrl} onClick={onOpen} openInNewContext={Boolean(searchUrl)} />}
                {!large && <Button appearance="subtle" label="Expand" onClick={event => {
                    opener.current = event.currentTarget;
                    expand(true);
                }} />}
            </div>
            <span role="status">{expanded === large && status}</span>
            <pre tabIndex={0} role="region" aria-label={label} data-wrap={wrap || undefined}
                data-expanded={large || undefined}>{lines}</pre>
        </Viewer>
    );
    return <>
        {body(false)}
        <Modal open={expanded} returnFocus={opener} onRequestClose={() => expand(false)}
            style={{ width: 'min(1200px, 96vw)' }}>
            <Modal.Header title={label} />
            <Modal.Body>{body(true)}</Modal.Body>
            <Modal.Footer><Button label="Close" onClick={() => expand(false)} /></Modal.Footer>
        </Modal>
    </>;
}
