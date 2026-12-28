import React, { useEffect, useState } from 'react';
import Button from '@splunk/react-ui/Button';
import { ActionButton } from '@splunk/dashboard-action-buttons';
import Magnifier from '@splunk/react-icons/Magnifier';
import PropTypes from 'prop-types';
import { applySpanOverride } from './SearchBaseDataSource';
import { getSearchBaseConfStanza } from '../../common/lib/searchbase';
import { applyDcNetworkingScope } from '../../common/lib/dcNetworkingScope';
import {
    resolveOpenSearchQuery,
    resolveOpenSearchToken,
} from '../../common/lib/openSearchTokenResolution';


const ActionButtonIcon = <Magnifier />;
const DEFAULT_EARLIEST = '-24h@h';
const DEFAULT_LATEST = 'now';
const GLOBAL_TIME_TOKEN = 'global_time';
const DEFAULT_SEARCH_APP = 'splunk-cisco-dashboards';
const APP_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_\-.]{0,127}$/;

const resolveSearchApp = (appName) =>
    typeof appName === 'string' && APP_NAME_PATTERN.test(appName.trim())
        ? appName.trim()
        : DEFAULT_SEARCH_APP;

// Post-process searches inherit the root job's dispatch context and time.
// Never open a fragment if the base was removed or the chain is cyclic.
export function resolveSearchChain(primary, sources, definition) {
    const visited = new Set();
    const steps = [];
    let key = primary;
    while (key && !visited.has(key)) {
        visited.add(key);
        const source = sources?.[key] ?? definition?.dataSources?.[key];
        const options = source?.options;
        if (!options) {
            return null;
        }
        if (source.type === 'ds.searchbase' && options.ref) {
            return { key, options, ref: options.ref, steps: steps.reverse() };
        }
        if (typeof options.query !== 'string' || !options.query.trim()) {
            return null;
        }
        if (source.type === 'ds.search') {
            return { key, options, steps: steps.reverse() };
        }
        if (source.type !== 'ds.chain') {
            return null;
        }
        const step = options.query.trim();
        steps.push(step.startsWith('|') ? step : `| ${step}`);
        key = options.extend;
    }
    return null;
}

const CustomOpenSearch = ({ dashboardApi, itemDefinition, dataSources, standalone = false, label = 'Open in Search' }) => {
    const [saved, setSaved] = useState(null);
    const getChain = () => resolveSearchChain(
        itemDefinition.dataSources?.primary, dataSources, dashboardApi.getDefinition?.(),
    );
    const chain = getChain();
    const ref = chain?.ref;
    const ownerApp = chain?.options.ownerApp;
    useEffect(() => {
        let active = true;
        setSaved(null);
        if (ref) {
            getSearchBaseConfStanza(ref, ownerApp).then((result) => {
                const content = result.entry?.[0]?.content;
                if (active && result.status === 200 && content?.search?.trim()) {
                    setSaved({ ref, ownerApp, content });
                }
            }).catch(() => {
                if (active) { setSaved(null); }
            });
        }
        return () => { active = false; };
    }, [ref, ownerApp]);

    const getTarget = (root) => {
        if (!root || (root.ref && (saved?.ref !== root.ref || saved.ownerApp !== root.options.ownerApp))) {
            return null;
        }
        const registry = dashboardApi.dataSourceRegistry || dashboardApi.getDataSourceRegistry?.();
        const live = registry?.getDataSourceController?.(root.key)?.def?.options;
        const content = root.ref ? saved.content : undefined;
        const params = new URLSearchParams(window.location.search);
        const inputs = dashboardApi?.getDefinition?.()?.inputs || {};
        const bounds = { ...root.options.queryParameters, ...live?.queryParameters };
        const time = (part, fallback) => {
            const value = bounds[part];
            if (value != null && String(value).trim()) {
                const resolved = resolveOpenSearchQuery(String(value), inputs, params);
                if (resolved && !/\$[^$]+\$/.test(resolved)) { return resolved; }
            }
            return resolveOpenSearchToken(`${GLOBAL_TIME_TOKEN}.${part}`, inputs, params)
                || content?.[`dispatch_${part}_time`] || fallback;
        };
        let base = root.options.query;
        if (content) {
            try {
                base = applyDcNetworkingScope(
                    applySpanOverride(content.search, bounds.span),
                    live?.dcScope ?? root.options.dcScope,
                );
            } catch {
                return null;
            }
        }
        const spl = [base, ...root.steps].join('\n');
        const query = resolveOpenSearchQuery(spl, inputs, params);
        if (!query?.trim()) { return null; }
        const searchApp = resolveSearchApp(content?.dispatch_context);
        return `/app/${searchApp}/search?${new URLSearchParams({
            earliest: time('earliest', DEFAULT_EARLIEST),
            latest: time('latest', DEFAULT_LATEST),
            q: query,
        })}`;
    };

    const SearchButton = standalone ? Button : ActionButton;
    return (
        <SearchButton
            title={label}
            aria-label={label}
            {...(standalone ? { appearance: 'subtle', hideLabel: true, label } : {})}
            data-test="CustomOpenSearchButton"
            onClick={() => {
                const target = getTarget(getChain());
                if (target) { window.open(target, '_blank', 'noopener'); }
            }}
            icon={ActionButtonIcon}
            disabled={!getTarget(chain)}
        />
    );
};

const sourceShape = PropTypes.shape({
    type: PropTypes.string,
    options: PropTypes.shape({
        query: PropTypes.string,
        ref: PropTypes.string,
        extend: PropTypes.string,
        queryParameters: PropTypes.shape({ earliest: PropTypes.string, latest: PropTypes.string }),
    }),
});
CustomOpenSearch.propTypes = {
    standalone: PropTypes.bool,
    label: PropTypes.string,
    dashboardApi: PropTypes.shape({
        getDefinition: PropTypes.func,
        getDataSourceRegistry: PropTypes.func,
        dataSourceRegistry: PropTypes.shape({ getDataSourceController: PropTypes.func }),
    }).isRequired,
    itemDefinition: PropTypes.shape({ dataSources: PropTypes.shape({ primary: PropTypes.string }) }).isRequired,
    dataSources: PropTypes.objectOf(sourceShape).isRequired,
};

export default CustomOpenSearch;
