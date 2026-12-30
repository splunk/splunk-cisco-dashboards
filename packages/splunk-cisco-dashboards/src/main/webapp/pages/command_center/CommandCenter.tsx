import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Dropdown from '@splunk/react-ui/Dropdown';
import Menu from '@splunk/react-ui/Menu';
import { sectionChoices } from './ztaMetrics';
import Button from '@splunk/react-ui/Button';
import Link from '@splunk/react-ui/Link';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import TabBar from '@splunk/react-ui/TabBar';

import { deviceSearch, perspectives } from './ztaPerspectives';
import type { Views } from './ZtaPlot';
import AskAi from '@/common/components/AskAi';
import { TIME_RANGE_OPTIONS, TimeRangeControl, timeRangeFromChange } from '@/common/components/TimeRangeControl';
import { OneCdRadioBar } from '@/common/components/workspace/OneCdPrimitives';
import { useAvailableDashboardHeight } from '@/common/hooks/useAvailableDashboardHeight';
import {
    Building2, ColumnArrowsLeftRight, Database, FingerprintNodes, Gauge, GlobeDivision, Shield,
    RefreshCw, RobotFaceSparkle, ServerBrackets,
} from '@/common/icons/SuiIcon';
import { clearThemeReloadSettings, reloadWithTheme, themeReloadSettings } from '../executive_insights/themeReload';
import WorkspaceThemeToggle from '../executive_insights/WorkspaceThemeToggle';
import { reading } from './ZtaOverview';
import ZtaGuide from './ZtaGuide';
import { linkedChoices, resolveLinks } from './ztaLinks';
import { getCurrentSplunkUsername, userScopedStorageKey } from '@/common/config/insightsWorkspaces';
import type { Center, CenterPanel } from './catalog';
import { readRoute, routeUrl, type CenterRoute } from './route';
import { useCenterDrilldown, useCommandCenterSearch } from './search';
import Investigation, { InvestigationSelector } from './Investigation';
import Overview from './Overview';
import ScopeControls from './ScopeControls';
import { scopedSearch } from './scope';
import type { Pivot } from './ResultTable';

const pillarIcons = {
    zta: FingerprintNodes, infrastructure: ServerBrackets, segmentation: GlobeDivision,
    firewall: ColumnArrowsLeftRight, agentic: RobotFaceSparkle,
    workplace: Building2, security: Shield, readiness: Gauge, inventory: Database,
};

type AskRequest = { id: string; trigger: HTMLElement };
const panelKey = (route: CenterRoute, panel: CenterPanel) =>
    [route.tab.id, route.section.id, panel.id].join('.');

function personalize(center: Center, allowed: string[]) {
    if (center.id !== 'zta' || !getCurrentSplunkUsername()) {return center;}
    return { ...center, tabs: center.tabs.map(tab => ({
        ...tab, sections: tab.sections.map(section => ({
            ...section, panels: section.panels.map(panel => {
                const key = userScopedStorageKey(['zta.links', tab.id, section.id, panel.id].join('.'));
                try {
                    const drilldownIds = resolveLinks(localStorage.getItem(key), panel.drilldownIds, allowed);
                    return { ...panel, drilldownIds };
                } catch {return panel;}
            }),
        })),
    })) };
}

function useCenterRoute(center: Center) {
    const current = () => readRoute(center, window.location.search);
    const [route, setRoute] = useState(current);
    useEffect(() => {
        const restore = () => setRoute(readRoute(center, window.location.search));
        window.addEventListener('popstate', restore);
        return () => window.removeEventListener('popstate', restore);
    }, [center]);
    const navigate = (next: CenterRoute, replace = false) => {
        const url = routeUrl(window.location.href, next);
        if (replace) {window.history.replaceState(window.history.state, '', url);}
        else {
            // Only go back to an overview this page actually opened. A direct
            // bookmark should close in place and never exit the app.
            const state = next.panel || next.detail
                ? { ccOverview: routeUrl(window.location.href, route).search } : null;
            window.history.pushState(state, '', url);
        }
        setRoute(next);
    };
    const close = () => {
        const overview = { tab: route.tab, section: route.section, range: route.range, scope: route.scope };
        const previous = window.history.state?.ccOverview;
        const origin = previous && readRoute(center, previous);
        if (origin && origin.tab === route.tab && origin.section === route.section &&
            (window.history.state?.ccInterval || (origin.range.earliest === route.range.earliest && origin.range.latest === route.range.latest))) {
            window.history.back();
        } else {
            navigate(overview, true);
        }
    };
    return { route, navigate, close };
}

