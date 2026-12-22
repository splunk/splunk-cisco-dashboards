import React from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import Select from '@splunk/react-ui/Select';
import Button from '@splunk/react-ui/Button';
import ChevronDown from '@splunk/react-icons/ChevronDown';
import ChevronsOut from '@splunk/react-icons/ChevronsOut';
import ChevronsIn from '@splunk/react-icons/ChevronsIn';
import Clock from '@splunk/react-icons/Clock';
import Cog from '@splunk/react-icons/Cog';
import Cross from '@splunk/react-icons/Cross';
import InformationCircle from '@splunk/react-icons/InformationCircle';
import Pin from '@splunk/react-icons/Pin';
import QuestionCircle from '@splunk/react-icons/QuestionCircle';
import Plus from '@splunk/react-icons/Plus';
import SlidersTripleHorizontal from '@splunk/react-icons/SlidersTripleHorizontal';
import AskAiIcon from '@/common/components/AskAiIcon';
import type { AskAiSettings, ToolkitConnection } from '@/common/services/askAiToolkit';
import { Action, Ellipsis, IconAction, PageTitle, Row, TextAction } from './surfaces';
import type { ChatTurn } from './conversation';

const Toolbar = styled(Row)`
    min-height: 60px;
    padding-inline: 18px;
    gap: 9px;
    flex-wrap: nowrap;
    & h2 { flex: 1; }
    [data-ai-compact="true"] & {
        padding-inline: 10px;
        gap: 4px;
        & h2 { font-size: 17px; }
    }
    [data-ai-small="true"] & {
        & > svg { display: none; }
        & h2 { font-size: 15px; }
    }
`;

const ContextStrip = styled(Row)`
    flex-wrap: nowrap;
    background: var(--ai-context);
    color: var(--ai-muted);
    gap: 7px;
    min-height: 42px;
    font-size: 12px;
    padding-inline: 18px;
    & > svg:first-child { color: var(--ai-link); }
    & > button {
        margin: 0;
        padding-inline: 0;
        font-size: 13px;
        font-weight: 500;
        min-width: 0;
        max-width: 100%;
    }
    & > button:first-of-type { color: var(--ai-text); }
    & > span:last-child {
        max-width: 42%;
        flex-shrink: 0;
    }
    [data-ai-compact="true"] & {
        padding-inline: 10px;
        gap: 4px;
    }
`;

export interface PanelLayout {
    width: number;
    expanded: boolean;
    setExpanded: (open: boolean) => void;
}

type Tile = NonNullable<ChatTurn['panel']>;

export function Header({ headingRef, layout, guide, newChat, configure, close, tiles, panel, context, range, busy, loading, choose }: {
    headingRef: React.Ref<HTMLHeadingElement>;
    layout: PanelLayout;
    guide: () => void;
    newChat: () => void;
    configure?: () => void;
    close: () => void;
    tiles?: readonly Tile[];
    panel?: Tile;
    context: string;
    range: string;
    busy: boolean;
    loading: boolean;
    choose: (item?: Tile) => void;
}) {
    const { expanded, setExpanded } = layout;
    return <>
        <Toolbar>
            <AskAiIcon size={25} />
            <PageTitle level={2} variant="title2" elementRef={headingRef} tabIndex={-1}>Ask AI</PageTitle>
            <IconAction appearance="subtle" label="Open Ask AI quick guide" title="Ask AI quick guide" hideLabel
                icon={<QuestionCircle aria-hidden="true" />} onClick={guide} />
            <IconAction appearance="subtle" label="New chat" hideLabel disabled={busy} onClick={newChat}
                icon={<Plus width={19} height={19} />} />
            {configure && <IconAction appearance="subtle" label="Set up Ask AI" hideLabel disabled={busy}
                onClick={configure} icon={<Cog width={17} height={17} />} />}
            <Action data-tone="soft" appearance="subtle" label={expanded ? 'Collapse' : 'Expand'}
                icon={expanded ? <ChevronsIn /> : <ChevronsOut />} onClick={() => setExpanded(!expanded)} />
            <IconAction appearance="subtle" label="Close" hideLabel icon={<Cross />} onClick={close} />
        </Toolbar>
        <ContextStrip>
            <Pin width={15} height={15} />
            {tiles?.length ? <Select inline appearance="subtle" labelText="Ask about a visible tile (optional)"
                value={panel?.id ?? ''} disabled={loading} toggleContent="optionLabel" filter={tiles.length > 8}
                onChange={(_, { value }) => choose(tiles.find(item => item.id === value))}>
                <Select.Option value="" label="Workspace" description={context} descriptionPosition="bottom" />
                {tiles.map(item => <Select.Option key={item.id} value={item.id} label={item.title}
                    description={item.section} descriptionPosition="bottom" />)}
            </Select> : <Ellipsis title={context}>{context}</Ellipsis>}
            {panel && <IconAction appearance="subtle" label="Clear tile" disabled={loading} hideLabel onClick={() => choose()}
                icon={<Cross width={12} height={12} />} />}
            <span style={{ flexGrow: 1 }} />
            <Clock width={14} height={14} />
            <Ellipsis title={range}>{range}</Ellipsis>
        </ContextStrip>
    </>;
}

const Footer = styled.div`
    padding: 10px 18px 16px;
    display: grid;
    gap: 10px;
    flex: none;
    grid-template-columns: minmax(0, 1fr);
    [data-ai-compact="true"] & { padding-inline: 10px; }
    @media (height <= 620px) {
        padding-block: 6px;
        gap: 4px;
    }
`;

