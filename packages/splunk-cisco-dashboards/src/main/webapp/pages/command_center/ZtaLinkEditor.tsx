import React, { useState } from 'react';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Select from '@splunk/react-ui/Select';
import { searchTitles } from './catalog';

export interface ZtaControls {
    choices: string[];
    defaults: string[];
    updateLinks?: (links: string[], selected?: string) => boolean;
    ask?: (trigger: HTMLElement) => void;
    setDock: (node: HTMLDivElement | null) => void;
    parent?: { label: string; status?: string };
}

export default function ZtaLinkEditor({ config, ids, selected }: {
    config: ZtaControls; ids: string[]; selected?: string;
}) {
    const [message, setMessage] = useState('');
    const [candidate, choose] = useState('');
    const index = selected ? ids.indexOf(selected) : -1;
    const available = config.choices.filter(id => !ids.includes(id));
    const save = (links: string[], next?: string) => {
        if (config.updateLinks?.(links, next)) {
            if (next !== selected) {document.getElementById('cc-investigation-title')?.focus({ preventScroll: true });}
            setMessage('Saved in this browser.');
            choose('');
        } else {setMessage('Unable to save changes in this browser.');}
    };
    const move = (by: number) => {
        const copy = [...ids];
        copy.splice(index + by, 0, ...copy.splice(index, 1));
        save(copy, selected);
    };
    return <CollapsiblePanel title="Manage links" appearance="subtle" inset={false}>
        <div className="zta-editor">
        <p>Personalize this panel in this browser.</p>
        {index >= 0 && <>
            <div className="zta-tools">
                <Button label="Move up" disabled={index === 0 ? 'dimmed' : false} onClick={() => move(-1)} />
                <Button label="Move down" disabled={index === ids.length - 1 ? 'dimmed' : false} onClick={() => move(1)} />
            </div>
            <Button appearance="subtle" label="Unlink selected search"
                onClick={() => save(ids.filter(id => id !== selected))} />
        </>}
        <ControlGroup label="Link a search" labelPosition="top">
            <Select filter value={candidate} onChange={(_, data) => choose(String(data.value))}>
                {available.map(id => <Select.Option key={id} label={searchTitles[id] ?? id} value={id} />)}
            </Select>
        </ControlGroup>
        <div className="zta-tools">
            <Button label="Link" disabled={!available.includes(candidate)}
                onClick={() => save([...ids, candidate], candidate)} />
            <Button appearance="subtle" label="Reset links" onClick={() => save(config.defaults)} />
        </div>
        <div role="status">{message}</div>
    </div></CollapsiblePanel>;
}