function RelatedViews({ center, route }: { center: Center; route: CenterRoute }) {
    const { range, tab } = route;
    const links: [string, string][] = [];
    if (center.id === 'infrastructure' || center.id === 'segmentation') {
        links.push(['Asset Inventory', 'command_center_inventory']);
    }
    if (center.id === 'firewall') {
        links.push(['Firewall coverage', 'command_center_inventory?tab=firewalls']);
    }
    if (center.id === 'agentic' || tab.id === 'campus_wireless') {
        links.push(['NetOps Readiness', 'command_center_readiness']);
    }
    if (center.id === 'security') {
        links.push(['User investigation', 'command_center_zta?tab=sn_zta_user_activity_monitoring&section=identity'],
            ['Firewall investigations', 'command_center_firewall?tab=sn_hmf_threat_detection_enforcement&section=decisions'],
            ['Security Operations Overview (Preview)', 'secops_overview']);
    }
    if (center.id === 'workplace' && tab.id === 'building') {
        links.push(['Wireless trust', 'command_center_zta?tab=sn_zta_authentication_policy_enforcement&section=wireless']);
    }
    if (!links.length) {return null;}
    const query = new URLSearchParams({ earliest: range.earliest, latest: range.latest });
    return <div className="cc-actions">{links.map(([label, path]) => (
        <Link key={label} to={path + (path.includes('?') ? '&' : '?') + query.toString()}>{label}</Link>
    ))}</div>;
}

function Progress({ pending, errors }: { pending: number; errors: number }) {
    const [updated, setUpdated] = useState('');
    useEffect(() => {
        if (!pending) {
            setUpdated(new Date().toLocaleTimeString());
        }
    }, [pending]);
    let message = `Updated ${updated}`;
    if (pending) {message = `Loading ${pending} ${pending === 1 ? 'panel' : 'panels'}…`;}
    else if (errors) {message = `${errors} ${errors === 1 ? 'panel' : 'panels'} unavailable`;}
    return <span className="cc-progress" role="status">{message}</span>;
}

