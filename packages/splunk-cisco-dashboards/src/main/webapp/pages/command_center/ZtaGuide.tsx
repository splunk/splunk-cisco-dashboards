import React, { useRef, useState } from 'react';
import BookOpen from '@splunk/react-icons/BookOpen';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import Modal from '@splunk/react-ui/Modal';
import { references, type Center, type CenterTab, type CenterSection } from './catalog';

const guides: Record<string, [string, string, string, string, string, string]> = {
    'sn_zta_posture.overview': [
        'Start here to see whether people can sign in, reach protected apps and work remotely.',
        'Compare authentication volume with connection failures. A quiet source can make an unhealthy environment look calm.',
        'Check the number of sign-ins|Compare ISE, VPN and MFA outcomes|Follow the unusual signal to its domain',
        'Cisco ISE, Duo, secure access and VPN telemetry',
        'sn_zta_authentication_policy_enforcement', 'overview',
    ],
    'sn_zta_authentication_policy_enforcement.overview': [
        'Can people sign in to the network? This view separates occasional mistakes from a problem affecting many users or devices.',
        'Read the failure rate alongside the number of attempts. A single failure in one attempt produces a 100% spike. Check for repeated failures on the same device.',
        'Check the overall rate and sample size|Find the devices with the most failures|Compare applications and authentication methods|Check failure evidence before changing policy',
        'Cisco ISE, RADIUS, RadSec and Duo authentication events',
        'sn_zta_authentication_policy_enforcement', 'failures',
    ],
    'sn_zta_authentication_policy_enforcement.wireless': [
        'Find wireless devices whose identity needs a closer look before you trust them.',
        'An unfamiliar endpoint may simply lack a matching identity record. Compare the network, location and identity source.',
        'Check the review count|Find the affected SSID and location|Match the endpoint to recent sign-ins',
        'Wireless endpoint inventory and ISE identity records',
        'sn_zta_authentication_policy_enforcement', 'failures',
    ],
    'sn_zta_authentication_policy_enforcement.failures': [
        'Narrow a sign-in problem to a reason, device or time of day.',
        'Look for the same reason across several access devices. A cluster on one device suggests a different starting point.',
        'Start with the most frequent reason|Compare network access servers|Match the timing with recent changes',
        'Cisco ISE authentication logs',
        'sn_zta_authentication_policy_enforcement', 'overview',
    ],
    'sn_zta_policy_management.overview': [
        'See where access rules are being applied and which requests they deny.',
        'A rise in denials can mean a rule is working. Check who was affected and whether policy changed.',
        'Review policy hits|Check denial reasons|Compare with successful authentication',
        'ISE policy events, Duo, ZTNA decisions and SGACL enforcement',
        'sn_zta_authentication_policy_enforcement', 'overview',
    ],
    'sn_zta_user_activity_monitoring.overview': [
        'Connect identities with their access activity and the data they send.',
        'An unusual volume matters more when it coincides with a new destination or an unexpected process.',
        'Check which sources reported|Review unusual identities and processes|Open the identity investigation',
        'Identity logs, access decisions and network flow records',
        'sn_zta_user_activity_monitoring', 'identity',
    ],
    'sn_zta_user_activity_monitoring.identity': [
        'Trace failed logins, lockouts and privileged activity to individual accounts.',
        'Look for repeated failures followed by a privileged sign-in. Verify the account and source before escalating.',
        'Identify the account|Compare failures and lockouts|Check the source and timing of privileged activity',
        'Active Directory and Cisco ISE events',
        'sn_zta_detection_response', 'overview',
    ],
    'sn_zta_detection_response.overview': [
        'Prioritize incidents and check the network activity associated with them.',
        'Severity and risk help order the queue. Verify affected hosts and related flows before deciding on a response.',
        'Start with high severity incidents|Compare affected systems with flows|Review file and detection evidence',
        'XDR incidents, flow records and file analysis',
        'sn_zta_user_activity_monitoring', 'identity',
    ],
    'sn_zta_ravpn_sessions_and_posture.overview': [
        'Check whether remote workers can establish VPN sessions and meet device requirements.',
        'Compare connection failures with the number of clients. Then look for common profiles, regions or posture problems.',
        'Review client and session counts|Locate repeated failure reasons|Check device posture and sign-in health',
        'VPN session, client and posture records',
        'sn_zta_authentication_policy_enforcement', 'overview',
    ],
};

