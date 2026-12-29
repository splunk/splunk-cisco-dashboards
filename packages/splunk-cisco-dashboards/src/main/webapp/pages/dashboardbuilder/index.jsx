import React from 'react';
import AssistantLayout from '../../common/components/AssistantLayout';
import 'monaco-editor/esm/vs/editor/contrib/find/browser/findController.js';

import {
    Route,
    RouterProvider,
    useParams,
    useSearchParams,
    createHashRouter,
    createRoutesFromElements,
} from 'react-router-dom';
import { centerBookmark } from '../../common/lib/centerBookmarks';
import EnterprisePreset from './dashboardPreset';

import '../../common/shims/requirejs-emotion-shim';
import VizKpi from '../../common/components/templatewizard/viz-kpi/VizKpi';
import VizOther from '../../common/components/templatewizard/viz-other/VizOther';
import { renderAsPage } from '../../common/render';
import { actionMenus } from '../../common/udf/presets';
import DBHomePage from './DBHomePage';
import DashboardStudioEditor, { initialDefinition } from './DashboardStudioEditor';
import DrilldownActionViz from './DrilldownActionViz';
import SearchBaseDataSource from './SearchBaseDataSource';
import SpaceManagerViz from './SpaceManager/SpaceManagerViz';
import SimpleTimePicker from './custominput/SimpleTimePicker';
import DashboardManagerNotifications from './DashboardManagerNotifications';

const router = createHashRouter(
    createRoutesFromElements([
        <Route index element={<DBHomePage />} />,
        <Route path=":dashboardid" element={<DashboardStudioEditorPage />} />,
        <Route path=":dashboardid/:currentmode" element={<DashboardStudioEditorPage />} />,
    ]),
);

function CustomDSEditorPage() {
    return (
        <>
            <DashboardManagerNotifications />
            <AssistantLayout><RouterProvider router={router} /></AssistantLayout>
        </>
    );
}

const customPresets = {
    ...EnterprisePreset,
    dataSources: {
        ...EnterprisePreset.dataSources,
        'ds.searchbase': SearchBaseDataSource,
    },
    inputs: {
        ...EnterprisePreset.inputs,
        'input.simpleTimePicker': SimpleTimePicker,
    },
    visualizations: {
        ...EnterprisePreset.visualizations,
        'splunk.template_kpi': VizKpi,
        'splunk.template_other': VizOther,
        'splunk.cisco_spaces_space_manager': SpaceManagerViz,
        'splunk.cisco_drilldown_action': DrilldownActionViz,
    },
};

function DashboardStudioEditorPage() {
    const { dashboardid, currentmode } = useParams();
    const query = new URLSearchParams(window.location.search);
    const [hashQuery] = useSearchParams();
    hashQuery.forEach((value, key) => query.set(key, value));
    const redirect = (!currentmode || currentmode === 'view') && centerBookmark(dashboardid, query.toString());
    React.useEffect(() => {
        if (redirect) {window.location.replace(redirect);}
    }, [redirect]);
    if (redirect) {return null;}
    return (
        <DashboardStudioEditor
            definition={initialDefinition}
            pageName="SSNE | Dashboard Manager"
            actionMenus={actionMenus}
            preset={customPresets}
        />
    );
}

renderAsPage(<CustomDSEditorPage />, {
    pageTitle: 'SSNE | Dashboard Manager',
});
