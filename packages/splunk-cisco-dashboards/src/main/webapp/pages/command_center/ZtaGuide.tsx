import React, { useRef, useState } from 'react';
import BookOpen from '@splunk/react-icons/BookOpen';
import Button from '@splunk/react-ui/Button';
import Modal from '@splunk/react-ui/Modal';
import type { Center, CenterTab, CenterSection } from './catalog';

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

export default function ZtaGuide({ center, tab, section, visit }: {
    center: Center; tab: CenterTab; section: CenterSection;
    visit: (tab: CenterTab, section: CenterSection) => void;
}) {
    const trigger = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
    const [open, setOpen] = useState(false);
    const [purpose, watch, steps, sources, nextTab, nextSection] = guides[tab.id + '.' + section.id] ?? [tab.description];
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
            </Modal.Body>
            <Modal.Footer>
                <Button label="Close" onClick={() => setOpen(false)} />
                {target && related && <Button appearance="primary"
                    label={'Open ' + (related.id === 'overview' ? target.label : related.label)}
                    onClick={() => { setOpen(false); visit(target, related); }} />}
            </Modal.Footer>
        </Modal>}
    </>;
}
