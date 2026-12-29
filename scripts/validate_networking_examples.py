#!/usr/bin/env python3
"""Check networking examples locally, or run transient cases on Forge with --live.

Use the shipped SPL after replacing its event selector with generated records.
No events, lookups or catalog entries are written to Splunk.
"""
import argparse
import json
import re

from format_searchbase_conf import COMPLETE_RESULT_ORDER, DC_BUCKET_ORDER, SEQUENCE_ORDER
from generate_dc_networking_content import DEFAULT, SEARCHES
from validate_dc_networking_live import LabClient, ephemeral_fixture
from validate_operational_search_surfaces import UNSAFE_RE, load_conf


def check_catalogue(catalogue):
    # Guard the formatter's named ordering contracts. A second unlimited sort
    # or a changed consumer must be reviewed instead of inheriting an exception.
    for key in DC_BUCKET_ORDER | SEQUENCE_ORDER | COMPLETE_RESULT_ORDER.keys():
        query = catalogue[key]['search']
        orders = re.findall(r'\|\s*sort\s+(?![1-9]\d*\s)[^|]+', query, re.I)
        assert len(orders) == 1, key
        if key in COMPLETE_RESULT_ORDER:
            assert orders[0].strip() == COMPLETE_RESULT_ORDER[key], key
        elif key in DC_BUCKET_ORDER:
            assert query.endswith('as Metric by Bucket\n| eval _time=Bucket\n| sort 0 _time\n| table _time Metric'), key
        else:
            assert re.search(r'\| sort 0 _time [^|]+\| streamstats ', query), key

    for key, example in catalogue.items():
        if not key.startswith('network_cc_'):
            continue
        assert example['dispatch_context'] == 'splunk-cisco-dashboards', key
        assert example['dispatch_context_force'] == '1' and example['search_hidden'] == '0', key
        assert all(example.get(name) for name in (
            'description', 'solution', 'related_info', 'tags', 'execution_plan', 'explanation')), key
        assert not UNSAFE_RE.search(example['search']), key
        assert re.match(r'^`index_\w+` ', example['search']), key
    for key, record in SEARCHES.items():
        query = catalogue['dc_workspace_' + key]['search']
        assert query == record['query'], key
        assert not re.search(r'\| sort 1000 [^\n]+\n\| (?:eval [^\n]+\| )?stats ', query), key
    assert 'ACI' in catalogue['dc_workspace_aci_faults']['tags'].split(',')
    assert 'ACI' not in catalogue['dc_workspace_nd_anomalies']['tags'].split(',')


