import EnterprisePreset from '@splunk/dashboard-presets/EnterprisePreset';

import InsightKpiViz from '../InsightKpi/InsightKpiViz';

const EventHandlerPresets = () => {
    return {
        ...EnterprisePreset,
        eventHandlers: {
            ...EnterprisePreset.eventHandlers,
            /* 'drilldown.declarativeHandler': (...args) => {
                return new DeclarativeEventHandler(...args, workFlowActions);
            }, */
        },

        visualizations: {
            ...EnterprisePreset.visualizations,
            'custom.insightKpi': InsightKpiViz,
            // 'custom.perPanelFilter': PerPanelFilter,
            // 'custom.essConfigHealthIntro': ESSConfigHealthIntro,
        },
    };
};

export default EventHandlerPresets;
