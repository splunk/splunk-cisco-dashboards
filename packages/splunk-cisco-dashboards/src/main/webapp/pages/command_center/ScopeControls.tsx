import React, { useEffect, useState } from 'react';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import { filters } from './catalog';
import { scopeKeys, type CenterRoute, type Scope } from './route';
import { scopeError, scopeLabels } from './scope';

const FilterForm = styled.form`
    margin-bottom: ${variables.spacingLarge};
    .cc-fields {
        display: flex;
        align-items: flex-start;
        gap: ${variables.spacingSmall};
        flex-wrap: wrap;
    }
    .cc-filter-actions {
        display: flex;
        gap: ${variables.spacingSmall};

        /* Align the controls below the single-line labels, independent of help and errors. */
        margin-top: calc(1.5em + ${variables.spacingXSmall});
    }
`;

interface Props {
    route: CenterRoute;
    apply: (scope?: Scope) => void;
}

export default function ScopeControls({ route, apply }: Props) {
    const { tab, section, scope } = route;
    const [draft, setDraft] = useState<Scope>(scope || {});
    useEffect(() => setDraft(scope || {}), [scope]);
    const keys = scopeKeys(tab, section);
    if (!keys.length) {return null;}
    const error = scopeError(draft);
    const hints: Partial<Record<keyof Scope, string>> = {
        issue: 'Choose an issue in the table or enter its name to load the details.',
        client: 'Select a client in the table to narrow its activity and onboarding history.',
        verdict: 'Select a verdict to filter cloud firewall events. The distribution shows all verdicts.',
        user: 'The username filters Activity across sources. Other panels show all users.',
        site_tok: 'Site and client filters apply only to marked panels. Fleet totals keep their full scope.',
        readinessSite: 'The site filter applies to the score breakdown. The overall score covers all sites.',
        filter_type: 'Device and source filters apply to the inventory charts and table. Totals include all devices.',
    };
    return (
        <FilterForm className="cc-filters" aria-label="Investigation filters" onSubmit={event => {
            event.preventDefault();
            if (!error) {
                const selected = Object.entries(draft).filter(([, value]) => value.trim() && value.trim() !== '*')
                    .map(([key, value]) => [key, value.trim()]);
                apply(selected.length ? Object.fromEntries(selected) : undefined);
            }
        }}>
            <div className="cc-fields">
                {keys.map(key => {
                    const message = scopeError({ [key]: draft[key] });
                    const update = (value: string) => setDraft(current => ({ ...current, [key]: value }));
                    return (
                        <div key={key} className="cc-field">
                            <ControlGroup label={scopeLabels[key]} labelPosition="top" help={hints[key]} error={message}>
                                {filters[key] ? (
                                    <Select error={Boolean(message)} value={draft[key] || '*'} onChange={(_event, data) => update(String(data.value))}>
                                        {filters[key].map(choice => <Select.Option key={choice.value} {...choice} />)}
                                    </Select>
                                ) : (
                                    <Text error={Boolean(message)} value={draft[key] || ''} canClear onChange={(_event, data) => update(data.value)}
                                        placeholder={key === 'issue' ? 'Select an issue' : 'All'} />
                                )}
                            </ControlGroup>
                        </div>
                    );
                })}
                <div className="cc-filter-actions">
                    <Button type="submit" label="Apply" disabled={Boolean(error)} />
                    <Button label="Clear" appearance="subtle" type="button" onClick={() => {setDraft({}); apply();}} />
                </div>
            </div>
        </FilterForm>
    );
}