const Input = styled.div`
    border-radius: 12px;
    border: 1px solid var(--ai-edge);
    background: var(--ai-input);
    padding: 11px 12px 10px;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 13px;
    &:focus-within {
        border-color: var(--ai-link);
        box-shadow: inset 0 0 0 0.5px var(--ai-link);
    }
    form {
        padding: 0;
        margin: 0;
        min-width: 0;
    }
    && form > * {
        padding: 0;
        margin: 0;
    }
    && form [data-test="text-area"], && textarea, && textarea:focus {
        padding: 0;
        margin: 0;
        color: var(--ai-text);
        background: transparent;
        border: 0;
        box-shadow: none;
        min-height: 22px;
        font-size: 14px;
        line-height: 22px;
        resize: none;
    }
    && textarea::placeholder { color: var(--ai-subtle); }
    @media (height <= 620px) {
        gap: 4px;
        padding-block: 6px;
    }
`;

const Model = styled(TextAction)`
    && {
        height: 28px;
        gap: 6px;
        border-radius: 7px;
        padding-inline: 9px;
        color: var(--ai-muted);
        background: var(--ai-model);
        font-size: 12px;
        font-weight: 400;
        min-width: 0;
    }
    &&:hover {
        text-decoration: none;
        background: var(--ai-soft);
    }
    && > svg:first-child { color: var(--ai-link); }
    && b {
        color: var(--ai-text);
        font-weight: ${variables.fontWeightSemiBold};
    }
`;

const Connection = styled(Row)`
    flex-wrap: nowrap;
    gap: 6px;
    color: var(--ai-subtle);
    font-size: 12px;
    line-height: 17px;
    &::before {
        content: '';
        width: 6px;
        height: 6px;
        background: var(--ai-ok);
        border-radius: 50%;
        flex: none;
    }
    &[data-unavailable="true"]::before { background: var(--ai-subtle); }
    && > button {
        margin-inline-start: auto;
        flex: none;
        min-height: 20px;
        color: var(--ai-muted);
        font-weight: 400;
        font-size: inherit;
    }
    & b {
        color: var(--ai-muted);
        font-weight: 500;
    }
`;

export const SendButton = styled(Button)`
    && {
        padding: 0;
        height: 32px;
        min-width: 32px;
        min-height: 32px;
        border: 0;
        border-radius: 6px;
        margin: 0;
    }
    &&:not(:hover, :active) {
        background: var(--ai-primary);
        color: var(--ai-on-primary);
    }
    &&[aria-disabled="true"], &&:disabled { opacity: 0.7; }
`;

export function Composer({ clueAction, form, send, provider, model, name, localModels, selectLocalModel, reasoning, setReasoning, busy, needsChoice, failed, chooseModel, showScope, children }: {
    clueAction: React.ReactNode;
    form: React.ReactNode;
    send: React.ReactNode;
    provider: string;
    model?: ToolkitConnection;
    localModels?: string[];
    selectLocalModel: (id: string) => void;
    reasoning?: AskAiSettings['reasoning'];
    setReasoning: (level: NonNullable<AskAiSettings['reasoning']>) => void;
    name: string;
    busy: boolean;
    needsChoice: boolean;
    failed: boolean;
    chooseModel: () => void;
    showScope: () => void;
    children: React.ReactNode;
}) {
    const multiple = localModels && localModels.length > 1;
    const selected = needsChoice ? 'Choose a model' : model?.model || name;
    const effort = model?.effort ? ` · ${model.effort}` : '';
    return <Footer>
        {children}
        <Input>
            {form}
            <Row style={{ justifyContent: 'space-between', gap: 6 }}>
                <Row style={{ flexWrap: 'nowrap', minWidth: reasoning ? 'min(100%, 232px)' : 0, flex: '1 1 0', gap: 4 }}>
                    {multiple ? <Select inline appearance="subtle" labelText="Model"
                        value={name} disabled={busy ? 'dimmed' : false} onChange={(_, { value }) => {
                            if (typeof value === 'string' && localModels.includes(value)) {selectLocalModel(value);}
                        }}>
                        {localModels.map(id => <Select.Option key={id} value={id} label={id.replace(/^ollama:/, '')} />)}
                    </Select> : <Model aria-label={`Model and reasoning, ${selected}${effort}`} disabled={busy} onClick={chooseModel}
                        title={[provider, name, model?.model, model?.effort].filter(Boolean).join(' · ')}>
                        <SlidersTripleHorizontal width={15} height={15} />
                        <Ellipsis><b>{selected}</b>{!reasoning && effort}</Ellipsis>
                        <ChevronDown width={13} height={13} />
                    </Model>}
                    {reasoning && <Select inline appearance="subtle" labelText="Reasoning"
                        value={reasoning} disabled={busy ? 'dimmed' : false} onChange={(_, { value }) => {
                            if (value === 'Low' || value === 'Medium' || value === 'High') {setReasoning(value);}
                        }}>
                        <Select.Option value="Low" label="Low" />
                        <Select.Option value="Medium" label="Medium" />
                        <Select.Option value="High" label="High" />
                    </Select>}
                </Row>
                <Row style={{ flexWrap: 'nowrap', flexShrink: 0 }}>{clueAction}{send}</Row>
            </Row>
        </Input>
        <Connection data-unavailable={needsChoice || failed}>
            {multiple ? <TextAction aria-label="Standalone AI model and reasoning settings" onClick={chooseModel} disabled={busy}>
                <SlidersTripleHorizontal width={15} height={15} />{provider}
            </TextAction> : <Ellipsis title={name}><b>{provider}</b> · {name}</Ellipsis>}
            <TextAction onClick={showScope}><InformationCircle width={13} height={13} />What AI can see</TextAction>
        </Connection>
    </Footer>;
}
