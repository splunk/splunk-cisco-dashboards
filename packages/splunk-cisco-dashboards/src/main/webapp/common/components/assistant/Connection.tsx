import React, { useState } from 'react';
import RadioBar from '@splunk/react-ui/RadioBar';
import RadioList from '@splunk/react-ui/RadioList';
import Select from '@splunk/react-ui/Select';
import Cog from '@splunk/react-icons/Cog';
import styled from 'styled-components';
import { radioSizing } from '@/common/components/RadioList';
import type { AskAiSettings, ToolkitConnection } from '@/common/services/askAiToolkit';
import { Action, Dialog, Row, TextAction } from './surfaces';
import type { ChatTurn } from './conversation';

export const ChoiceCards = styled(RadioList)`
    ${radioSizing}
    && {
        gap: 16px;
        min-width: 0;
    }
    && > div {
        border: 1px solid var(--ai-rule);
        background: var(--ai-card);
        border-radius: 8px;
        align-items: center;
        min-height: 74px;
        box-sizing: border-box;
        padding: 12px 14px;
        position: relative;
        min-width: 0;
    }
    && > div[data-checked="true"], && > div:hover {
        border-color: var(--ai-link);
        background: var(--ai-soft);
    }
    && > div:focus-within {
        outline: 2px solid var(--ai-link);
        outline-offset: 2px;
    }
    && label {
        display: flex;
        align-items: center;
        cursor: pointer;
        gap: 12px;
        color: var(--ai-text);
        font-weight: 600;
        line-height: 1.4;
        font-size: 15px;
        min-width: 0;
    }
    && label::after {
        content: '';
        position: absolute;
        inset: 0;
    }
    && label > span {
        flex: 1;
        min-width: 0;
    }
    && label small {
        display: block;
        margin-top: 5px;
        font-size: 13px;
        font-weight: 400;
    }
`;

const Levels = styled(RadioBar)`
    && {
        height: auto;
        min-height: 40px;
        box-sizing: border-box;
        background: var(--ai-code);
        border: 1px solid var(--ai-rule);
        border-radius: 8px;
        padding: 3px;
        gap: 3px;
    }
    && button {
        height: 32px;
        min-height: 32px;
        background: transparent;
        border: 0;
        border-radius: 5px;
        color: var(--ai-muted);
    }
    && button[aria-checked="true"] {
        background: var(--ai-soft);
        color: var(--ai-link);
    }
`;

function family(item: ToolkitConnection) {
    // Missing model metadata must never combine unrelated connections.
    return item.model ? JSON.stringify([item.provider, item.model]) : item.name;
}

function levelLabel(item: ToolkitConnection, options: ToolkitConnection[]) {
    const duplicate = options.some(other => other.name !== item.name && other.effort === item.effort);
    const level = item.effort || 'Connection default';
    return duplicate ? `${level} · ${item.name}` : level;
}

