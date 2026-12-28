import React, { useEffect, useRef, useState } from 'react';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import Link from '@splunk/react-ui/Link';
import { addLeadingSearchCommand } from '@splunk/splunk-utils/search';
import { SplViewer } from '@/common/components/SplViewer';
import { splunkSearchAppUrl } from '@/common/lib/splunkSearchUrl';
import { runSearch } from '@/common/services/splunkSearchService';
import { Row, Stack } from './surfaces';
import { type Analysis, query, summarize, week } from './behavior';

const labels = {
    compare: 'Historical comparison',
    anomaly: 'Anomaly check · DensityFunction',
    forecast: 'Forecast · Daily cycle',
    saved: 'Apply saved model',
};

export default function AnalysisCard({ choice }: { choice: Analysis }) {
    const [result, setResult] = useState('');
    const [running, setRunning] = useState(false);
    const request = useRef<AbortController>();
    useEffect(() => () => request.current?.abort(), []);
    const range = choice.mode === 'saved' ? { earliest: '-1h@h', latest: '@h' } : week;
    const spl = query(choice);
    const canCompare = choice.mode === 'forecast' || choice.mode === 'anomaly';
    const fallback = canCompare ? query({ metric: choice.metric, mode: 'compare' }) : '';
    async function run() {
        if (request.current) {return;}
        const controller = new AbortController();
        request.current = controller;
        setRunning(true);
        setResult('');
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]);
        async function evaluate(method: Analysis) {
            try {
                const response = await runSearch({
                    spl: query(method), earliestTime: range.earliest, latestTime: range.latest,
                    count: 2, signal, tag: 'ask_ai_history',
                });
                const rows = response.results as Array<Record<string, unknown>>;
                return { text: summarize(method, rows), hours: Number(rows[0]?.hours) };
            } catch {
                return undefined;
            }
        }
        let summary: string | undefined;
        if (canCompare) {
            // Splunk predict fails on an empty series. Check coverage first and
            // reuse this result if the model cannot produce a usable estimate.
            const baseline = await evaluate({ metric: choice.metric, mode: 'compare' });
            if (baseline?.text && !signal.aborted) {
                const sparse = choice.mode === 'forecast' && baseline.hours !== 167;
                if (!sparse) {summary = (await evaluate(choice))?.text;}
                const reason = sparse ? 'Forecast needs 168 consecutive hours.' : `${labels[choice.mode]} unavailable.`;
                if (!summary) {summary = `${reason} Historical comparison instead · ${baseline.text}`;}
            }
        } else {
            summary = (await evaluate(choice))?.text;
        }
        if (!controller.signal.aborted) {
            setResult(signal.aborted ? 'Search timed out. Try again.' : summary || (choice.mode === 'saved'
                ? 'Unable to score all sensors. Check model access and temperature data in Search.'
                : 'No reliable result. Check search access and coverage in Search. We need the last complete hour and at least 120 prior hourly samples.'));
            setRunning(false);
            request.current = undefined;
        }
    }
    return <Stack>
        <strong>{labels[choice.mode]}</strong>
        {choice.mode === 'anomaly' && <small>Fits a normal distribution without saving a model.</small>}
        {canCompare && <small>Checks coverage first. If unavailable, shows a percentile comparison.</small>}
        <CollapsiblePanel title="Review analysis SPL" appearance="subtle" inset={false}>
            <SplViewer label="Analysis SPL" spl={spl} externalActions
                searchUrl={splunkSearchAppUrl(addLeadingSearchCommand(spl), range, 'splunk-cisco-dashboards')} />
            {fallback && <><strong>Coverage check and fallback</strong><SplViewer label="Fallback SPL" spl={fallback} externalActions
                searchUrl={splunkSearchAppUrl(addLeadingSearchCommand(fallback), range, 'splunk-cisco-dashboards')} /></>}
        </CollapsiblePanel>
        <Row>
            <Button appearance="primary" disabled={running} label={result ? 'Run again' : 'Run analysis'} onClick={() => {void run();}} />
            <Link appearance="standalone" openInNewContext to={splunkSearchAppUrl(addLeadingSearchCommand(spl), range, 'splunk-cisco-dashboards')}>Open in Search</Link>
        </Row>
        <div role="status">{running ? 'Checking history in Splunk…' : result}</div>
    </Stack>;
}
