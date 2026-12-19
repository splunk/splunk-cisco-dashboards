import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Link from '@splunk/react-ui/Link';
import Message from '@splunk/react-ui/Message';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import TextArea from '@splunk/react-ui/TextArea';
import { variables } from '@splunk/themes';
import { splunkSearchbaseUrl } from '@/common/lib/splunkSearchUrl';
import { getSearchbaseCatalogue } from '@/common/services/searchbaseCatalogue';
import { canValidateDraft } from '@/common/services/askAiToolkit';
import AskAiExplanation from '@/common/components/AskAiExplanation';
import { currentDraftSpl, currentExplanation, draftMetadata, draftTitle, type ChatTurn, type DraftReview } from './conversation';
import { DraftCode, type DraftActions } from './Draft';
import { changesBetween, describeStage } from './pipeline';
import { Action, Dialog, Row, Stack } from './surfaces';

const Form = styled(Stack)`
    gap: 14px;
    & > *, & .ai-categories > * {
        margin: 0;
        min-width: 0;
    }
    & .ai-categories {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
        gap: 14px;
    }
`;

const CompareSection = styled.section`
    background: var(--ai-code);
    border: 1px solid var(--ai-edge);
    border-radius: 8px;
    padding: 16px;
    &[aria-current="true"] {
        background: var(--ai-soft);
        border-color: var(--ai-link);
    }
    strong { font-size: 15px; }
    small {
        border-radius: 5px;
        margin-left: 10px;
        padding: 4px 10px;
        background: var(--ai-code);
    }
    && pre {
        font: 14px/1.6 ${variables.monoFontFamily};
        white-space: pre-wrap;
        color: var(--ai-muted);
        margin: 10px 0;
    }
    &&[aria-current="true"] pre { color: var(--ai-ok); }
`;

export function CompareDialog({ previous, current, close }: { previous: ChatTurn; current: ChatTurn; close: () => void }) {
    const { before, after } = changesBetween(currentDraftSpl(previous) ?? '', currentDraftSpl(current) ?? '');
    const same = !before.length && !after.length;
    return <Dialog title="Compare drafts" width={620} close={close}>
        <p>{same ? 'The two drafts have the same SPL.' : 'Only the changed part of each search is shown. The steps before and after it are unchanged.'}</p>
        {[previous, current].map(turn => {
            const changes = turn === current ? after : before;
            const summary = changes.length === 1 ? describeStage(changes[0]) : undefined;
            return <CompareSection key={turn.id} aria-current={turn === current}>
                <strong>Draft {turn.draftNumber}</strong>{turn === current && <small>Current</small>}
                <pre>{same ? currentDraftSpl(turn) : changes.join('\n') || 'No commands here'}</pre>
                <p>{summary && summary.text !== changes[0] ? summary.text : draftTitle(turn)}</p>
            </CompareSection>;
        })}
        <Action appearance="primary" data-tone="primary" style={{ justifySelf: 'end' }} label="Done" onClick={close} />
    </Dialog>;
}

