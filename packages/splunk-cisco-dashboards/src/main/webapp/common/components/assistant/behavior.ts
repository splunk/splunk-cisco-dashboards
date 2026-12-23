// Only reviewed templates reach dispatch. Never interpolate question, tile or model text.
const metrics = {
    aci: {
        matches: /\baci\b.*fault|fault.*\baci\b|faultInst/i,
        name: 'distinct ACI faults observed per hour',
        spl: '`index_dc` (sourcetype="cisco:dc:aci:health" OR (sourcetype="cisco:dc:aci:class" component IN ("faultInst","faultDelegate"))) code=* code!="null" dn=* severity IN ("critical","major","minor","warning")\n| eval fault=coalesce(apic_host,fabricName,host)."|".dn."|".code\n| timechart span=1h dc(fault) AS Value count AS samples',
    },
    ise: {
        matches: /\bise\b.*(auth|fail)|auth.*\bise\b|cisco:ise:syslog/i,
        name: 'ISE authentication failure rate',
        spl: '`index_identity` sourcetype="cisco:ise:syslog" log_type IN ("Failed_Attempts","Passed_Authentications")\n| timechart span=1h count AS samples count(eval(log_type="Failed_Attempts")) AS failures\n| eval Value=100*failures/samples',
    },
    wan: {
        matches: /packet loss|loss_percentage|tunnelhealth|wan.*loss/i,
        name: 'average WAN packet loss',
        spl: '`index_sdwan` sourcetype="cisco:sdwan:tunnelhealth" loss_percentage>=0 loss_percentage<=100\n| timechart span=1h avg(loss_percentage) AS Value count(loss_percentage) AS samples',
    },
};
type Metric = keyof typeof metrics;
type Mode = 'compare' | 'anomaly' | 'forecast';
export type Analysis = { metric: Metric; mode: Mode } | { metric: 'spaces'; mode: 'saved' };
export const week = { earliest: '-168h@h', latest: '@h' };
const prompts = {
    compare: 'Compare the last hour with the past week for',
    anomaly: 'Is the last hour unusual for',
    forecast: 'Forecast the current hour for',
};
export function topic(...contexts: (string | undefined)[]) {
    for (const text of contexts) {
        if (text) {
            const key = (Object.keys(metrics) as Metric[]).find(k => metrics[k].matches.test(text));
            if (key) {return key;}
        }
    }
    return undefined;
}
export function suggestion(metric: Metric, mode: Mode) {
    return `${prompts[mode]} ${metrics[metric].name}${mode === 'anomaly' ? '?' : '.'}`;
}
export function plan(question: string, context?: Metric): Analysis | undefined {
    if (/^(?:draft|write|find|explain|show me the spl)|\bspl\b|[`|=]/i.test(question)) {return undefined;}
    if (/^check spaces temperature with my saved model[.?]?$/i.test(question)) {
        return { metric: 'spaces', mode: 'saved' };
    }
    const metric = topic(question) ?? (/^((is|was) (this|it|that)|forecast (it|this)|compare (it|this)|what about (it|this))\b/i.test(question) ? context : undefined);
    if (!metric) {return undefined;}
    const mode = (Object.keys(prompts) as Mode[]).find(k => suggestion(metric, k) === question);
    if (mode) {return { metric, mode };}
    // Leave custom filters and breakdowns in the regular drafting flow.
    if (/\b(by|for|only|at|since|yesterday|tomorrow|next|today|last|past|sites*|fabrics*|tenants*|devices*|transports*|critical|major|minor|warning|daily|monthly|weekly)\b|\d/i.test(question)) {return undefined;}
    if (/\b(forecast|predict)\b/i.test(question)) {return { metric, mode: 'forecast' };}
    if (/\b(unusual|abnormal|normal|anomal(?:ous|y|ies)|outliers?)\b/i.test(question)) {return { metric, mode: 'anomaly' };}
    if (/\b(baseline|historical average|compare.*history)\b/i.test(question)) {return { metric, mode: 'compare' };}
    return undefined;
}

export function description(choice: Analysis) {
    if (choice.mode === 'saved') {return 'Score the last complete hour of Cisco Spaces temperatures with your saved spaces_temperature_density_model.';}
    return `Hourly history · ${metrics[choice.metric].name}. All sources in this app’s index macro, across 168 complete hours. Tile filters and chat clues do not restrict this search.`;
}
export function query(choice: Analysis) {
    if (choice.mode === 'saved') {
        return '`index_spaces` sourcetype="cisco:spaces:firehose" eventType="IOT_TELEMETRY"\n' +
            '| rename "iotTelemetry.deviceInfo.deviceName" as sensor_name "iotTelemetry.temperature.temperatureInCelsius" as temp_c\n' +
            '| bin _time span=1h\n| stats avg(temp_c) as temp_c by _time sensor_name\n' +
            '| eval day_type=if(tonumber(strftime(_time,"%u"))>=6,"Weekend","Weekday"), slot=sensor_name." ".day_type." ".strftime(_time,"%H").":00"\n' +
            '| apply user:spaces_temperature_density_model\n| stats count as total count("IsOutlier(temp_c)") as scored sum("IsOutlier(temp_c)") as unusual';
    }
    const base = `${metrics[choice.metric].spl}
| addinfo
| eval Value=if(samples>0,Value,null()), prior=if(_time<info_max_time-3600,Value,null())
| eventstats count(prior) AS hours avg(prior) AS average perc5(prior) AS low perc95(prior) AS high max(eval(if(_time=info_max_time-3600,Value,null()))) AS observed
| where hours>=120 AND isnotnull(observed)`;
    if (choice.mode === 'forecast') {
        return `${base}
| where hours=167
| predict Value as Forecast algorithm=LLP5 period=24 holdback=1 future_timespan=2
| sort 2 - _time
| table _time Value Forecast "lower95(Forecast)" "upper95(Forecast)"`;
    }
    if (choice.mode === 'anomaly') {
        return `${base}
| where isnotnull(prior)
| fit DensityFunction Value dist=norm threshold=0.05
| head 1
| eval lower=tonumber(mvindex(split(mvindex(BoundaryRanges,0),":"),1)), upper=tonumber(mvindex(split(mvindex(BoundaryRanges,1),":"),0))
| table observed hours average low high lower upper`;
    }
    return `${base}\n| head 1\n| table observed hours average low high`;
}

type RecordRow = Record<string, unknown>;
function number(row: RecordRow, field: string) {
    const raw = row[field];
    return (typeof raw === 'string' && raw.trim()) || typeof raw === 'number' ? Number(raw) : NaN;
}
export function summarize(choice: Analysis, rows: RecordRow[]) {
    const [row, held] = rows;
    if (!row) {return undefined;}
    if (choice.mode === 'saved') {
        const scored = number(row, 'scored');
        const unusual = number(row, 'unusual');
        if (!(scored > 0 && unusual >= 0 && unusual <= scored && scored === number(row, 'total'))) {return undefined;}
        return `Saved model flagged ${unusual} of ${scored} sensor averages.`;
    }
    const ceiling = choice.metric === 'aci' ? Infinity : 100;
    const fmt = (value: number) => `${Number(value.toFixed(3))}${choice.metric === 'aci' ? '' : '%'}`;
    if (choice.mode === 'forecast') {
        if (!held || Number.isFinite(number(row, 'Value'))) {return undefined;}
        const values = [number(row, 'Forecast'), number(row, 'lower95(Forecast)'), number(row, 'upper95(Forecast)'), number(held, 'Forecast'), number(held, 'Value')];
        if (!values.every(Number.isFinite)) {return undefined;}
        const [estimate, low, high, expected, actual] = values;
        if (estimate < 0 || estimate > ceiling || expected < 0 || expected > ceiling || low > estimate || high < estimate) {return undefined;}
        return `Current hour estimate ${fmt(estimate)} (95% interval ${fmt(Math.max(0, low))} to ${fmt(Math.min(ceiling, high))}). Last hour check · predicted ${fmt(expected)}, observed ${fmt(actual)}.`;
    }
    const observed = number(row, 'observed');
    const average = number(row, 'average');
    const hours = number(row, 'hours');
    const ml = choice.mode === 'anomaly';
    const low = number(row, ml ? 'lower' : 'low');
    const high = number(row, ml ? 'upper' : 'high');
    if (![observed, average, hours, low, high].every(Number.isFinite) || hours < 120 || high < low || high < 0 || low > ceiling) {return undefined;}
    let position = 'within';
    if (observed < low) {position = 'below';}
    if (observed > high) {position = 'above';}
    return `Last hour ${fmt(observed)} · ${position} the ${ml ? 'fitted 95%' : 'historical 5th–95th percentile'} range of ${fmt(Math.max(0, low))} to ${fmt(Math.min(ceiling, high))}. Average ${fmt(average)} across ${hours} of 167 prior hours.`;
}
