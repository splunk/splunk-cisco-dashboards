import React, { useEffect, useRef, useState } from 'react';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import Link from '@splunk/react-ui/Link';
import { addLeadingSearchCommand } from '@splunk/splunk-utils/search';
import { SplSyntax } from '@/common/components/SplSyntax';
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
                return summarize(method, response.results as Array<Record<string, unknown>>);
            } catch {
                return undefined;
            }
        }
        let summary = await evaluate(choice);
        if (!summary && canCompare && !signal.aborted) {
            const comparison = await evaluate({ metric: choice.metric, mode: 'compare' });
            if (comparison) {summary = `${labels[choice.mode]} unavailable. Historical comparison instead · ${comparison}`;}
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
        {canCompare && <small>If unavailable, try a percentile comparison automatically.</small>}
        <CollapsiblePanel title="Review analysis SPL" appearance="subtle" inset={false}>
            <pre tabIndex={0}><code><SplSyntax spl={spl} /></code></pre>
            {fallback && <><strong>Fallback</strong><pre tabIndex={0}><code><SplSyntax spl={fallback} /></code></pre></>}
        </CollapsiblePanel>
        <Row>
            <Button appearance="primary" disabled={running} label={result ? 'Run again' : 'Run analysis'} onClick={() => {void run();}} />
            <Link appearance="standalone" openInNewContext to={splunkSearchAppUrl(addLeadingSearchCommand(spl), range, 'splunk-cisco-dashboards')}>Open in Search</Link>
        </Row>
        <div role="status">{running ? 'Checking history in Splunk…' : result}</div>
    </Stack>;
}