export function DraftDialog({ turn, actions, mode, close, range, related }: {
    turn: ChatTurn;
    actions: DraftActions;
    mode: 'view' | 'edit' | 'save';
    close: () => void;
    range: string;
    related?: React.ReactNode;
}) {
    // Keep unsaved form changes local. Only a deliberate Save or Apply may
    // change the draft used by follow-ups and the Open in Search link.
    const [changes, setChanges] = useState<DraftReview>({});
    const [editing, setEditing] = useState(mode === 'edit');
    const [classifications, setClassifications] = useState<Map<string, Set<string>>>(new Map());
    const save = mode === 'save';
    const view = mode === 'view';
    const { saved, id: attempted, error, copyStatus } = turn.draftReview ?? {};
    const locked = actions.busy || Boolean(attempted);
    // Once a write has started the parent owns the exact submitted values, including validated SPL.
    const draft = attempted ? turn : { ...turn, draftReview: { ...turn.draftReview, ...changes } };
    const spl = currentDraftSpl(draft) ?? '';
    const title = draftTitle(draft);
    const metadata = draftMetadata(draft);
    const categories = [...new Set([turn.recommendation?.category.trim() || 'Custom', metadata.category, ...classifications.keys()])].sort();
    const subCategories = [...new Set([metadata.subCategory, ...(classifications.get(metadata.category) ?? [])])].sort();

    useEffect(() => {
        if (!save || saved) {return undefined;}
        let active = true;
        getSearchbaseCatalogue({ allApps: true, includeHidden: true }).then(records => {
            const options = new Map<string, Set<string>>();
            for (const record of records) {
                const category = record.category.trim();
                if (!category) {continue;}
                const values = options.get(category) ?? new Set<string>();
                if (record.subCategory.trim()) {values.add(record.subCategory.trim());}
                options.set(category, values);
            }
            if (active) {setClassifications(options);}
        }).catch(() => { /* Keep the cited classification or neutral defaults. */ });
        return () => {active = false;};
    }, [save, saved]);

    const change = (values: DraftReview) => {
        setChanges(previous => ({ ...previous, ...values }));
        if (error || copyStatus) {actions.update(turn.id, { error: undefined, copyStatus: undefined });}
    };
    const apply = (button: HTMLElement) => {
        const values = { ...(attempted ? {} : changes), error: undefined, copyStatus: undefined };
        if (save) {
            actions.review({ ...draft, draftReview: { ...draft.draftReview, ...values } }, true, button);
        } else {
            actions.update(turn.id, values);
            close();
        }
    };

    if (save && saved) {
        return <Dialog title="Saved to Searchbase" width={470} close={close}>
            <strong role="status">{saved.searchName}</strong>
            <Row style={{ justifyContent: 'space-between' }}>
                {actions.searchbase && <Link appearance="standalone" openInNewContext to={splunkSearchbaseUrl(saved.id, 'edit')}>Open in Searchbase</Link>}
                <Action appearance="primary" data-tone="primary" label="Done" onClick={close} />
            </Row>
        </Dialog>;
    }

    const code = turn.draftNumber && <DraftCode turn={draft} actions={actions} readOnly={view || locked} editing={editing && !locked}
        edit={() => setEditing(!editing)}
        onEdit={value => change({ editedSpl: value, validatedSpl: undefined })} />;
    const formTitle = save ? 'Add to Searchbase' : 'Edit draft';
    const submitLabel = save ? 'Save to Searchbase' : 'Apply changes';
    const heading = turn.draftNumber ? `Draft ${turn.draftNumber} · ${title}` : 'Earlier reply';
    return <Dialog title={view ? heading : formTitle} width={660} close={close} busy={actions.busy}>
        {view ? <>
            <strong>{turn.question}</strong>
            <AskAiExplanation text={currentExplanation(turn)} chart={turn.answer?.chart} />
            {code}
            {related}
        </> : <Form aria-label="Review draft">
            <ControlGroup label="Search name">
                <Text value={title} maxLength={160} disabled={locked} onChange={(_, { value }) => change({ title: value })} />
            </ControlGroup>
            {save && <>
                <ControlGroup label="Description">
                    <TextArea rowsMin={1} rowsMax={4} value={metadata.description} disabled={locked}
                        onChange={(_, { value }) => change({ description: value })} />
                </ControlGroup>
                <div className="ai-categories">
                    <ControlGroup label="Category">
                        <Select value={metadata.category} disabled={locked} onChange={(_, { value }) => {
                            const category = String(value);
                            const options = classifications.get(category);
                            const subCategory = options?.has(metadata.subCategory)
                                ? metadata.subCategory : [...(options ?? [])].sort()[0] ?? 'Search';
                            change({ category, subCategory });
                        }}>
                            {categories.map(option => <Select.Option key={option} value={option} label={option} />)}
                        </Select>
                    </ControlGroup>
                    <ControlGroup label="Sub-category">
                        <Select value={metadata.subCategory} disabled={locked}
                            onChange={(_, { value }) => change({ subCategory: String(value) })}>
                            {subCategories.map(option => <Select.Option key={option} value={option} label={option} />)}
                        </Select>
                    </ControlGroup>
                </div>
                <ControlGroup label="Tags" help="Separate tags with commas.">
                    <Text value={metadata.tags} disabled={locked} onChange={(_, { value }) => change({ tags: value })} />
                </ControlGroup>
            </>}
            {code}
            {save && !canValidateDraft(spl) && <Message type="warning">Review the SPL manually before you save it.</Message>}
            {attempted && !actions.busy && <p>Retry to confirm the same search. Editing is locked until the save is confirmed.</p>}
            {error && <Message type="error" role="alert">Save unconfirmed for “{title}”. {error}</Message>}
        </Form>}
        {copyStatus && <small role="status">{copyStatus}</small>}
        <Row>
            <small style={{ marginInlineEnd: 'auto' }}>{actions.busy ? 'Saving the search to Searchbase…' : range}</small>
            {!view && <Button appearance="secondary" label="Cancel" disabled={actions.busy} onClick={close} />}
            <Action appearance="primary" data-tone="primary" label={view ? 'Done' : submitLabel}
                disabled={actions.busy || (!view && (!title.trim() || !spl.trim()))}
                onClick={event => {if (view) {close();} else {apply(event.currentTarget);}}} />
        </Row>
    </Dialog>;
}