def check_live_examples(catalogue, client):
    def run(key, rows):
        query = catalogue[key]['search']
        assert not UNSAFE_RE.search(query)
        # Use the same newest-first order as historical searches.
        ordered = sorted(rows, key=lambda row: row['event_time'], reverse=True)
        fixture = ephemeral_fixture(query, ordered)
        if any('payload_json' in row for row in rows):
            fixture = fixture.replace('| fields - fixture row', '| eval _raw=payload_json | fields - fixture row payload_json')
        results, messages = client.search(fixture)
        assert not [m for m in messages if m.get('type') in ('WARN', 'ERROR', 'FATAL')], (key, messages)
        print(key, len(results), flush=True)
        return results

    # Keep array values, omit missing measurements, and never mix tied polls.
    node = dict(event_time=100, sourcetype='cisco:dc:hyperfabric:inventory',
                account='test', fabric_id='a', vendor=dict(nodeId='n', roles=['LEAF', 'SERVER']))
    assert run('dc_workspace_hf_nodes', [node])[0]['Roles'] == 'LEAF, SERVER'
    app = dict(event_time=100, cisco_catalyst_host='a', id='app', name='example',
               networkApplications=[dict(trafficClass='DATA'), dict(trafficClass='VOICE')])
    assert run('network_catalyst_application_inventory', [app])[0]['traffic_classes'] == 'DATA, VOICE'
    switch = dict(event_time=100, account='test', resource_id='s',
                  vendor=dict(displayValues=['switch', 'ignored'], cpuUsage=40))
    newer = dict(switch, event_time=101, vendor=dict(displayValues=['new'], memoryUsage=60))
    result = run('dc_workspace_san_health', [switch, newer])[0]
    assert result['Device'] == 'new' and result['MemoryPct'] == '60' and not result.get('CpuPct'), result
    result = run('dc_workspace_san_health', [switch, dict(newer, event_time=100)])[0]
    assert (result['Device'], result.get('CpuPct'), result.get('MemoryPct')) in {
        ('switch', '40', None), ('new', None, '60')}, result

    signal = dict(event_time=100, nd_host='one', anomalyId='a', fabricName='a',
                  severity='major', expired='false', cleared='false')
    for flag in ('cleared', 'expired'):
        closed = dict(signal, **{flag: 'true'})
        for pair in ([signal, closed], [closed, signal]):
            assert not run('dc_workspace_nd_anomalies', pair)
        assert len(run('dc_workspace_nd_anomalies', [closed, dict(signal, event_time=101)])) == 1

    fault = dict(event_time=100, sourcetype='cisco:dc:aci:class', component='faultInst',
                 apic_host='a', dn='uni/tn-demo', code='F1', severity='critical', vendor_severity='major')
    rows = [fault, dict(fault, code='F2'), dict(fault, code='F3'), dict(fault, apic_host='b'),
            dict(fault, event_time=102, lc='cleared'), dict(fault, code='F2', event_time=101)]
    result = run('dc_workspace_aci_faults', rows)
    assert sorted(r['Signal'] for r in result) == ['F1', 'F2', 'F3'], result
    assert all(r['Severity'] == 'major' for r in result), result
    assert len(run('network_aci_recent_faults_table', rows)) == 3

    issue = dict(event_time=100, cisco_catalyst_host='a', IssueID='1',
                 IssueStatus='active', IssuePriority='P1')
    rows = [issue, dict(issue, event_time=101, IssueStatus='resolved'),
            dict(issue, cisco_catalyst_host='b'), dict(issue, IssueID='2', IssuePriority='P2')]
    result = run('catalyst_center_exec_issue_summary', rows)[0]
    assert (result['Total'], result['Open'], result['Resolved']) == ('3', '2', '1'), result
    result = run('catalyst_center_open_issues_by_priority_p1_p4', rows)[0]
    assert (result['p1'], result['p2']) == ('1', '1'), result

    session = dict(event_time=100, device_id='edge', vmanage_host='a', state='down',
                   site_name='peer', collection_time=100,
                   **{'vdevice-dataKey': 'one', 'local-color': 'blue', 'system-ip': 'remote'})
    up = dict(session, event_time=101, collection_time=101, state='up')
    result = run('network_sdwan_realtime_bfd_site_health',
                 [session, up, up, dict(up, state='admin-down', **{'vdevice-dataKey': 'two'})])[0]
    assert (result['site_name'], result['up_sessions'], result['other_sessions'],
            result['non_up_sessions']) == ('Unreported', '1', '1', '0'), result

    # A poll without a session ID still supersedes earlier collections.
    missing = dict(up, collection_time=102, event_time=102, **{'vdevice-dataKey': None})
    assert not run('network_sdwan_realtime_bfd_site_health', [session, up, missing])
    ports = [dict(event_time=100, **{'event.hw.type': 'network', 'event.host.name': 'server',
             'event.Name': name, 'event.hw.network.port.role': 'data',
             'event.hw.errors_network_receive_crc-Sum': value})
             for name, value in [('p1', 'null'), ('p2', 56), ('p3', 0), ('p4', 4), ('p5', None)]]
    ranked = run('secure_networking_intersight_network_port_health', ports)
    assert [r['Port'] for r in ranked] == ['p2', 'p4', 'p3', 'p1', 'p5'], ranked

    endpoint = dict(event_time=100, index='test', ise_host='one',
                    Calling_Station_ID='00:11:22:33:44:55', log_type='Passed_Authentications')
    failed = dict(endpoint, event_time=102, log_type='Failed_Attempts')
    result = run('network_cc_ise_endpoint_history', [endpoint, dict(endpoint, event_time=101, ise_host='two'),
                                                     failed, dict(endpoint, event_time=103),
                                                     dict(failed, ise_host='unknown')])
    assert len(result) == 1 and result[0]['PriorSuccess'].endswith(':40') and result[0]['LaterSuccess'].endswith(':43'), result

    metrics = [{'event_time': 100, 'metric_name:network.latency': 0.075}]
    assert float(run('secure_networking_thousandeyes_avg_latency', metrics)[0]['avg_latency_ms']) == 75

    def payload(value):
        return dict(event_time=100, nd_host='one', payload_json=json.dumps({'payload': value}))
    switch = dict(switchName='leaf-1', securityAdvisoriesCount=3)
    result = run('network_cc_nd_device_security',
                 [payload(switch), payload({'devices': [dict(switch, switchName='leaf-2')]})])
    assert sorted(r['Switch'] for r in result) == ['leaf-1', 'leaf-2'], result

    incomplete = payload(dict(switchName='leaf-1'))
    for pair in ([incomplete, payload(switch)], [payload(switch), incomplete]):
        assert run('network_cc_nd_device_security', pair)[0]['Advisories'] == '3'
    missing = run('network_cc_nd_device_security', [payload(switch), dict(incomplete, event_time=101)])
    assert len(missing) == 1 and not missing[0].get('Advisories'), missing

    change = {'details': {'new': [{'name': 'other', 'value': 'ignored'}, {'name': 'status', 'value': 'offline'}]}}
    result = run('secure_networking_meraki_availability_change_history',
                 [dict(event_time=100, serial='a', payload_json=json.dumps(change))])
    assert result[0]['Current Status'] == 'offline', result

    # Feeds can be quiet or unavailable in the lab. Exercise positive and negative states.
    link = dict(event_time=100, account='san', resource_type='congested_isl', resource_id='link')
    rows = [dict(link, vendor=dict(pTxWait=4, pTxUtil=12, ifName='fc1')),
            dict(link, resource_id='idle', vendor=dict(pTxWait=0))]
    result = run('network_cc_mds_tx_wait', rows)
    assert len(result) == 1 and result[0]['Interface'] == 'fc1', result
    result = run('network_cc_mds_isl', [dict(link, vendor=dict(ifName='fc2', maxTx=40)),
                                        dict(link, vendor=dict(ifName='fc3', maxTx=40))])
    assert len(result) == 2, result
    assert result[0]['PeakTx'] == '40', result

    audit = dict(event_time=100, account='fabric', fabric_id='a', sourcetype='cisco:dc:hyperfabric:audit',
                 vendor=dict(eventId='event', operation='update'))
    result = run('network_cc_hf_activity', [audit, audit])[0]
    assert result['Reports'] == '2' and result['EventIDs'] == '1', result
    notification = dict(event_time=100, sourcetype='cisco:dc:hyperfabric:notification', id='one', signature='update')
    assert run('network_cc_hf_activity', [notification])[0]['EventIDs'] == '1'
    application = dict(event_time=100, applicationName='app', cisco_catalyst_host='one', bytes=10, healthScore=80)
    result = run('network_cc_catalyst_applications', [application, dict(application, bytes=5, healthScore=65),
                                                        dict(application, healthScore=-1, bytes=-1)])[0]
    assert result['Samples'] == '2' and result['PeakReportedBytes'] == '10' and result['LowestHealth'] == '65', result
    advisory = dict(event_time=100, advisory_id='id', affected_type='edge', affected_id='edge1',
                    source='one', cisco_sdwan_manager='manager', affected_status='affected')
    result = run('network_cc_sdwan_advisory', [advisory, dict(advisory, event_time=101, cisco_sdwan_manager=None, record_state='resolved')])
    assert len(result) == 1 and result[0]['Exposure'] == 'Resolved', result
    api = dict(event_time=100, organizationId='one')
    result = run('network_cc_meraki_api', [api, dict(api, responseCode=429), dict(api, responseCode=500)])[0]
    assert (result['RateLimited'], result['ServerErrors'], result['Unknown']) == ('1', '1', '1'), result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--live', action='store_true', help='Run isolated examples on the pinned Forge lab')
    catalogue = load_conf(DEFAULT / 'searchbase.conf')
    check_catalogue(catalogue)
    if parser.parse_args().live:
        lab = LabClient()
        server = json.loads(lab.request('GET', '/services/server/info?output_mode=json'))
        if server['entry'][0]['content']['serverName'] != 'forge':
            raise RuntimeError('Refusing a different Splunk server')
        check_live_examples(catalogue, lab)
    print('Networking example checks passed.')
