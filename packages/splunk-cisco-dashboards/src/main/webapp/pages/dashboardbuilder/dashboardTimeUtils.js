const TIME_INPUT_TYPES = new Set(['input.timerange', 'input.simpleTimePicker']);

const isTimeInput = (input) => TIME_INPUT_TYPES.has(input?.type);

const getInputTimeToken = (definition = {}) => {
    const inputs = definition?.inputs || {};
    const globalInputIds = Array.isArray(definition?.layout?.globalInputs)
        ? definition.layout.globalInputs
        : [];
    const orderedInputs = [
        ...globalInputIds.map((id) => [id, inputs[id]]),
        ...Object.entries(inputs).filter(([id]) => !globalInputIds.includes(id)),
    ];

    return orderedInputs
        .map(([, input]) => input)
        .find((input) => isTimeInput(input) && typeof input?.options?.token === 'string')
        ?.options?.token?.trim();
};

const toQueryParameters = (token) => ({
    earliest: `$${token}.earliest$`,
    latest: `$${token}.latest$`,
});

export const getDashboardTimeQueryParameters = (definition = {}) => {
    const token = getInputTimeToken(definition);

    return toQueryParameters(token || 'global_time');
};

// Studio waits for unresolved tokens before invoking a data source. Repair only
// orphaned time bounds, never tokens supplied by controls, links or drilldowns.
export const repairSearchbaseTimeQueryParameters = (definition = {}, params = new URLSearchParams()) => {
    const inputs = Object.values(definition.inputs || {});
    const declared = new Set(inputs.map((input) => input?.options?.token));
    const expectedToken = getInputTimeToken(definition);
    const hasDynamicTokens = Object.keys(definition.tokens || {}).length > 0 ||
        Object.values(definition.visualizations || {}).some((viz) => viz?.eventHandlers?.length) ||
        Object.values(definition.dataSources || {}).some((source) => source?.eventHandlers?.length);
    let repaired;
    Object.entries(definition.dataSources || {}).forEach(([id, source]) => {
        const bounds = source?.options?.queryParameters;
        if (source?.type !== 'ds.searchbase' || !bounds) {
            return;
        }
        const next = { ...bounds };
        ['earliest', 'latest'].forEach((part) => {
            const token = /^\$([\w-]+)\.(earliest|latest)\$$/.exec(bounds[part]);
            if (!token || token[2] !== part || declared.has(token[1])) {
                return;
            }
            const key = token[1];
            if (params.has(`form.${key}.${part}`) || params.has(`${key}.${part}`) ||
                params.has(key) || params.has(`form.${key}`)) {
                return;
            }
            if (expectedToken && key === 'global_time') {
                next[part] = toQueryParameters(expectedToken)[part];
            } else if (!hasDynamicTokens && !expectedToken && ['time', 'global_time'].includes(key)) {
                delete next[part];
            }
        });
        if (next.earliest !== bounds.earliest || next.latest !== bounds.latest) {
            if (!repaired) {
                repaired = { ...definition.dataSources };
            }
            repaired[id] = { ...source, options: { ...source.options, queryParameters: next } };
        }
    });
    return repaired ? { ...definition, dataSources: repaired } : definition;
};