export default function CommandCenter({ center: original }: { center: Center }) {
    const choices = useMemo(() => original.id === 'zta' ? linkedChoices(original) : [], [original]);
    const [center, setCenter] = useState(() => personalize(original, choices));
    const [investigationDock, setInvestigationDock] = useState<HTMLDivElement | null>(null);
    const { route, navigate, close } = useCenterRoute(center);
    const { tab, section, panel, detail } = route;
    const timeRange = useMemo(() => timeRangeFromChange(TIME_RANGE_OPTIONS[1], route.range), [route.range]);
    const [revision, setRevision] = useState(0);
    const [assistantActive, setAssistantActive] = useState(false);
    const [assistantReady, setAssistantReady] = useState(false);
    const [askRequest, setAskRequest] = useState<AskRequest>();
    const [dock, setDock] = useState<HTMLDivElement | null>(null);
    const [themeError, setThemeError] = useState('');
    const [restoreTheme] = useState(() => Boolean(themeReloadSettings(center.id)));
    const height = useAvailableDashboardHeight();
    const scroller = useRef<HTMLDivElement>(null);
    const [compact, setCompact] = useState(false);
    useLayoutEffect(() => {
        const content = scroller.current;
        if (!content) {return undefined;}
        const observer = new ResizeObserver(([entry]) => setCompact(entry.contentRect.width < 840));
        observer.observe(content);
        return () => observer.disconnect();
    }, []);
    const { shown, more } = sectionChoices(tab.sections, section, compact ? 3 : 6);
    const sectionStrip = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const strip = sectionStrip.current;
        const active = strip?.querySelector<HTMLElement>('[aria-checked="true"]');
        if (strip && active && strip.scrollWidth > strip.clientWidth) {
            strip.scrollLeft += active.getBoundingClientRect().left - strip.getBoundingClientRect().left
                - (strip.clientWidth - active.offsetWidth) / 2;
        }
    }, [tab, section, compact]);
    const opener = useRef<string>();
    const prepare = useMemo(() => scopedSearch(route.scope, section.id), [route.scope, section.id]);
    // Link preferences never change the search inputs or invalidate the current readings.
    const sourceSection = original.tabs.find(t => t.id === tab.id)?.sections.find(s => s.id === section.id) ?? section;
    const sourcePanel = sourceSection.panels.find(p => p.id === panel?.id);
    const results = useCommandCenterSearch(sourceSection.panels, timeRange, revision, sourcePanel, detail, prepare);
    const drilldown = useCenterDrilldown(detail, timeRange, revision, prepare);
    const [selected, setSelected] = useState<Record<string, string>>({});
    const views: Views = {
        get(item) {
            const availableViews = perspectives(item);
            if (!availableViews.length) {return '';}
            const id = panelKey(route, item);
            let saved = selected[id];
            if (!saved && getCurrentSplunkUsername()) {
                try {saved = localStorage.getItem(userScopedStorageKey(`zta.view.${id}`)) ?? '';} catch { /* Session only. */ }
            }
            const candidate = item === panel && route.perspective ? route.perspective : saved;
            return availableViews.includes(candidate) ? candidate : availableViews[0];
        },
        set(item, value) {
            const id = panelKey(route, item);
            setSelected(current => ({ ...current, [id]: value }));
            if (getCurrentSplunkUsername()) {
                try {localStorage.setItem(userScopedStorageKey(`zta.view.${id}`), value);} catch { /* Session only. */ }
            }
            if (panel === item) {navigate({ ...route, perspective: value }, true);}
        },
        focus(item, start, end) {
            opener.current = `cc-card-${item.id}`;
            navigate({ ...route, panel: item, detail: undefined, perspective: views.get(item),
                range: { earliest: String(Math.floor(start)), latest: String(Math.floor(end)) } });
            window.history.replaceState({ ...window.history.state, ccInterval: true }, '');
        },
    };
    // Share one scoped drilldown across visible device charts. KPI readings
    // continue to use the parent results, even when the lens changes.
    const showDevices = center.id === 'zta' && !detail && (panel ? [panel] : section.panels)
        .some(item => !item.summaryOnly && views.get(item) === 'By device');
    views.device = useCenterDrilldown(showDevices ? deviceSearch : undefined, timeRange, revision, prepare);
    const panelResult = (item: CenterPanel) =>
        views.device && views.get(item) === 'By device' ? views.device : results[item.id];
    const inspecting = drilldown ?? (panel && panelResult(panel));
    const visible = inspecting ? [inspecting] : Object.values(results);
    const Icon = pillarIcons[center.id];

    useEffect(() => {
        if (restoreTheme) {clearThemeReloadSettings(center.id);}
    }, [restoreTheme, center.id]);

    const restoreOpener = () => {
        if (opener.current) {
            const origin = document.getElementById(opener.current);
            const control = opener.current === 'cc-related' ? origin?.querySelector<HTMLElement>('button') : origin;
            (control?.querySelector<HTMLElement>('.cc-plot[role="button"]') ?? control ?? scroller.current)?.focus();
        }
    };
    const inDetail = Boolean(inspecting);
    useLayoutEffect(() => {
        document.getElementById(`cc-tab-${tab.id}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (!inDetail && !opener.current) {scroller.current?.scrollTo(0, 0);}
        if (inDetail) {
            if (!opener.current) {
                opener.current = panel ? `cc-${panel.summaryOnly ? 'kpi' : 'link'}-${panel.id}` : 'cc-related';
            }
            document.getElementById('cc-investigation-title')?.focus({ preventScroll: true });
        } else if (opener.current) {
            restoreOpener();
            opener.current = undefined;
        }
    }, [tab.id, section.id, panel?.id, inDetail]);

    const contextualTitle = (item: CenterPanel) => {
        const mode = center.id === 'zta' && views.get(item);
        return mode ? [item.title, mode, timeRange.label].join(' · ') : item.title;
    };
    const assistantPanels = section.panels.flatMap(item => {
        const spl = panelResult(item)?.spl;
        return spl && !detail && (!panel || panel === item)
            ? [{ id: panelKey(route, item), title: contextualTitle(item), section: tab.title, spl }] : [];
    });
    if (detail && drilldown?.spl) {
        assistantPanels.push({
            id: detail, title: [drilldown.record?.searchName ?? tab.title,
                panel && center.id === 'zta' ? views.get(panel) : ''].filter(Boolean).join(' · '),
            section: tab.title, spl: drilldown.spl,
        });
    }
    const reveal = (id: string) => {
        const target = section.panels.find(item => panelKey(route, item) === id);
        if (!target && id !== detail) {return false;}
        const element = document.getElementById(inspecting ? 'cc-investigation-title' : `cc-card-${target?.id}`)
            ?? document.getElementById(`cc-kpi-${target?.id}`);
        element?.scrollIntoView({ block: 'nearest' });
        element?.focus({ preventScroll: true });
        return Boolean(element);
    };
    const changeTab = (id?: string) => {
        const next = center.tabs.find(item => item.id === id);
        if (!next || (next === tab && !inspecting)) {return;}
        opener.current = undefined;
        navigate({ tab: next, section: next.sections[0], range: timeRange });
    };
    const changeSection = (id: string) => {
        const next = tab.sections.find(item => item.id === id);
        if (next) {
            opener.current = undefined;
            navigate({ tab, section: next, range: timeRange });
        }
    };
    const pivot: Pivot = (key, value, trigger) => {
        const target = {
            issue: 'mod_selected_issue_detail', client: 'mod_client_activity_7d',
            readinessSite: 'score_per_site', verdict: 'secure_networking_sse_security_event_detail',
        }[key];
        const next = section.panels.find(item => item.id === target);
        if (next) {
            if (!inspecting) {opener.current = trigger.closest('article')?.id;}
            if (panel === next) {document.getElementById('cc-investigation-title')?.focus();}
            navigate({ ...route, panel: next, detail: undefined, scope: { ...route.scope, [key]: value } }, !!inspecting);
        }
    };
    const updateLinks = (ids: string[], next?: string) => {
        if (!panel || !getCurrentSplunkUsername()) {return false;}
        try {
            localStorage.setItem(userScopedStorageKey('zta.links.' + panelKey(route, panel)), JSON.stringify(ids));
        } catch {return false;}
        const updated = personalize(original, choices);
        const newRoute = readRoute(updated, window.location.search);
        setCenter(updated);
        navigate({ ...newRoute, detail: next }, true);
        return true;
    };
    const changeDetail = (id?: string) => navigate({ ...route, detail: id }, Boolean(inspecting));
    return (
        <div className="scd-assistant-layout" style={{ height: height ?? '100vh' }}>
            <main className="cc-center" data-center={center.id} aria-label={`${center.title} Command Center`}>
                <header className="cc-header">
                    <div className="cc-row">
                        <div className="cc-brand">
                            <Icon size={26} aria-hidden="true" />
                            <div>
                                <span className="cc-eyebrow">Command Center</span>
                                <Heading level={1}>{center.title}</Heading>
                            </div>
                        </div>
                        <div className="cc-actions">
                            <TimeRangeControl range={timeRange}
                                onChange={range => navigate({ ...route, range }, true)} />
                            <AskAi showLabel context={center.id === 'zta' && section.id !== 'overview' ? [center.title, tab.label, section.label].join(' · ') : `${center.title} · ${tab.label}`} contextId={`center-${center.id}`}
                                dock={investigationDock ?? dock} range={timeRange} panels={assistantPanels}
                                onReady={setAssistantReady} onSessionChange={setAssistantActive} tileRequest={askRequest}
                                onReveal={reveal} />
                            <Button label="Refresh results" hideLabel appearance="subtle"
                                icon={<RefreshCw aria-hidden="true" />} onClick={() => setRevision(count => count + 1)} />
                            <WorkspaceThemeToggle assistantActive={assistantActive} restoreFocus={restoreTheme}
                                reload={() => reloadWithTheme(center.id, timeRange, 0)} onError={setThemeError} />
                        </div>
                    </div>
                    {themeError && <Message type="error">{themeError}</Message>}
                    <div className="cc-tabs">
                        <TabBar aria-label={`${center.title} views`} activeTabId={tab.id} autoActivate={false}
                            onChange={(_e, data) => changeTab(data.selectedTabId)}>
                            {center.tabs.map(item => (
                                <TabBar.Tab key={item.id} tabId={item.id} id={`cc-tab-${item.id}`}
                                    aria-labelledby={`cc-label-${item.id}`} ariaControls="cc-content"
                                    label={<span id={`cc-label-${item.id}`}>{item.label}</span>} />
                            ))}
                        </TabBar>
                    </div>
                </header>
                <div id="cc-content" ref={scroller} className="cc-content" tabIndex={0} role="tabpanel"
                    aria-labelledby={`cc-tab-${tab.id}`}>
                    <div className="cc-row cc-intro">
                        {tab.sections.length > 1 && (
                            <div className="cc-section-group">
                                <div className="cc-subtabs" ref={sectionStrip}>
                                    <OneCdRadioBar ariaLabel={tab.title} value={section.id}
                                        options={shown.map(item => ({ label: item.label, value: item.id }))}
                                        onChange={changeSection} />
                                </div>
                                {more.length > 0 && <Dropdown toggle={<Button appearance="secondary" label="More sections" />}>
                                    <Menu>{more.map(item => <Menu.Item key={item.id} onClick={() => changeSection(item.id)}>
                                        {item.label}
                                    </Menu.Item>)}</Menu>
                                </Dropdown>}
                            </div>
                        )}
                        {tab.sections.length === 1 && center.id !== 'zta' && <p>{tab.description}</p>}
                        {center.id === 'zta' && <ZtaGuide center={center} tab={tab} section={section}
                            visit={(target, view) => navigate({ tab: target, section: view, range: timeRange })} />}
                        <RelatedViews center={center} route={route} />
                        <Progress pending={visible.filter(item => item.loading).length}
                            errors={visible.filter(item => item.error).length} />
                    </div>
                    <ScopeControls key={`${tab.id}.${section.id}`} route={route}
                        apply={scope => navigate({ ...route, scope }, true)} />
                    {section.panels.every(item => results[item.id]) && (
                        <>
                            {section.relatedIds && (
                                <div id="cc-related" tabIndex={-1}>
                                    <InvestigationSelector ids={section.relatedIds} onChange={changeDetail} />
                                </div>
                            )}
                            <Overview key={`${tab.id}.${section.id}`} panels={section.panels} results={results} range={timeRange}
                                zta={center.id === 'zta' ? { revision, prepare, views } : undefined}
                                pivot={pivot} inspect={(item, id, target) => {
                                    opener.current = id;
                                    navigate({ ...route, panel: item, detail: target,
                                        perspective: center.id === 'zta' ? views.get(item) : undefined });
                                }}
                                ask={assistantReady ? (item, trigger) => setAskRequest({ id: panelKey(route, item), trigger }) : undefined} />
                        </>
                    )}
                    {inspecting && (
                        <Investigation views={center.id === 'zta' ? views : undefined} route={route} result={inspecting} rangeLabel={timeRange.label}
                            zta={center.id === 'zta' ? {
                                parent: detail && panel?.metric && results[panel.id] ? reading(panel, results[panel.id]) : undefined,
                                choices, setDock: setInvestigationDock, updateLinks: panel ? updateLinks : undefined,
                                defaults: sourcePanel?.drilldownIds ?? [],
                                ask: assistantReady && assistantPanels.length && inspecting.spl
                                    ? trigger => setAskRequest({ id: assistantPanels[0].id, trigger }) : undefined,
                            } : undefined}
                            onChange={changeDetail} onBack={close} returnFocus={restoreOpener} pivot={pivot} />
                    )}
                </div>
            </main>
            <div ref={setDock} className="scd-assistant-slot" />
        </div>
    );
}