export function ConnectionDialog({ settings, choices, connection, close, manage, select, reasoning, setReasoning }: {
    reasoning?: AskAiSettings['reasoning'];
    setReasoning: (value: NonNullable<AskAiSettings['reasoning']>) => void;
    settings: AskAiSettings;
    choices: ToolkitConnection[];
    connection: string;
    close: () => void;
    manage: () => void;
    select: (next: string) => void;
}) {
    const [level, setLevel] = useState(reasoning);
    const [draft, setDraft] = useState(connection);
    const toolkit = settings.provider === 'toolkit';
    const groups = new Map<string, ToolkitConnection[]>();
    for (const item of choices) {
        const key = family(item);
        groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    const selected = choices.find(item => item.name === draft);
    const group = selected ? family(selected) : '';
    const order = ['', 'Low', 'Medium', 'High'];
    const presets = [...(groups.get(group) ?? [])].sort((a, b) => order.indexOf(a.effort) - order.indexOf(b.effort));
    const names = presets.map(item => levelLabel(item, presets));
    return <Dialog title="Model and reasoning" width={430} close={close}>
        {toolkit ? <>
            <p>Available through Splunk AI Toolkit</p>
            {groups.size === 1 && selected ? <div>
                <strong>{selected.model || selected.name}</strong>
                {selected.model && <p>{selected.name}</p>}
            </div> : <ChoiceCards aria-label="Model" value={group} onChange={(_, { value }) => {
                const options = groups.get(String(value));
                const match = options?.find(item => item.effort === selected?.effort) ?? options?.[0];
                if (match) {setDraft(match.name);}
            }}>
                {[...groups].map(([key, options]) => {
                    const item = options.find(option => option.name === draft) ?? options[0];
                    return <RadioList.Option key={key} value={key}>
                        <span>{item.model || item.name}
                            <small>{item.model ? item.name : item.provider || 'AI Toolkit'}{item.name === settings.connection && ' · Default'}</small>
                        </span>
                    </RadioList.Option>;
                })}
            </ChoiceCards>}
            {selected && presets.length === 1 && <p><strong>Reasoning</strong> · {names[0]}</p>}
            {selected && presets.length > 1 && <>
                <strong>Reasoning</strong>
                {presets.length > 3 || names.some(name => name.length > 18) ?
                    <Select labelText="Reasoning" value={draft} onChange={(_, { value }) => setDraft(String(value))}>
                        {presets.map((item, i) => <Select.Option key={item.name} value={item.name} label={names[i]} />)}
                    </Select> :
                    <Levels inline={false} aria-label="Reasoning" value={draft} onChange={(_, { value }) => setDraft(value)}>
                        {presets.map((item, i) => <RadioBar.Option key={item.name} value={item.name} label={names[i]} />)}
                    </Levels>}
            </>}
            {choices.length > 1 ? <p>Changing connections starts a new chat. Previous messages won’t be sent to the new connection.</p>
                : <p>AI Toolkit sets the reasoning level for this connection.</p>}
        </> : <>
            <p>Standalone AI</p><strong>{settings.standaloneId.replace(/^ollama:/, '')}</strong>
            {level ? <>
                <strong>Reasoning</strong>
                <Levels inline={false} aria-label="Reasoning" value={level} onChange={(_, { value }) => {
                    if (value === 'Low' || value === 'Medium' || value === 'High') {setLevel(value);}
                }}>
                    {(['Low', 'Medium', 'High'] as const).map(option =>
                        <RadioBar.Option key={option} value={option} label={option} />)}
                </Levels>
                <p>Applies to your next question and stays selected for this chat. Higher reasoning can take longer.</p>
            </> : <p>Your administrator sets the model. Reasoning follows the configured endpoint.</p>}
        </>}
        <Row style={{ borderTop: '1px solid var(--ai-rule)', paddingTop: 16 }}>
            {settings.writable && <TextAction onClick={manage}><Cog /> Manage connections</TextAction>}
            <Action appearance="primary" data-tone="primary" label="Done" style={{ marginInlineStart: 'auto' }}
                disabled={toolkit && !selected} onClick={() => {
                    close();
                    if (toolkit && selected) {select(draft);}
                    if (!toolkit && level) {setReasoning(level);}
                }} />
        </Row>
    </Dialog>;
}

const Scope = styled.dl`
    display: grid;
    gap: 8px 14px;
    grid-template-columns: auto minmax(0, 1fr);
    margin: 0;
    dt { color: var(--ai-muted); }
    dd { margin: 0; }
`;

export function ScopeDialog({ close, context, panel, range, scope, connection, provider }: {
    close: () => void;
    context: string;
    panel?: ChatTurn['panel'];
    range: string;
    scope: string;
    connection: string;
    provider: string;
}) {
    return <Dialog title="What AI can see" width={470} close={close}>
        <Scope>
            <dt>Workspace</dt><dd>{context}</dd>
            {panel ? <><dt>Section</dt><dd>{panel.section}</dd><dt>Tile</dt><dd>{panel.title}</dd></>
                : <><dt>Scope</dt><dd>{scope}</dd></>}
            <dt>Time range</dt><dd>{range}</dd>
            <dt>Connection</dt><dd>{connection}</dd>
        </Scope>
        <p>{provider} receives your question, pinned clues, recent replies, time range, workspace, section and tile names,
            and the selected tile’s SPL. Searches may include definitions and index, sourcetype and field names.</p>
        <p>Content can leave your environment through the configured connection. <strong>Event results stay in Splunk.</strong></p>
        <Action style={{ justifySelf: 'end' }} appearance="primary" data-tone="primary" label="Done" onClick={close} />
    </Dialog>;
}