const watchFor: Record<string, string> = {
    sn_secure_infrastructure_posture: 'Compare data center anomalies with changes in reachability. Check whether one location accounts for the increase.',
    sn_secure_infrastructure_status: 'Check how many devices are reporting before interpreting a fall in errors as recovery.',
    sn_data_center_operations: 'Check whether faults and security events involve the same fabric, workload or time window.',
    dc_networking_operations: 'Separate new faults from persistent ones. Check the affected fabric and account before comparing counts.',
    sn_hmf_sdwan_network_health: 'Compare affected sites with tunnel health to distinguish a local outage from a shared transport problem.',
    sn_network_service_investigations: 'Look for clients with repeated failures. Compare DNS and application activity for the same interval.',
    campus_wireless: 'Check whether the change follows one site, device or group of clients. Compare against the number of devices reporting.',
    sn_segmentation_readiness: 'Check which devices support enforcement and where missing tags limit visibility.',
    sn_segmentation_operations: 'Compare tagged authentication activity with policy decisions. Investigate unexpected gaps in coverage.',
    sn_hmf_enforcement: 'Check the number of reporting firewalls before interpreting changes in blocked traffic.',
    sn_hmf_threat_detection_enforcement: 'Compare denied traffic with overall decisions. Look for repeated sources or destinations.',
    sn_hmf_dlp_cloud_native_security: 'Check whether elevated findings cluster around one application, policy or user.',
    sn_agentic_ops_operational_intelligence: 'Compare degraded tests with path and routing changes during the same interval.',
    sn_agentic_ops_secure_networking_assurance: 'Find the component behind a score change. Check its reporting coverage before escalating.',
    sn_agentic_ops_executive_assurance: 'Look for a shared decline across services. A fleet average can mask a single failing site.',
    digital_experience: 'Compare latency, loss and availability for the same test before focusing on a network path.',
    resilience: 'Check whether identity failures and threat activity rose together or affected different systems.',
    threats: 'Compare blocks with detections. A blocked connection alone does not establish a compromise.',
    access: 'Look for repeated failures by user or device and compare with successful sign-ins.',
    investigations: 'Confirm which sources reported before comparing firewall and malware evidence.',
    overview: 'Compare occupancy peaks with changes in network quality. A connected device does not necessarily represent one person.',
    building: 'Compare connected devices and room activity during occupied hours.',
    environment: 'Look for sustained changes at the same location. Check sensor coverage before interpreting a gap.',
    capacity: 'Compare peak demand with typical use. A short spike can hide long periods of spare capacity.',
    rooms: 'Look for frequently occupied rooms alongside unused ones at the same time of day.',
    visitors: 'Compare unique devices with repeat visits. Device counts are only an estimate of visitor activity.',
    operations: 'Check whether network problems coincide with peaks in occupancy or demand.',
    m365: 'Compare workloads over equivalent business hours and check for gaps in reporting.',
    score: 'Select a site to see which measurements contribute most to its readiness score.',
    before: 'Compare expected demand with available capacity at each site before the busiest interval.',
    during: 'Check whether saturation persists and whether nearby access points have spare capacity.',
    after: 'Compare recovery with the period before peak demand. Investigate sites that remain degraded.',
    service_health: 'Compare service degradation across sites to separate a local issue from a shared dependency.',
    inventory: 'Check for devices reported by more than one source before combining counts.',
    coverage: 'Identify missing sources and check their most recent activity before concluding that a device is absent.',
    firewalls: 'Compare known firewalls with reporting devices and investigate gaps in event coverage.',
};

function sectionGuide(center: Center, tab: CenterTab, section: CenterSection) {
    const next = tab.sections[tab.sections.indexOf(section) + 1];
    const target = next ? tab : center.tabs[(center.tabs.indexOf(tab) + 1) % center.tabs.length];
    const visible = section.panels.filter(item => !item.summaryOnly);
    const steps = visible.slice(0, 3).map((item, i) =>
        ['Start with ', 'Compare with ', 'Check the supporting details in '][i] + item.title);
    return [tab.description || tab.title, watchFor[tab.id], steps.join('|'), '',
        target.id, (next ?? target.sections[0]).id];
}

export default function ZtaGuide({ center, tab, section, visit }: {
    center: Center; tab: CenterTab; section: CenterSection;
    visit: (tab: CenterTab, section: CenterSection) => void;
}) {
    const trigger = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
    const [open, setOpen] = useState(false);
    const [purpose, watch, steps, sources, nextTab, nextSection] = guides[`${tab.id  }.${  section.id}`] ?? sectionGuide(center, tab, section);
    const views = [...new Set(section.panels.map(panel => panel.sourceView).filter(
        (view): view is string => Boolean(view && references[view])
    ))];
    const target = center.tabs.find(item => item.id === nextTab);
    const related = target?.sections.find(item => item.id === nextSection);
    return <>
        <Button className="zta-about" icon={<BookOpen aria-hidden="true" />} appearance="subtle" elementRef={trigger} label="About this view" onClick={() => setOpen(true)} />
        {open && <Modal open returnFocus={trigger} onRequestClose={() => setOpen(false)} aria-labelledby="zta-guide-name"
            className="scd-insights-layer-content zta-guide" style={{ width: 'min(460px, 96vw)', marginLeft: 'auto' }}>
            <Modal.Header><h2 id="zta-guide-name">{section.id === 'overview' ? tab.label : section.label}</h2></Modal.Header>
            <Modal.Body>
                <p>{purpose}</p>
                {watch && <><h3>What to look for</h3><p>{watch}</p></>}
                {steps && <><h3>How to investigate</h3><ol>{steps.split('|').map(step => <li key={step}>{step}</li>)}</ol></>}
                {sources && <><h3>Data sources</h3><p>{sources}</p></>}
                <p>Use the information icon beside a metric for its definition and any scoring thresholds.</p>
                {views.map(view => <section key={view}>
                    <h3>{references[view].title} reference</h3>
                    {references[view].topics.map(({ title, lines }) =>
                        <CollapsiblePanel key={title} title={title} appearance="subtle" headingLevel={4}>
                            {lines.map((line, i) => <p key={`${lines[i - 1]}-${line}`}>{line}</p>)}
                        </CollapsiblePanel>)}
                </section>)}
            </Modal.Body>
            <Modal.Footer>
                <Button label="Close" onClick={() => setOpen(false)} />
                {target && related && <Button appearance="primary"
                    label={`Open ${  related.id === 'overview' ? target.label : related.label}`}
                    onClick={() => { setOpen(false); visit(target, related); }} />}
            </Modal.Footer>
        </Modal>}
    </>;
}
