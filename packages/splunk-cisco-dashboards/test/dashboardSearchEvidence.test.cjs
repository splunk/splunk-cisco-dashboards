const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../src/main/webapp/pages/dashboardbuilder/SearchBaseDataSource.jsx'), 'utf8');
const { resolveJobTime, projectFunc } = vm.runInNewContext(
    source.slice(source.indexOf('const resolveBound'), source.indexOf('class SearchBaseSearch')) +
        '\n({resolveJobTime, projectFunc})', {
        _: String, pick: require('lodash/pick'), deprecatedSearchMetas: [],
        DataSet: { fromJSONCols: (_, columns) => columns },
        moment: () => ({ add: () => ({ toISOString: () => '' }) }),
    },
);
test('resolve time bounds independently without passing unexpanded tokens', () => {
    const stanza = { dispatch_earliest_time: '-6h', dispatch_latest_time: '-1h' };
    const resolve = (earliest_time, latest_time, content = stanza) =>
        ({ ...resolveJobTime({ earliest_time, latest_time }, content) });
    assert.deepEqual(resolve('$time.earliest$', '$time.latest$'), { earliest_time: '-6h', latest_time: '-1h' });
    assert.deepEqual(resolve(0, 'now'), { earliest_time: 0, latest_time: 'now' });
    assert.deepEqual(resolve('-1d', ' '), { earliest_time: '-1d', latest_time: '-1h' });
    assert.deepEqual(resolve(null, undefined, { dispatch_earliest_time: '$unknown$' }),
        { earliest_time: '-24h@h', latest_time: 'now' });
});
const project = (result, job = {}) => projectFunc(result, {
    content: { dispatchState: 'DONE', resultCount: 0, ...job },
}, 'example', 'Verified empty');
test('partial results do not claim verified absence and preserve rows and warnings', () => {
    for (const message of ['Search results may be incomplete', 'Search peer is down', 'Subsearch truncated', 'Time limit reached']) {
        const warning = { type: 'WARN', text: message };
        const { meta } = project({ messages: [warning] }, { messages: { WARN: [message] } });
        assert.match(meta.statusMessage, /incomplete/);
        assert.equal(meta.serverLog.length, 1);
        assert.equal(meta.serverLog[0].message, message);
    }
    const result = project({ columns: [[123]] }, { resultCount: 1, messages: { WARN: ['Partial data'] } });
    assert.deepEqual(result.data, [[123]]);
    assert.match(result.meta.statusMessage, /incomplete/);
    assert.match(project({}, { isFinalized: '1' }).meta.statusMessage, /incomplete/);
    assert.equal(project({ warnings: ['Unrelated notice'] }).meta.statusMessage, 'Verified empty');
    assert.equal(project({ columns: [['Partial results']] }, { resultCount: 1 }).meta.statusMessage, '');
});

test('Studio can dispatch orphaned bounds while preserving picker, URL and event tokens', () => {
    const utils = fs.readFileSync(require.resolve('../src/main/webapp/pages/dashboardbuilder/dashboardTimeUtils.js'), 'utf8');
    const repair = vm.runInNewContext(utils.replaceAll('export const', 'const') + '\nrepairSearchbaseTimeQueryParameters', { URLSearchParams });
    const bounds = { earliest: '$time.earliest$', latest: '$time.latest$', span: '5m' };
    const ds = { type: 'ds.searchbase', options: { queryParameters: bounds } };
    const source = { dataSources: { a: ds } };
    const fixed = repair(source);
    assert.deepEqual({ ...fixed.dataSources.a.options.queryParameters }, { span: '5m' });
    assert.equal(repair(fixed), fixed);
    assert.equal(bounds.earliest, '$time.earliest$');
    assert.equal(repair(source, new URLSearchParams('form.time=-1d')), source);
    const dynamic = { ...source, visualizations: { panel: { eventHandlers: [{}] } } };
    assert.equal(repair(dynamic), dynamic);
    const picker = { ...source, inputs: { input: { type: 'input.timerange', options: { token: 'time' } } } };
    assert.equal(repair(picker), picker);
    const legacy = { ...picker, dataSources: { a: { ...ds, options: { queryParameters: { earliest: '$global_time.earliest$', latest: 'now', span: '1h' } } } } };
    assert.deepEqual({ ...repair(legacy).dataSources.a.options.queryParameters }, { earliest: '$time.earliest$', latest: 'now', span: '1h' });
});

test('Studio receives a terminal error only for unverified empty results or failed jobs', () => {
    const callback = source.slice(source.indexOf('    combineResultCallback ='), source.indexOf('    fetchPredicate ='));
    const combine = vm.runInNewContext('new (class { ' + callback + ' })().combineResultCallback()', {
        isRealTimeProgress: () => false, projectFunc,
    });
    const job = { content: { dispatchState: 'DONE', resultCount: 0, messages: { WARN: ['Partial results'] } } };
    assert.throws(() => combine({}, job), /incomplete/);
    assert.throws(() => combine({}, { content: { dispatchState: 'FAILED' } }), /did not complete/);
    assert.equal(combine({}, { content: { dispatchState: 'DONE', resultCount: 0 } }).meta.incomplete, false);
    job.content.resultCount = 1;
    assert.equal(combine({ columns: [[731]] }, job).data[0][0], 731);
});
