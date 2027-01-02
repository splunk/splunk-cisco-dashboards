import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import PageThemeToggle from '@/common/components/PageThemeToggle';
import { createPortal } from "react-dom";
import { getDefaultFetchInit } from "@splunk/splunk-utils/fetch";
import { versionLabel } from "@splunk/splunk-utils/config";
import TimeRangeDropdown from "@splunk/react-time-range/Dropdown";
import Badge from '@splunk/react-ui/Badge';
import Button from '@splunk/react-ui/Button';
import Chip from '@splunk/react-ui/Chip';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Message from '@splunk/react-ui/Message';
import Modal from '@splunk/react-ui/Modal';
import Multiselect from '@splunk/react-ui/Multiselect';
import Paragraph from '@splunk/react-ui/Paragraph';
import Progress from '@splunk/react-ui/Progress';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Select from '@splunk/react-ui/Select';
import StepBar from '@splunk/react-ui/StepBar';
import Table from '@splunk/react-ui/Table';
import Text from '@splunk/react-ui/Text';
import Typography from '@splunk/react-ui/Typography';
import { variables } from '@splunk/themes';
import styled from 'styled-components';
import RadioList from '../../common/components/RadioList';
import { SplSyntax } from '@/common/components/SplSyntax';

import { useAppThemeControls } from '@/common/theme/AppThemeProvider';

import {
    AlertTriangle,
    ArrowLeft,
    Check,
    ChevronDown,
    ChevronRight,
    ClipboardCopy,
    ExternalLink,
    Info,
    Loader2,
    Play,
    RefreshCw,
    Save,
    Search,
} from '@/common/icons/SuiIcon';

import {
  getSearchAppContext,
  isAbortError,
  runManagedSearch,
  runSearch,
} from "@/common/services/splunkSearchService";
import { getSearchbaseCatalogue } from "@/common/services/searchbaseCatalogue";
import { splunkSearchAppUrl } from "@/common/lib/splunkSearchUrl";
import timeParser from "../dashboardbuilder/custominput/timeparser";

const APP_NAME = "splunk-cisco-dashboards";
const APP_HOME_VIEW = "workspace_insights";
const APP_SETUP_VIEW = "setup";
const CIM_APP_NAME = "Splunk_SA_CIM";
const CISCO_SECURITY_APP_NAME = "CiscoSecurityCloud";
const THOUSAND_EYES_APP_NAME = "ta_cisco_thousandeyes";
const CATALYST_APP_NAME = "cisco-catalyst-app";
const DATA_CENTER_NETWORKING_APP_NAME = "cisco_dc_networking_app_for_splunk";
const MERAKI_APP_NAME = "Splunk_TA_cisco_meraki";
const INTERSIGHT_APP_NAME = "Splunk_TA_Cisco_Intersight";
const SPACES_APP_NAME = "ta_cisco_spaces";
const TUNING_SEARCHBASE_ID = "admin_macro_index_tuning";
const TUNING_SEARCH_NAME = "Admin - Macro Index Tuning";
const ADHOC_MACRO_NAME = "scd_summariesonly";
const DEFAULT_SUMMARIESONLY_DEFINITION =
  "summariesonly=false allow_old_summaries=false";
const ACCELERATED_SUMMARIESONLY_DEFINITION =
  "summariesonly=true allow_old_summaries=true";
const DEFAULT_SUMMARIESONLY_DESCRIPTION =
  "Controls whether data-model searches use only accelerated summaries or may fall back to raw events. Keep summariesonly=false until all required data models are fully accelerated.";
const SUMMARIESONLY_ACCELERATION_ERROR =
  "summariesonly=true requires acceleration for every data model applicable to the detected Cisco data.";
const SETUP_ROUTE_GUARD_MESSAGE =
  "Complete the routing scan before opening later setup steps.";
const SPLUNK_DOCS_VERSION = versionLabel.match(/^(\d+\.\d+)/)?.[1] || "10.4";
const DATA_MODEL_ACCELERATION_DOCS_URL = `https://help.splunk.com/en/splunk-enterprise/manage-knowledge-objects/knowledge-management-manual/${SPLUNK_DOCS_VERSION}/use-data-summaries-to-accelerate-searches/accelerate-data-models`;
const DATA_MODEL_ACCELERATION_SEARCH = `
| rest splunk_server=local timeout=600 /servicesNS/-/-/data/models
| rename eai:acl.* AS *, eai:data AS data
| rename field.* AS *
| rename acceleration.* AS *
| stats last(disabled) AS disabled last(acceleration) AS acceleration last(allow_old_summaries) AS allow_old_summaries last(earliest_time) AS earliest_time by app title
| search (app=Splunk_SA_CIM title IN (Authentication, Network_Traffic)) OR app IN (CiscoSecurityCloud, Splunk_TA_Cisco_Intersight, ta_cisco_thousandeyes, cisco-catalyst-app, cisco_dc_networking_app_for_splunk)
| sort 0 app title
| table app title acceleration allow_old_summaries earliest_time disabled
`;
const DEFAULT_INDEX_IN_DEFINITION = "index IN (*)";
const DEFAULT_INDEX_OR_DEFINITION = "(index=*)";
const SCD_INDEX_MACRO_OR_PLACEHOLDER = "__SCD_INDEX_MACRO_OR__";
const FALLBACK_SCD_INDEX_MACRO_NAMES = [
  "index_catalyst",
  "index_cloud_native",
  "index_cybervision",
  "index_dc",
  "index_dhcp",
  "index_dns_umbrella",
  "index_duo",
  "index_f5",
  "index_firewall",
  "index_identity",
  "index_intersight",
  "index_meraki",
  "index_network",
  "index_network_ftd",
  "index_nvm",
  "index_sdwan",
  "index_security",
  "index_spaces",
  "index_thousandeyes",
  "index_ucs",
  "index_webex",
  "index_windows",
  "index_zeek",
] as const;
const CIM_DATA_MODEL_DISCOVERY_CONFIGS = [
  {
    macro: "cim_Alerts_indexes",
    model: "Alerts",
    dataModel: "Alerts",
    rootNodes: ["Alerts"],
    rootSearch: "tag=alert",
  },
  {
    macro: "cim_Authentication_indexes",
    model: "Authentication",
    dataModel: "Authentication",
    rootNodes: ["Authentication"],
    rootSearch: 'tag=authentication NOT (action="success" user=*$)',
  },
  {
    macro: "cim_Certificates_indexes",
    model: "Certificates",
    dataModel: "Certificates",
    rootNodes: ["All_Certificates"],
    rootSearch: "tag=certificate",
  },
  {
    macro: "cim_Change_indexes",
    model: "Change",
    dataModel: "Change",
    rootNodes: ["All_Changes"],
    rootSearch: "tag=change",
  },
  {
    macro: "cim_Data_Access_indexes",
    model: "Data Access",
    dataModel: "Data_Access",
    rootNodes: ["Data_Access"],
    rootSearch: "tag=data tag=access",
  },
  {
    macro: "cim_DLP_indexes",
    model: "Data Loss Prevention",
    dataModel: "DLP",
    rootNodes: ["DLP_Incidents"],
    rootSearch: "tag=dlp tag=incident",
  },
  {
    macro: "cim_Databases_indexes",
    model: "Databases",
    dataModel: "Databases",
    rootNodes: ["All_Databases"],
    rootSearch: "tag=database",
  },
  {
    macro: "cim_Email_indexes",
    model: "Email",
    dataModel: "Email",
    rootNodes: ["All_Email"],
    rootSearch: "tag=email",
  },
  {
    macro: "cim_Endpoint_indexes",
    model: "Endpoint",
    dataModel: "Endpoint",
    rootNodes: ["Ports", "Processes", "Services", "Filesystem", "Registry"],
    rootSearch:
      "(tag=listening tag=port) OR (tag=process tag=report) OR (tag=service tag=report) OR (tag=endpoint tag=filesystem) OR (tag=endpoint tag=registry)",
  },
  {
    macro: "cim_Interprocess_Messaging_indexes",
    model: "Interprocess Messaging",
    dataModel: "Interprocess_Messaging",
    rootNodes: ["All_Messaging"],
    rootSearch: "tag=messaging",
  },
  {
    macro: "cim_Intrusion_Detection_indexes",
    model: "Intrusion Detection",
    dataModel: "Intrusion_Detection",
    rootNodes: ["IDS_Attacks"],
    rootSearch: "tag=ids tag=attack",
  },
  {
    macro: "cim_Compute_Inventory_indexes",
    model: "Inventory",
    dataModel: "Compute_Inventory",
    rootNodes: ["All_Inventory"],
    rootSearch:
      "tag=inventory (tag=cpu OR tag=memory OR tag=network OR tag=storage OR (tag=system tag=version) OR tag=user OR tag=virtual)",
  },
  {
    macro: "cim_JVM_indexes",
    model: "JVM",
    dataModel: "JVM",
    rootNodes: ["JVM"],
    rootSearch: "tag=jvm",
  },
  {
    macro: "cim_Malware_indexes",
    model: "Malware",
    dataModel: "Malware",
    rootNodes: ["Malware_Attacks", "Malware_Operations"],
    rootSearch: "tag=malware tag=attack",
  },
  {
    macro: "cim_Network_Resolution_indexes",
    model: "Network Resolution (DNS)",
    dataModel: "Network_Resolution",
    rootNodes: ["DNS"],
    rootSearch: "tag=network tag=resolution tag=dns",
  },
  {
    macro: "cim_Network_Sessions_indexes",
    model: "Network Sessions",
    dataModel: "Network_Sessions",
    rootNodes: ["All_Sessions"],
    rootSearch: "tag=network tag=session",
  },
  {
    macro: "cim_Network_Traffic_indexes",
    model: "Network Traffic",
    dataModel: "Network_Traffic",
    rootNodes: ["All_Traffic"],
    rootSearch: "tag=network tag=communicate",
  },
  {
    macro: "cim_Performance_indexes",
    model: "Performance",
    dataModel: "Performance",
    rootNodes: ["All_Performance"],
    rootSearch:
      "tag=performance (tag=cpu OR tag=facilities OR tag=memory OR tag=storage OR tag=network OR (tag=os ((tag=time tag=synchronize) OR tag=uptime)))",
  },
  {
    macro: "cim_Ticket_Management_indexes",
    model: "Ticket Management",
    dataModel: "Ticket_Management",
    rootNodes: ["All_Ticket_Management"],
    rootSearch: "tag=ticketing",
  },
  {
    macro: "cim_Updates_indexes",
    model: "Updates",
    dataModel: "Updates",
    rootNodes: ["Updates", "Update_Errors"],
    rootSearch: "tag=update tag=status",
  },
  {
    macro: "cim_Vulnerabilities_indexes",
    model: "Vulnerabilities",
    dataModel: "Vulnerabilities",
    rootNodes: ["Vulnerabilities"],
    rootSearch: "tag=vulnerability tag=report",
  },
  {
    macro: "cim_Web_indexes",
    model: "Web",
    dataModel: "Web",
    rootNodes: ["Web"],
    rootSearch: "tag=web",
  },
] as const;
const CIM_MACRO_NAMES = CIM_DATA_MODEL_DISCOVERY_CONFIGS.map(
  ({ macro }) => macro,
);
const CIM_MODEL_LABEL_BY_MACRO = new Map<string, string>(
  CIM_DATA_MODEL_DISCOVERY_CONFIGS.map(({ macro, model }) => [macro, model]),
);
const CISCO_SECURITY_MODEL_MACRO_NAMES = [
  "nvm_sysdata_index",
  "nvm_process_index",
  "nvm_flowdata_index",
  "nvm_combined_index",
] as const;
const THOUSAND_EYES_MODEL_MACRO_NAMES = [
  "stream_index",
  "path_viz_index",
  "activity_index",
  "event_index",
  "trace_index",
  "alert_index",
] as const;
const CATALYST_APP_MACRO_NAMES = [
  "cisco_catalyst_app_index",
  "cisco_catalyst_sdwan_index",
  "cisco_telemetry_metrics_indexes",
] as const;

const CATALYST_METRICS_SEARCH = `| mstats count(_value) AS samples WHERE index=* AND (metric_name="telegraf.Cisco-IOS-XE-*" OR metric_name="Cisco-IOS-XE-*") BY index
| stats values(index) AS indexes sum(samples) AS events
| where events > 0`;

const DC_ROUTING_MACROS = [
  "cisco_dc_aci_index",
  "cisco_dc_nd_index",
  "cisco_dc_n9k_index",
  "cisco_dc_hyperfabric_index",
  "cisco_dc_mds_index",
  "cisco_dc_isovalent_index",
  "cisco_dc_vmware_index",
] as const;
const COMPANION_APP_INDEX_MACROS = [
  ...DC_ROUTING_MACROS.map((macro) => ({
    macro,
    targetApp: DATA_CENTER_NETWORKING_APP_NAME,
    family: "dataCenter" as const,
  })),
  {
    macro: "meraki_index",
    targetApp: MERAKI_APP_NAME,
    family: "meraki",
  },
  {
    macro: "cisco_intersight_index",
    targetApp: INTERSIGHT_APP_NAME,
    family: "intersight",
  },
  {
    macro: "spaces_index",
    targetApp: SPACES_APP_NAME,
    family: "spaces",
  },
] as const;
const TARGET_APP_ORDER = [
  APP_NAME,
  CATALYST_APP_NAME,
  DATA_CENTER_NETWORKING_APP_NAME,
  MERAKI_APP_NAME,
  INTERSIGHT_APP_NAME,
  SPACES_APP_NAME,
  CISCO_SECURITY_APP_NAME,
  THOUSAND_EYES_APP_NAME,
  CIM_APP_NAME,
] as const;
const TARGET_APP_LABELS: Record<string, string> = {
  [APP_NAME]: "Splunk Secure Networking Essentials",
  [CATALYST_APP_NAME]: "Cisco Enterprise Networking App for Splunk",
  [DATA_CENTER_NETWORKING_APP_NAME]: "Cisco DC Networking App for Splunk",
  [MERAKI_APP_NAME]: "Cisco Meraki Add-on for Splunk",
  [INTERSIGHT_APP_NAME]: "Cisco Intersight Add-On for Splunk",
  [SPACES_APP_NAME]: "Cisco Spaces Add-on for Splunk",
  [CIM_APP_NAME]: "Splunk Common Information Model",
  [CISCO_SECURITY_APP_NAME]: "Cisco Security Cloud",
  [THOUSAND_EYES_APP_NAME]: "Cisco ThousandEyes App for Splunk",
};
const CISCO_SECURITY_DEFINITION_SUFFIXES: Record<string, string> = {
  nvm_sysdata_index: 'sourcetype="cisco:nvm:sysdata:v2"',
  nvm_process_index: 'sourcetype="cisco:nvm:processinfodata:v2"',
  nvm_flowdata_index: 'sourcetype="cisco:nvm:flowdata:v2"',
  nvm_combined_index:
    '(sourcetype="cisco:nvm:flowdata:v2" OR sourcetype="cisco:nvm:processinfodata:v2")',
};
const EXTERNAL_MACRO_DESCRIPTIONS: Record<string, string> = {
  nvm_sysdata_index:
    "Routes Cisco Security Cloud endpoint inventory searches to indexes containing Cisco NVM system-data events.",
  nvm_process_index:
    "Routes Cisco Security Cloud process inventory searches to indexes containing Cisco NVM process-information events.",
  nvm_flowdata_index:
    "Routes Cisco Security Cloud endpoint network searches to indexes containing Cisco NVM flow-data events.",
  nvm_combined_index:
    "Routes Cisco Security Cloud correlation searches across both Cisco NVM flow-data and process-information events.",
  stream_index:
    "Routes ThousandEyes metric and stream searches to indexes containing test measurement events.",
  path_viz_index:
    "Routes ThousandEyes path visualization searches to indexes containing hop-by-hop path data.",
  activity_index:
    "Routes ThousandEyes audit and activity searches to indexes containing account activity events.",
  event_index:
    "Routes ThousandEyes event searches to indexes containing outage and test event records.",
  trace_index:
    "Routes ThousandEyes trace searches to indexes containing detailed test trace records.",
  alert_index:
    "Routes ThousandEyes alert searches to indexes containing active and historical alert events.",
  cisco_catalyst_app_index:
    "Routes Cisco Catalyst dashboard searches to indexes containing Catalyst Center, ISE, SD-WAN, CyberVision, Meraki, IOS, ThousandEyes, and related network events.",
  cisco_telemetry_metrics_indexes:
    "Routes Catalyst IOS XE telemetry searches to metrics indexes. The count represents metric samples.",
  cisco_catalyst_sdwan_index:
    "Routes Cisco Catalyst SD-WAN dashboard searches to indexes containing Cisco SD-WAN events.",
  cisco_dc_aci_index:
    "Routes Cisco Data Center Networking ACI searches to indexes containing ACI events.",
  cisco_dc_nd_index:
    "Routes Cisco Data Center Networking Nexus Dashboard searches to indexes containing Nexus Dashboard and MSO events.",
  cisco_dc_n9k_index:
    "Routes Cisco Data Center Networking Nexus 9000 searches to indexes containing Nexus 9000 events.",
  meraki_index:
    "Routes Cisco Meraki Add-on searches to indexes containing Meraki dashboard, appliance, switch, wireless, and security events.",
  cisco_intersight_index:
    "Routes Cisco Intersight Add-On searches to indexes containing Cisco Intersight inventory, health, and operations events.",
  spaces_index:
    "Routes Cisco Spaces Add-on searches to indexes containing Cisco Spaces firehose events.",
};

type ScanState = "idle" | "loading" | "ready" | "error";
type SaveState = "idle" | "saving" | "saved" | "error";
type CopyState = "idle" | "copied" | "selected" | "error";
type InventoryLoadState = "idle" | "loading" | "ready" | "error";
type SetupRerunScope = "routing" | "cim";
type DefinitionFormat = "indexIn" | "indexOr";
type DataModelAccelerationState =
  | "checking"
  | "enabled"
  | "disabled"
  | "missing"
  | "error";
type DashboardSectionKey =
  | "appCoverage"
  | "performance"
  | "acceleration"
  | "dashboardMacros"
  | "externalMacros"
  | "diagnostics";

interface SearchTimeRange {
  earliest: string;
  latest: string;
}

interface TimeRangeChange {
  earliest?: string | null;
  latest?: string | null;
}

interface TimeParseResult {
  error?: Record<string, unknown>;
  iso?: string;
  time?: string;
  displayValue?: string;
}

interface TunableMacroConfig {
  macro: string;
  targetApp: string;
  definitionFormat: DefinitionFormat;
  definitionSuffix?: string;
  family:
    | "scd"
    | "cim"
    | "catalyst"
    | "dataCenter"
    | "meraki"
    | "intersight"
    | "spaces"
    | "ciscoSecurity"
    | "thousandEyes";
}

const CIM_MACRO_CONFIGS: TunableMacroConfig[] = CIM_MACRO_NAMES.map(
  (macro) => ({
    macro,
    targetApp: CIM_APP_NAME,
    definitionFormat: "indexIn",
    family: "cim",
  }),
);
const CISCO_SECURITY_MODEL_MACRO_CONFIGS: TunableMacroConfig[] =
  CISCO_SECURITY_MODEL_MACRO_NAMES.map((macro) => ({
    macro,
    targetApp: CISCO_SECURITY_APP_NAME,
    definitionFormat: "indexOr",
    definitionSuffix: CISCO_SECURITY_DEFINITION_SUFFIXES[macro],
    family: "ciscoSecurity",
  }));
const THOUSAND_EYES_MODEL_MACRO_CONFIGS: TunableMacroConfig[] =
  THOUSAND_EYES_MODEL_MACRO_NAMES.map((macro) => ({
    macro,
    targetApp: THOUSAND_EYES_APP_NAME,
    definitionFormat: "indexOr",
    family: "thousandEyes",
  }));
const CATALYST_APP_MACRO_CONFIGS: TunableMacroConfig[] =
  CATALYST_APP_MACRO_NAMES.map((macro) => ({
    macro,
    targetApp: CATALYST_APP_NAME,
    definitionFormat: "indexIn",
    family: "catalyst",
  }));
const COMPANION_APP_INDEX_MACRO_CONFIGS: TunableMacroConfig[] =
  COMPANION_APP_INDEX_MACROS.map(({ macro, targetApp, family }) => ({
    macro,
    targetApp,
    definitionFormat: "indexIn",
    family,
  }));

const buildScdIndexMacroConfigs = (
  macroNames: readonly string[],
): TunableMacroConfig[] =>
  macroNames.map((macro) => ({
    macro,
    targetApp: APP_NAME,
    definitionFormat: "indexIn",
    family: "scd",
  }));

const buildTuningMacroCatalog = (scdIndexMacroNames: readonly string[]) => {
  const indexMacroConfigs = buildScdIndexMacroConfigs(scdIndexMacroNames);
  const fastTuningMacroConfigs: TunableMacroConfig[] = [
    ...indexMacroConfigs,
    ...CATALYST_APP_MACRO_CONFIGS,
    ...COMPANION_APP_INDEX_MACRO_CONFIGS,
    ...CISCO_SECURITY_MODEL_MACRO_CONFIGS,
    ...THOUSAND_EYES_MODEL_MACRO_CONFIGS,
  ];
  const tunableMacroConfigs: TunableMacroConfig[] = [
    ...fastTuningMacroConfigs,
    ...CIM_MACRO_CONFIGS,
  ];

  return {
    indexMacroConfigs,
    fastTuningMacroConfigs,
    tunableMacroConfigs,
    indexMacroNameSet: new Set<string>(scdIndexMacroNames),
    fastTuningMacroNameSet: new Set<string>(
      fastTuningMacroConfigs.map((config) => config.macro),
    ),
    tunableMacroNameSet: new Set<string>(
      tunableMacroConfigs.map((config) => config.macro),
    ),
    macroConfigByName: new Map<string, TunableMacroConfig>(
      tunableMacroConfigs.map((config) => [config.macro, config]),
    ),
  };
};

const DEFAULT_TUNING_MACRO_CATALOG = buildTuningMacroCatalog(
  FALLBACK_SCD_INDEX_MACRO_NAMES,
);

const CIM_MACRO_NAME_SET = new Set<string>(CIM_MACRO_NAMES);

interface MacroRow {
  macro: string;
  description: string;
  targetApp: string;
  definitionFormat: DefinitionFormat;
  definitionSuffix?: string;
  definition: string;
  indexes: string[];
  sourcetypes: string[];
  sourcetypeCount: number;
  events: number;
}

interface EditableMacroRow extends MacroRow {
  draftDefinition: string;
}

interface SetupChange {
  kind: "Routing macro" | "CIM allowlist" | "Search performance" | "Setup status";
  targetApp: string;
  setting: string;
  currentValue: string;
  proposedValue: string;
}

interface SetupChangeGroup {
  targetApp: string;
  changes: SetupChange[];
}

interface SetupEditorState {
  kind: "routing" | "cim";
  rowKey: string;
  originalDraft: string;
}

interface RowGroup {
  targetApp: string;
  rows: EditableMacroRow[];
}

interface SaveStatus {
  state: SaveState;
  message?: string;
}

type CimDiscoveryModelState =
  | "queued"
  | "running"
  | "complete"
  | "timed_out"
  | "failed"
  | "cancelled";

interface CimDiscoveryProgressState {
  completed: number;
  failed: number;
  timedOut: number;
  total: number;
  activeModels: string[];
  modelStates: Record<string, CimDiscoveryModelState>;
  cancelled: boolean;
  deadlineReached: boolean;
}

interface SetupCompletionSummary {
  routingSaved: number;
  cimSaved: number;
  performanceSaved: boolean;
  optionalFailures: string[];
}

interface MacroDetails {
  definition: string;
  description: string;
}

export interface DataModelRequirement {
  key: string;
  label: string;
  app: string;
  model: string;
  priority: "required" | "recommended";
  applicableCapabilities?: readonly string[];
}

interface DataModelAcceleration extends DataModelRequirement {
  state: DataModelAccelerationState;
  earliestTime: string;
  allowOldSummaries: boolean;
  message: string;
}

interface DataModelGroup {
  app: string;
  label: string;
  items: DataModelAcceleration[];
  enabledCount: number;
  attentionCount: number;
  checkingCount: number;
}

const CORE_DATA_MODEL_REQUIREMENTS: readonly DataModelRequirement[] = [
  {
    key: "catalyst",
    label: "Cisco Enterprise Networking",
    app: CATALYST_APP_NAME,
    model: "Cisco_Catalyst_App",
    priority: "required",
    applicableCapabilities: [
      "identity",
      "enterprise-networking",
      "meraki",
    ],
  },
  {
    key: "security",
    label: "Cisco Security",
    app: CISCO_SECURITY_APP_NAME,
    model: "Cisco_Security",
    priority: "required",
    applicableCapabilities: ["security"],
  },
  {
    key: "intersight",
    label: "Cisco Intersight",
    app: INTERSIGHT_APP_NAME,
    model: "Cisco_Intersight",
    priority: "required",
    applicableCapabilities: ["intersight"],
  },
  {
    key: "thousandeyes",
    label: "Cisco ThousandEyes",
    app: THOUSAND_EYES_APP_NAME,
    model: "Cisco_ThousandEyes",
    priority: "required",
    applicableCapabilities: ["thousandeyes"],
  },
  {
    key: "dcn-auth",
    label: "Cisco DCN Auth",
    app: DATA_CENTER_NETWORKING_APP_NAME,
    model: "Cisco_DCN_Auth",
    priority: "required",
    applicableCapabilities: ["data-center"],
  },
  {
    key: "dcn-counters",
    label: "Cisco DCN Counters",
    app: DATA_CENTER_NETWORKING_APP_NAME,
    model: "Cisco_DCN_Counters",
    priority: "required",
    applicableCapabilities: ["data-center"],
  },
  {
    key: "dcn-events",
    label: "Cisco DCN Events",
    app: DATA_CENTER_NETWORKING_APP_NAME,
    model: "Cisco_DCN_Events",
    priority: "required",
    applicableCapabilities: ["data-center"],
  },
  {
    key: "dcn-fault",
    label: "Cisco DCN Fault",
    app: DATA_CENTER_NETWORKING_APP_NAME,
    model: "Cisco_DCN_Fault",
    priority: "required",
    applicableCapabilities: ["data-center"],
  },
  {
    key: "dcn-health",
    label: "Cisco DCN Health",
    app: DATA_CENTER_NETWORKING_APP_NAME,
    model: "Cisco_DCN_Health",
    priority: "required",
    applicableCapabilities: ["data-center"],
  },
  {
    key: "dcn-statistics",
    label: "Cisco DCN Statistics",
    app: DATA_CENTER_NETWORKING_APP_NAME,
    model: "Cisco_DCN_Statistics",
    priority: "required",
    applicableCapabilities: ["data-center"],
  },
  {
    key: "dcn-systems",
    label: "Cisco DCN Systems",
    app: DATA_CENTER_NETWORKING_APP_NAME,
    model: "Cisco_DCN_Systems",
    priority: "required",
    applicableCapabilities: ["data-center"],
  },
  {
    key: "dcn-nexus-dashboard",
    label: "Cisco DCN Nexus Dashboard",
    app: DATA_CENTER_NETWORKING_APP_NAME,
    model: "Cisco_DCN_nexus_dashboard",
    priority: "required",
    applicableCapabilities: ["data-center"],
  },
  {
    key: "authentication",
    label: "Authentication",
    app: CIM_APP_NAME,
    model: "Authentication",
    priority: "required",
  },
  {
    key: "network-traffic",
    label: "Network Traffic",
    app: CIM_APP_NAME,
    model: "Network_Traffic",
    priority: "required",
  },
] as const;

export const selectApplicableDataModelRequirements = (
  requirements: readonly DataModelRequirement[],
  detectedCapabilityIds: ReadonlySet<string> | null,
): readonly DataModelRequirement[] => {
  if (detectedCapabilityIds === null) {
    return requirements;
  }
  return requirements.filter(
    (requirement) =>
      !requirement.applicableCapabilities?.length ||
      requirement.applicableCapabilities.some((capabilityId) =>
        detectedCapabilityIds.has(capabilityId),
      ),
  );
};

const DATA_MODEL_APP_LABELS: Readonly<Record<string, string>> = {
  [CATALYST_APP_NAME]: "Cisco Enterprise Networking",
  [CISCO_SECURITY_APP_NAME]: "Cisco Security Cloud",
  [INTERSIGHT_APP_NAME]: "Cisco Intersight Add-On for Splunk",
  [THOUSAND_EYES_APP_NAME]: "Cisco ThousandEyes",
  [DATA_CENTER_NETWORKING_APP_NAME]: "Cisco Data Center Networking",
  [CIM_APP_NAME]: "Splunk Common Information Model",
};

const DATA_MODEL_APP_ORDER = [
  CATALYST_APP_NAME,
  CISCO_SECURITY_APP_NAME,
  INTERSIGHT_APP_NAME,
  THOUSAND_EYES_APP_NAME,
  DATA_CENTER_NETWORKING_APP_NAME,
  CIM_APP_NAME,
] as const;

const DEFAULT_FAST_TIME_RANGE: SearchTimeRange = {
  earliest: "-7d@d",
  latest: "now",
};
const DEFAULT_CIM_TIME_RANGE: SearchTimeRange = {
  earliest: "-15m",
  latest: "now",
};
const TIME_PRESETS = [
  { label: "Today", earliest: "@d", latest: "now" },
  { label: "Week to date", earliest: "@w0", latest: "now" },
  { label: "Business week to date", earliest: "@w1", latest: "now" },
  { label: "Month to date", earliest: "@mon", latest: "now" },
  { label: "Year to date", earliest: "@y", latest: "now" },
  { label: "Yesterday", earliest: "-1d@d", latest: "@d" },
  { label: "Previous week", earliest: "-7d@w0", latest: "@w0" },
  { label: "Previous business week", earliest: "-6d@w1", latest: "-1d@w6" },
  { label: "Previous month", earliest: "-1mon@mon", latest: "@mon" },
  { label: "Previous year", earliest: "-1y@y", latest: "@y" },
  { label: "Last 15 minutes", earliest: "-15m", latest: "now" },
  { label: "Last 60 minutes", earliest: "-60m@m", latest: "now" },
  { label: "Last 4 hours", earliest: "-4h@m", latest: "now" },
  { label: "Last 24 hours", earliest: "-24h@h", latest: "now" },
  { label: "Last 7 days", earliest: "-7d@d", latest: "now" },
  { label: "Last 30 days", earliest: "-30d@d", latest: "now" },
  { label: "All time", earliest: "0", latest: "now" },
];

const CIM_DISCOVERY_CONCURRENCY = 2;
const CIM_DISCOVERY_JOB_MAX_SECONDS = 60;
const CIM_DISCOVERY_GLOBAL_MAX_MS = 120_000;
const CONCRETE_INDEX_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/;
const createInitialCimDiscoveryProgress = (): CimDiscoveryProgressState => ({
  completed: 0,
  failed: 0,
  timedOut: 0,
  total: CIM_DATA_MODEL_DISCOVERY_CONFIGS.length,
  activeModels: [],
  modelStates: Object.fromEntries(
    CIM_DATA_MODEL_DISCOVERY_CONFIGS.map(({ macro }) => [macro, "queued"]),
  ) as Record<string, CimDiscoveryModelState>,
  cancelled: false,
  deadlineReached: false,
});

const lightButtonBase =
  "inline-flex h-10 min-h-10 items-center justify-center gap-2 rounded-md border px-3 text-sm font-semibold leading-none transition disabled:cursor-not-allowed disabled:opacity-55";
const compactButtonBase =
  "inline-flex h-8 min-h-8 items-center justify-center gap-2 rounded border px-3 text-sm font-semibold leading-none transition disabled:cursor-not-allowed disabled:opacity-55";
const tableSearchInputBase =
  "h-10 min-h-10 w-full rounded-md border sui-border-default sui-bg-section py-0 pl-9 pr-3 text-sm leading-none  outline-none transition sui-color-default sui-focus-border-info focus:ring-2 sui-focus-ring";

const CimControlGroup = styled(ControlGroup)`
  inline-size: 100%;
  max-inline-size: ${variables.lineLength};
`;

const CimModelEditor = styled.div`
  min-inline-size: 0;
  padding: ${variables.spacingLarge} ${variables.spacingXLarge};
  text-align: start;
`;

const CimModelEditorHeader = styled.header`
  padding-block-end: ${variables.spacingMedium};
`;

const CimModelEditorTitle = styled.h3`
  margin: 0;
  font-size: ${variables.fontSizeXLarge};
  font-weight: ${variables.fontWeightSemiBold};
  line-height: ${variables.lineHeightSnug};
`;

const CimModelEditorMacro = styled.p`
  margin: ${variables.spacingXSmall} 0 0;
  font-size: ${variables.fontSizeSmall};
  line-height: ${variables.lineHeightSpacious};
`;

const CimModelEditorBody = styled.div`
  margin-block-start: ${variables.spacingLarge};
`;

const CimInventoryMessage = styled(Message)`
  margin-block-start: ${variables.spacingMedium};
  max-inline-size: ${variables.lineLength};
`;

const CimSectionMessage = styled(Message)`
  margin-block-end: ${variables.spacingLarge};
`;

const CimModelSelectionSection = styled.section`
  border-radius: ${variables.borderRadius};
  padding: ${variables.spacingLarge};
`;

const CimModelSelectionTitle = styled.h2`
  margin: 0;
  font-size: ${variables.fontSizeLarge};
  font-weight: ${variables.fontWeightBold};
  line-height: ${variables.lineHeightSnug};
`;

const CimModelSelectionDescription = styled.p`
  margin: ${variables.spacingXSmall} 0 0;
  max-inline-size: ${variables.lineLength};
  font-size: ${variables.fontSize};
  line-height: ${variables.lineHeightSpacious};
`;

const CimModelSelectionControl = styled.div`
  margin-block-start: ${variables.spacingLarge};
`;

const CimModelSelectionStatus = styled.p`
  margin: ${variables.spacingMedium} 0 0;
  font-size: ${variables.fontSizeSmall};
  line-height: ${variables.lineHeightSpacious};
`;

const CimBulkSaveSummary = styled.div`
  min-block-size: ${variables.spacingLarge};
  margin-block-start: ${variables.spacingSmall};
  font-size: ${variables.fontSizeSmall};
  font-weight: ${variables.fontWeightSemiBold};
  line-height: ${variables.lineHeightSpacious};
`;

const CimModelEditorActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${variables.spacingMedium};
  margin-block-start: ${variables.spacingLarge};
`;

const CimSaveStatus = styled.div`
  font-size: ${variables.fontSizeSmall};
  font-weight: ${variables.fontWeightSemiBold};
  line-height: ${variables.lineHeightSpacious};
`;

const CimModelEditorDescription = styled.p`
  margin: ${variables.spacingLarge} 0 0;
  max-inline-size: ${variables.lineLength};
  font-size: ${variables.fontSize};
  line-height: ${variables.lineHeightSpacious};
`;

const CimModelEditorPath = styled.p`
  margin: ${variables.spacingXSmall} 0 0;
  font-size: ${variables.fontSizeSmall};
  line-height: ${variables.lineHeightSpacious};
`;

const normalizeText = (value: unknown): string =>
  {
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).join(", ");
  } if (value == null) {
    return "";
  }
    return String(value);

};

const normalizeMultiValue = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => normalizeMultiValue(item))
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return normalizeText(value)
    .split(/[,\r\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
};

const normalizeNumber = (value: unknown): number => {
  const parsed = Number(normalizeText(value).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

const getMacroConfig = (
  macro: string,
  macroConfigByName: Map<
    string,
    TunableMacroConfig
  > = DEFAULT_TUNING_MACRO_CATALOG.macroConfigByName,
): TunableMacroConfig | undefined => macroConfigByName.get(macro);

const getTargetAppLabel = (targetApp: string): string =>
  TARGET_APP_LABELS[targetApp] || targetApp;

const groupSetupChangesByTargetApp = (
  changes: SetupChange[],
): SetupChangeGroup[] => {
  const changesByApp = changes.reduce<Map<string, SetupChange[]>>(
    (groups, change) => {
      const appChanges = groups.get(change.targetApp) || [];
      appChanges.push(change);
      groups.set(change.targetApp, appChanges);
      return groups;
    },
    new Map<string, SetupChange[]>(),
  );

  const orderedGroups = TARGET_APP_ORDER.flatMap((targetApp) => {
    const appChanges = changesByApp.get(targetApp);
    changesByApp.delete(targetApp);
    return appChanges?.length ? [{ targetApp, changes: appChanges }] : [];
  });
  const extraGroups = Array.from(changesByApp.entries()).map(
    ([targetApp, appChanges]) => ({ targetApp, changes: appChanges }),
  );

  return [...orderedGroups, ...extraGroups];
};

const normalizeDefinitionFormat = (value: unknown): DefinitionFormat => {
  const normalized = normalizeText(value).trim();
  if (normalized === "indexOr") {
    return "indexOr";
  }
  return "indexIn";
};

const parseSearchResult = (
  row: Record<string, unknown>,
  macroConfigByName: Map<
    string,
    TunableMacroConfig
  > = DEFAULT_TUNING_MACRO_CATALOG.macroConfigByName,
): MacroRow | null => {
  const macro = normalizeText(row.macro).trim();
  if (!macro) {
    return null;
  }
  const config = getMacroConfig(macro, macroConfigByName);
  const rowTargetApp = normalizeText(row.target_app ?? row.app).trim();
  return {
    macro,
    description: normalizeText(row.description).trim(),
    targetApp: config?.targetApp || rowTargetApp || APP_NAME,
    definitionFormat:
      config?.definitionFormat ||
      normalizeDefinitionFormat(row.definition_format),
    definitionSuffix: config?.definitionSuffix,
    definition: normalizeText(row.definition).trim(),
    indexes: normalizeMultiValue(row.indexes),
    sourcetypes: normalizeMultiValue(row.sourcetypes),
    sourcetypeCount: normalizeNumber(row.sourcetype_count),
    events: normalizeNumber(row.events),
  };
};

const formatNumber = (value: number): string =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value);

const getSplunkLocale = (): string => {
  if (typeof window === "undefined") {
    return "en-US";
  }
  const localeMatch = window.location.pathname.match(
    /^\/([a-z]{2}-[A-Z]{2})\//,
  );
  return localeMatch ? localeMatch[1] : "en-US";
};

const splunkManagerUrl = (managerPage: string): string =>
  `/${getSplunkLocale()}/manager/${APP_NAME}/${managerPage}`;

const splunkAppManagerUrl = (app: string, managerPage: string): string =>
  `/${getSplunkLocale()}/manager/${encodeURIComponent(app)}/${managerPage}`;

const splunkAppViewUrl = (view: string): string =>
  `/${getSplunkLocale()}/app/${encodeURIComponent(APP_NAME)}/${view}`;

const initialSetupConfigUrl = (): string =>
  `/${getSplunkLocale()}/splunkd/__raw/servicesNS/nobody/${encodeURIComponent(
    APP_NAME,
  )}/configs/conf-setup/install?output_mode=json`;

const splunkDataModelManagerUrl = ({
  app,
  model,
}: Pick<DataModelRequirement, "app" | "model">): string =>
  `${splunkAppManagerUrl(app, "data_model_manager")}?${new URLSearchParams({
    appSearch: app,
    visible: "0",
    nameFilter: model,
  }).toString()}`;

const isInitialSetupMode = (): boolean =>
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("setup") === "1";

const isIntegratedSetupView = (): boolean =>
  typeof window !== "undefined" && /\/setup(?:_v1)?\/?$/.test(window.location.pathname);

const readDetectedSetupCapabilityIds = (): ReadonlySet<string> | null => {
  if (typeof document === "undefined") {
    return null;
  }
  const setupRoot = document.getElementById("scd-setup-root");
  if (setupRoot?.dataset.scdSetupDiscoveryState !== "ready") {
    return null;
  }
  return new Set(
    (setupRoot.dataset.scdSetupDetectedCapabilities || "")
      .split(",")
      .map((capabilityId) => capabilityId.trim())
      .filter(Boolean),
  );
};

const isTrueConfigValue = (value: unknown): boolean =>
  value === true ||
  value === 1 ||
  value === "1" ||
  normalizeText(value).trim().toLowerCase() === "true";

const usesSummariesOnly = (definition: string): boolean =>
  /\bsummariesonly\s*=\s*(?:true|1)\b/i.test(definition);

const cleanIndexToken = (value: string): string =>
  value
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();

const extractIndexTokens = (definition: string): string[] => {
  const tokens = new Set<string>();
  const inMatch = definition.match(/\bindex\s+IN\s*\(([^)]*)\)/i);

  if (inMatch) {
    inMatch[1]
      .split(",")
      .map(cleanIndexToken)
      .filter(Boolean)
      .forEach((token) => tokens.add(token));
  }

  const equalityPattern = /\bindex\s*=\s*("[^"]+"|'[^']+'|[^\s|,)]+)/gi;
  let match = equalityPattern.exec(definition);
  while (match) {
    const token = cleanIndexToken(match[1]);
    if (token) {tokens.add(token);}
    match = equalityPattern.exec(definition);
  }

  return Array.from(tokens);
};

export const collectConcreteCimDiscoveryIndexes = (
  rows: readonly Pick<EditableMacroRow, "draftDefinition">[],
): string[] => {
  return Array.from(
    new Set(
      rows.flatMap((row) => extractIndexTokens(row.draftDefinition)).filter(
        (indexName) => CONCRETE_INDEX_NAME_PATTERN.test(indexName),
      ),
    ),
  ).sort((left, right) => left.localeCompare(right));
};

export const buildCimDataModelDiscoverySearch = (
  config: {
    macro: string;
    dataModel: string;
    rootNodes: readonly string[];
    rootSearch?: string;
  },
  indexNames: readonly string[],
): string => {
  if (!indexNames.length) {
    throw new Error(
      "CIM discovery needs at least one concrete index from Configure data.",
    );
  }
  if (indexNames.some((indexName) => !CONCRETE_INDEX_NAME_PATTERN.test(indexName))) {
    throw new Error("CIM discovery received an invalid or wildcard index name.");
  }
  const indexClause = indexNames
    .map((indexName) => `"${indexName}"`)
    .join(", ");
  const rootSearch = config.rootSearch?.trim();
  if (rootSearch) {
    return [
      `| search index IN (${indexClause}) (${rootSearch})`,
      "| stats count as events values(index) as indexes values(sourcetype) as sourcetypes dc(sourcetype) as sourcetype_count",
      `| eval macro="${config.macro}", target_app="${CIM_APP_NAME}", definition_format="indexIn"`,
      '| eval definition="index IN (".mvjoin(indexes, ", ").")"',
      "| table macro target_app definition_format definition indexes sourcetypes sourcetype_count events",
    ].join("\n");
  }
  const nodeClause = config.rootNodes
    .map((rootNode) => `nodename=${rootNode}`)
    .join(" OR ");
  return [
    `| tstats summariesonly=false count as cim_event_count FROM datamodel=${config.dataModel} WHERE (${nodeClause}) AND index IN (${indexClause}) BY index sourcetype`,
    "| stats sum(cim_event_count) as events values(index) as indexes values(sourcetype) as sourcetypes dc(sourcetype) as sourcetype_count",
    `| eval macro="${config.macro}", target_app="${CIM_APP_NAME}", definition_format="indexIn"`,
    '| eval definition="index IN (".mvjoin(indexes, ", ").")"',
    "| table macro target_app definition_format definition indexes sourcetypes sourcetype_count events",
  ].join("\n");
};

const normalizeSelectedIndexes = (
  values: unknown[],
  currentValues: string[],
): string[] => {
  const nextValues = values.map(String);
  if (!nextValues.includes("*")) {
    return nextValues;
  }
  if (currentValues.includes("*") && nextValues.length > 1) {
    return nextValues.filter((value) => value !== "*");
  }
  return ["*"];
};

export const normalizeCimModelSelection = (
  availableMacroNames: readonly string[],
  requestedMacroNames: readonly unknown[],
): string[] => {
  const requested = new Set(requestedMacroNames.map(String));
  return availableMacroNames.filter((macro) => requested.has(macro));
};

export const selectCimRowsByMacroNames = <TRow extends { macro: string }>(
  rows: readonly TRow[],
  selectedMacroNames: readonly string[],
): TRow[] => {
  const selected = new Set(selectedMacroNames);
  return rows.filter((row) => selected.has(row.macro));
};

export const selectMatchedCimMacroNames = (
  availableMacroNames: readonly string[],
  rows: readonly Pick<EditableMacroRow, "macro" | "events" | "draftDefinition">[],
): string[] =>
  normalizeCimModelSelection(
    availableMacroNames,
    rows
      .filter((row) => row.events > 0 && row.draftDefinition.trim())
      .map((row) => row.macro),
  );

const getCimModelLabel = (macro: string): string =>
  CIM_MODEL_LABEL_BY_MACRO.get(macro) ||
  macro
    .replace(/^cim_/, "")
    .replace(/_indexes$/, "")
    .replace(/_/g, " ");

const formatCimAllowlistSummary = (definition: string): string => {
  if (!definition.trim()) {
    return "No indexes entered";
  }
  const indexes = extractIndexTokens(definition);
  if (indexes.includes("*")) {
    return "All indexes";
  }
  if (!indexes.length) {
    return "Review definition";
  }
  if (indexes.length <= 3) {
    return indexes.join(", ");
  }
  return `${indexes.slice(0, 3).join(", ")} +${indexes.length - 3} more`;
};

const formatMacroDefinition = (
  values: string[],
  definitionFormat: DefinitionFormat,
  definitionSuffix = "",
): string => {
  const tokens = values.map(cleanIndexToken).filter(Boolean);
  const suffix = definitionSuffix.trim() ? ` ${definitionSuffix.trim()}` : "";
  if (!tokens.length) {
    const defaultDefinition =
      definitionFormat === "indexOr"
        ? DEFAULT_INDEX_OR_DEFINITION
        : DEFAULT_INDEX_IN_DEFINITION;
    return `${defaultDefinition}${suffix}`;
  }
  if (definitionFormat === "indexOr") {
    return `(${tokens.map((index) => `index=${index}`).join(" OR ")})${suffix}`;
  }
  return `index IN (${tokens.join(", ")})${suffix}`;
};

const buildMacroStanzas = (
  rows: EditableMacroRow[],
  targetApp: string,
  tunableMacroNameSet: Set<string> = DEFAULT_TUNING_MACRO_CATALOG.tunableMacroNameSet,
): string =>
  rows
    .filter(
      (row) =>
        row.targetApp === targetApp &&
        tunableMacroNameSet.has(row.macro) &&
        row.draftDefinition.trim(),
    )
    .map((row) => {
      if (targetApp === CIM_APP_NAME) {
        return `[${row.macro}]\ndefinition = ${row.draftDefinition.trim()}`;
      }
      const description = row.description.replace(/\s+/g, " ").trim();
      return `[${row.macro}]\ndefinition = ${row.draftDefinition.trim()}\niseval = 0\ndescription = ${description}`;
    })
    .join("\n\n");

const buildMacroStanza = (
  macro: string,
  definition: string,
  description: string,
): string =>
  definition.trim()
    ? `[${macro}]\ndefinition = ${definition.trim()}\niseval = 0\ndescription = ${description.replace(/\s+/g, " ").trim()}`
    : "";

const macroStatusKey = (row: Pick<EditableMacroRow, "targetApp" | "macro">) =>
  `${row.targetApp}:${row.macro}`;

const definitionChanged = (
  currentDefinition: string,
  proposedDefinition: string,
): boolean => currentDefinition.trim() !== proposedDefinition.trim();

const isPureIndexAllowlistDefinition = (definition: string): boolean => {
  const indexToken = String.raw`(?:"[^"]+"|'[^']+'|[^\s|,)]+)`;
  const indexIn = new RegExp(
    String.raw`^index\s+IN\s*\(\s*${indexToken}(?:\s*,\s*${indexToken})*\s*\)$`,
    "i",
  );
  const indexOr = new RegExp(
    String.raw`^\(\s*index\s*=\s*${indexToken}(?:\s+OR\s+index\s*=\s*${indexToken})*\s*\)$`,
    "i",
  );
  const singleIndex = new RegExp(
    String.raw`^index\s*=\s*${indexToken}$`,
    "i",
  );
  const trimmed = definition.trim();
  return (
    indexIn.test(trimmed) ||
    indexOr.test(trimmed) ||
    singleIndex.test(trimmed)
  );
};

export const buildAdditiveCimDraftDefinition = (
  currentDefinition: string,
  discoveredIndexes: readonly string[],
): string => {
  const normalizedDiscoveredIndexes = Array.from(
    new Set(discoveredIndexes.map(cleanIndexToken).filter(Boolean)),
  );
  if (!normalizedDiscoveredIndexes.length) {
    return currentDefinition;
  }

  const currentIndexes = extractIndexTokens(currentDefinition);
  const isEmptyAllowlistPlaceholder = currentDefinition.trim() === "()";
  // Preserve an explicit wildcard or a non-standard definition. Discovery may
  // add concrete indexes to a known allowlist, but removal or rewriting remains
  // an explicit administrator action in the index picker.
  if (
    currentIndexes.includes("*") ||
    (currentDefinition.trim() &&
      !isEmptyAllowlistPlaceholder &&
      (!currentIndexes.length ||
        !isPureIndexAllowlistDefinition(currentDefinition)))
  ) {
    return currentDefinition;
  }

  const currentIndexSet = new Set(currentIndexes);
  const newIndexes = normalizedDiscoveredIndexes.filter(
    (index) => !currentIndexSet.has(index),
  );
  if (!newIndexes.length) {
    return currentDefinition;
  }

  return formatMacroDefinition(
    [...currentIndexes, ...newIndexes],
    "indexIn",
  );
};

const buildExpectedEditableRows = (
  configs: readonly TunableMacroConfig[],
  parsedRows: readonly MacroRow[],
  currentDetails: Record<string, MacroDetails>,
): EditableMacroRow[] => {
  const scannedByMacro = new Map(
    parsedRows.map((row) => [macroStatusKey(row), row]),
  );

  return configs.map((config) => {
    const scanned = scannedByMacro.get(`${config.targetApp}:${config.macro}`);
    const details = currentDetails[`${config.targetApp}:${config.macro}`];
    const currentDefinition =
      details?.definition ||
      formatMacroDefinition(
        [],
        config.definitionFormat,
        config.definitionSuffix,
      );
    let draftDefinition = scanned?.definition || currentDefinition;
    if (config.family === "cim" && scanned) {
      draftDefinition = buildAdditiveCimDraftDefinition(
        currentDefinition,
        scanned.indexes?.length
          ? scanned.indexes
          : extractIndexTokens(scanned.definition),
      );
    }

    return {
      macro: config.macro,
      description:
        config.family === "cim"
          ? ""
          : details?.description ||
            scanned?.description ||
            EXTERNAL_MACRO_DESCRIPTIONS[config.macro] ||
            `Controls index routing for ${config.macro} searches in ${getTargetAppLabel(config.targetApp)}.`,
      targetApp: config.targetApp,
      definitionFormat: config.definitionFormat,
      definitionSuffix: config.definitionSuffix,
      definition: currentDefinition,
      indexes: scanned?.indexes?.length
        ? scanned.indexes
        : extractIndexTokens(currentDefinition),
      sourcetypes: scanned?.sourcetypes || [],
      sourcetypeCount: scanned?.sourcetypeCount || 0,
      events: scanned?.events || 0,
      draftDefinition,
    };
  });
};

const groupRowsByTargetApp = (rows: EditableMacroRow[]): RowGroup[] => {
  const rowsByApp = rows.reduce<Map<string, EditableMacroRow[]>>(
    (groups, row) => {
      const appRows = groups.get(row.targetApp) || [];
      appRows.push(row);
      groups.set(row.targetApp, appRows);
      return groups;
    },
    new Map<string, EditableMacroRow[]>(),
  );

  const orderedGroups = TARGET_APP_ORDER.flatMap((targetApp) => {
    const appRows = rowsByApp.get(targetApp);
    rowsByApp.delete(targetApp);
    return appRows?.length ? [{ targetApp, rows: appRows }] : [];
  });
  const extraGroups = Array.from(rowsByApp.entries()).map(
    ([targetApp, appRows]) => ({ targetApp, rows: appRows }),
  );

  return [...orderedGroups, ...extraGroups];
};

const rowMatchesFilter = (row: EditableMacroRow, terms: string[]): boolean => {
  if (!terms.length) {
    return true;
  }
  const haystack = [
    row.macro,
    row.description,
    row.targetApp,
    row.definition,
    row.draftDefinition,
    ...row.indexes,
    ...row.sourcetypes,
  ]
    .join(" ")
    .toLowerCase();

  return terms.every((term) => haystack.includes(term));
};

const extractSplunkError = (payload: unknown): string | null => {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const {messages} = (payload as { messages?: unknown });
  if (!Array.isArray(messages)) {
    return null;
  }
  const match = messages.find((message) => {
    if (!message || typeof message !== "object") {
        return false;
    }
    const type = String((message as { type?: unknown }).type ?? "");
    return /error|fatal/i.test(type);
  });
  if (!match || typeof match !== "object") {
    return null;
  }
  const {text} = (match as { text?: unknown });
  return typeof text === "string" && text.trim() ? text.trim() : null;
};

const macroConfigUrl = (
  macro: string,
  targetApp = getSearchAppContext(),
): string => {
  const app = encodeURIComponent(targetApp);
  return `/en-US/splunkd/__raw/servicesNS/nobody/${app}/configs/conf-macros/${encodeURIComponent(
    macro,
  )}?output_mode=json`;
};

interface SplunkAppInventoryEntry {
  name?: unknown;
  content?: { disabled?: unknown };
}

interface SplunkIndexInventoryEntry {
  name?: unknown;
  content?: { disabled?: unknown };
}

const installedAppsUrl = (): string =>
  `/${getSplunkLocale()}/splunkd/__raw/services/apps/local?count=0&output_mode=json`;

const loadInstalledAppIds = async (): Promise<Set<string>> => {
  const response = await fetch(installedAppsUrl(), {
    ...getDefaultFetchInit(),
    method: "GET",
  });
  let payload: { entry?: SplunkAppInventoryEntry[] } | null = null;
  try {
    payload = (await response.json()) as { entry?: SplunkAppInventoryEntry[] };
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new Error(`Could not list installed apps (HTTP ${response.status}).`);
  }

  const appIds = new Set<string>([APP_NAME]);
  (payload?.entry || []).forEach((entry) => {
    const appId = normalizeText(entry.name).trim();
    if (appId && !isTrueConfigValue(entry.content?.disabled)) {
      appIds.add(appId);
    }
  });
  return appIds;
};

const splunkIndexesUrl = (): string =>
  `/${getSplunkLocale()}/splunkd/__raw/services/data/indexes?count=0&output_mode=json`;

const loadAvailableIndexNames = async (): Promise<string[]> => {
  const response = await fetch(splunkIndexesUrl(), {
    ...getDefaultFetchInit(),
    method: "GET",
  });
  let payload: { entry?: SplunkIndexInventoryEntry[] } | null = null;
  try {
    payload = (await response.json()) as {
      entry?: SplunkIndexInventoryEntry[];
    };
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new Error(
      extractSplunkError(payload) ||
        `Could not list available indexes (HTTP ${response.status}).`,
    );
  }

  return Array.from(
    new Set(
      (payload?.entry || [])
        .filter((entry) => !isTrueConfigValue(entry.content?.disabled))
        .map((entry) => normalizeText(entry.name).trim())
        .filter((name) => name && !name.startsWith("_")),
    ),
  ).sort((left, right) => left.localeCompare(right));
};

const scdMacrosCatalogUrl = (): string => {
  const app = encodeURIComponent(APP_NAME);
  return `/en-US/splunkd/__raw/servicesNS/nobody/${app}/configs/conf-macros?count=0&output_mode=json`;
};

const buildIndexMacroOrClause = (macroNames: readonly string[]): string => {
  const names = [...macroNames].sort();
  if (!names.length) {
    return "index=*";
  }
  if (names.length === 1) {
    return `\`${names[0]}\``;
  }
  return names.map((name) => `\`${name}\``).join(" OR ");
};

const injectIndexMacroOrClause = (
  spl: string,
  macroNames: readonly string[],
): string => {
  const clause = buildIndexMacroOrClause(macroNames);
  if (spl.includes(SCD_INDEX_MACRO_OR_PLACEHOLDER)) {
    return spl.replace(SCD_INDEX_MACRO_OR_PLACEHOLDER, clause);
  }
  return spl.replace(
    /`\s*index_[a-z0-9_]+\s*`(?:\s+OR\s+`\s*index_[a-z0-9_]+\s*`)+/i,
    clause,
  );
};

interface EffectiveMacroCatalogEntry {
  name?: unknown;
  acl?: {
    app?: unknown;
  };
}

export const selectAppOwnedIndexMacroNames = (
  entries: readonly EffectiveMacroCatalogEntry[],
  appName: string,
): string[] => {
  const names = entries
    .filter((entry) => String(entry?.acl?.app ?? "").trim() === appName)
    .map((entry) => String(entry?.name ?? "").trim())
    .filter((name) => /^index_[A-Za-z0-9_]+$/.test(name));

  return Array.from(new Set(names)).sort();
};

const loadScdIndexMacroNames = async (): Promise<string[]> => {
  const response = await fetch(scdMacrosCatalogUrl(), {
    ...getDefaultFetchInit(),
    method: "GET",
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(
      extractSplunkError(payload) ||
        `Could not list SSNE index macros (HTTP ${response.status}).`,
    );
  }

  const entries = (
    payload as { entry?: EffectiveMacroCatalogEntry[] } | null
  )?.entry;
  // This is an effective configuration endpoint, so it can include globally
  // exported macros from unrelated apps. Invoking either a parameterized
  // helper such as index_thruput(1) or a foreign zero-argument index_* macro
  // can invalidate the generated tstats predicate after macro expansion.
  const names = selectAppOwnedIndexMacroNames(entries ?? [], APP_NAME);

  return names.length
    ? Array.from(new Set(names)).sort()
    : [...FALLBACK_SCD_INDEX_MACRO_NAMES];
};

const saveMacroDefinition = async (
  macro: string,
  definition: string,
  description: string,
  targetApp = APP_NAME,
): Promise<void> => {
  const definitionOnly =
    targetApp === CIM_APP_NAME ||
    targetApp === DATA_CENTER_NETWORKING_APP_NAME ||
    targetApp === INTERSIGHT_APP_NAME ||
    macro === "cisco_telemetry_metrics_indexes";
  const requestBody = new URLSearchParams({ definition });
  if (!definitionOnly) {
    requestBody.set("description", description);
    requestBody.set("iseval", "0");
  }
  const response = await fetch(macroConfigUrl(macro, targetApp), {
    ...getDefaultFetchInit(),
    method: "POST",
    body: requestBody.toString(),
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(
      extractSplunkError(payload) ||
        `Save failed with HTTP ${response.status}.`,
    );
  }

};

const completeInitialSetup = async (): Promise<void> => {
  const response = await fetch(initialSetupConfigUrl(), {
    ...getDefaultFetchInit(),
    method: "POST",
    body: new URLSearchParams({ is_configured: "1" }).toString(),
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(
      extractSplunkError(payload) ||
        `Setup could not be completed (HTTP ${response.status}).`,
    );
  }
};

const dataModelRequirementId = ({
  app,
  model,
}: Pick<DataModelRequirement, "app" | "model">): string => `${app}:${model}`;

const CORE_DATA_MODEL_REQUIREMENTS_BY_ID = new Map(
  CORE_DATA_MODEL_REQUIREMENTS.map((requirement) => [
    dataModelRequirementId(requirement),
    requirement,
  ]),
);

const parseDataModelAcceleration = (
  row: Record<string, unknown>,
  requirementsById: ReadonlyMap<string, DataModelRequirement> =
    CORE_DATA_MODEL_REQUIREMENTS_BY_ID,
): DataModelAcceleration | null => {
  const app = normalizeText(row.app).trim();
  const model = normalizeText(row.title).trim();
  if (!app || !model) {
    return null;
  }

  const id = `${app}:${model}`;
  const requirement = requirementsById.get(id);
  if (!requirement) {
    return null;
  }
  const disabled = isTrueConfigValue(row.disabled);
  const enabled = isTrueConfigValue(row.acceleration) && !disabled;
  let accelerationStatus;
  if (disabled) {
    accelerationStatus = "Data model is disabled";
  } else if (enabled) {
    accelerationStatus = "Acceleration enabled";
  } else {
    accelerationStatus = "Acceleration is not enabled";
  }
  return {
    ...requirement,
    state: enabled ? "enabled" : "disabled",
    earliestTime: normalizeText(row.earliest_time).trim(),
    allowOldSummaries: isTrueConfigValue(row.allow_old_summaries),
    message: accelerationStatus,
  };
};

const buildDataModelAccelerationInventory = (
  rows: Record<string, unknown>[],
  requirements: readonly DataModelRequirement[] =
    CORE_DATA_MODEL_REQUIREMENTS,
): DataModelAcceleration[] => {
  const requirementsById = new Map(
    requirements.map((requirement) => [
      dataModelRequirementId(requirement),
      requirement,
    ]),
  );
  const inventoryById = new Map<string, DataModelAcceleration>();
  rows.forEach((row) => {
    const item = parseDataModelAcceleration(row, requirementsById);
    if (item) {inventoryById.set(dataModelRequirementId(item), item);}
  });

  requirements.forEach((requirement) => {
    const id = dataModelRequirementId(requirement);
    if (inventoryById.has(id)) {
        return;
    }
    inventoryById.set(id, {
      ...requirement,
      state: "missing",
      earliestTime: "",
      allowOldSummaries: false,
      message: "Data model was not found",
    });
  });

  const appRank = new Map<string, number>(
    DATA_MODEL_APP_ORDER.map((app, index) => [app, index]),
  );
  return Array.from(inventoryById.values()).sort((left, right) => {
    const appDifference =
      (appRank.get(left.app) ?? DATA_MODEL_APP_ORDER.length) -
      (appRank.get(right.app) ?? DATA_MODEL_APP_ORDER.length);
    return appDifference || left.model.localeCompare(right.model);
  });
};

const loadMacroDetails = async (
  macro: string,
  targetApp = APP_NAME,
): Promise<MacroDetails> => {
  const response = await fetch(macroConfigUrl(macro, targetApp), {
    ...getDefaultFetchInit(),
    method: "GET",
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(
      extractSplunkError(payload) ||
        `Load failed with HTTP ${response.status}.`,
    );
  }

  const entries = (
    payload as {
      entry?: Array<{
        acl?: { app?: string };
        content?: { definition?: unknown; description?: unknown };
      }>;
    } | null
  )?.entry;
  if (
    (targetApp === DATA_CENTER_NETWORKING_APP_NAME ||
      targetApp === INTERSIGHT_APP_NAME ||
      macro === "cisco_telemetry_metrics_indexes") &&
    entries?.[0]?.acl?.app !== targetApp
  ) {
    throw new Error("The index macro is unavailable in its owning app.");
  }
  const content = entries?.[0]?.content;
  return {
    definition: normalizeText(content?.definition).trim(),
    description: normalizeText(content?.description).trim(),
  };
};

const loadMacroDetailsByConfig = async (
  configs: readonly TunableMacroConfig[],
  { requireDefinitions = false }: { requireDefinitions?: boolean } = {},
): Promise<Record<string, MacroDetails>> => {
  const pairs = await Promise.all(
    configs.map(async (config) => {
      try {
        const details = await loadMacroDetails(config.macro, config.targetApp);
        if (requireDefinitions && !details.definition.trim()) {
          throw new Error("The current definition is empty.");
        }
        return [
          `${config.targetApp}:${config.macro}`,
          details,
        ] as const;
      } catch (error) {
        if (requireDefinitions) {
          const reason =
            error instanceof Error ? error.message : "Unknown load error.";
          throw new Error(
            `Current definition for ${config.macro} could not be loaded. ${reason}`,
          );
        }
        return [
          `${config.targetApp}:${config.macro}`,
          { definition: "", description: "" },
        ] as const;
      }
    }),
  );

  return Object.fromEntries(pairs);
};

const copyTextToClipboard = async (text: string): Promise<void> => {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall through to execCommand for plain-http Splunk Web sessions.
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, text.length);

  const copied = document.execCommand("copy");
  document.body.removeChild(textarea);

  if (!copied) {
    throw new Error("Clipboard copy was blocked by the browser.");
  }
};

const normalizeTimeParseResult = (
  result: TimeParseResult,
  fallbackTime: string,
): TimeParseResult => ({
  error: result.error
    ? { message: String(result.error.message || result.error) }
    : undefined,
  iso: result.iso,
  time: result.time || fallbackTime,
  displayValue: result.displayValue,
});

function CopyButton({
  text,
  label,
  targetRef,
}: {
  text: string;
  label: string;
  targetRef?: React.RefObject<HTMLTextAreaElement | null>;
}): JSX.Element {
  const [copyState, setCopyState] = useState<CopyState>("idle");

  const onCopy = useCallback(() => {
    if (!text) {
        return;
    }
    copyTextToClipboard(text)
      .then(() => {
        setCopyState("copied");
        window.setTimeout(() => setCopyState("idle"), 1400);
      })
      .catch(() => {
        const target = targetRef?.current;
        if (target) {
          target.focus();
          target.select();
          target.setSelectionRange(0, target.value.length);
          setCopyState("selected");
          window.setTimeout(() => setCopyState("idle"), 2600);
          return;
        }
        setCopyState("error");
        window.setTimeout(() => setCopyState("idle"), 2600);
      });
  }, [targetRef, text]);

  const icon =
    copyState === "copied" ? <Check size={16} /> : <ClipboardCopy size={16} />;
  let buttonLabel;
  if (copyState === "copied") {
    buttonLabel = "Copied";
  } else if (copyState === "selected") {
    buttonLabel = "Selected";
  } else if (copyState === "error") {
    buttonLabel = "Copy failed";
  } else {
    buttonLabel = label;
  }

  let clipboardMessage;
  if (copyState === "selected") {
    clipboardMessage = "Clipboard access was blocked, so the preview text was selected. Press Command-C or Ctrl-C.";
  } else if (copyState === "error") {
    clipboardMessage = "Clipboard access was blocked by the browser.";
  } else {
    clipboardMessage = undefined;
  }
  return (
    <button
      type="button"
      onClick={onCopy}
      disabled={!text}
      title={
        clipboardMessage
      }
      className={`${lightButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info`}
    >
      {icon}
      {buttonLabel}
    </button>
  );
}

function FieldPills({
  values,
  tone = "slate",
  expandable = false,
  valueLabel = "values",
  variant = "pills",
}: {
  values: string[];
  tone?: "slate" | "sky";
  expandable?: boolean;
  valueLabel?: string;
  variant?: "pills" | "plain";
}): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const valuesId = useId();
  const canExpand = expandable && values.length > 6;
  const visible = canExpand && expanded ? values : values.slice(0, 6);
  const extra = Math.max(0, values.length - visible.length);
  const chipAppearance = tone === "sky" ? "info" : "outline";

  if (!values.length) {
    return <span className="text-xs sui-color-muted">None detected</span>;
  }

  if (variant === "plain") {
    return (
      <div className="min-w-0 max-w-full overflow-hidden">
        <ul
          id={valuesId}
          className="m-0 flex min-w-0 max-w-full list-none flex-wrap gap-x-3 gap-y-1 overflow-hidden p-0"
        >
          {visible.map((value, index) => (
            <li key={value} className="min-w-0 max-w-full">
              <span className="break-all font-mono text-xs leading-5 sui-color-default">
                {value}{index < visible.length - 1 ? "," : ""}
              </span>
            </li>
          ))}
        </ul>
        {canExpand && (
          <Button
            appearance="subtle"
            onClick={() => setExpanded((current) => !current)}
            aria-controls={valuesId}
            aria-expanded={expanded}
            label={expanded ? "Show fewer" : `Show ${extra} more ${valueLabel}`}
          />
        )}
      </div>
    );
  }

  return (
    <div
      id={valuesId}
      className="flex min-w-0 max-w-full flex-wrap gap-1.5 overflow-hidden"
    >
      {visible.map((value) => (
        <Chip
          appearance={chipAppearance}
          key={value}
          style={{ maxWidth: "min(220px, 100%)" }}
          title={value}
        >
          <span className="block min-w-0 truncate font-mono">{value}</span>
        </Chip>
      ))}
      {canExpand && (
        <Button
          appearance="subtle"
          onClick={() => setExpanded((current) => !current)}
          aria-controls={valuesId}
          aria-expanded={expanded}
          label={
            expanded
              ? `Show fewer ${valueLabel}`
              : `Show ${extra} more ${valueLabel}`
          }
        />
      )}
      {extra > 0 && !canExpand && (
        <Chip appearance="outline">{extra} more</Chip>
      )}
    </div>
  );
}

function MacroInfoBox({
  macro,
  description,
}: {
  macro: string;
  description: string;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const boxId = `macro-info-${macro.replace(/[^a-z0-9_-]/gi, "-")}`;

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={boxId}
        title={`About ${macro}`}
        className="inline-flex h-7 w-7 items-center justify-center rounded border sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-bg-info sui-hover-color-info"
      >
        <Info size={15} aria-hidden="true" />
        <span className="sr-only">About {macro}</span>
      </button>
      {open && (
        <div
          id={boxId}
          role="note"
          className="mt-2 max-w-sm border sui-border-info sui-bg-section px-3 py-2 text-xs leading-5 sui-color-default"
        >
          {description || "No description is available for this macro."}
        </div>
      )}
    </div>
  );
}

function useTimeRangeParser(): {
  parseEarliest: TimeParseResult | undefined;
  parseLatest: TimeParseResult | undefined;
  handleRequestParseEarliest: (time: string) => void;
  handleRequestParseLatest: (time: string) => void;
} {
  const [parseEarliest, setParseEarliest] = useState<TimeParseResult>();
  const [parseLatest, setParseLatest] = useState<TimeParseResult>();
  const mountedRef = useRef(true);
  const earliestRequestRef = useRef(0);
  const latestRequestRef = useRef(0);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleRequestParseEarliest = useCallback((time: string) => {
    const requestId = earliestRequestRef.current + 1;
    earliestRequestRef.current = requestId;
    void timeParser(time, "en_US")
      .then((result: TimeParseResult) => {
        if (!mountedRef.current || requestId !== earliestRequestRef.current) {
          return;
        }
        setParseEarliest(normalizeTimeParseResult(result, time));
      })
      .catch(() => {
        if (!mountedRef.current || requestId !== earliestRequestRef.current) {
          return;
        }
        setParseEarliest({
          error: { message: "The time string could not be parsed" },
          time,
        });
      });
  }, []);

  const handleRequestParseLatest = useCallback((time: string) => {
    const requestId = latestRequestRef.current + 1;
    latestRequestRef.current = requestId;
    void timeParser(time || "now", "en_US")
      .then((result: TimeParseResult) => {
        if (!mountedRef.current || requestId !== latestRequestRef.current) {
          return;
        }
        setParseLatest(normalizeTimeParseResult(result, time));
      })
      .catch(() => {
        if (!mountedRef.current || requestId !== latestRequestRef.current) {
          return;
        }
        setParseLatest({
          error: { message: "The time string could not be parsed" },
          time,
        });
      });
  }, []);

  return {
    parseEarliest,
    parseLatest,
    handleRequestParseEarliest,
    handleRequestParseLatest,
  };
}

const SETUP_FLOW_STEPS = [
  "Welcome",
  "Verify readiness",
  "Review packages",
  "Set up Ask AI (optional)",
  "Configure data",
  "Tune CIM models",
  "Review & finish",
] as const;

type SetupEndpointProps = {
  kind: "start" | "finish";
  complete?: boolean;
};

function AccelerationGroupIcon({ checking, needsAttention }: { checking: boolean; needsAttention: boolean }) {
  if (checking) {return <Loader2 size={14} className="shrink-0 animate-spin sui-color-info" />;}
  if (needsAttention) {return <AlertTriangle size={14} className="shrink-0 sui-color-warning" />;}
  return <Check size={14} className="shrink-0 sui-color-positive" />;
}

const SetupEndpointMarker = styled.span`
  display: inline-grid;
  inline-size: 30px;
  block-size: 30px;
  flex: 0 0 30px;
  place-items: center;
  border: 2px solid var(--scd-setup-border-strong);
  border-radius: 50%;
  background: var(--scd-setup-surface);
  color: var(--scd-setup-muted);
  font-size: ${variables.fontSizeSmall};
  font-weight: ${variables.fontWeightHeavy};
`;

const SetupEndpointCopy = styled.span`
  display: flex;
  min-inline-size: 0;
  flex-direction: column;
  gap: ${variables.spacingXSmall};

  strong,
  small {
    display: block;
  }

  strong {
    color: var(--scd-setup-text);
    font-size: ${variables.fontSizeSmall};
    font-weight: ${variables.fontWeightBold};
    letter-spacing: 0.1em;
  }

  small {
    color: var(--scd-setup-subdued);
    font-size: ${variables.fontSizeSmall};
    line-height: ${variables.lineHeightSnug};
  }
`;

const SetupEndpointContainer = styled.div`
  display: flex;
  min-inline-size: 0;
  min-block-size: 44px;
  align-items: center;
  gap: ${variables.spacingMedium};
  padding: 0;
  background: transparent;
  color: var(--scd-setup-muted);

  &.is-complete ${SetupEndpointMarker} {
    border-color: var(--scd-setup-positive);
    background: var(--scd-setup-positive-surface);
    color: var(--scd-setup-positive-text);
  }
`;

const SetupProgressSidebar = styled.section`
  min-inline-size: 0;
  padding: ${variables.spacingLarge};
  border-inline-end: 1px solid var(--scd-setup-border);
  background: var(--scd-setup-surface);
`;

const SetupProgressBrand = styled.div`
  margin: 0 0 ${variables.spacingLarge};
  color: var(--scd-setup-text);
  font-size: ${variables.fontSizeXLarge};
  font-weight: ${variables.fontWeightBold};
`;

const SetupProgressDesktop = styled.div`
  display: grid;
  min-inline-size: 0;
  gap: ${variables.spacingMedium};
`;

const SetupRailLabel = styled.span`
  font-size: ${variables.fontSizeLarge};
  line-height: ${variables.lineHeightSnug};
  font-weight: ${variables.fontWeightSemiBold};
`;

const SetupVerticalStepBar = styled.div`
  min-inline-size: 0;
  padding-inline-start: ${variables.spacingXSmall};
`;

const SetupCompactStepLabel = styled.span`
  color: var(--scd-setup-muted);
  font-size: ${variables.fontSizeSmall};
  font-weight: ${variables.fontWeightBold};
  letter-spacing: 0.06em;
`;

const SetupCompactCurrentStep = styled.div`
  display: grid;
  min-inline-size: 0;
  justify-items: center;
  gap: ${variables.spacingXSmall};
  padding: ${variables.spacingXSmall} ${variables.spacingSmall};
  border: ${variables.inputBorderWidth} solid var(--scd-setup-border);
  border-radius: ${variables.borderRadius};
  background: var(--scd-setup-panel-secondary);
  text-align: center;
`;

const SetupCompactStepBar = styled.div`
  min-inline-size: 0;
  max-inline-size: 100%;
  overflow: hidden;
`;

const SetupCompactCurrentKicker = styled(SetupCompactStepLabel)`
  color: var(--scd-setup-info);
  line-height: ${variables.lineHeightSnug};
  text-transform: uppercase;
`;

const SetupCompactCurrentLabel = styled.span`
  display: block;
  max-inline-size: 100%;
  overflow: hidden;
  color: var(--scd-setup-text);
  font-size: ${variables.fontSizeLarge};
  font-weight: ${variables.fontWeightBold};
  line-height: ${variables.lineHeightSnug};
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SetupProgressCompact = styled.div`
  display: none;
`;

type SetupDefinitionPreviewProps = {
  $tone?: "active" | "default";
  children: React.ReactNode;
  className?: string;
  title?: string;
};

function SetupDefinitionTypography({
  $tone = "active",
  children,
  className,
  title,
}: SetupDefinitionPreviewProps): JSX.Element {
  return (
    <Typography
      as="code"
      className={className}
      color={$tone}
      title={title}
      variant="monoSmallBody"
      withReset
    >
      {children}
    </Typography>
  );
}

const SetupDefinitionPreview = styled(SetupDefinitionTypography)`
  display: block;
  overflow-wrap: anywhere;
  white-space: normal;
  word-break: break-word;
`;

const SetupTruncatedDefinitionPreview = styled(SetupDefinitionPreview)`
  overflow: hidden;
  text-overflow: ellipsis;
  overflow-wrap: normal;
  white-space: nowrap;
  word-break: normal;
`;

function SetupEndpoint({
  kind,
  complete = false,
}: SetupEndpointProps): JSX.Element {
  const isStart = kind === "start";
  let endpointStatus = "Activates after successful save";
  if (isStart) {
    endpointStatus = "Entry point before Step 1";
  } else if (complete) {
    endpointStatus = "Setup complete";
  }
  const endpointLetter = isStart ? "S" : "F";
  return (
    <SetupEndpointContainer
      className={`scd-setup__endpoint is-${kind}${complete ? " is-complete" : ""}`}
    >
      <SetupEndpointMarker aria-hidden="true" className="scd-setup__endpoint-marker">
        {complete ? <Check size={13} /> : endpointLetter}
      </SetupEndpointMarker>
      <SetupEndpointCopy className="scd-setup__endpoint-copy">
        <strong>{isStart ? "START" : "FINISH"}</strong>
        <small>{endpointStatus}</small>
      </SetupEndpointCopy>
    </SetupEndpointContainer>
  );
}

type SetupProgressRailProps = {
  activeStep: number;
  complete?: boolean;
};

function SetupProgressRail({
  activeStep,
  complete = false,
}: SetupProgressRailProps): JSX.Element {
  const activeStepId = Math.max(
    0,
    Math.min(activeStep - 1, SETUP_FLOW_STEPS.length - 1),
  );
  const steps = SETUP_FLOW_STEPS.map((label, index) => (
    <StepBar.Step key={label} stepId={index}>
      <SetupRailLabel>{label}</SetupRailLabel>
    </StepBar.Step>
  ));
  const compactSteps = SETUP_FLOW_STEPS.map((label, index) => (
    <StepBar.Step key={label} stepId={index}>
      <span aria-hidden="true">{index + 1}</span>
      <ScreenReaderContent>{label}</ScreenReaderContent>
    </StepBar.Step>
  ));

  return (
    <SetupProgressSidebar
      aria-label="Splunk Secure Networking Essentials setup progress"
      className="scd-setup__sidebar scd-setup__sidebar--react"
    >
      <SetupProgressBrand className="scd-setup__sidebar-brand">
        Splunk Secure Networking Essentials
      </SetupProgressBrand>
      <SetupProgressDesktop className="scd-setup__progress-desktop">
        <SetupEndpoint kind="start" complete={complete || activeStep > 1} />
        <SetupVerticalStepBar className="scd-setup__stepbar-vertical">
          <StepBar activeStepId={activeStepId} orientation="vertical">
            {steps}
          </StepBar>
        </SetupVerticalStepBar>
        <SetupEndpoint kind="finish" complete={complete} />
      </SetupProgressDesktop>
      <SetupProgressCompact className="scd-setup__progress-compact">
        <SetupCompactStepLabel aria-hidden="true" className="scd-setup__compact-label">
          START
        </SetupCompactStepLabel>
        <SetupCompactCurrentStep
          className="scd-setup__compact-current"
        >
          <SetupCompactStepBar className="scd-setup__stepbar-compact">
            <StepBar activeStepId={activeStepId}>{compactSteps}</StepBar>
          </SetupCompactStepBar>
          <SetupCompactCurrentKicker>
            Step {activeStepId + 1} of {SETUP_FLOW_STEPS.length}
          </SetupCompactCurrentKicker>
          <SetupCompactCurrentLabel>
            {SETUP_FLOW_STEPS[activeStepId]}
          </SetupCompactCurrentLabel>
        </SetupCompactCurrentStep>
        <SetupCompactStepLabel aria-hidden="true" className="scd-setup__compact-label">
          FINISH
        </SetupCompactStepLabel>
      </SetupProgressCompact>
    </SetupProgressSidebar>
  );
}

type SetupFlowShellProps = {
  activeStep: number;
  title: string;
  description: string;
  status: string;
  pendingChangeCount?: number;
  pendingChangeDetail?: string;
  surfaceRef: React.RefObject<HTMLElement>;
  headingRef: React.RefObject<HTMLHeadingElement>;
  children: React.ReactNode;
  actions: React.ReactNode;
  complete?: boolean;
};

const SetupActionFooter = styled.footer`
  z-index: ${variables.zindexLayer};
`;

const SetupHeaderTools = styled.div`
  display: flex;
  flex: 0 0 auto;
  align-items: flex-start;
  justify-content: flex-end;
  gap: ${variables.spacingLarge};
`;

const SetupDraftSummary = styled.div`
  display: grid;
  min-inline-size: 0;
  justify-items: end;
  gap: ${variables.spacingXSmall};
  color: var(--scd-setup-default);
  text-align: end;

  > div {
    display: flex;
    align-items: center;
    gap: ${variables.spacingSmall};
    font-size: ${variables.fontSizeSmall};
    font-weight: ${variables.fontWeightBold};
  }

  small {
    max-inline-size: ${variables.lineLengthMinimum};
    color: var(--scd-setup-muted);
    font-size: ${variables.fontSizeSmall};
    line-height: ${variables.lineHeightSnug};
  }
`;

const SetupRerunModal = styled(Modal)`
  width: min(540px, calc(100vw - ${variables.spacingXXLarge}));
`;

function SetupFlowShell({
  activeStep,
  title,
  description,
  status,
  pendingChangeCount,
  pendingChangeDetail,
  surfaceRef,
  headingRef,
  children,
  actions,
  complete = false,
}: SetupFlowShellProps): JSX.Element {
  const { colorScheme } = useAppThemeControls();
  const [showAbandonConfirmation, setShowAbandonConfirmation] = useState(false);
  const abandonButtonRef = useRef<HTMLButtonElement | null>(null);
  const progressLabel = complete
    ? "Setup complete"
    : `Step ${activeStep} of ${SETUP_FLOW_STEPS.length}`;
  const darkMode = colorScheme === "dark";
  const [footerSlot, setFooterSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!isIntegratedSetupView()) { return undefined; }
    const syncHeading = () => {
      setFooterSlot(document.getElementById("scd-setup-tuning-footer"));
      window.dispatchEvent(new CustomEvent("scd:tuning-heading", {
        detail: { step: complete ? SETUP_FLOW_STEPS.length + 1 : activeStep, title, description },
      }));
    };
    syncHeading();
    window.addEventListener("scd:tuning-visible", syncHeading);
    return () => window.removeEventListener("scd:tuning-visible", syncHeading);
  }, [activeStep, complete, title, description]);

  return (
    <>
      {isIntegratedSetupView() ? <>
        <section ref={surfaceRef} className="grid min-w-0 gap-4 sui-color-active">
          {typeof pendingChangeCount === "number" && <div className="text-sm sui-color-default">
            <strong>Draft plan · {pendingChangeCount} pending</strong> {pendingChangeDetail}
          </div>}
          {children}
        </section>
        {footerSlot && createPortal(<>
          <div className="scd-setup__action-status">
            <div className="scd-setup__step-kicker">{progressLabel}</div>
            <p className="scd-setup__action-note" role="status">{status}</p>
          </div>
          <div className="scd-setup__action-buttons">
            {!complete && <Button appearance="secondary" label="Cancel setup"
              elementRef={abandonButtonRef} onClick={() => setShowAbandonConfirmation(true)} />}
            {actions}
          </div>
        </>, footerSlot)}
      </> : <main
        ref={surfaceRef}
        className={`${darkMode ? "scd-admin-dark scd-c3-atmosphere" : ""} sui-bg-page sui-color-active`}
      >
        <div className="scd-setup__shell scd-setup__shell--react">
        <SetupProgressRail
          activeStep={activeStep}
          complete={complete}
        />
        <section className="scd-setup__stage grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)_auto]">
          <header className="scd-setup__header border-b sui-border-weak sui-bg-section px-5 py-5 sm:px-7 lg:px-10">
            <div className="scd-setup__brand">
              <div>
                <div className="text-xs font-bold uppercase tracking-[0.08em] sui-color-info">
                  {progressLabel}
                </div>
                <h1
                  ref={headingRef}
                  tabIndex={-1}
                  className="mt-1 text-2xl font-bold leading-tight sui-color-active"
                >
                  {title}
                </h1>
                <p className="mt-1.5 max-w-3xl text-sm leading-6 sui-color-default">
                  {description}
                </p>
              </div>
              <SetupHeaderTools className="scd-setup__header-tools">
                  <PageThemeToggle confirmReload />
                {typeof pendingChangeCount === "number" ? (
                  <SetupDraftSummary
                    className="scd-setup__draft-summary"
                  >
                    <div>
                      <span>Draft plan</span>
                      <Badge
                        label={
                          pendingChangeCount
                            ? `${pendingChangeCount} pending`
                            : "No changes"
                        }
                      />
                    </div>
                    <small>
                      {pendingChangeCount
                        ? pendingChangeDetail || "Nothing is saved until Step 7 confirmation."
                        : "Nothing is queued to save."}
                    </small>
                  </SetupDraftSummary>
                ) : null}
              </SetupHeaderTools>
            </div>
          </header>
          <div className="scd-setup__content min-h-0 min-w-0 overflow-auto px-5 py-5 sm:px-7 lg:px-10">
            <div className="mx-auto grid max-w-[1080px] gap-4">{children}</div>
          </div>
          <SetupActionFooter
            className="scd-setup__actions sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t sui-border-default sui-bg-section px-5 py-3 sui-shadow-overlay sm:px-7 lg:px-10"
          >
            <div>
              <div className="text-xs font-bold uppercase tracking-wide sui-color-info">
                {progressLabel}
              </div>
              <div
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className="mt-0.5 max-w-2xl text-sm sui-color-default"
              >
                {status}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!complete ? (
                <Button
                  elementRef={abandonButtonRef}
                  onClick={() => setShowAbandonConfirmation(true)}
                  appearance="secondary"
                  label="Cancel setup"
                />
              ) : null}
              {actions}
            </div>
          </SetupActionFooter>
          </section>
        </div>
      </main>}
      <Modal
        open={showAbandonConfirmation}
        onRequestClose={() => setShowAbandonConfirmation(false)}
        returnFocus={abandonButtonRef}
        style={{ width: "min(520px, calc(100vw - 32px))" }}
      >
        <Modal.Header title="Abandon setup?" />
        <Modal.Body>
          Your unsaved routing, CIM, and performance choices will be discarded.
          No settings will be changed, and you can restart setup later.
        </Modal.Body>
        <Modal.Footer>
          <Button
            appearance="secondary"
            onClick={() => setShowAbandonConfirmation(false)}
            label="Keep setting up"
          />
          <Button
            appearance="destructive"
            onClick={() => window.location.assign(splunkAppViewUrl(APP_HOME_VIEW))}
            label="Abandon setup"
          />
        </Modal.Footer>
      </Modal>
    </>
  );
}

export default function MacroIndexTuningPage(): JSX.Element {
  const setupMode = isInitialSetupMode();
  const integratedSetupView = isIntegratedSetupView();
  const modernSetup = integratedSetupView && document.getElementById("scd-setup-root")?.dataset.layout === "v2";
  const [routingFocus, setRoutingFocus] = useState("");
  const { colorScheme } = useAppThemeControls();
  const [setupRoute, setSetupRoute] = useState(() =>
    typeof window === "undefined"
      ? ""
      : window.location.hash.replace(/^#/, ""),
  );
  const applicableDataModelRequirements = useMemo(
    () =>
      selectApplicableDataModelRequirements(
        CORE_DATA_MODEL_REQUIREMENTS,
        setupMode ? readDetectedSetupCapabilityIds() : null,
      ),
    [setupMode],
  );
  const [rows, setRows] = useState<EditableMacroRow[]>([]);
  const [cimRows, setCimRows] = useState<EditableMacroRow[]>([]);
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [cimScanState, setCimScanState] = useState<ScanState>("idle");
  const [error, setError] = useState<string>("");
  const [cimError, setCimError] = useState<string>("");
  const [searchSpl, setSearchSpl] = useState<string>("");
  const [timeRange, setTimeRange] = useState<SearchTimeRange>(
    DEFAULT_FAST_TIME_RANGE,
  );
  const [cimTimeRange, setCimTimeRange] = useState<SearchTimeRange>(
    DEFAULT_CIM_TIME_RANGE,
  );
  const [selectedCimMacro, setSelectedCimMacro] = useState<string>(
    CIM_MACRO_NAMES[0] || "",
  );
  const [selectedSetupCimMacroNames, setSelectedSetupCimMacroNames] =
    useState<string[]>([]);
  const [filterText, setFilterText] = useState("");
  const [collapsedRowGroups, setCollapsedRowGroups] = useState<
    Record<string, boolean>
  >(() => Object.fromEntries(TARGET_APP_ORDER.map((app) => [app, true])));
  const [expandedDashboardSections, setExpandedDashboardSections] = useState<
    Record<DashboardSectionKey, boolean>
  >({
    appCoverage: false,
    performance: true,
    acceleration: false,
    dashboardMacros: true,
    externalMacros: false,
    diagnostics: false,
  });
  const [installedAppIds, setInstalledAppIds] = useState<Set<string>>(
    () => new Set([APP_NAME]),
  );
  const [metricsWarning, setMetricsWarning] = useState("");
  const [appInventoryError, setAppInventoryError] = useState("");
  const [availableIndexNames, setAvailableIndexNames] = useState<string[]>([]);
  const [indexInventoryState, setIndexInventoryState] =
    useState<InventoryLoadState>("idle");
  const [indexInventoryError, setIndexInventoryError] = useState("");
  const [saveStatuses, setSaveStatuses] = useState<Record<string, SaveStatus>>(
    {},
  );
  const [cimBulkSaveStatus, setCimBulkSaveStatus] = useState<SaveStatus>({
    state: "idle",
  });
  const isCimBulkSaving = cimBulkSaveStatus.state === "saving";
  const [adhocDefinition, setAdhocDefinition] = useState(
    DEFAULT_SUMMARIESONLY_DEFINITION,
  );
  const [initialAdhocDefinition, setInitialAdhocDefinition] = useState(
    DEFAULT_SUMMARIESONLY_DEFINITION,
  );
  const [adhocDescription, setAdhocDescription] = useState(
    DEFAULT_SUMMARIESONLY_DESCRIPTION,
  );
  const [adhocStatus, setAdhocStatus] = useState<SaveStatus>({ state: "idle" });
  const [dataModelReadiness, setDataModelReadiness] = useState<
    DataModelAcceleration[]
  >(() =>
    applicableDataModelRequirements.map((requirement) => ({
      ...requirement,
      state: "checking",
      earliestTime: "",
      allowOldSummaries: false,
      message: "Checking acceleration",
    })),
  );
  const [dataModelReadinessCheckedAt, setDataModelReadinessCheckedAt] =
    useState<number | null>(null);
  const [setupStatus, setSetupStatus] = useState<SaveStatus>({ state: "idle" });
  const [setupComplete, setSetupComplete] = useState(false);
  const [setupCompletionSummary, setSetupCompletionSummary] =
    useState<SetupCompletionSummary | null>(null);
  const [cimDiscoveryProgress, setCimDiscoveryProgress] =
    useState<CimDiscoveryProgressState>(createInitialCimDiscoveryProgress);
  const [showFinishConfirmation, setShowFinishConfirmation] = useState(false);
  const [setupEditor, setSetupEditor] = useState<SetupEditorState | null>(null);
  const [setupRerunScope, setSetupRerunScope] =
    useState<SetupRerunScope | null>(null);
  const [appInventoryState, setAppInventoryState] =
    useState<InventoryLoadState>("loading");
  const abortRef = useRef<AbortController | null>(null);
  const cimAbortRef = useRef<AbortController | null>(null);
  const cimRowLoadRequestRef = useRef(0);
  const hasVerifiedAppInventoryRef = useRef(false);
  const setupRoutingScanStartedRef = useRef(false);
  const searchSplRef = useRef<string>("");
  const macroPreviewRef = useRef<HTMLTextAreaElement>(null);
  const setupSurfaceRef = useRef<HTMLElement>(null);
  const setupHeadingRef = useRef<HTMLHeadingElement>(null);
  const finishSetupButtonRef = useRef<HTMLButtonElement | null>(null);
  const setupEditButtonRef = useRef<HTMLButtonElement | null>(null);
  const routingScanButtonRef = useRef<HTMLButtonElement | null>(null);
  const cimScanButtonRef = useRef<HTMLButtonElement | null>(null);
  const setupRerunReturnFocusRef = useRef<HTMLButtonElement | null>(null);
  const setupRerunScopeRef = useRef<SetupRerunScope>("routing");
  const setupEditButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const setupEditButtonKeyRef = useRef("");
  const returnSetupEditorFocus = useCallback(() => {
    const buttonKey = setupEditButtonKeyRef.current;
    window.requestAnimationFrame(() => {
      const target =
        setupEditButtonRefs.current.get(buttonKey) ??
        setupEditButtonRef.current;
      target?.focus();
    });
  }, []);
  const fastTimeParser = useTimeRangeParser();
  const cimTimeParser = useTimeRangeParser();
  const allRows = useMemo(() => [...rows, ...cimRows], [cimRows, rows]);
  const isOptionalCimSetupPage = setupMode && setupRoute === "tune-cim";

  useEffect(() => {
    if (!setupMode) {
      return undefined;
    }
    const updateRoute = () => {
      const nextRoute = window.location.hash.replace(/^#/, "");
      if (
        nextRoute === "tune-indexes" &&
        !setupRoutingScanStartedRef.current
      ) {
        setAppInventoryState("loading");
      }
      setSetupRoute(nextRoute);
    };
    window.addEventListener("hashchange", updateRoute);
    return () => window.removeEventListener("hashchange", updateRoute);
  }, [setupMode]);

  useEffect(() => {
    if (!setupMode) {
      return undefined;
    }
    const lightMode = colorScheme === "light";
    document.documentElement.classList.toggle("scd-setup-light-page", lightMode);
    const staticSetupRoot = document.getElementById("scd-setup-root");
    staticSetupRoot?.classList.toggle("scd-setup-theme-light", lightMode);
    if (staticSetupRoot) {
      staticSetupRoot.dataset.colorScheme = lightMode ? "light" : "dark";
    }
    return () => {
      document.documentElement.classList.remove("scd-setup-light-page");
    };
  }, [colorScheme, setupMode]);

  useEffect(() => {
    if (
      !setupMode ||
      (!setupComplete &&
        !["tune-indexes", "tune-cim", "review"].includes(setupRoute))
    ) {
      return;
    }
    window.requestAnimationFrame(() => {
      setupSurfaceRef.current
        ?.querySelector<HTMLElement>(".scd-setup__content")
        ?.scrollTo({ top: 0 });
      setupHeadingRef.current?.focus();
    });
  }, [setupComplete, setupMode, setupRoute]);
  const [scdIndexMacroNames, setScdIndexMacroNames] = useState<string[]>([
    ...FALLBACK_SCD_INDEX_MACRO_NAMES,
  ]);
  const tuningMacroCatalog = useMemo(
    () => buildTuningMacroCatalog(scdIndexMacroNames),
    [scdIndexMacroNames],
  );
  const {
    fastTuningMacroNameSet,
    indexMacroNameSet,
    tunableMacroNameSet,
    macroConfigByName,
  } = tuningMacroCatalog;

  const installedTargetApps = useMemo(
    () =>
      TARGET_APP_ORDER.filter((targetApp) => installedAppIds.has(targetApp)),
    [installedAppIds],
  );

  useEffect(() => {
    if (!setupMode || !setupSurfaceRef.current) {
        return undefined;
    }
    const surface = setupSurfaceRef.current;
    const updateFooterInset = () => {
      surface.style.setProperty(
        "--scd-setup-footer-left",
        `${Math.max(0, Math.round(surface.getBoundingClientRect().left))}px`,
      );
    };
    const resizeObserver = new ResizeObserver(updateFooterInset);
    resizeObserver.observe(surface);
    window.addEventListener("resize", updateFooterInset);
    updateFooterInset();
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateFooterInset);
    };
  }, [setupMode]);
  const isTargetAppInstalled = useCallback(
    (targetApp: string): boolean => installedAppIds.has(targetApp),
    [installedAppIds],
  );

  useEffect(() => {
    let disposed = false;
    void loadInstalledAppIds()
      .then((appIds) => {
        if (disposed) {
            return;
        }
        hasVerifiedAppInventoryRef.current = true;
        setInstalledAppIds((currentAppIds) => {
          const inventoryUnchanged =
            currentAppIds.size === appIds.size &&
            [...currentAppIds].every((appId) => appIds.has(appId));
          return inventoryUnchanged ? currentAppIds : appIds;
        });
        setAppInventoryError("");
        setAppInventoryState("ready");
      })
      .catch(() => {
        if (disposed) {
            return;
        }
        const hasVerifiedInventory = hasVerifiedAppInventoryRef.current;
        if (!hasVerifiedInventory) {
          setInstalledAppIds(new Set([APP_NAME]));
        }
        setAppInventoryState("error");
        setAppInventoryError(
          hasVerifiedInventory
            ? "Companion apps could not be refreshed. The last verified app inventory and existing draft definitions are preserved."
            : "Companion apps could not be verified, so their macro definitions are hidden.",
        );
      });
    return () => {
      disposed = true;
    };
  }, [setupMode, setupRoute]);

  useEffect(() => {
    if (
      !setupMode ||
      !["tune-indexes", "tune-cim"].includes(setupRoute)
    ) {
      return undefined;
    }
    let disposed = false;
    setIndexInventoryState("loading");
    setIndexInventoryError("");
    void loadAvailableIndexNames()
      .then((indexNames) => {
        if (disposed) {
            return;
        }
        setAvailableIndexNames(indexNames);
        setIndexInventoryState("ready");
      })
      .catch((inventoryError: unknown) => {
        if (disposed) {
            return;
        }
        setAvailableIndexNames([]);
        setIndexInventoryState("error");
        setIndexInventoryError(
          inventoryError instanceof Error
            ? inventoryError.message
            : "The available index list could not be loaded.",
        );
      });
    return () => {
      disposed = true;
    };
  }, [setupMode, setupRoute]);

  const generatedMacroStanzasByApp = useMemo<Record<string, string>>(
    () =>
      Object.fromEntries(
        installedTargetApps.map((targetApp) => [
          targetApp,
          buildMacroStanzas(allRows, targetApp, tunableMacroNameSet),
        ]),
      ),
    [allRows, installedTargetApps, tunableMacroNameSet],
  );
  const macroStanzas = useMemo(() => {
    const sections = installedTargetApps.flatMap((targetApp) => {
      const parts = [
        targetApp === APP_NAME
          ? buildMacroStanza(
              ADHOC_MACRO_NAME,
              adhocDefinition,
              adhocDescription,
            )
          : "",
        generatedMacroStanzasByApp[targetApp] || "",
      ].filter(Boolean);
      return parts.length
        ? [`# ${targetApp}/local/macros.conf\n${parts.join("\n\n")}`]
        : [];
    });
    return sections.join("\n\n");
  }, [
    adhocDefinition,
    adhocDescription,
    generatedMacroStanzasByApp,
    installedTargetApps,
  ]);
  const hasUnknown = rows.some((row) => row.macro === "unknown");
  const fastTunableRows = rows.filter(
    (row) =>
      fastTuningMacroNameSet.has(row.macro) &&
      isTargetAppInstalled(row.targetApp),
  );
  const cimMacroRows = cimRows.filter(
    (row) =>
      CIM_MACRO_NAME_SET.has(row.macro) &&
      isTargetAppInstalled(row.targetApp),
  );
  const tunableRows = [...fastTunableRows, ...cimMacroRows];
  const indexMacroRows = tunableRows.filter((row) =>
    indexMacroNameSet.has(row.macro),
  );
  const modelMacroRows = tunableRows.filter(
    (row) =>
      row.targetApp !== APP_NAME &&
      row.targetApp !== CIM_APP_NAME &&
      isTargetAppInstalled(row.targetApp),
  );
  const rowsToSave = fastTunableRows.filter(
    (row) => isTargetAppInstalled(row.targetApp) && row.draftDefinition.trim(),
  );
  const cimRowsToSave = cimMacroRows.filter(
    (row) => isTargetAppInstalled(row.targetApp) && row.draftDefinition.trim(),
  );
  const setupScdRowsToSave = useMemo(
    () =>
      rows.filter(
        (row) =>
          row.targetApp === APP_NAME &&
          row.macro.startsWith("index_") &&
          row.events > 0 &&
          row.draftDefinition.trim(),
      ),
    [rows],
  );
  const setupExternalRowsToSave = useMemo(
    () =>
      rows.filter(
        (row) =>
          row.targetApp !== APP_NAME &&
          row.targetApp !== CIM_APP_NAME &&
          fastTuningMacroNameSet.has(row.macro) &&
          isTargetAppInstalled(row.targetApp) &&
          row.events > 0 &&
          row.draftDefinition.trim(),
      ),
    [fastTuningMacroNameSet, isTargetAppInstalled, rows],
  );
  const selectedSetupCimMacroNameSet = useMemo(
    () => new Set(selectedSetupCimMacroNames),
    [selectedSetupCimMacroNames],
  );
  const setupCimMatchedRows = useMemo(
    () =>
      cimScanState === "ready"
        ? cimRows.filter(
            (row) =>
              row.targetApp === CIM_APP_NAME &&
              isTargetAppInstalled(row.targetApp) &&
              row.events > 0,
          )
        : [],
    [cimRows, cimScanState, isTargetAppInstalled],
  );
  const setupCimSelectableRows = useMemo(
    () =>
      cimScanState === "ready"
        ? cimRows.filter(
            (row) =>
              row.targetApp === CIM_APP_NAME &&
              isTargetAppInstalled(row.targetApp) &&
              (row.events > 0 || selectedSetupCimMacroNameSet.has(row.macro)),
          )
        : [],
    [
      cimRows,
      cimScanState,
      isTargetAppInstalled,
      selectedSetupCimMacroNameSet,
    ],
  );
  const setupCimRowsToSave = useMemo(
    () =>
      cimScanState === "ready"
        ? selectCimRowsByMacroNames(
            cimRows,
            selectedSetupCimMacroNames,
          ).filter(
            (row) =>
              row.targetApp === CIM_APP_NAME &&
              isTargetAppInstalled(row.targetApp) &&
              row.draftDefinition.trim(),
          )
        : [],
    [
      cimRows,
      cimScanState,
      isTargetAppInstalled,
      selectedSetupCimMacroNames,
    ],
  );
  const setupRowsToSave = useMemo(
    () => [...setupScdRowsToSave, ...setupExternalRowsToSave],
    [setupExternalRowsToSave, setupScdRowsToSave],
  );
  const setupRoutingChangesToSave = useMemo(
    () =>
      setupRowsToSave.filter((row) =>
        definitionChanged(row.definition, row.draftDefinition),
      ),
    [setupRowsToSave],
  );
  const setupCimChangesToSave = useMemo(
    () =>
      setupCimRowsToSave.filter((row) =>
        definitionChanged(row.definition, row.draftDefinition),
      ),
    [setupCimRowsToSave],
  );
  const shouldSaveAdhocDefinition = definitionChanged(
    initialAdhocDefinition,
    adhocDefinition,
  );
  const setupChanges = useMemo<SetupChange[]>(() => {
    const changes: SetupChange[] = [];
    setupRowsToSave.forEach((row) => {
      changes.push({
        kind: "Routing macro",
        targetApp: row.targetApp,
        setting: row.macro,
        currentValue: row.definition || "Not set",
        proposedValue: row.draftDefinition,
      });
    });
    setupCimRowsToSave.forEach((row) => {
      changes.push({
        kind: "CIM allowlist",
        targetApp: row.targetApp,
        setting: row.macro,
        currentValue: row.definition || "Not set",
        proposedValue: row.draftDefinition,
      });
    });
    if (shouldSaveAdhocDefinition) {
      changes.push({
        kind: "Search performance",
        targetApp: APP_NAME,
        setting: ADHOC_MACRO_NAME,
        currentValue: initialAdhocDefinition || "Not set",
        proposedValue: adhocDefinition,
      });
    }
    return changes;
  }, [
    adhocDefinition,
    initialAdhocDefinition,
    setupCimRowsToSave,
    setupRowsToSave,
    shouldSaveAdhocDefinition,
  ]);
  const setupChangedAppCount = useMemo(
    () => new Set(setupChanges.map((change) => change.targetApp)).size,
    [setupChanges],
  );
  const setupPendingChangeDetail = useMemo(() => {
    const parts = [
      setupRowsToSave.length
        ? `${setupRowsToSave.length} routing`
        : "",
      setupCimRowsToSave.length
        ? `${setupCimRowsToSave.length} CIM`
        : "",
      shouldSaveAdhocDefinition ? "1 performance" : "",
    ].filter(Boolean);
    return parts.length
      ? `${parts.join(" · ")} · Not saved until final confirmation.`
      : "Nothing is queued to save.";
  }, [
    setupCimRowsToSave.length,
    setupRowsToSave.length,
    shouldSaveAdhocDefinition,
  ]);
  useEffect(() => {
    if (!setupMode || setupComplete || setupChanges.length === 0) {
      return undefined;
    }
    const preventDraftLoss = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // eslint-disable-next-line no-param-reassign -- The browser reads returnValue from this BeforeUnloadEvent to confirm leaving unsaved changes.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventDraftLoss);
    return () => window.removeEventListener("beforeunload", preventDraftLoss);
  }, [setupChanges.length, setupComplete, setupMode]);
  const summariesOnlyEnabled = usesSummariesOnly(adhocDefinition);
  const requiredDataModels = dataModelReadiness.filter(
    (item) => item.priority === "required",
  );
  const allRequiredDataModelsAccelerated =
    requiredDataModels.length ===
      applicableDataModelRequirements.filter(
        (requirement) => requirement.priority === "required",
      ).length && requiredDataModels.every((item) => item.state === "enabled");
  const accelerationCheckInProgress = dataModelReadiness.some(
    (item) => item.state === "checking",
  );
  const summariesOnlyBlocked =
    summariesOnlyEnabled && !allRequiredDataModelsAccelerated;
  const filterTerms = useMemo(
    () => filterText.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [filterText],
  );
  const filteredRows = useMemo(
    () => rows.filter((row) => rowMatchesFilter(row, filterTerms)),
    [filterTerms, rows],
  );
  const dashboardMacroRows = rows.filter((row) => row.targetApp === APP_NAME);
  const externalAppMacroRows = modelMacroRows;
  const filteredDashboardMacroRows = filteredRows.filter(
    (row) => row.targetApp === APP_NAME,
  );
  const filteredExternalAppMacroRows = filteredRows.filter(
    (row) =>
      row.targetApp !== APP_NAME &&
      row.targetApp !== CIM_APP_NAME &&
      fastTuningMacroNameSet.has(row.macro) &&
      isTargetAppInstalled(row.targetApp),
  );
  const filteredCimRows = useMemo(
    () =>
      cimRows.filter(
        (row) =>
          isTargetAppInstalled(row.targetApp) &&
          rowMatchesFilter(row, filterTerms),
      ),
    [cimRows, filterTerms, isTargetAppInstalled],
  );
  const filteredDashboardMacroGroups = useMemo(
    () => groupRowsByTargetApp(filteredDashboardMacroRows),
    [filteredDashboardMacroRows],
  );
  const filteredExternalAppMacroGroups = useMemo(
    () => groupRowsByTargetApp(filteredExternalAppMacroRows),
    [filteredExternalAppMacroRows],
  );
  const isCimGroupCollapsed = Boolean(collapsedRowGroups[CIM_APP_NAME]);
  const totalEvents = rows
    .filter((row) => row.targetApp === APP_NAME)
    .reduce((sum, row) => sum + row.events, 0);
  const totalIndexValues = indexMacroRows.reduce(
    (sum, row) => sum + extractIndexTokens(row.draftDefinition).length,
    0,
  );
  const externalAppMacroSummaries = installedTargetApps.filter(
    (targetApp) => targetApp !== APP_NAME && targetApp !== CIM_APP_NAME,
  ).map((targetApp) => {
    const appRows = modelMacroRows.filter((row) => row.targetApp === targetApp);
    return {
      targetApp,
      label: getTargetAppLabel(targetApp),
      rows: appRows,
      matchedMacroCount: appRows.filter((row) => row.events > 0).length,
      indexCount: appRows.reduce(
        (sum, row) => sum + extractIndexTokens(row.draftDefinition).length,
        0,
      ),
      eventCount: appRows.reduce((sum, row) => sum + row.events, 0),
    };
  });
  const isLoading = scanState === "loading";
  const isCimLoading = cimScanState === "loading";
  const cimDiscoveryPercent = Math.round(
    (cimDiscoveryProgress.completed /
      Math.max(1, cimDiscoveryProgress.total)) *
      100,
  );
  const cimDiscoverySuccessfulCount = Object.values(
    cimDiscoveryProgress.modelStates,
  ).filter((state) => state === "complete").length;
  const cimDiscoveryIssueCount = Math.max(
    0,
    cimDiscoveryProgress.total - cimDiscoverySuccessfulCount,
  );
  const cimDiscoveryIssueModels = CIM_DATA_MODEL_DISCOVERY_CONFIGS.filter(
    ({ macro }) => cimDiscoveryProgress.modelStates[macro] !== "complete",
  ).map(({ model }) => model);
  const cimDiscoveryIssueSummary = cimDiscoveryIssueModels.length
    ? ` Retry: ${cimDiscoveryIssueModels.slice(0, 4).join(", ")}${
        cimDiscoveryIssueModels.length > 4
          ? `, and ${cimDiscoveryIssueModels.length - 4} more`
          : ""
      }.`
    : "";
  const isSavingAll = Object.values(saveStatuses).some(
    (status) => status.state === "saving",
  );
  const isSavingCim =
    isCimBulkSaving ||
    cimRowsToSave.some(
      (row) => saveStatuses[macroStatusKey(row)]?.state === "saving",
    );
  const setupIndexValueCount = setupRowsToSave.reduce(
    (sum, row) => sum + extractIndexTokens(row.draftDefinition).length,
    0,
  );
  const unknownSourcetypeGroups = rows.filter(
    (row) => row.macro === "unknown",
  ).length;
  const acceleratedRequiredModels = requiredDataModels.filter(
    (item) => item.state === "enabled",
  ).length;
  const acceleratedDataModelCount = dataModelReadiness.filter(
    (item) => item.state === "enabled",
  ).length;
  const dataModelsNeedingAttention = dataModelReadiness.filter(
    (item) =>
      item.state === "disabled" ||
      item.state === "missing" ||
      item.state === "error",
  );
  const dataModelGroups = useMemo<DataModelGroup[]>(() => {
    const groupsByApp = new Map<string, DataModelAcceleration[]>();
    dataModelReadiness.forEach((item) => {
      const appItems = groupsByApp.get(item.app) || [];
      appItems.push(item);
      groupsByApp.set(item.app, appItems);
    });

    return DATA_MODEL_APP_ORDER.flatMap((app) => {
      const items = groupsByApp.get(app);
      if (!items?.length) {
        return [];
      }
      return [
        {
          app,
          label: DATA_MODEL_APP_LABELS[app] || app,
          items,
          enabledCount: items.filter((item) => item.state === "enabled").length,
          attentionCount: items.filter(
            (item) =>
              item.state === "disabled" ||
              item.state === "missing" ||
              item.state === "error",
          ).length,
          checkingCount: items.filter((item) => item.state === "checking")
            .length,
        },
      ];
    });
  }, [dataModelReadiness]);
  const selectSetupPerformanceMode = (acceleratedOnly: boolean) => {
    setAdhocDefinition(
      acceleratedOnly
        ? ACCELERATED_SUMMARIESONLY_DEFINITION
        : DEFAULT_SUMMARIESONLY_DEFINITION,
    );
    setAdhocStatus({ state: "idle" });
  };
  const resolvedSearchSpl = useMemo(
    () =>
      searchSpl ? injectIndexMacroOrClause(searchSpl, scdIndexMacroNames) : "",
    [scdIndexMacroNames, searchSpl],
  );
  const cimDiscoveryIndexes = useMemo(
    () => collectConcreteCimDiscoveryIndexes(setupRowsToSave),
    [setupRowsToSave],
  );
  const resolvedCimSearchSpl = useMemo(
    () =>
      cimDiscoveryIndexes.length
        ? buildCimDataModelDiscoverySearch(
            CIM_DATA_MODEL_DISCOVERY_CONFIGS[0],
            cimDiscoveryIndexes,
          )
        : "",
    [cimDiscoveryIndexes],
  );
  const openSearchUrl = resolvedSearchSpl
    ? splunkSearchAppUrl(resolvedSearchSpl, timeRange)
    : "";
  const openCimSearchUrl = resolvedCimSearchSpl
    ? splunkSearchAppUrl(resolvedCimSearchSpl, cimTimeRange)
    : "";
  const openAccelerationSearchUrl = splunkSearchAppUrl(
    DATA_MODEL_ACCELERATION_SEARCH,
    { earliest: "0", latest: "now" },
  );
  const macrosManagerUrl = splunkManagerUrl("data/macros");
  const externalAppMacroManagerLinks = installedTargetApps.filter(
    (targetApp) => targetApp !== APP_NAME && targetApp !== CIM_APP_NAME,
  ).map((targetApp) => ({
    targetApp,
    href: splunkAppManagerUrl(targetApp, "data/macros"),
  }));
  const cimMacrosManagerUrl = splunkAppManagerUrl(CIM_APP_NAME, "data/macros");

  const handleFastTimeRangeChange = useCallback(
    (_event: React.SyntheticEvent, data?: TimeRangeChange) => {
      setTimeRange((current) => ({
        earliest: data?.earliest ?? current.earliest,
        latest: data?.latest ?? current.latest,
      }));
    },
    [],
  );

  const handleCimTimeRangeChange = useCallback(
    (_event: React.SyntheticEvent, data?: TimeRangeChange) => {
      setCimTimeRange((current) => ({
        earliest: data?.earliest ?? current.earliest,
        latest: data?.latest ?? current.latest,
      }));
    },
    [],
  );

  const loadTuningSearch = useCallback(async (): Promise<string> => {
    if (searchSplRef.current) {
        return searchSplRef.current;
    }
    const catalogue = await getSearchbaseCatalogue({ includeHidden: true });
    const record = catalogue.find(
      (item) =>
        item.id === TUNING_SEARCHBASE_ID ||
        item.searchName === TUNING_SEARCH_NAME,
    );
    if (!record?.search) {
      throw new Error(
        `Could not find ${TUNING_SEARCHBASE_ID} in searchbase.conf.`,
      );
    }
    searchSplRef.current = record.search;
    setSearchSpl(record.search);
    return record.search;
  }, []);

  const runScan = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setScanState("loading");
    setError("");
    setSaveStatuses({});

    try {
      setMetricsWarning("");
      const rawSpl = await loadTuningSearch();
      const discoveredIndexMacroNames = await loadScdIndexMacroNames();
      setScdIndexMacroNames(discoveredIndexMacroNames);
      const catalog = buildTuningMacroCatalog(discoveredIndexMacroNames);
      const availableMacroConfigs = catalog.fastTuningMacroConfigs.filter(
        (config) => isTargetAppInstalled(config.targetApp),
      );
      const spl = injectIndexMacroOrClause(rawSpl, discoveredIndexMacroNames);
      const result = await runSearch({
        spl,
        earliestTime: timeRange.earliest,
        latestTime: timeRange.latest,
        count: 0,
        tag: TUNING_SEARCHBASE_ID,
        signal: controller.signal,
      });
      const currentDetails = await loadMacroDetailsByConfig(
        availableMacroConfigs,
      );
      const parsed = ((result.results || []) as Record<string, unknown>[])
        .map((row) => parseSearchResult(row, catalog.macroConfigByName))
        .filter((row): row is MacroRow => Boolean(row));
      const telemetry = "cisco_telemetry_metrics_indexes";
      const supportedConfigs = availableMacroConfigs.filter(({ macro, targetApp }) =>
        (macro !== telemetry && targetApp !== DATA_CENTER_NETWORKING_APP_NAME && targetApp !== INTERSIGHT_APP_NAME) ||
        Boolean(currentDetails[`${targetApp}:${macro}`]?.definition.trim()),
      );
      if (controller.signal.aborted) {return;}
      if (supportedConfigs.some(({ macro }) => macro === telemetry)) {
        try {
          const metrics = await runSearch({
            spl: CATALYST_METRICS_SEARCH,
            earliestTime: timeRange.earliest,
            latestTime: timeRange.latest,
            count: 1,
            tag: `${TUNING_SEARCHBASE_ID}:telemetry`,
            signal: controller.signal,
          });
          const row = parseSearchResult(
            { ...metrics.results?.[0], macro: telemetry },
            catalog.macroConfigByName,
          );
          if (row?.indexes.length && row.events > 0) {
            parsed.push({ ...row, definition: formatMacroDefinition(row.indexes, "indexIn") });
          }
        } catch (scanError) {
          if (controller.signal.aborted || isAbortError(scanError)) {return;}
          setMetricsWarning("Catalyst telemetry discovery failed. Check metrics access and retry. No new telemetry indexes were proposed.");
        }
      }
      const expectedRows = buildExpectedEditableRows(
        supportedConfigs,
        parsed,
        currentDetails,
      );
      const extraRows = parsed
        .filter(
          (row) =>
            !catalog.fastTuningMacroNameSet.has(row.macro) &&
            !CIM_MACRO_NAME_SET.has(row.macro),
        )
        .map((row) => ({
          ...row,
          draftDefinition: row.definition,
        }));
      if (abortRef.current !== controller) {
        return;
      }
      setRows([...expectedRows, ...extraRows]);
      setScanState("ready");
      abortRef.current = null;
    } catch (err) {
      if (isAbortError(err)) {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setScanState("idle");
        }
        return;
      }
      if (abortRef.current !== controller) {
        return;
      }
      abortRef.current = null;
      setScanState("error");
      setRows([]);
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [
    isTargetAppInstalled,
    loadTuningSearch,
    timeRange.earliest,
    timeRange.latest,
  ]);

  useEffect(() => {
    if (!setupMode) {
      void runScan();
    } else if (
      setupRoute === "tune-indexes" &&
      appInventoryState !== "loading" &&
      !setupRoutingScanStartedRef.current
    ) {
      setupRoutingScanStartedRef.current = true;
      void runScan();
    }
  }, [appInventoryState, runScan, setupMode, setupRoute]);

  useEffect(() => {
    if (!setupMode || setupRoute === "tune-indexes") {
        return;
    }
    const controller = abortRef.current;
    abortRef.current = null;
    controller?.abort();
    setScanState((currentState) =>
      currentState === "loading" ? "idle" : currentState,
    );
  }, [setupMode, setupRoute]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const loadCimMacroRows = useCallback(async () => {
    cimRowLoadRequestRef.current += 1;
    const requestId = cimRowLoadRequestRef.current;
    if (!isTargetAppInstalled(CIM_APP_NAME)) {
      setCimRows((currentRows) =>
        currentRows.some((row) =>
          definitionChanged(row.definition, row.draftDefinition),
        )
          ? currentRows
          : [],
      );
      setCimScanState("idle");
      setCimBulkSaveStatus({ state: "idle" });
      return;
    }
    try {
      const currentDetails = await loadMacroDetailsByConfig(
        CIM_MACRO_CONFIGS,
        { requireDefinitions: true },
      );
      if (cimRowLoadRequestRef.current !== requestId) {
        return;
      }
      const loadedRows = buildExpectedEditableRows(
        CIM_MACRO_CONFIGS,
        [],
        currentDetails,
      );
      setCimRows((currentRows) =>
        currentRows.some((row) =>
          definitionChanged(row.definition, row.draftDefinition),
        )
          ? currentRows
          : loadedRows,
      );
      setCimError("");
      setCimBulkSaveStatus({ state: "idle" });
    } catch (err) {
      if (cimRowLoadRequestRef.current !== requestId) {
        return;
      }
      setCimError(
        err instanceof Error
          ? err.message
          : "Current CIM allowlists could not be loaded.",
      );
    }
  }, [isTargetAppInstalled]);

  const runCimDiscovery = useCallback(async () => {
    if (isCimBulkSaving || !isTargetAppInstalled(CIM_APP_NAME)) {
        return;
    }
    cimRowLoadRequestRef.current += 1;
    cimAbortRef.current?.abort();
    const controller = new AbortController();
    cimAbortRef.current = controller;
    setCimScanState("loading");
    setCimDiscoveryProgress(createInitialCimDiscoveryProgress());
    setCimError("");
    setSaveStatuses({});
    setCimBulkSaveStatus({ state: "idle" });

    let deadlineReached = false;
    let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      const discoveryIndexes = collectConcreteCimDiscoveryIndexes(
        setupRowsToSave,
      );
      if (!discoveryIndexes.length) {
        throw new Error(
          "No concrete indexes are available from Configure data. Return to Configure data, run the routing scan, and retry CIM discovery.",
        );
      }

      const resultRows: Record<string, unknown>[] = [];
      let nextConfigIndex = 0;
      let successfulModels = 0;
      let failedModels = 0;

      const updateModelState = (
        macro: string,
        modelState: CimDiscoveryModelState,
      ) => {
        setCimDiscoveryProgress((current) => {
          const modelStates = { ...current.modelStates, [macro]: modelState };
          const states = Object.values(modelStates);
          return {
            ...current,
            modelStates,
            completed: states.filter((state) =>
              ["complete", "timed_out", "failed", "cancelled"].includes(
                state,
              ),
            ).length,
            failed: states.filter((state) => state === "failed").length,
            timedOut: states.filter((state) => state === "timed_out").length,
            activeModels: CIM_DATA_MODEL_DISCOVERY_CONFIGS.filter(
              (config) => modelStates[config.macro] === "running",
            ).map(({ model }) => model),
          };
        });
      };

      deadlineTimer = setTimeout(() => {
        deadlineReached = true;
        setCimDiscoveryProgress((current) => ({
          ...current,
          deadlineReached: true,
        }));
        controller.abort();
      }, CIM_DISCOVERY_GLOBAL_MAX_MS);

      const worker = async () => {
        while (!controller.signal.aborted) {
          const configIndex = nextConfigIndex;
          nextConfigIndex += 1;
          if (configIndex >= CIM_DATA_MODEL_DISCOVERY_CONFIGS.length) {
            return;
          }
          const config = CIM_DATA_MODEL_DISCOVERY_CONFIGS[configIndex];
          updateModelState(config.macro, "running");
          try {
            // Each model is an independently bounded Splunk job. This keeps
            // one expensive model from hiding progress for every other model.
            // eslint-disable-next-line no-await-in-loop
            const result = await runManagedSearch({
              spl: buildCimDataModelDiscoverySearch(config, discoveryIndexes),
              earliestTime: cimTimeRange.earliest,
              latestTime: cimTimeRange.latest,
              count: 10,
              maxTimeSeconds: CIM_DISCOVERY_JOB_MAX_SECONDS,
              tag: `${TUNING_SEARCHBASE_ID}:cim:${config.dataModel}`,
              signal: controller.signal,
            });
            resultRows.push(
              ...((result.results || []) as Record<string, unknown>[]),
            );
            successfulModels += 1;
            updateModelState(
              config.macro,
              result.timedOut ? "timed_out" : "complete",
            );
          } catch (modelError) {
            if (isAbortError(modelError)) {
              updateModelState(config.macro, "cancelled");
              return;
            }
            failedModels += 1;
            updateModelState(config.macro, "failed");
          }
        }
      };

      await Promise.all(
        Array.from(
          {
            length: Math.min(
              CIM_DISCOVERY_CONCURRENCY,
              CIM_DATA_MODEL_DISCOVERY_CONFIGS.length,
            ),
          },
          () => worker(),
        ),
      );
      if (deadlineTimer) {
        clearTimeout(deadlineTimer);
        deadlineTimer = null;
      }
      if (cimAbortRef.current !== controller) {
        return;
      }

      const currentDetails = await loadMacroDetailsByConfig(
        CIM_MACRO_CONFIGS,
        { requireDefinitions: true },
      );
      const parsed = resultRows
        .map((row) => parseSearchResult(row, macroConfigByName))
        .filter((row): row is MacroRow => Boolean(row));
      if (cimAbortRef.current !== controller) {
        return;
      }
      const discoveredRows = buildExpectedEditableRows(
        CIM_MACRO_CONFIGS,
        parsed,
        currentDetails,
      );
      setCimRows(discoveredRows);
      setSelectedSetupCimMacroNames(
        selectMatchedCimMacroNames(CIM_MACRO_NAMES, discoveredRows),
      );
      if (successfulModels === 0 && failedModels > 0) {
        setCimScanState("error");
        setCimError(
          "Every CIM data-model job failed. No allowlist changes were proposed; review Splunk search permissions and retry.",
        );
      } else {
        setCimScanState("ready");
      }
      cimAbortRef.current = null;
    } catch (err) {
      if (isAbortError(err)) {
        if (cimAbortRef.current === controller) {
          cimAbortRef.current = null;
          setCimScanState("idle");
        }
        return;
      }
      if (cimAbortRef.current !== controller) {
        return;
      }
      cimAbortRef.current = null;
      setCimScanState("error");
      setCimError(err instanceof Error ? err.message : String(err));
    } finally {
      if (deadlineTimer) {clearTimeout(deadlineTimer);}
      if (deadlineReached) {
        setCimDiscoveryProgress((current) => ({
          ...current,
          deadlineReached: true,
        }));
      }
    }
  }, [
    cimTimeRange.earliest,
    cimTimeRange.latest,
    isCimBulkSaving,
    isTargetAppInstalled,
    macroConfigByName,
    setupRowsToSave,
  ]);

  const cancelCimDiscovery = useCallback(() => {
    if (!cimAbortRef.current) {
        return;
    }
    setCimDiscoveryProgress((current) => ({
      ...current,
      cancelled: true,
    }));
    cimAbortRef.current.abort();
  }, []);

  const requestRoutingScan = useCallback(() => {
    if (setupMode && setupRoutingChangesToSave.length > 0) {
      setupRerunReturnFocusRef.current = routingScanButtonRef.current;
      setupRerunScopeRef.current = "routing";
      setSetupRerunScope("routing");
      return;
    }
    void runScan();
  }, [runScan, setupMode, setupRoutingChangesToSave.length]);

  const requestCimDiscovery = useCallback(() => {
    if (setupMode && setupCimChangesToSave.length > 0) {
      setupRerunReturnFocusRef.current = cimScanButtonRef.current;
      setupRerunScopeRef.current = "cim";
      setSetupRerunScope("cim");
      return;
    }
    void runCimDiscovery();
  }, [runCimDiscovery, setupCimChangesToSave.length, setupMode]);

  const confirmSetupRerun = useCallback(() => {
    const confirmedScope = setupRerunScope ?? setupRerunScopeRef.current;
    setSetupRerunScope(null);
    if (confirmedScope === "routing") {
      setRows((currentRows) =>
        currentRows.map((row) => ({
          ...row,
          draftDefinition: row.definition,
        })),
      );
      void runScan();
    } else if (confirmedScope === "cim") {
      setCimRows((currentRows) =>
        currentRows.map((row) => ({
          ...row,
          draftDefinition: row.definition,
        })),
      );
      void runCimDiscovery();
    }
  }, [runCimDiscovery, runScan, setupRerunScope]);

  useEffect(() => {
    void loadCimMacroRows();
  }, [loadCimMacroRows]);

  useEffect(() => {
    if (!setupMode || setupRoute === "tune-cim") {
        return;
    }
    const controller = cimAbortRef.current;
    cimAbortRef.current = null;
    controller?.abort();
    setCimScanState((currentState) =>
      currentState === "loading" ? "idle" : currentState,
    );
  }, [setupMode, setupRoute]);

  useEffect(
    () => () => {
      cimRowLoadRequestRef.current += 1;
      cimAbortRef.current?.abort();
    },
    [],
  );

  const loadAdhocMacro = useCallback(async () => {
    setAdhocStatus({ state: "saving", message: "Loading current macro" });
    try {
      const details = await loadMacroDetails(ADHOC_MACRO_NAME, APP_NAME);
      const loadedDefinition =
        details.definition || DEFAULT_SUMMARIESONLY_DEFINITION;
      setAdhocDefinition(loadedDefinition);
      setInitialAdhocDefinition(loadedDefinition);
      setAdhocDescription(
        details.description || DEFAULT_SUMMARIESONLY_DESCRIPTION,
      );
      setAdhocStatus({ state: "idle" });
    } catch (err) {
      setAdhocDefinition(DEFAULT_SUMMARIESONLY_DEFINITION);
      setInitialAdhocDefinition(DEFAULT_SUMMARIESONLY_DEFINITION);
      setAdhocDescription(DEFAULT_SUMMARIESONLY_DESCRIPTION);
      setAdhocStatus({
        state: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  useEffect(() => {
    void loadAdhocMacro();
  }, [loadAdhocMacro]);

  const checkDataModelAcceleration = useCallback(async () => {
    setDataModelReadiness(
      applicableDataModelRequirements.map((requirement) => ({
        ...requirement,
        state: "checking",
        earliestTime: "",
        allowOldSummaries: false,
        message: "Checking acceleration",
      })),
    );

    try {
      const result = await runSearch({
        spl: DATA_MODEL_ACCELERATION_SEARCH,
        earliestTime: "0",
        latestTime: "now",
        count: 0,
        tag: "data-model-acceleration-readiness",
      });
      setDataModelReadiness(
        buildDataModelAccelerationInventory(
          (result.results || []) as Record<string, unknown>[],
          applicableDataModelRequirements,
        ),
      );
      setDataModelReadinessCheckedAt(Date.now());
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setDataModelReadiness(
        applicableDataModelRequirements.map((requirement) => ({
          ...requirement,
          state: "error" as const,
          earliestTime: "",
          allowOldSummaries: false,
          message,
        })),
      );
      setDataModelReadinessCheckedAt(Date.now());
    }
  }, [applicableDataModelRequirements]);

  useEffect(() => {
    void checkDataModelAcceleration();
  }, [checkDataModelAcceleration]);

  const updateDraftDefinition = useCallback(
    (rowKey: string, definition: string) => {
      const updateRows = (current: EditableMacroRow[]) =>
        current.map((row) =>
          macroStatusKey(row) === rowKey
            ? {
                ...row,
                draftDefinition: definition,
              }
            : row,
        );
      setRows(updateRows);
      setCimRows(updateRows);
      setSaveStatuses((current) => ({
        ...current,
        [rowKey]: { state: "idle" },
      }));
      setCimBulkSaveStatus({ state: "idle" });
    },
    [],
  );

  const saveOne = useCallback(async (row: EditableMacroRow): Promise<boolean> => {
    if (row.macro === "unknown") {
        return false;
    }
    const definition = row.draftDefinition.trim();
    if (!definition) {
        return false;
    }
    setSaveStatuses((current) => ({
      ...current,
      [macroStatusKey(row)]: { state: "saving" },
    }));
    try {
      await saveMacroDefinition(
        row.macro,
        definition,
        row.description,
        row.targetApp,
      );
      setSaveStatuses((current) => ({
        ...current,
        [macroStatusKey(row)]: { state: "saved", message: "Saved" },
      }));
      return true;
    } catch (err) {
      setSaveStatuses((current) => ({
        ...current,
        [macroStatusKey(row)]: {
          state: "error",
          message: err instanceof Error ? err.message : String(err),
        },
      }));
      return false;
    }
  }, []);

  const saveAll = useCallback(async () => {
    for (const row of rowsToSave) {
      // Save sequentially so Splunk config writes stay predictable.
      // eslint-disable-next-line no-await-in-loop
      await saveOne(row);
    }
  }, [rowsToSave, saveOne]);

  const saveAllCim = useCallback(async () => {
    if (isCimBulkSaving) {
        return;
    }
    const pendingCimRows = [...cimRowsToSave];
    const failedModels: string[] = [];
    setCimBulkSaveStatus({
      state: "saving",
      message: `Saving ${pendingCimRows.length} model allowlists…`,
    });
    for (const row of pendingCimRows) {
      // Keep macros.conf writes ordered; at most 25 CIM macros are supported.
      // eslint-disable-next-line no-await-in-loop
      const saved = await saveOne(row);
      if (!saved) {
        failedModels.push(getCimModelLabel(row.macro));
      }
    }
    if (failedModels.length) {
      setCimBulkSaveStatus({
        state: "error",
        message: `Could not save ${failedModels.length} model allowlist${failedModels.length === 1 ? "" : "s"}: ${failedModels.join(", ")}.`,
      });
    } else {
      setCimBulkSaveStatus({
        state: "saved",
        message: `Saved ${pendingCimRows.length} model allowlists.`,
      });
    }
  }, [cimRowsToSave, isCimBulkSaving, saveOne]);

  const finishInitialSetup = useCallback(async () => {
    if (integratedSetupView && scanState !== "ready") {
      setSetupStatus({
        state: "error",
        message:
          "Return to Configure data and complete the routing scan before finishing setup.",
      });
      return;
    }
    if (summariesOnlyBlocked) {
      setSetupStatus({
        state: "error",
        message: SUMMARIESONLY_ACCELERATION_ERROR,
      });
      return;
    }
    setSetupStatus({
      state: "saving",
      message: "Saving detected routing macros",
    });
    setSetupCompletionSummary(null);

    try {
      const requiredFailures: string[] = [];
      const optionalFailures: string[] = [];
      let routingSaved = 0;
      let cimSaved = 0;
      let performanceSaved = false;

      const savedRow = (row: EditableMacroRow, cim: boolean) => {
        const updateRows = (currentRows: EditableMacroRow[]) =>
          currentRows.map((candidate) =>
            macroStatusKey(candidate) === macroStatusKey(row)
              ? {
                  ...candidate,
                  definition: row.draftDefinition.trim(),
                  draftDefinition: row.draftDefinition.trim(),
                }
              : candidate,
          );
        if (cim) {setCimRows(updateRows);}
        else {setRows(updateRows);}
      };

      const failureDetail = (row: EditableMacroRow, saveError: unknown) => {
        const message =
          saveError instanceof Error ? saveError.message : String(saveError);
        return `${row.targetApp}:${row.macro} — ${message}`;
      };

      if (shouldSaveAdhocDefinition) {
        setSetupStatus({
          state: "saving",
          message: "Saving search performance mode",
        });
        try {
          await saveMacroDefinition(
            ADHOC_MACRO_NAME,
            adhocDefinition.trim(),
            adhocDescription,
            APP_NAME,
          );
          setAdhocStatus({ state: "saved", message: "Saved" });
          setInitialAdhocDefinition(adhocDefinition.trim());
          performanceSaved = true;
        } catch (saveError) {
          setAdhocStatus({
            state: "error",
            message:
              saveError instanceof Error ? saveError.message : String(saveError),
          });
          requiredFailures.push(
            `${APP_NAME}:${ADHOC_MACRO_NAME} — ${
              saveError instanceof Error
                ? saveError.message
                : String(saveError)
            }`,
          );
        }
      }

      setSetupStatus({
        state: "saving",
        message:
          scanState === "ready"
            ? "Saving detected routing macros"
            : "Skipping routing macro tuning",
      });
      for (const row of setupRowsToSave) {
        const rowKey = macroStatusKey(row);
        setSaveStatuses((current) => ({
          ...current,
          [rowKey]: { state: "saving" },
        }));
        try {
          // Save sequentially so Splunk configuration writes remain ordered.
          // eslint-disable-next-line no-await-in-loop
          await saveMacroDefinition(
            row.macro,
            row.draftDefinition.trim(),
            row.description,
            row.targetApp,
          );
          setSaveStatuses((current) => ({
            ...current,
            [rowKey]: { state: "saved", message: "Saved" },
          }));
          savedRow(row, false);
          routingSaved += 1;
        } catch (saveError) {
          setSaveStatuses((current) => ({
            ...current,
            [rowKey]: {
              state: "error",
              message:
                saveError instanceof Error
                  ? saveError.message
                  : String(saveError),
            },
          }));
          const detail = failureDetail(row, saveError);
          if (row.targetApp === APP_NAME) {
            requiredFailures.push(detail);
          } else {
            optionalFailures.push(detail);
          }
        }
      }

      setSetupStatus({
        state: "saving",
        message:
          cimScanState === "ready"
            ? "Saving CIM allowlists"
            : "Keeping current CIM allowlists",
      });
      for (const row of setupCimRowsToSave) {
        const rowKey = macroStatusKey(row);
        setSaveStatuses((current) => ({
          ...current,
          [rowKey]: { state: "saving" },
        }));
        try {
          // Save sequentially so Splunk configuration writes remain ordered.
          // eslint-disable-next-line no-await-in-loop
          await saveMacroDefinition(
            row.macro,
            row.draftDefinition.trim(),
            row.description,
            row.targetApp,
          );
          setSaveStatuses((current) => ({
            ...current,
            [rowKey]: { state: "saved", message: "Saved" },
          }));
          savedRow(row, true);
          cimSaved += 1;
        } catch (saveError) {
          setSaveStatuses((current) => ({
            ...current,
            [rowKey]: {
              state: "error",
              message:
                saveError instanceof Error
                  ? saveError.message
                  : String(saveError),
            },
          }));
          requiredFailures.push(failureDetail(row, saveError));
        }
      }

      if (requiredFailures.length) {
        const savedMacroCount = routingSaved + cimSaved + Number(performanceSaved);
        throw new Error(
          savedMacroCount > 0
            ? `Setup partially saved: ${savedMacroCount} setting${
                savedMacroCount === 1 ? " was" : "s were"
              } saved. Required setting${requiredFailures.length === 1 ? "" : "s"} failed: ${requiredFailures.join("; ")}. Setup was not marked complete; retry only the remaining highlighted changes.`
            : `Setup could not save required setting${requiredFailures.length === 1 ? "" : "s"}: ${requiredFailures.join("; ")}. Setup was not marked complete.`,
        );
      }

      setSetupStatus({
        state: "saving",
        message: "Unlocking the app",
      });
      await completeInitialSetup();
      setSetupCompletionSummary({
        routingSaved,
        cimSaved,
        performanceSaved,
        optionalFailures,
      });
      setSetupStatus({
        state: "saved",
        message: optionalFailures.length
          ? `Setup completed with ${optionalFailures.length} optional companion-app setting${optionalFailures.length === 1 ? "" : "s"} left unchanged.`
          : "Setup saved successfully",
      });
      setSetupComplete(true);
    } catch (setupError) {
      setSetupStatus({
        state: "error",
        message:
          setupError instanceof Error ? setupError.message : String(setupError),
      });
    }
  }, [
    adhocDefinition,
    adhocDescription,
    cimScanState,
    integratedSetupView,
    scanState,
    setupCimRowsToSave,
    setupRowsToSave,
    shouldSaveAdhocDefinition,
    summariesOnlyBlocked,
  ]);

  const returnToSetupStep = useCallback((step: number) => {
    if (integratedSetupView) {
      window.dispatchEvent(
        new CustomEvent("scd:setup-step", { detail: { step } }),
      );
      return;
    }
    window.location.assign(`${splunkAppViewUrl(APP_SETUP_VIEW)}?setup=1&step=${step}`);
  }, [integratedSetupView]);

  const navigateSetupRoute = useCallback((route: string) => {
    window.location.hash = route;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (
      !setupMode ||
      scanState === "ready" ||
      !["tune-cim", "review"].includes(setupRoute)
    ) {
      return;
    }
    setSetupStatus({
      state: "error",
      message: SETUP_ROUTE_GUARD_MESSAGE,
    });
    window.history.replaceState(null, "", "#tune-indexes");
    setSetupRoute("tune-indexes");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [scanState, setupMode, setupRoute]);

  useEffect(() => {
    if (scanState !== "ready") {
        return;
    }
    setSetupStatus((current) =>
      current.state === "error" &&
      current.message === SETUP_ROUTE_GUARD_MESSAGE
        ? { state: "idle" }
        : current,
    );
  }, [scanState]);

  const saveAdhocMacro = useCallback(async () => {
    const definition = adhocDefinition.trim();
    if (!definition) {
        return;
    }
    if (summariesOnlyBlocked) {
      setAdhocStatus({
        state: "error",
        message: SUMMARIESONLY_ACCELERATION_ERROR,
      });
      return;
    }
    setAdhocStatus({ state: "saving" });
    try {
      await saveMacroDefinition(
        ADHOC_MACRO_NAME,
        definition,
        adhocDescription,
        APP_NAME,
      );
      setAdhocStatus({ state: "saved", message: "Saved" });
    } catch (err) {
      setAdhocStatus({
        state: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }, [adhocDefinition, adhocDescription, summariesOnlyBlocked]);

  const toggleRowGroup = useCallback((targetApp: string) => {
    setCollapsedRowGroups((current) => ({
      ...current,
      [targetApp]: !current[targetApp],
    }));
  }, []);

  const toggleDashboardSection = useCallback((section: DashboardSectionKey) => {
    setExpandedDashboardSections((current) => ({
      ...current,
      [section]: !current[section],
    }));
  }, []);

  const setAllDashboardSections = useCallback((expanded: boolean) => {
    setExpandedDashboardSections({
      appCoverage: expanded,
      performance: expanded,
      acceleration: expanded,
      dashboardMacros: expanded,
      externalMacros: expanded,
      diagnostics: expanded,
    });
    setCollapsedRowGroups(
      Object.fromEntries(TARGET_APP_ORDER.map((app) => [app, !expanded])),
    );
  }, []);

  const renderEditableRow = (row: EditableMacroRow) => {
    const rowKey = macroStatusKey(row);
    const safeRowKey = rowKey.replace(/[^a-z0-9_-]/gi, "-");
    const statusId = `macro-save-status-${safeRowKey}`;
    const indexInputId = `macro-indexes-${safeRowKey}`;
    const status = saveStatuses[rowKey] || {
      state: "idle",
    };
    const isUnknown = row.macro === "unknown";
    const isSaving = status.state === "saving";
    const saveError =
      status.state === "error"
        ? status.message || "This macro definition could not be saved. Try again."
        : false;
    const usesIndexPicker = !isUnknown;
    const draftIndexes = usesIndexPicker
      ? extractIndexTokens(row.draftDefinition)
      : row.indexes;
    const availableIndexSet = new Set(availableIndexNames);
    const selectableIndexes = usesIndexPicker
      ? Array.from(
          new Set([
            ...availableIndexNames,
            ...draftIndexes.filter((index) => index !== "*"),
          ]),
        ).sort((left, right) => left.localeCompare(right))
      : [];
    let macroColorClass = "sui-color-info";
    if (isUnknown) {
      macroColorClass = "sui-color-warning";
    } else if (isOptionalCimSetupPage) {
      macroColorClass = "sui-color-default";
    }
    return (
      <tr
        key={macroStatusKey(row)}
        className="border-b sui-border-weak align-top"
      >
        <th scope="row" className="px-4 py-3 text-left font-normal">
          <div className={`font-mono text-sm font-bold ${macroColorClass}`}>
            {row.macro}
          </div>
          <MacroInfoBox macro={row.macro} description={row.description} />
          <div className="mt-1 text-xs sui-color-muted">
            {row.sourcetypeCount
              ? `${formatNumber(row.sourcetypeCount)} sourcetypes`
              : "No matching sourcetypes"}
          </div>
          <div className="mt-1 text-xs sui-color-muted">
            {row.targetApp}/local/macros.conf
          </div>
        </th>
        <td className="px-4 py-3">
          {usesIndexPicker ? (
            <ControlGroup
                controlsLayout="fill"
                error={saveError}
                help={(
                  <span>
                    <span className="font-semibold">Generated definition: </span>
                    <code className="break-words font-mono">
                      {row.draftDefinition}
                    </code>
                  </span>
                )}
                hideLabel
                label={`${row.macro} indexes`}
                labelPosition="top"
              >
                <Multiselect
                  allowNewValues
                  compact
                  filter
                  inputId={indexInputId}
                  inline={false}
                  isLoadingOptions={indexInventoryState === "loading"}
                  loadingMessage="Loading available indexes…"
                  noOptionsMessage={
                    indexInventoryState === "error"
                      ? "Index list unavailable. Type an index name instead."
                      : "No matching indexes"
                  }
                  footerMessage={
                    indexInventoryState === "error"
                      ? indexInventoryError
                      : `${availableIndexNames.length} available indexes`
                  }
                  placeholder="Select indexes…"
                  showSelectedValuesFirst="nextOpen"
                  tabConfirmsNewValue
                  values={draftIndexes}
                  onChange={(_event, { values }) => {
                    const nextIndexes = normalizeSelectedIndexes(
                      values,
                      draftIndexes,
                    );
                    updateDraftDefinition(
                      rowKey,
                      formatMacroDefinition(
                        nextIndexes,
                        row.definitionFormat,
                        row.definitionSuffix,
                      ),
                    );
                  }}
                  disabled={isSaving ? "dimmed" : false}
                  error={status.state === "error"}
                >
                  <Multiselect.Option
                    description="Search every index"
                    label="*"
                    value="*"
                  />
                  {selectableIndexes.map((indexName) => (
                    <Multiselect.Option
                      description={
                        availableIndexSet.has(indexName)
                          ? undefined
                          : "Saved value not returned by the current index list"
                      }
                      key={indexName}
                      label={indexName}
                      value={indexName}
                    />
                  ))}
                </Multiselect>
              </ControlGroup>
          ) : (
            <Text
              inline={false}
              value={row.draftDefinition}
              onChange={(_event, { value }) =>
                updateDraftDefinition(rowKey, value)
              }
              disabled={isUnknown ? "dimmed" : false}
              aria-label={`${row.macro} definition`}
              describedBy={
                status.state === "error" || status.state === "saved"
                  ? statusId
                  : undefined
              }
              error={status.state === "error"}
            />
          )}
          {!usesIndexPicker && status.state === "error" && status.message && (
            <div id={statusId} role="alert" className="mt-1 text-xs sui-color-negative">{status.message}</div>
          )}
          {status.state === "saved" && (
            <div id={statusId} role="status" className="mt-1 text-xs font-semibold sui-color-positive">
              Saved
            </div>
          )}
        </td>
        <td className="px-4 py-3">
          <FieldPills
            values={draftIndexes}
            tone="sky"
            expandable
            valueLabel="indexes"
            variant={isOptionalCimSetupPage ? "plain" : "pills"}
          />
        </td>
        <td className="px-4 py-3">
          <FieldPills
            values={row.sourcetypes}
            expandable
            valueLabel="sourcetypes"
            variant={isOptionalCimSetupPage ? "plain" : "pills"}
          />
        </td>
        <td className="px-4 py-3 text-right font-mono text-sm sui-color-default">
          {formatNumber(row.events)}
        </td>
        <td className="px-4 py-3 text-right">
          {setupMode ? (
            <span
              className={`text-xs font-bold ${
                definitionChanged(row.definition, row.draftDefinition)
                  ? "sui-color-info"
                  : "sui-color-muted"
              }`}
            >
              {definitionChanged(row.definition, row.draftDefinition)
                ? "Will change"
                : "Unchanged"}
            </span>
          ) : (
            <Button
              onClick={() => saveOne(row)}
              appearance="secondary"
              disabled={
                isUnknown || isSaving || !row.draftDefinition.trim()
                  ? "dimmed"
                  : false
              }
              aria-busy={isSaving}
              aria-label={
                isSaving
                  ? `Saving ${row.macro} definition`
                  : `Save ${row.macro} definition`
              }
              icon={isSaving ? (
                <Loader2 aria-hidden="true" size={15} className="animate-spin" />
              ) : (
                <Save aria-hidden="true" size={15} />
              )}
              label={isSaving ? "Saving" : "Save"}
            />
          )}
        </td>
      </tr>
    );
  };

  const renderCimModelEditor = (row: EditableMacroRow) => {
    const rowKey = macroStatusKey(row);
    const safeRowKey = rowKey.replace(/[^a-z0-9_-]/gi, "-");
    const inputId = `cim-index-allowlist-${safeRowKey}`;
    const statusId = `cim-save-status-${safeRowKey}`;
    const status = saveStatuses[rowKey] || { state: "idle" };
    const isUnknown = row.macro === "unknown";
    const isSaving = status.state === "saving";
    const isAllowlistBlank = !row.draftDefinition.trim();
    const errorMessage =
      status.state === "error"
        ? status.message || "This index allowlist could not be saved. Try again."
        : "";
    const allowlist = extractIndexTokens(row.draftDefinition);
    const availableIndexSet = new Set(availableIndexNames);
    const selectableIndexes = Array.from(
      new Set([...availableIndexNames, ...allowlist.filter((index) => index !== "*")]),
    ).sort((left, right) => left.localeCompare(right));
    const modelLabel = getCimModelLabel(row.macro);
    let saveStatusText = "";
    if (status.state === "saved") {
      saveStatusText = "Allowlist saved";
    } else if (status.state === "saving") {
      saveStatusText = "Saving allowlist…";
    }

    let indexInventoryLabel;
    if (indexInventoryState === "loading") {
        indexInventoryLabel = "Loading available indexes…";
    } else if (indexInventoryState === "ready") {
        indexInventoryLabel = `${availableIndexNames.length} available indexes loaded.`;
    } else {
        indexInventoryLabel = "";
    }
    return (
      <CimModelEditor>
        <CimModelEditorHeader className="border-b sui-border-weak">
          <CimModelEditorTitle className="sui-color-active">
            {modelLabel}
          </CimModelEditorTitle>
          <CimModelEditorMacro className="sui-color-muted">
            {row.macro}
          </CimModelEditorMacro>
        </CimModelEditorHeader>

        <CimModelEditorBody>
          <CimControlGroup
            controlsLayout="fill"
            error={
              isAllowlistBlank
                ? "Enter at least one index, or * to allow every index."
                : false
            }
            help="Choose one or more available indexes. You can also type an index name and press Enter. Use * to allow every index."
            label="Indexes allowlist"
            labelPosition="top"
          >
            <Multiselect
              key={rowKey}
              allowNewValues
              compact
              filter
              inputId={inputId}
              inline={false}
              isLoadingOptions={indexInventoryState === "loading"}
              loadingMessage="Loading available indexes…"
              noOptionsMessage={
                indexInventoryState === "error"
                  ? "Index list unavailable. Type an index name instead."
                  : "No matching indexes"
              }
              footerMessage={
                indexInventoryState === "error"
                  ? indexInventoryError
                  : `${availableIndexNames.length} available indexes`
              }
              placeholder="Select indexes…"
              showSelectedValuesFirst="nextOpen"
              tabConfirmsNewValue
              values={allowlist}
              onChange={(_event, { values }) => {
                const nextIndexes = normalizeSelectedIndexes(
                  values,
                  allowlist,
                );
                updateDraftDefinition(
                  rowKey,
                  nextIndexes.length
                    ? formatMacroDefinition(
                        nextIndexes,
                        row.definitionFormat,
                      )
                    : "",
                );
              }}
              disabled={isUnknown || isCimBulkSaving ? "dimmed" : false}
              error={isAllowlistBlank}
            >
              <Multiselect.Option
                description="Allow every index"
                label="*"
                value="*"
              />
              {selectableIndexes.map((indexName) => (
                <Multiselect.Option
                  description={
                    availableIndexSet.has(indexName)
                      ? undefined
                      : "Saved value not returned by the current index list"
                  }
                  key={indexName}
                  label={indexName}
                  value={indexName}
                />
              ))}
            </Multiselect>
          </CimControlGroup>

          <ScreenReaderContent role="status">
            {indexInventoryLabel}
          </ScreenReaderContent>

          {indexInventoryState === "error" ? (
            <CimInventoryMessage type="warning" role="alert">
              The available index list could not be loaded. You can still type an
              index name and press Enter. {indexInventoryError}
            </CimInventoryMessage>
          ) : null}

          {errorMessage ? (
            <CimInventoryMessage type="error" role="alert">
              {errorMessage}
            </CimInventoryMessage>
          ) : null}

          <CimModelEditorActions>
            <Button
              onClick={() => saveOne(row)}
              appearance="primary"
              disabled={
                isUnknown ||
                isSaving ||
                isCimBulkSaving ||
                !row.draftDefinition.trim()
                  ? "dimmed"
                  : false
              }
              aria-busy={isSaving}
              aria-label={
                isSaving
                  ? `Saving allowlist for ${modelLabel}`
                  : `Save allowlist for ${modelLabel}`
              }
              icon={isSaving ? (
                <Loader2
                  aria-hidden="true"
                  size={15}
                  className="animate-spin"
                />
              ) : (
                <Save aria-hidden="true" size={15} />
              )}
              label={isSaving ? "Saving" : "Save allowlist"}
            />
            <CimSaveStatus
              id={statusId}
              role="status"
              className={
                status.state === "saved"
                  ? "sui-color-positive"
                  : "sui-color-muted"
              }
            >
              {saveStatusText}
            </CimSaveStatus>
          </CimModelEditorActions>

          <CimModelEditorDescription className="sui-color-muted">
            This allowlist constrains searches for the {modelLabel} data model.
            Discovery keeps saved index names and adds indexes detected from
            tagged events. Remove indexes explicitly when you edit the
            allowlist.
          </CimModelEditorDescription>
          <CimModelEditorPath className="sui-color-muted">
            {row.targetApp}/local/macros.conf
          </CimModelEditorPath>
        </CimModelEditorBody>
      </CimModelEditor>
    );
  };

  const renderSetupCimRow = (row: EditableMacroRow) => {
    const rowKey = macroStatusKey(row);
    const changed = definitionChanged(row.definition, row.draftDefinition);
    const selected = selectedSetupCimMacroNameSet.has(row.macro);
    const selectionSummary = formatCimAllowlistSummary(row.draftDefinition);
    let reviewStatus = "Not selected";
    if (selected && changed) {
      reviewStatus = "Will change";
    } else if (selected && row.events === 0) {
      reviewStatus = "No matching data";
    } else if (selected) {
      reviewStatus = "No change needed";
    }
    const openEditor = (
      event: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>,
    ) => {
      setupEditButtonRef.current = event.currentTarget as HTMLButtonElement;
      setupEditButtonKeyRef.current = rowKey;
      setSetupEditor({
        kind: "cim",
        rowKey,
        originalDraft: row.draftDefinition,
      });
    };

    return (
      <Table.Row key={rowKey}>
        <Table.Cell>
          <div className="min-w-0">
            <div className="break-words text-sm font-bold sui-color-active">
              {getCimModelLabel(row.macro)}
            </div>
            <div className="mt-1 break-words whitespace-normal font-mono text-xs sui-color-muted">
              {row.macro}
            </div>
            <div className="mt-1 break-words whitespace-normal text-xs sui-color-muted">
              {row.targetApp}/local/macros.conf
            </div>
          </div>
        </Table.Cell>
        <Table.Cell>
          <span
            className="block min-w-0 max-w-full truncate"
            title={row.definition || "Not set"}
          >
            {formatCimAllowlistSummary(row.definition)}
          </span>
        </Table.Cell>
        <Table.Cell>
          <div className="grid min-w-0 max-w-full gap-2 overflow-hidden">
            <div className="min-w-0 max-w-full overflow-hidden">
              <div className="min-w-0 max-w-full break-words text-sm font-semibold sui-color-active">
                {selectionSummary}
              </div>
              <div className="mt-1 grid min-w-0 max-w-full grid-cols-[auto_minmax(0,1fr)] items-baseline gap-1 overflow-hidden text-xs leading-5 sui-color-muted">
                <span className="shrink-0">Generated:</span>
                <SetupTruncatedDefinitionPreview
                  $tone="default"
                  className="min-w-0 max-w-full truncate"
                  title={row.draftDefinition || "Not set"}
                >
                  {row.draftDefinition || "Not set"}
                </SetupTruncatedDefinitionPreview>
              </div>
            </div>
          </div>
        </Table.Cell>
        <Table.Cell align="right">
          {formatNumber(row.events)}
        </Table.Cell>
        <Table.Cell align="right">
          <span
            className={`text-xs font-bold ${
              selected && changed ? "sui-color-info" : "sui-color-muted"
            }`}
          >
            {reviewStatus}
          </span>
        </Table.Cell>
        <Table.Cell align="right">
          <Button
            appearance="standalone"
            aria-label={`${selected ? "Browse" : "Select"} indexes for ${getCimModelLabel(
              row.macro,
            )}`}
            disabled={isCimLoading ? "dimmed" : false}
            elementRef={(element) => {
              if (element) {
                setupEditButtonRefs.current.set(
                  rowKey,
                  element as HTMLButtonElement,
                );
              } else {
                setupEditButtonRefs.current.delete(rowKey);
              }
            }}
            label={selected ? "Browse indexes" : "Select indexes"}
            onClick={openEditor}
          />
        </Table.Cell>
      </Table.Row>
    );
  };

  const inspectRoute = (row: EditableMacroRow) => (
    <Button
      appearance="secondary"
      disabled={scanState === "loading" ? "dimmed" : false}
      label={row.macro === "unknown" ? "Edit definition" : "Select indexes"}
      onClick={(event) => {
        setupEditButtonRef.current = event.currentTarget as HTMLButtonElement;
        setupEditButtonKeyRef.current = "";
        setSetupEditor({ kind: "routing", rowKey: macroStatusKey(row), originalDraft: row.draftDefinition });
      }}
    />
  );

  const renderSetupRoutingRow = (row: EditableMacroRow) => {
    const rowKey = macroStatusKey(row);
    const changed = definitionChanged(row.definition, row.draftDefinition);
    const usesRoutingIndexPicker = row.macro !== "unknown";
    const editActionLabel = usesRoutingIndexPicker
      ? "Select indexes"
      : "Edit definition";
    const editActionAriaLabel = usesRoutingIndexPicker
      ? `Select indexes for ${row.macro}`
      : `Edit definition for ${row.macro}`;
    const draftIndexes = extractIndexTokens(row.draftDefinition);
    const openEditor = (
      event: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>,
    ) => {
      setupEditButtonRef.current = event.currentTarget as HTMLButtonElement;
      setupEditButtonKeyRef.current = rowKey;
      setSetupEditor({
        kind: "routing",
        rowKey,
        originalDraft: row.draftDefinition,
      });
    };

    return (
      <Table.Row key={rowKey}>
        <Table.Cell>
          <div className="min-w-0">
            <div className="break-words whitespace-normal font-mono text-sm font-bold sui-color-info">
              {row.macro}
            </div>
            <div className="mt-1 break-words whitespace-normal text-xs sui-color-muted">
              {getTargetAppLabel(row.targetApp)}
            </div>
            <div className="mt-1 break-words whitespace-normal font-mono text-xs sui-color-muted">
              {row.targetApp}/local/macros.conf
            </div>
          </div>
        </Table.Cell>
        <Table.Cell>
          <SetupDefinitionPreview className="min-w-0 max-w-full overflow-hidden">
            {row.draftDefinition || "—"}
          </SetupDefinitionPreview>
        </Table.Cell>
        <Table.Cell>
          <FieldPills values={draftIndexes} tone="sky" expandable valueLabel="indexes" />
        </Table.Cell>
        <Table.Cell>
          <FieldPills values={row.sourcetypes} expandable valueLabel="sourcetypes" />
        </Table.Cell>
        <Table.Cell align="right">{formatNumber(row.events)}</Table.Cell>
        <Table.Cell align="right">
          <span
            className={`text-xs font-bold ${
              changed ? "sui-color-info" : "sui-color-muted"
            }`}
          >
            {changed ? "Will change" : "Unchanged"}
          </span>
        </Table.Cell>
        <Table.Cell align="right">
          <Button
            appearance="standalone"
            disabled={scanState === "loading" ? "dimmed" : false}
            elementRef={(element) => {
              if (element) {
                setupEditButtonRefs.current.set(
                  rowKey,
                  element as HTMLButtonElement,
                );
              } else {
                setupEditButtonRefs.current.delete(rowKey);
              }
            }}
            aria-label={editActionAriaLabel}
            label={editActionLabel}
            onClick={openEditor}
          />
        </Table.Cell>
      </Table.Row>
    );
  };

  const setupEditorRow = setupEditor
    ? (setupEditor.kind === "cim" ? cimRows : rows).find(
        (row) => macroStatusKey(row) === setupEditor.rowKey,
      )
    : undefined;

  const closeSetupEditor = (revert: boolean, restoreFocus = true) => {
    if (revert && setupEditor) {
      updateDraftDefinition(setupEditor.rowKey, setupEditor.originalDraft);
    }
    setSetupEditor(null);
    if (restoreFocus) {
      returnSetupEditorFocus();
    }
  };

  const renderSetupEditorModal = () => {
    if (!setupEditor || !setupEditorRow) {
      return null;
    }

    const isCimEditor = setupEditor.kind === "cim";
    const usesIndexPicker =
      isCimEditor || setupEditorRow.macro !== "unknown";
    const selectedIndexes = usesIndexPicker
      ? extractIndexTokens(setupEditorRow.draftDefinition)
      : setupEditorRow.indexes;
    const availableIndexSet = new Set(availableIndexNames);
    const selectableIndexes = Array.from(
      new Set([
        ...availableIndexNames,
        ...selectedIndexes.filter((index) => index !== "*"),
      ]),
    ).sort((left, right) => left.localeCompare(right));
    const editorLabel = isCimEditor
      ? getCimModelLabel(setupEditorRow.macro)
      : setupEditorRow.macro;
    const inputId = `setup-editor-${setupEditor.rowKey.replace(/[^a-z0-9_-]/gi, "-")}`;
    let proposedDefinition;
    if (usesIndexPicker) {
      if (selectedIndexes.length) {
        proposedDefinition = formatMacroDefinition(
            selectedIndexes,
            setupEditorRow.definitionFormat,
            setupEditorRow.definitionSuffix,
          );
      } else {
        proposedDefinition = "";
      }
    } else {
      proposedDefinition = setupEditorRow.draftDefinition.trim();
    }

    return (
      <Modal
        open
        onRequestClose={() => closeSetupEditor(true, false)}
        returnFocus={returnSetupEditorFocus}
        style={{ width: "min(680px, calc(100vw - 32px))" }}
      >
        <Modal.Header title={`Edit ${editorLabel}`} />
        <Modal.Body>
          <p className="mb-4 text-sm sui-color-default">
            Update the proposed value below. This remains a draft until you
            review the before-and-after summary and finish setup.
          </p>
          {usesIndexPicker ? (
            <ControlGroup
              controlsLayout="fill"
              error={
                proposedDefinition
                  ? false
                  : "Enter at least one index, or * to allow every index."
              }
              help="Choose one or more indexes. You can also type an index name and press Enter."
              label="Indexes"
              labelPosition="top"
            >
              <Multiselect
                allowNewValues
                compact
                filter
                inputId={inputId}
                inline={false}
                isLoadingOptions={indexInventoryState === "loading"}
                loadingMessage="Loading available indexes…"
                noOptionsMessage={
                  indexInventoryState === "error"
                    ? "Index list unavailable. Type an index name instead."
                    : "No matching indexes"
                }
                footerMessage={
                  indexInventoryState === "error"
                    ? indexInventoryError
                    : `${availableIndexNames.length} available indexes`
                }
                placeholder="Select indexes…"
                showSelectedValuesFirst="nextOpen"
                tabConfirmsNewValue
                values={selectedIndexes}
                onChange={(_event, { values }) => {
                  const nextIndexes = normalizeSelectedIndexes(
                    values,
                    selectedIndexes,
                  );
                  updateDraftDefinition(
                    setupEditor.rowKey,
                    nextIndexes.length
                      ? formatMacroDefinition(
                          nextIndexes,
                          setupEditorRow.definitionFormat,
                          setupEditorRow.definitionSuffix,
                        )
                      : "",
                  );
                }}
                error={!proposedDefinition}
              >
                <Multiselect.Option
                  description="Search every index"
                  label="*"
                  value="*"
                />
                {selectableIndexes.map((indexName) => (
                  <Multiselect.Option
                    description={
                      availableIndexSet.has(indexName)
                        ? undefined
                        : "Saved value not returned by the current index list"
                    }
                    key={indexName}
                    label={indexName}
                    value={indexName}
                  />
                ))}
              </Multiselect>
            </ControlGroup>
          ) : (
            <ControlGroup
              controlsLayout="fill"
              error={proposedDefinition ? false : "Enter a macro definition."}
              label="Proposed definition"
              labelPosition="top"
            >
              <Text
                inline={false}
                inputId={inputId}
                value={setupEditorRow.draftDefinition}
                onChange={(_event, { value }) =>
                  updateDraftDefinition(setupEditor.rowKey, value)
                }
                error={!proposedDefinition}
              />
            </ControlGroup>
          )}
          <div className="mt-4 rounded-md sui-bg-page px-3 py-3 text-xs sui-color-default">
            <div className="font-bold sui-color-active">Generated definition</div>
            <SetupDefinitionPreview className="mt-1">
              {proposedDefinition || "—"}
            </SetupDefinitionPreview>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            appearance="secondary"
            onClick={() => closeSetupEditor(true)}
            label="Cancel edits"
          />
          <Button
            appearance="primary"
            disabled={proposedDefinition ? false : "dimmed"}
            onClick={() => {
              if (usesIndexPicker) {
                updateDraftDefinition(setupEditor.rowKey, proposedDefinition);
              }
              if (isCimEditor) {
                setSelectedSetupCimMacroNames((currentSelection) =>
                  normalizeCimModelSelection(CIM_MACRO_NAMES, [
                    ...currentSelection,
                    setupEditorRow.macro,
                  ]),
                );
              }
              closeSetupEditor(false);
            }}
            label="Apply to draft plan"
          />
        </Modal.Footer>
      </Modal>
    );
  };

  const renderSetupRerunConfirmation = () => {
    const rerunScope = setupRerunScope ?? setupRerunScopeRef.current;
    const isRoutingRerun = rerunScope === "routing";
    const changeCount = isRoutingRerun
      ? setupRoutingChangesToSave.length
      : setupCimChangesToSave.length;
    const changeLabel = isRoutingRerun
      ? `routing macro change${changeCount === 1 ? "" : "s"}`
      : `CIM allowlist change${changeCount === 1 ? "" : "s"}`;

    return (
      <SetupRerunModal
        open={Boolean(setupRerunScope)}
        onRequestClose={() => setSetupRerunScope(null)}
        returnFocus={setupRerunReturnFocusRef}
      >
        <Modal.Header
          title={`Replace ${isRoutingRerun ? "routing" : "CIM"} draft changes?`}
        />
        <Modal.Body>
          {isRoutingRerun ? (
            <Paragraph>
              Running a new routing scan will discard {changeCount} unsaved{" "}
              {changeLabel} and rebuild that part of the draft plan using the
              selected time range.
            </Paragraph>
          ) : (
            <Paragraph>
              Running CIM discovery will discard {changeCount} unsaved{" "}
              {changeLabel}, reload the saved allowlists, and add indexes found
              in the selected time range. Saved index values will not be
              removed.
            </Paragraph>
          )}
          <Paragraph>
            Your other draft choices will remain unchanged. Running discovery
            does not save any settings.
          </Paragraph>
        </Modal.Body>
        <Modal.Footer>
          <Button
            appearance="secondary"
            onClick={() => setSetupRerunScope(null)}
            label="Keep draft changes"
          />
          <Button
            appearance="destructive"
            onClick={confirmSetupRerun}
            label="Discard changes and rerun"
          />
        </Modal.Footer>
      </SetupRerunModal>
    );
  };

  const renderTableRows = (rowGroups: RowGroup[]) =>
    rowGroups.map(({ targetApp, rows: appRows }) => {
      const isCollapsed = Boolean(collapsedRowGroups[targetApp]);
      return (
        <React.Fragment key={targetApp}>
          <tr className="border-b sui-border-weak sui-bg-section">
            <td colSpan={6} className="p-0">
              <button
                type="button"
                onClick={() => toggleRowGroup(targetApp)}
                aria-expanded={!isCollapsed}
                className="scd-macro-group-toggle flex h-9 w-full items-center gap-2 px-4 text-left text-xs font-bold uppercase tracking-wide sui-color-default sui-hover-bg-overlay"
              >
                {isCollapsed ? (
                  <ChevronRight size={15} className="shrink-0" />
                ) : (
                  <ChevronDown size={15} className="shrink-0" />
                )}
                <span className="flex min-w-0 items-center gap-2 normal-case tracking-normal">
                  <span className="truncate text-sm font-semibold sui-color-default">
                    {getTargetAppLabel(targetApp)}
                  </span>
                  <code className="shrink-0 font-mono text-xs font-medium sui-color-muted">
                    {targetApp}/local/macros.conf
                  </code>
                </span>
                <span className="ml-auto shrink-0 rounded sui-bg-section px-2 py-0.5 text-xs font-semibold normal-case tracking-normal sui-color-muted">
                  {formatNumber(appRows.length)} macros
                </span>
              </button>
            </td>
          </tr>
          {!isCollapsed && appRows.map(renderEditableRow)}
        </React.Fragment>
      );
    });

  if (setupMode && setupComplete) {
    const completion = setupCompletionSummary ?? {
      routingSaved: 0,
      cimSaved: 0,
      performanceSaved: false,
      optionalFailures: [],
    };
    const coverage: { name: string; detected: boolean }[] = modernSetup
      ? JSON.parse(document.getElementById("scd-setup-root")?.dataset.coverage || "[]")
      : [];
    let completionPerformanceStatus = "No change";
    if (completion.performanceSaved) {
      completionPerformanceStatus = summariesOnlyEnabled
        ? "Accelerated only saved"
        : "Balanced saved";
    }

    return (
      <SetupFlowShell
        activeStep={7}
        complete
        title="Setup complete"
        description={
          completion.optionalFailures.length
            ? "Required settings are saved. One or more optional companion-app settings need attention."
            : "Your reviewed Cisco routing, CIM, and performance settings are saved."
        }
        status={
          completion.optionalFailures.length
            ? "The dashboard workspace is ready; optional companion-app settings can be retried later."
            : "Finish line reached. Your dashboard workspace is ready."
        }
        surfaceRef={setupSurfaceRef}
        headingRef={setupHeadingRef}
        actions={(
          <Button
            to={splunkAppViewUrl(APP_HOME_VIEW)}
            appearance="primary"
            icon={<Check aria-hidden="true" size={16} />}
            label="Open home dashboard"
          />
        )}
      >
        <section className="mx-auto grid w-full max-w-3xl place-items-center rounded-md border sui-border-notification-positive sui-bg-notification-positive px-6 py-10 text-center sm:px-10">
          <div
            aria-hidden="true"
            className="grid h-14 w-14 place-items-center rounded-full sui-bg-status-positive sui-color-inverted"
          >
            <Check size={30} />
          </div>
          <h2 className="mt-5 text-2xl font-bold sui-color-active">
            {modernSetup ? "Ready to explore" : "You crossed the finish line"}
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 sui-color-default">
            Setup saved the reviewed macro definitions and marked initial setup
            complete. You can reopen Setup later to review or tune these choices.
          </p>
          <dl className="mt-6 grid w-full gap-3 text-left sm:grid-cols-3">
            {[
              [
                "Routing",
                `${completion.routingSaved} macro change${
                  completion.routingSaved === 1 ? "" : "s"
                } saved`,
              ],
              [
                "CIM",
                `${completion.cimSaved} allowlist change${
                  completion.cimSaved === 1 ? "" : "s"
                } saved`,
              ],
              [
                "Performance",
                completionPerformanceStatus,
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-md border sui-border-weak sui-bg-section px-4 py-3"
              >
                <dt className="text-xs font-bold uppercase tracking-wide sui-color-muted">
                  {label}
                </dt>
                <dd className="mt-1 text-sm font-bold sui-color-positive">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {modernSetup && <div className="mt-5 grid w-full gap-3 text-left">
            <h3 className="font-bold">Initial data coverage · Last 30 days</h3>
            {!coverage.length && <p>Discovery unavailable. Check data coverage in your workspace.</p>}
            {coverage.map(area => <div key={area.name} className="flex justify-between gap-3">
              <span>{area.name}</span><strong>{area.detected ? "Data detected" : "No data detected"}</strong>
            </div>)}
            <Button appearance="secondary" to={splunkAppViewUrl(APP_SETUP_VIEW) + "?setup=1&tool=ask-ai#ask-ai"} label="Set up Ask AI (optional)" />
          </div>}
          {completion.optionalFailures.length ? (
            <div className="mt-5 w-full text-left">
              <Message appearance="fill" type="warning" role="status">
                <Message.Title>Optional companion settings were not saved</Message.Title>
                Setup is complete. Reopen Setup later after verifying these
                companion apps and retry their routing settings:
                <ul className="mt-2 list-disc pl-5">
                  {completion.optionalFailures.map((failure) => (
                    <li key={failure} className="break-words">
                      {failure}
                    </li>
                  ))}
                </ul>
              </Message>
            </div>
          ) : null}
        </section>
      </SetupFlowShell>
    );
  }

  if (setupMode && setupRoute === "tune-indexes") {
    const focusRow = setupRowsToSave.find(row => macroStatusKey(row) === routingFocus) || setupRowsToSave[0];
    const apps = Array.from(new Set(setupRowsToSave.map(row => row.targetApp)));
    const setupScanPreparing =
      appInventoryState === "loading" && scanState === "idle";
    const setupScanInProgress = setupScanPreparing || scanState === "loading";
    const setupScanReady = scanState === "ready";
    const initialPerformanceLabel = usesSummariesOnly(initialAdhocDefinition)
      ? "Accelerated only"
      : "Balanced";
    const selectedPerformanceLabel = summariesOnlyEnabled
      ? "Accelerated only"
      : "Balanced";
    let routingStatus = setupRoutingChangesToSave.length
      ? `${setupRoutingChangesToSave.length} routing macro${
          setupRoutingChangesToSave.length === 1 ? "" : "s"
        } will change.`
      : `${setupRowsToSave.length} routing macro${
          setupRowsToSave.length === 1 ? "" : "s"
        } matched; no routing definitions will change.`;
    if (shouldSaveAdhocDefinition) {
      routingStatus += " Search performance will also change.";
    }
    routingStatus += " Nothing is saved yet.";
    if (setupScanInProgress) {
      routingStatus = "The automatic routing scan is still running.";
    } else if (scanState === "error") {
      routingStatus =
        "The automatic scan needs attention. You can retry without leaving this step.";
    } else if (summariesOnlyBlocked) {
      routingStatus =
        "Choose Balanced mode or accelerate every required data model before continuing.";
    }
    let routingMessageType: "info" | "warning" | "success" = "success";
    let routingMessage = "Routing is ready to review";
    if (setupScanInProgress) {
      routingMessageType = "info";
      routingMessage = "Finding Cisco routing macros…";
    } else if (error) {
      routingMessageType = "warning";
      routingMessage = "Routing scan needs attention";
    }

    const continueToCim = () => {
      if (setupScanInProgress) {
        setSetupStatus({
          state: "error",
          message: "Wait for the routing scan to finish before continuing.",
        });
        return;
      }
      if (!setupScanReady) {
        setSetupStatus({
          state: "error",
          message:
            "The routing scan must finish successfully before you continue. Retry the scan above.",
        });
        return;
      }
      if (summariesOnlyBlocked) {
        setSetupStatus({
          state: "error",
          message: SUMMARIESONLY_ACCELERATION_ERROR,
        });
        return;
      }
      setSetupStatus({ state: "idle" });
      navigateSetupRoute("tune-cim");
    };

    let performanceMessageType : "error" | "info" | "success";
    if (summariesOnlyBlocked) {
        performanceMessageType = "error";
    } else if (shouldSaveAdhocDefinition) {
        performanceMessageType = "info";
    } else {
        performanceMessageType = "success";
    }
    let scanTitle;
    let scanDescription;
    if (setupScanPreparing) {
      scanTitle = "Preparing routing scan…";
      scanDescription = "Loading the installed app inventory before Cisco routing data is scanned.";
    } else if (setupScanInProgress) {
      scanTitle = "Scanning routing data…";
      scanDescription = "This can take several minutes. Routing proposals below will update when the scan finishes.";
    } else if (scanState === "error") {
      scanTitle = "Routing scan did not complete";
      scanDescription = "Review the error below and run the scan again before continuing.";
    } else if (setupScanReady) {
      scanTitle = "Routing scan complete";
      scanDescription = "Rerun the scan whenever you need fresh routing proposals.";
    } else {
      scanTitle = "Routing scan ready";
      scanDescription = "Run the scan to build routing proposals for this environment.";
    }
    let scanMessageType : "warning" | "info" | "success";
    if (scanState === "error") {
        scanMessageType = "warning";
    } else if (setupScanInProgress) {
        scanMessageType = "info";
    } else {
        scanMessageType = "success";
    }
    return (
      <SetupFlowShell
        activeStep={5}
        title="Configure data"
        description="Confirm the detected index routing and choose how dashboard searches should run."
        status={routingStatus}
        pendingChangeCount={setupChanges.length}
        pendingChangeDetail={setupPendingChangeDetail}
        surfaceRef={setupSurfaceRef}
        headingRef={setupHeadingRef}
        actions={(
          <>
            <Button
              onClick={() => returnToSetupStep(modernSetup ? 2 : 4)}
              appearance="secondary"
              icon={<ArrowLeft aria-hidden="true" size={16} />}
              label={modernSetup ? "Back to readiness" : "Back to Set up Ask AI"}
            />
            <Button
              onClick={continueToCim}
              appearance="primary"
              aria-describedby="scd-routing-scan-guidance"
              label="Choose CIM models"
            />
          </>
        )}
      >
        {setupStatus.state === "error" && setupStatus.message ? (
          <Message appearance="fill" type="error" role="alert">
            <Message.Title>Cannot continue</Message.Title>
            {setupStatus.message}
          </Message>
        ) : null}

        <section className="rounded-md border sui-border-weak sui-bg-section px-4 py-4">
          <div className="scd-setup__scan-controls grid gap-4">
            <div role="status" aria-live="polite" aria-atomic="true">
              <Message
                type={
                  scanMessageType
                }
              >
                {scanTitle}
              </Message>
              <p
                id="scd-routing-scan-guidance"
                className="mt-1 max-w-3xl text-xs leading-5 sui-color-default"
              >
                {scanDescription}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <TimeRangeDropdown
                aria-label="Routing scan range"
                earliest={timeRange.earliest}
                latest={timeRange.latest}
                onChange={handleFastTimeRangeChange}
                realTimeDisabled
                presets={TIME_PRESETS}
                onRequestParseEarliest={fastTimeParser.handleRequestParseEarliest}
                onRequestParseLatest={fastTimeParser.handleRequestParseLatest}
                parseEarliest={fastTimeParser.parseEarliest}
                parseLatest={fastTimeParser.parseLatest}
                labelMaxChars={24}
              />
              <Button
                elementRef={routingScanButtonRef}
                onClick={requestRoutingScan}
                appearance="primary"
                disabled={setupScanInProgress ? "dimmed" : false}
                icon={setupScanInProgress ? (
                  <Loader2 aria-hidden="true" size={15} className="animate-spin" />
                ) : (
                  <RefreshCw aria-hidden="true" size={15} />
                )}
                label={setupScanInProgress ? "Scanning" : "Run scan"}
              />
            </div>
            {setupScanInProgress ? (
              <div className="col-span-full grid gap-2">
                <Progress
                  appearance="accent"
                  aria-label="Scanning routing data"
                  indeterminate
                  tooltip="Scanning routing data"
                />
                <p className="text-xs sui-color-muted">
                  Searching Cisco events and rebuilding routing proposals…
                </p>
              </div>
            ) : null}
          </div>
        </section>

        <section
          aria-live="polite"
          className="scd-setup__routing-summary grid gap-3 rounded-md border sui-border-weak sui-bg-section px-4 py-4"
        >
          <div>
            <Message type={routingMessageType}>{routingMessage}</Message>
            <div className="mt-1 text-xs leading-5 sui-color-default">
              {error || (modernSetup ? "Choose an application below to review routes, or expand the full table." : "Open the detailed table only if you need to change a proposed definition.")}
            </div>
          </div>
          {[
            [setupRowsToSave.length, "Matched"],
            [setupRoutingChangesToSave.length, "Will change"],
            [setupIndexValueCount, "Indexes"],
            [unknownSourcetypeGroups, "Unmapped"],
          ].map(([value, label]) => (
            <div key={label} className="text-left sm:text-right">
              <div className="text-xl font-bold sui-color-active">{value}</div>
              <div className="text-xs sui-color-muted">{label}</div>
            </div>
          ))}
        </section>

        <section className="scd-setup__search-performance rounded-md border sui-border-weak sui-bg-section p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold sui-color-active">
              Data model acceleration
            </h2>
            <Button
              onClick={checkDataModelAcceleration}
              appearance="secondary"
              disabled={accelerationCheckInProgress ? "dimmed" : false}
              aria-busy={accelerationCheckInProgress}
              icon={<RefreshCw aria-hidden="true" size={14} />}
              label={accelerationCheckInProgress ? "Refreshing" : "Refresh status"}
            />
          </div>
          <div className="mb-3 text-xs sui-color-muted" role="status" aria-live="polite">
            {accelerationCheckInProgress ? "Checking data model acceleration…" : (
              <>
                This check reports whether acceleration is enabled; Splunk may still be
                building its summaries in the background.
                {dataModelReadinessCheckedAt !== null ? (
                  <> Last checked {new Date(dataModelReadinessCheckedAt).toLocaleTimeString()}.</>
                ) : null}
              </>
            )}
          </div>
          <ControlGroup
            controlsLayout="none"
            help="Balanced is the safe default. Accelerated-only requires every required Cisco data model to be ready."
            label="Search performance"
            labelPosition="top"
          >
            <RadioList
              name="setup-search-performance"
              value={summariesOnlyEnabled ? "accelerated" : "balanced"}
              onChange={(_event, { value }) => {
                selectSetupPerformanceMode(value === "accelerated");
              }}
            >
              <RadioList.Option
                description="Use acceleration when available and fall back to raw events."
                value="balanced"
              >
                Balanced (recommended)
              </RadioList.Option>
              <RadioList.Option
                description="Fastest when all required data models are accelerated."
                value="accelerated"
              >
                Accelerated only
              </RadioList.Option>
            </RadioList>
          </ControlGroup>
          <div className="mt-3">
            <Message
              appearance="fill"
              type={
                performanceMessageType
              }
            >
              {shouldSaveAdhocDefinition
                ? `Will change: ${initialPerformanceLabel} → ${selectedPerformanceLabel}. `
                : `Unchanged: ${selectedPerformanceLabel}. `}
              {summariesOnlyEnabled
                ? `${acceleratedRequiredModels} of ${requiredDataModels.length} required data models are accelerated.`
                : "Raw-event fallback remains available."}
            </Message>
            <div className="mt-2">
              <CollapsiblePanel
                appearance="subtle"
                headingLevel={2}
                inset={false}
                title={`View the ${requiredDataModels.length} required data models`}
              >
                <div className="grid gap-3 pt-2 sm:grid-cols-2">
                  {dataModelGroups.map((group) => {
                    const requiredItems = group.items.filter(
                      (item) => item.priority === "required",
                    );
                    if (!requiredItems.length) {
                      return null;
                    }
                    return (
                      <div key={group.app} className="min-w-0">
                        <div className="font-bold sui-color-active">
                          {group.label}
                        </div>
                        <ul className="mt-1 grid gap-1 sui-color-default">
                          {requiredItems.map((item) => {
                            let statusClass = "shrink-0 sui-color-negative";
                            if (item.state === "enabled") {
                              statusClass = "shrink-0 sui-color-positive";
                            } else if (item.state === "checking") {
                              statusClass = "shrink-0 sui-color-info";
                            }
                            return (
                              <li
                                key={item.key}
                                className="flex min-w-0 items-center justify-between gap-3"
                              >
                                <span className="truncate" title={item.model}>
                                  {item.label}
                                </span>
                                <span className={statusClass}>
                                  {item.state === "enabled"
                                    ? "Accelerated"
                                    : item.message}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </CollapsiblePanel>
            </div>
          </div>
        </section>

        {modernSetup && setupScanReady && focusRow && (
          <section className="setup-routing" aria-label="Routing explorer">
            <div>
              <h2 className="text-base font-bold">Applications</h2>
              {apps.map(app => {
                const matches = setupRowsToSave.filter(row => row.targetApp === app);
                return <button type="button" key={app} data-choice="app"
                  aria-pressed={app === focusRow.targetApp}
                  onClick={() => setRoutingFocus(macroStatusKey(matches[0]))}>
                  {getTargetAppLabel(app)}<small>{matches.length} routing definitions</small>
                </button>;
              })}
            </div>
            <div>
              <h2 className="text-base font-bold">Detected routes</h2>
              {setupRowsToSave.filter(row => row.targetApp === focusRow.targetApp).map(row =>
                <button type="button" data-choice="route" key={macroStatusKey(row)}
                  aria-pressed={focusRow === row} onClick={() => setRoutingFocus(macroStatusKey(row))}>
                  <strong>{row.macro}</strong>
                  <small>{formatNumber(row.events)} events · {definitionChanged(row.definition, row.draftDefinition) ? "Will change" : "Unchanged"}</small>
                  <small>{row.sourcetypes.join(", ")}</small>
                </button>)}
            </div>
            <div className="grid content-start gap-3 rounded-md border sui-border-weak sui-bg-section p-4">
              <h2 className="text-base font-bold">{focusRow.macro}</h2>
              <strong>Current definition</strong>
              <SetupDefinitionPreview>{focusRow.definition || "—"}</SetupDefinitionPreview>
              <strong>Proposed definition</strong>
              <SetupDefinitionPreview>{focusRow.draftDefinition || "—"}</SetupDefinitionPreview>
              {inspectRoute(focusRow)}
              {openSearchUrl && <a href={openSearchUrl} target="_blank" rel="noopener noreferrer">Open discovery in Search ↗</a>}
            </div>
          </section>
        )}

        <CollapsiblePanel
          appearance="subtle"
          headingLevel={2}
          inset={false}
          title={`Review ${setupRowsToSave.length} routing macro${
            setupRowsToSave.length === 1 ? "" : "s"
          } (${setupRoutingChangesToSave.length} will change)`}
        >
          <div>
            {setupScanReady && setupRowsToSave.length ? (
              <>
                <ScreenReaderContent>
                  Detected routing macros with proposed definitions, indexes,
                  sourcetypes, event counts, review status, and edit actions.
                </ScreenReaderContent>
                <Table
                  headType="fixed"
                  horizontalOverflow="auto"
                  innerStyle={{ maxHeight: 420 }}
                  primaryColumnIndex={0}
                  tableStyle={{ tableLayout: "fixed", width: "100%" }}
                >
                  <Table.Head>
                    <Table.HeadCell width={180}>Macro</Table.HeadCell>
                    <Table.HeadCell width={250}>Proposed definition</Table.HeadCell>
                    <Table.HeadCell width={150}>Indexes</Table.HeadCell>
                    <Table.HeadCell width="auto">Sourcetypes</Table.HeadCell>
                    <Table.HeadCell align="right" width={72}>Events</Table.HeadCell>
                    <Table.HeadCell align="right" width={90}>Status</Table.HeadCell>
                    <Table.HeadCell align="right" width={144}>
                      <ScreenReaderContent>Actions</ScreenReaderContent>
                    </Table.HeadCell>
                  </Table.Head>
                  <Table.Body>
                    {setupRowsToSave.map(renderSetupRoutingRow)}
                  </Table.Body>
                </Table>
              </>
            ) : (
              <div className="px-4 py-7 text-center text-sm sui-color-muted">
                {setupScanInProgress
                  ? "The routing scan is still running."
                  : "No detected routing macros are ready yet."}
              </div>
            )}
          </div>
        </CollapsiblePanel>

        {renderSetupEditorModal()}
        {renderSetupRerunConfirmation()}
      </SetupFlowShell>
    );
  }

  if (isOptionalCimSetupPage) {
    const setupCimAvailable = isTargetAppInstalled(CIM_APP_NAME);
    const setupCimReviewRows =
      cimScanState === "ready" ? setupCimSelectableRows : [];
    const selectedMatchedCimRows = setupCimRowsToSave.filter(
      (row) => row.events > 0,
    );
    const selectedUnchangedCimRows = setupCimRowsToSave.filter(
      (row) =>
        row.events > 0 &&
        !definitionChanged(row.definition, row.draftDefinition),
    );
    const selectedNoDataCimRows = setupCimRowsToSave.filter(
      (row) => row.events === 0,
    );
    const setupCimReviewTitle =
      cimScanState === "ready"
        ? `3. Review matches (${setupCimMatchedRows.length} found · ${setupCimRowsToSave.length} selected · ${setupCimChangesToSave.length} changes)`
        : "3. Review proposed allowlists";
    let setupCimEmptyMessage =
      "Run discovery to find Cisco events mapped into CIM data models.";
    if (isCimLoading) {
      setupCimEmptyMessage = "Checking CIM data models with bounded searches…";
    } else if (cimScanState === "ready") {
      setupCimEmptyMessage =
        "No Cisco events matched a supported CIM data model in this time range. Nothing was selected or changed.";
    }
    let cimStatus = setupCimAvailable
      ? "Find matching data models, then review the automatically selected allowlist proposals."
      : "Splunk_SA_CIM is not available. Review the package requirement before finishing.";
    if (isCimLoading) {
      cimStatus = `${cimDiscoveryProgress.completed} of ${cimDiscoveryProgress.total} data models checked. Up to two bounded searches run at once.`;
    } else if (cimScanState === "ready") {
      if (!setupCimMatchedRows.length) {
        cimStatus =
          "No matching CIM data was found. Continuing will keep every saved CIM allowlist unchanged.";
      } else if (!setupCimRowsToSave.length) {
        cimStatus = `${setupCimMatchedRows.length} data model${
          setupCimMatchedRows.length === 1 ? "" : "s"
        } matched. No models are selected, so no CIM allowlist will change.`;
      } else {
        cimStatus = `${setupCimRowsToSave.length} selected · ${setupCimChangesToSave.length} will change · ${selectedUnchangedCimRows.length} already covered · ${selectedNoDataCimRows.length} with no matching data. Nothing is saved yet.`;
      }
    }
    let cimDiscoveryMessageType: "info" | "warning" | "success" =
      setupCimAvailable ? "info" : "warning";
    let cimDiscoveryMessage = setupCimAvailable
      ? "1. Find matching data models"
      : "CIM package needs attention";
    let cimDiscoveryDescription = setupCimAvailable
      ? `Discovery is read-only. It checks configured indexes against all ${CIM_MACRO_NAMES.length} supported CIM data models in the selected time range.`
      : "Install and enable Splunk_SA_CIM, then return to this step to discover model allowlists.";
    if (isCimLoading) {
      cimDiscoveryMessage = "Finding matching CIM data models…";
      cimDiscoveryDescription =
        `${cimDiscoveryProgress.completed} of ${cimDiscoveryProgress.total} complete. Each data model has its own 60-second limit; saved allowlists are not being changed.`;
    } else if (cimScanState === "ready") {
      cimDiscoveryMessageType =
        cimDiscoveryIssueCount > 0 ||
        cimDiscoveryProgress.cancelled ||
        cimDiscoveryProgress.deadlineReached
          ? "warning"
          : "success";
      cimDiscoveryMessage = `${
        cimDiscoveryProgress.cancelled || cimDiscoveryProgress.deadlineReached
          ? "Partial discovery"
          : "Discovery complete"
      } — ${setupCimMatchedRows.length} data model${
        setupCimMatchedRows.length === 1 ? "" : "s"
      } matched`;
      if (
        cimDiscoveryIssueCount > 0 ||
        cimDiscoveryProgress.cancelled ||
        cimDiscoveryProgress.deadlineReached
      ) {
        cimDiscoveryDescription = `${cimDiscoveryProgress.completed} of ${cimDiscoveryProgress.total} model jobs reached a terminal state; completed results were preserved. ${cimDiscoveryIssueCount} model job${cimDiscoveryIssueCount === 1 ? " needs" : "s need"} another attempt.${cimDiscoveryIssueSummary}`;
      } else {
        cimDiscoveryDescription = setupCimRowsToSave.length
          ? `${setupCimRowsToSave.length} matching data model${
              setupCimRowsToSave.length === 1 ? " is" : "s are"
            } selected automatically. Clear any model you do not want in the draft plan.`
          : "No matching data model has been added to the draft plan.";
      }
    }
    let cimDiscoveryActionLabel = "Find matching models";
    if (isCimLoading) {
      cimDiscoveryActionLabel = "Cancel discovery";
    } else if (cimScanState === "ready") {
      cimDiscoveryActionLabel = "Refresh matches";
    }
    let cimContinueActionLabel = "Skip CIM tuning";
    if (isCimLoading) {
      cimContinueActionLabel = "Continue to review";
    } else if (cimScanState === "ready") {
      cimContinueActionLabel = setupCimRowsToSave.length
        ? "Review changes"
        : "Continue to review";
    }

    const continueToReview = () => {
      if (isCimLoading || isSavingCim) {
        setCimBulkSaveStatus({
          state: "error",
          message: "Wait for the current CIM operation to finish before continuing.",
        });
        return;
      }
      navigateSetupRoute("review");
    };

    return (
      <SetupFlowShell
        activeStep={6}
        title={modernSetup ? "Optimize searches" : "Review CIM data models to tune"}
        description="Discovery checks which configured indexes contain events mapped into each CIM data model and automatically selects every match. Clear any allowlist you want to leave unchanged. Nothing is saved until final confirmation."
        status={cimStatus}
        pendingChangeCount={setupChanges.length}
        pendingChangeDetail={setupPendingChangeDetail}
        surfaceRef={setupSurfaceRef}
        headingRef={setupHeadingRef}
        actions={(
          <>
            <Button
              to="#tune-indexes"
              appearance="secondary"
              icon={<ArrowLeft aria-hidden="true" size={16} />}
              label="Back to Configure data"
            />
            <Button
              onClick={continueToReview}
              appearance="primary"
              disabled={isCimLoading || isSavingCim ? "dimmed" : false}
              label={cimContinueActionLabel}
            />
          </>
        )}
      >
        {cimBulkSaveStatus.state === "error" && cimBulkSaveStatus.message ? (
          <Message appearance="fill" type="error" role="alert">
            <Message.Title>CIM action incomplete</Message.Title>
            {cimBulkSaveStatus.message}
          </Message>
        ) : null}

        <section className="rounded-md border sui-border-weak sui-bg-section px-4 py-4">
          <div className="scd-setup__scan-controls grid gap-4">
            <div role="status" aria-live="polite" aria-atomic="true">
              <Message type={cimDiscoveryMessageType}>
                {cimDiscoveryMessage}
              </Message>
              <p className="mt-1 max-w-3xl text-xs leading-5 sui-color-default">
                {cimDiscoveryDescription}
              </p>
            </div>
            {setupCimAvailable ? (
              <div className="flex flex-wrap items-center gap-2">
                <TimeRangeDropdown
                  aria-label="CIM discovery range"
                  earliest={cimTimeRange.earliest}
                  latest={cimTimeRange.latest}
                  onChange={handleCimTimeRangeChange}
                  realTimeDisabled
                  presets={TIME_PRESETS}
                  onRequestParseEarliest={cimTimeParser.handleRequestParseEarliest}
                  onRequestParseLatest={cimTimeParser.handleRequestParseLatest}
                  parseEarliest={cimTimeParser.parseEarliest}
                  parseLatest={cimTimeParser.parseLatest}
                  labelMaxChars={24}
                />
                <Button
                  elementRef={cimScanButtonRef}
                  onClick={isCimLoading ? cancelCimDiscovery : requestCimDiscovery}
                  appearance="primary"
                  disabled={isCimBulkSaving ? "dimmed" : false}
                  icon={isCimLoading ? (
                    <Loader2 aria-hidden="true" size={15} className="animate-spin" />
                  ) : (
                    <Play aria-hidden="true" size={15} />
                  )}
                  label={cimDiscoveryActionLabel}
                />
              </div>
            ) : null}
            {isCimLoading ? (
              <div className="col-span-full grid gap-2">
                <Progress
                  appearance="accent"
                  aria-label={`${cimDiscoveryProgress.completed} of ${cimDiscoveryProgress.total} CIM data models checked`}
                  percentage={cimDiscoveryPercent}
                  tooltip={`${cimDiscoveryPercent}% complete`}
                />
                <p className="text-xs sui-color-muted">
                  {cimDiscoveryProgress.activeModels.length
                    ? `Checking ${cimDiscoveryProgress.activeModels.join(" and ")}…`
                    : "Preparing bounded data-model searches…"}
                </p>
              </div>
            ) : null}
          </div>
        </section>

        {cimError ? (
          <CimSectionMessage type="error" role="alert">
            <Message.Title>CIM discovery failed.</Message.Title>
            {cimError}
          </CimSectionMessage>
        ) : null}

        {setupCimAvailable && cimScanState === "ready" ? (
          <CimModelSelectionSection className="border sui-border-weak sui-bg-section">
            <CimModelSelectionTitle className="sui-color-active">
              2. Review matched data models
            </CimModelSelectionTitle>
            <CimModelSelectionDescription className="sui-color-default">
              Matching models enter the draft plan automatically. Saved index
              values are preserved, newly detected indexes are added, and any
              model you clear remains unchanged.
            </CimModelSelectionDescription>
            <CimModelSelectionControl>
              <CimControlGroup
                controlsLayout="fill"
                help="Use Select all or Clear all in the menu. Models without matching tagged data can still be selected for manual index review."
                label="Data models to tune"
                labelPosition="top"
              >
                <Multiselect
                  compact
                  filter
                  inline={false}
                  disabled={isCimLoading || isSavingCim ? "dimmed" : false}
                  footerMessage={`${setupCimRowsToSave.length} of ${CIM_MACRO_NAMES.length} supported models selected · ${setupCimMatchedRows.length} matched`}
                  noOptionsMessage="No matching CIM data models"
                  onChange={(_event, { values }) => {
                    setSelectedSetupCimMacroNames(
                      normalizeCimModelSelection(CIM_MACRO_NAMES, values),
                    );
                    setCimBulkSaveStatus({ state: "idle" });
                  }}
                  placeholder="No matched data models"
                  selectAllAppearance="checkbox"
                  showSelectedValuesFirst="nextOpen"
                  values={selectedSetupCimMacroNames}
                >
                  {cimRows.map((row) => (
                    <Multiselect.Option
                      description={
                        row.events > 0
                          ? `${formatNumber(row.events)} matching events`
                          : "No matching CIM data"
                      }
                      key={row.macro}
                      label={getCimModelLabel(row.macro)}
                      value={row.macro}
                    />
                  ))}
                </Multiselect>
              </CimControlGroup>
            </CimModelSelectionControl>
            <CimModelSelectionStatus
              className="sui-color-muted"
              role="status"
              aria-live="polite"
            >
              {setupCimRowsToSave.length
                ? `${setupCimRowsToSave.length} selected · ${selectedMatchedCimRows.length} with matching data · ${setupCimChangesToSave.length} proposed changes`
                : "No models selected. Every saved CIM allowlist will remain unchanged."}
            </CimModelSelectionStatus>
          </CimModelSelectionSection>
        ) : null}

        {setupCimAvailable ? (
          <CollapsiblePanel
            appearance="subtle"
            defaultOpen
            headingLevel={2}
            inset={false}
            title={setupCimReviewTitle}
          >
            <div aria-busy={isCimLoading}>
              {indexInventoryState === "error" ? (
                <div className="px-4 pt-4">
                  <Message appearance="fill" type="warning" role="alert">
                    The available index list could not be loaded. You can still
                    type an index name and press Enter. {indexInventoryError}
                  </Message>
                </div>
              ) : null}
              {setupCimReviewRows.length ? (
                <>
                  <ScreenReaderContent>
                    CIM data models with current and proposed index allowlists,
                    event counts, review status, and edit actions.
                  </ScreenReaderContent>
                  <Table
                    headType="fixed"
                    horizontalOverflow="auto"
                    innerStyle={{ maxHeight: 440 }}
                    primaryColumnIndex={0}
                    tableStyle={{ tableLayout: "fixed", width: "100%" }}
                  >
                    <Table.Head>
                      <Table.HeadCell width={200}>Data model</Table.HeadCell>
                      <Table.HeadCell width={125}>Current</Table.HeadCell>
                      <Table.HeadCell width="auto">Proposed allowlist</Table.HeadCell>
                      <Table.HeadCell align="right" width={76}>Events</Table.HeadCell>
                      <Table.HeadCell align="right" width={120}>Status</Table.HeadCell>
                      <Table.HeadCell align="right" width={152}>
                        <ScreenReaderContent>Actions</ScreenReaderContent>
                      </Table.HeadCell>
                    </Table.Head>
                    <Table.Body>
                      {setupCimReviewRows.map(renderSetupCimRow)}
                    </Table.Body>
                  </Table>
                </>
              ) : (
                <div className="px-4 py-7 text-center text-sm sui-color-muted">
                  {setupCimEmptyMessage}
                </div>
              )}
            </div>
          </CollapsiblePanel>
        ) : null}
        {renderSetupEditorModal()}
        {renderSetupRerunConfirmation()}
      </SetupFlowShell>
    );
  }

  if (setupMode && setupRoute === "review") {
    const setupCimAvailable = isTargetAppInstalled(CIM_APP_NAME);
    const performanceLabel = summariesOnlyEnabled
      ? "Accelerated only"
      : "Balanced";
    const initialPerformanceLabel = usesSummariesOnly(initialAdhocDefinition)
      ? "Accelerated only"
      : "Balanced";
    const readyDataModels = dataModelReadiness.filter(
      (item) => item.state === "enabled",
    ).length;
    const setupChangeNoun =
      setupChanges.length === 1 ? "setting" : "settings";
    const setupAppNoun = setupChangedAppCount === 1 ? "app" : "apps";
    const setupChangeGroups = groupSetupChangesByTargetApp(setupChanges);
    let reviewStatus =
      "No macro definitions are queued. Finishing will only mark setup complete.";
    if (scanState !== "ready") {
      reviewStatus =
        "Return to Configure data and complete the routing scan before finishing setup.";
    } else if (summariesOnlyBlocked) {
      reviewStatus =
        "Return to Configure data and choose Balanced mode, or finish acceleration first.";
    } else if (setupChanges.length) {
      reviewStatus = `${setupChanges.length} ${setupChangeNoun} across ${setupChangedAppCount} ${setupAppNoun} will be saved after confirmation.`;
    }
    let cimReviewValue = "Package unavailable";
    let cimReviewDetail =
      "Install and enable Splunk_SA_CIM when CIM coverage is required";
    if (setupCimAvailable && cimScanState === "ready") {
      cimReviewValue = `${setupCimRowsToSave.length} selected · ${setupCimRowsToSave.filter((row) => row.events > 0).length} matched · ${setupCimChangesToSave.length} changes`;
      cimReviewDetail =
        "Matched Common Information Model allowlists are selected automatically";
    } else if (setupCimAvailable) {
      cimReviewValue = "Not run · no changes";
      cimReviewDetail =
        "CIM tuning was skipped; current allowlists will be preserved";
    }

    let performanceChange;
    if (summariesOnlyBlocked) {
        performanceChange = "Needs attention — acceleration missing";
    } else if (shouldSaveAdhocDefinition) {
        performanceChange = `Will change: ${initialPerformanceLabel} → ${performanceLabel}`;
    } else {
        performanceChange = `Unchanged: ${performanceLabel}`;
    }
    const reviewRows = [
      {
        label: "Index routing",
        value:
          scanState === "error"
            ? "Needs attention — scan failed"
            : `${setupRowsToSave.length} to save · ${setupRoutingChangesToSave.length} definition changes · ${setupIndexValueCount} proposed indexes`,
        detail: "Detected dashboard and installed-app routing definitions",
        warning: scanState === "error",
      },
      {
        label: "CIM model tuning",
        value: cimReviewValue,
        detail: cimReviewDetail,
        warning: !setupCimAvailable,
      },
      {
        label: "Search performance",
        value: performanceChange,
        detail: summariesOnlyEnabled
          ? "Queries will use accelerated summaries only"
          : "Queries may fall back to raw events",
        warning: summariesOnlyBlocked,
      },
      {
        label: "Data model acceleration",
        value:
          summariesOnlyEnabled && readyDataModels < dataModelReadiness.length
            ? `Needs attention — ${readyDataModels} of ${dataModelReadiness.length} ready`
            : `${readyDataModels} of ${dataModelReadiness.length} ready`,
        detail: "Acceleration can be completed later when using Balanced mode",
        warning: summariesOnlyEnabled && readyDataModels < dataModelReadiness.length,
      },
    ];

    return (
      <>
        <SetupFlowShell
        activeStep={7}
        title={modernSetup ? "Review & apply" : "Review & finish"}
        description="Confirm the choices below. Nothing is saved until you finish setup."
        status={reviewStatus}
        pendingChangeCount={setupChanges.length}
        pendingChangeDetail={setupPendingChangeDetail}
        surfaceRef={setupSurfaceRef}
        headingRef={setupHeadingRef}
        actions={(
          <>
            <Button
              to="#tune-cim"
              appearance="secondary"
              icon={<ArrowLeft aria-hidden="true" size={16} />}
              label="Back to CIM"
            />
            <Button
              elementRef={finishSetupButtonRef}
              onClick={() => setShowFinishConfirmation(true)}
              appearance="primary"
              disabled={
                setupStatus.state === "saving" ||
                scanState !== "ready" ||
                summariesOnlyBlocked
                  ? "dimmed"
                  : false
              }
              aria-busy={setupStatus.state === "saving"}
              icon={setupStatus.state === "saving" ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Check size={16} />
              )}
              label={setupStatus.state === "saving" ? "Saving setup" : "Save and finish"}
            />
          </>
        )}
      >
        {setupStatus.state === "error" && setupStatus.message ? (
          <Message appearance="fill" type="error" role="alert">
            <Message.Title>Setup could not finish</Message.Title>
            {setupStatus.message}
          </Message>
        ) : null}

        <section className="overflow-hidden rounded-md border sui-border-weak sui-bg-section">
          <h2 className="border-b sui-border-weak px-4 py-3 text-sm font-bold sui-color-active">
            Setup summary
          </h2>
          <dl>
            {reviewRows.map((item) => (
              <div
                key={item.label}
                className="grid min-w-0 gap-2 border-b sui-border-weak px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(160px,0.35fr)_minmax(0,1fr)_minmax(180px,0.55fr)] sm:items-center"
              >
                <dt className="text-sm font-bold sui-color-active">{item.label}</dt>
                <dd className="text-xs leading-5 sui-color-muted">{item.detail}</dd>
                <dd
                  className={`break-words text-sm font-bold sm:text-right ${
                    item.warning ? "sui-color-warning" : "sui-color-positive"
                  }`}
                >
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="overflow-hidden rounded-md border sui-border-weak sui-bg-section">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b sui-border-weak px-4 py-3">
            <div>
              <h2 className="text-sm font-bold sui-color-active">
                Settings to be saved
              </h2>
              <p className="mt-0.5 text-xs sui-color-muted">
                Current and proposed values are shown before any write occurs.
              </p>
            </div>
            <div className="text-xs font-bold sui-color-info">
              {setupChanges.length} {setupChangeNoun}
            </div>
          </div>
          {setupChanges.length ? (
            <>
              <ScreenReaderContent>
                Setup settings grouped by target app with current and proposed
                values.
              </ScreenReaderContent>
              <Table
                headType="fixed"
                horizontalOverflow="scroll"
                innerStyle={{ maxHeight: 440 }}
                primaryColumnIndex={0}
                tableStyle={{ minWidth: 900, tableLayout: "fixed" }}
              >
                <Table.Head>
                  <Table.HeadCell width={250}>Setting</Table.HeadCell>
                  <Table.HeadCell width={280}>Current value</Table.HeadCell>
                  <Table.HeadCell width={280}>Proposed value</Table.HeadCell>
                </Table.Head>
                <Table.Body>
                  {setupChangeGroups.map(({ targetApp, changes }) => (
                    <React.Fragment key={targetApp}>
                      <Table.Row className="sui-bg-section">
                        <Table.Cell colSpan={3}>
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <span className="font-bold sui-color-active">
                              {getTargetAppLabel(targetApp)}
                            </span>
                            <code className="font-mono text-xs sui-color-muted">
                              {targetApp}
                            </code>
                            <span className="text-xs sui-color-muted">
                              {changes.length} {changes.length === 1 ? "setting" : "settings"}
                            </span>
                          </div>
                        </Table.Cell>
                      </Table.Row>
                      {changes.map((change) => {
                        const changeStatus =
                          saveStatuses[`${change.targetApp}:${change.setting}`];
                        return (
                          <Table.Row
                            key={`${change.targetApp}:${change.setting}`}
                          >
                            <Table.Cell>
                              <div className="min-w-0 max-w-full">
                                <div className="text-xs font-bold sui-color-info">
                                  {change.kind}
                                </div>
                                <div className="mt-1 break-words font-mono text-sm sui-color-active">
                                  {change.setting}
                                </div>
                              </div>
                            </Table.Cell>
                            <Table.Cell>
                              <SetupDefinitionPreview
                                $tone="default"
                                className="min-w-0 max-w-full"
                              >
                                {change.currentValue}
                              </SetupDefinitionPreview>
                            </Table.Cell>
                            <Table.Cell>
                              <SetupDefinitionPreview className="min-w-0 max-w-full">
                                {change.proposedValue}
                              </SetupDefinitionPreview>
                              {changeStatus?.state === "error" ? (
                                <div
                                  className="mt-2 break-words text-xs font-bold sui-color-negative"
                                  role="alert"
                                >
                                  Save failed: {changeStatus.message || "Unknown error"}
                                </div>
                              ) : null}
                            </Table.Cell>
                          </Table.Row>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </Table.Body>
              </Table>
            </>
          ) : (
            <div className="px-4 py-6 text-sm sui-color-default">
              No routing, CIM, or performance macro definitions are queued to save.
            </div>
          )}
          <div className="border-t sui-border-weak px-4 py-3 text-xs sui-color-default">
            <span className="font-bold sui-color-active">Setup status:</span>{" "}
            Not configured → Configured in {getTargetAppLabel(APP_NAME)}.
          </div>
        </section>

        <section className="rounded-md border sui-border-weak sui-bg-section px-4 py-4">
          <Message type="info">What happens when you finish</Message>
          <p className="mt-1 text-xs leading-5 sui-color-default">
            Setup saves the reviewed routing, CIM, and performance macro
            definitions, marks initial setup complete, and unlocks the dashboard
            workspace. No Splunk restart is required.
          </p>
        </section>
        </SetupFlowShell>
        <Modal
          open={showFinishConfirmation}
          onRequestClose={() => setShowFinishConfirmation(false)}
          returnFocus={finishSetupButtonRef}
          style={{ width: "min(560px, calc(100vw - 32px))" }}
        >
          <Modal.Header title="Save changes and finish setup?" />
          <Modal.Body>
            {setupChanges.length ? (
              <Paragraph>
                This will save {setupChanges.length} {setupChangeNoun} across{" "}
                {setupChangedAppCount} {setupAppNoun} and mark initial setup
                complete.
              </Paragraph>
            ) : (
              <Paragraph>
                No macro definitions will change. This will mark initial setup
                complete and unlock the dashboard workspace.
              </Paragraph>
            )}
            <Paragraph className="mt-3">
              Review the before-and-after table if you need to verify a value or
              target app before continuing.
            </Paragraph>
          </Modal.Body>
          <Modal.Footer>
            <Button
              appearance="secondary"
              onClick={() => setShowFinishConfirmation(false)}
              label="Review again"
            />
            <Button
              appearance="primary"
              onClick={() => {
                setShowFinishConfirmation(false);
                finishInitialSetup();
              }}
              label="Save changes and finish"
            />
          </Modal.Footer>
        </Modal>
      </>
    );
  }

  if (isOptionalCimSetupPage) {
    let cimDefinitionsStatus =
      "Current index allowlists are loaded. Run discovery to detect indexes from data.";
    if (isCimLoading) {
      cimDefinitionsStatus =
        "Discovery is running. You can leave this optional page if needed.";
    } else if (cimScanState === "ready") {
      cimDefinitionsStatus = `${setupCimRowsToSave.length} model allowlists have matching data in this range.`;
    }
    const activeCimRow =
      filteredCimRows.find((row) => row.macro === selectedCimMacro) ||
      filteredCimRows[0];

    let bulkSaveMessageId;
    if (cimBulkSaveStatus.state === "idle") {
        bulkSaveMessageId = undefined;
    } else if (cimBulkSaveStatus.state === "error") {
        bulkSaveMessageId = "cim-bulk-save-error";
    } else {
        bulkSaveMessageId = "cim-bulk-save-summary";
    }
    return (
      <main
        ref={setupSurfaceRef}
        className={`${colorScheme === "dark" ? "scd-admin-dark " : ""}scd-c3-atmosphere min-h-screen sui-bg-section pb-12 sui-color-active`}
      >
        <section className="border-b sui-border-weak sui-bg-section">
          <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-4 px-7 py-6">
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-[0.08em] sui-color-info">
                Setup tools · Optional · Highly recommended
              </div>
              <h1 className="mt-1 text-2xl font-bold leading-tight sui-color-active">
                Tune CIM index macros
              </h1>
              <p className="mt-2 max-w-4xl text-sm leading-6 sui-color-default">
                Run this guided task after required setup to map tagged Cisco data
                to the indexes used by Splunk Common Information Model (CIM) data
                models. It is separate from the required save, so your main Cisco
                routing macros remain safe if you leave or interrupt this page.
              </p>
            </div>
            <PageThemeToggle confirmReload />
            <Button
              appearance="secondary"
              icon={<ArrowLeft aria-hidden="true" size={16} />}
              label="Back to required setup"
              to={`${splunkAppViewUrl(APP_SETUP_VIEW)}?setup=1#tune-indexes`}
            />
          </div>
        </section>

        <div className="mx-auto max-w-[1920px] px-7 py-6">
          <section
            aria-labelledby="cim-discovery-guidance-heading"
            className="mb-6 rounded-lg border sui-border-weak sui-bg-section p-4"
          >
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
              <div>
                <h2
                  id="cim-discovery-guidance-heading"
                  className="text-base font-semibold sui-color-active"
                >
                  Before you run discovery
                </h2>
                <p className="mt-1 max-w-4xl text-sm leading-6 sui-color-default">
                  Discovery runs one bounded search per data model, up to two at
                  a time. Start with a short range, then review each detected
                  index allowlist before saving.
                </p>
                <p className="mt-2 max-w-4xl text-sm leading-6 sui-color-muted">
                  <span className="font-semibold sui-color-default">Prerequisite:</span>{" "}
                  Keep the relevant Cisco technology add-ons and Splunk_SA_CIM
                  current so CIM can use their eventtypes, tags, and normalized
                  fields.
                </p>
              </div>
              <div
                role="group"
                aria-label="CIM discovery controls"
                className="flex flex-wrap items-center gap-2"
              >
                <div className="flex h-10 items-center gap-2 text-sm font-semibold sui-color-default">
                  <span>CIM range</span>
                  <TimeRangeDropdown
                    aria-label="CIM range"
                    earliest={cimTimeRange.earliest}
                    latest={cimTimeRange.latest}
                    onChange={handleCimTimeRangeChange}
                    realTimeDisabled
                    presets={TIME_PRESETS}
                    onRequestParseEarliest={cimTimeParser.handleRequestParseEarliest}
                    onRequestParseLatest={cimTimeParser.handleRequestParseLatest}
                    parseEarliest={cimTimeParser.parseEarliest}
                    parseLatest={cimTimeParser.parseLatest}
                    labelMaxChars={28}
                  />
                </div>
                <Button
                  onClick={isCimLoading ? cancelCimDiscovery : runCimDiscovery}
                  appearance="primary"
                  disabled={isCimBulkSaving ? "dimmed" : false}
                  icon={isCimLoading ? (
                    <Loader2 aria-hidden="true" size={16} className="animate-spin" />
                  ) : (
                    <Play aria-hidden="true" size={16} />
                  )}
                  label={isCimLoading ? "Cancel discovery" : "Run CIM discovery"}
                />
                <Button
                  onClick={saveAllCim}
                  appearance="secondary"
                  aria-busy={isCimBulkSaving}
                  aria-describedby={
                    bulkSaveMessageId
                  }
                  disabled={
                    !cimRowsToSave.length || isCimLoading || isSavingCim
                      ? "dimmed"
                      : false
                  }
                  icon={isSavingCim ? (
                    <Loader2 aria-hidden="true" size={16} className="animate-spin" />
                  ) : (
                    <Save aria-hidden="true" size={16} />
                  )}
                  label={isSavingCim ? "Saving allowlists" : "Save all allowlists"}
                />
              </div>
            </div>
            {isCimLoading ? (
              <div className="mt-4 grid gap-2" role="status">
                <Progress
                  appearance="accent"
                  percentage={cimDiscoveryPercent}
                  tooltip={`${cimDiscoveryPercent}% complete`}
                />
                <p className="text-xs sui-color-muted">
                  {cimDiscoveryProgress.completed} of {cimDiscoveryProgress.total}{" "}
                  models checked
                  {cimDiscoveryProgress.activeModels.length
                    ? ` · ${cimDiscoveryProgress.activeModels.join(" and ")}`
                    : ""}
                </p>
              </div>
            ) : null}
            <CimBulkSaveSummary
              id="cim-bulk-save-summary"
              role="status"
              className={
                cimBulkSaveStatus.state === "saved"
                  ? "sui-color-positive"
                  : "sui-color-muted"
              }
            >
              {cimBulkSaveStatus.state === "error"
                ? ""
                : cimBulkSaveStatus.message || ""}
            </CimBulkSaveSummary>
            {cimBulkSaveStatus.state === "error" ? (
              <CimInventoryMessage
                id="cim-bulk-save-error"
                type="error"
                role="alert"
              >
                {cimBulkSaveStatus.message}
              </CimInventoryMessage>
            ) : null}
          </section>

          <section
            aria-busy={isCimLoading}
            aria-labelledby="cim-allowlists-heading"
          >
            <ScreenReaderContent role="status">
              {cimDefinitionsStatus}
            </ScreenReaderContent>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="cim-allowlists-heading"
                  className="text-lg font-semibold sui-color-active"
                >
                  CIM data model index allowlists
                </h2>
                <p className="mt-1 text-sm sui-color-muted">
                  Select a model, edit its comma-separated indexes, and save that
                  allowlist. {cimDefinitionsStatus}
                </p>
              </div>
              <div>
                <Button
                  appearance="secondary"
                  disabled={!openCimSearchUrl ? "dimmed" : false}
                  label="Open in Search"
                  openInNewContext
                  to={openCimSearchUrl}
                />
              </div>
            </div>

            {cimError ? (
              <CimSectionMessage type="error" role="alert">
                <Message.Title>CIM discovery failed.</Message.Title>
                {cimError}
              </CimSectionMessage>
            ) : null}

            {filteredCimRows.length ? (
              <div className="rounded border sui-border-weak sui-bg-section">
                <div className="border-b sui-border-weak px-6 py-5">
                  <CimControlGroup
                    controlsLayout="fill"
                    help="Choose a CIM data model to review or change its index restriction."
                    label="CIM data model"
                    labelPosition="top"
                  >
                    <Select
                      filter
                      inline={false}
                      value={activeCimRow?.macro || ""}
                      onChange={(_event, { value }) => {
                        setSelectedCimMacro(String(value));
                      }}
                    >
                      {filteredCimRows.map((row) => (
                        <Select.Option
                          key={row.macro}
                          description={`Restricted to: ${formatCimAllowlistSummary(row.draftDefinition)}`}
                          descriptionPosition="bottom"
                          label={getCimModelLabel(row.macro)}
                          value={row.macro}
                        />
                      ))}
                    </Select>
                  </CimControlGroup>
                </div>
                {activeCimRow ? renderCimModelEditor(activeCimRow) : null}
              </div>
            ) : (
              <div className="rounded border sui-border-weak sui-bg-section px-5 py-12 text-center text-sm sui-color-muted">
                {isCimLoading
                  ? "Discovering indexes for CIM data models…"
                  : "No CIM data model allowlists are available. Confirm that Splunk_SA_CIM is installed and enabled."}
              </div>
            )}
          </section>
        </div>
      </main>
    );
  }

  if (setupMode) {
    const setupScdRowGroups = groupRowsByTargetApp(setupScdRowsToSave);
    const setupExternalRowGroups = groupRowsByTargetApp(
      setupExternalRowsToSave,
    );
    const setupCimAvailable = isTargetAppInstalled(CIM_APP_NAME);
    const setupScanInProgress = scanState === "loading";
    const setupScanReady = scanState === "ready";
    const setupMacroCountLabel =
      setupRowsToSave.length === 1 ? "routing macro is" : "routing macros are";
    const setupMacroNoun =
      setupRowsToSave.length === 1 ? "routing macro" : "routing macros";
    const setupMetrics = [
      {
        value: setupRowsToSave.length,
        label: "Macros",
        colorClass: "sui-color-info",
      },
      {
        value: setupIndexValueCount,
        label: "Indexes",
        colorClass: "sui-color-positive",
      },
      {
        value: unknownSourcetypeGroups,
        label: "Unmapped",
        colorClass:
          unknownSourcetypeGroups > 0 ? "sui-color-warning" : "sui-color-positive",
      },
    ];
    let scanEyebrow = "Automatic scan complete";
    let scanHeading = `${setupRowsToSave.length} ${setupMacroCountLabel} ready to save`;
    if (setupScanInProgress) {
      scanEyebrow = "Automatic scan in progress";
      scanHeading = "Finding Cisco routing macros…";
    } else if (error) {
      scanEyebrow = "Automatic scan needs attention";
      scanHeading = "The index scan could not complete";
    }
    let performanceStatusClass =
      "border sui-border-weak sui-bg-section sui-color-default";
    let performanceStatusMessage =
      "Balanced mode is ready with no extra action.";
    if (summariesOnlyEnabled && accelerationCheckInProgress) {
      performanceStatusClass =
        "border sui-border-notification-info sui-bg-notification-info sui-color-default";
      performanceStatusMessage = "Checking required data-model acceleration…";
    } else if (summariesOnlyBlocked) {
      performanceStatusClass =
        "border sui-border-notification-negative sui-bg-notification-negative sui-color-default";
      performanceStatusMessage = `${acceleratedRequiredModels} of ${requiredDataModels.length} required data models are accelerated.`;
    } else if (summariesOnlyEnabled) {
      performanceStatusClass =
        "border sui-border-notification-positive sui-bg-notification-positive sui-color-default";
      performanceStatusMessage =
        "All required Cisco data models are accelerated.";
    }
    let setupActionMessage = `${setupRowsToSave.length} detected ${setupMacroNoun} and the selected performance mode will be saved.`;
    if (summariesOnlyBlocked) {
      setupActionMessage =
        "Choose Balanced or accelerate every required Cisco data model.";
    } else if (setupScanInProgress) {
      setupActionMessage = "Waiting for the automatic macro scans to finish.";
    } else if (scanState === "error") {
      setupActionMessage =
        "The index scan did not complete. Finish setup now and retry Tune indexes later from Setup.";
    }

    let completionLabel;
    if (setupScanReady) {
        completionLabel = "Ready to finish";
    } else if (scanState === "error") {
        completionLabel = "Ready to finish without automatic tuning";
    } else {
        completionLabel = "Scanning";
    }
    let accelerationProgressLabel;
    if (accelerationCheckInProgress) {
        accelerationProgressLabel = "Checking recommended data models…";
    } else if (dataModelsNeedingAttention.length) {
        accelerationProgressLabel = `${acceleratedDataModelCount} of ${dataModelReadiness.length} accelerated · ${dataModelsNeedingAttention.length} need attention`;
    } else {
        accelerationProgressLabel = `All ${dataModelReadiness.length} recommended data models are accelerated.`;
    }
    let accelerationBannerClass;
    if (accelerationCheckInProgress) {
        accelerationBannerClass = "border sui-border-notification-info sui-bg-notification-info sui-color-default";
    } else if (dataModelsNeedingAttention.length) {
        accelerationBannerClass = "border sui-border-notification-warning sui-bg-notification-warning sui-color-default";
    } else {
        accelerationBannerClass = "border sui-border-notification-positive sui-bg-notification-positive sui-color-default";
    }
    return (
      <main
        ref={setupSurfaceRef}
        className={`${colorScheme === "dark" ? "scd-admin-dark " : ""}scd-c3-atmosphere min-h-screen sui-bg-section pb-28 sui-color-active`}
      >
        <section className="sui-bg-section sui-color-active">
          <div className="mx-auto grid max-w-[1920px] gap-6 px-7 py-6 md:grid-cols-[minmax(0,1fr)_460px] md:items-center">
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-[0.08em] sui-color-info">
                Splunk Secure Networking Essentials · Setup · Step 3 of 3
              </div>
              <h1 className="mt-1 text-2xl font-bold leading-tight sui-color-active">
                Finish setup with the detected routing macros
              </h1>
              <p className="mt-1.5 max-w-3xl text-sm sui-color-default">
                Review exceptions, choose a search-performance mode, then save
                and return to the dashboards.
              </p>
            </div>
            <PageThemeToggle confirmReload />
            <ol className="grid grid-cols-3 overflow-hidden rounded-md sui-bg-section text-xs font-bold">
              <li className="flex min-h-10 items-center gap-2 border sui-border-positive sui-bg-section px-3 sui-color-positive">
                <ScreenReaderContent>Completed: </ScreenReaderContent>
                <span className="grid h-5 w-5 place-items-center rounded-full sui-bg-status-positive text-xs sui-color-inverted">
                  <Check size={12} />
                </span>
                Check data
              </li>
              <li className="flex min-h-10 items-center gap-2 border-y border-r sui-border-positive sui-bg-section px-3 sui-color-positive">
                <ScreenReaderContent>Completed: </ScreenReaderContent>
                <span className="grid h-5 w-5 place-items-center rounded-full sui-bg-status-positive text-xs sui-color-inverted">
                  <Check size={12} />
                </span>
                Packages
              </li>
              <li
                aria-current="step"
                className="flex min-h-10 items-center gap-2 border-y border-r sui-border-info sui-bg-section px-3 sui-color-info"
              >
                <ScreenReaderContent>Current step: </ScreenReaderContent>
                <span className="grid h-5 w-5 place-items-center rounded-full sui-bg-accent text-xs">
                  3
                </span>
                Tune indexes
              </li>
            </ol>
          </div>
        </section>

        <div className="mx-auto max-w-[1920px] px-7 py-6">
          <section
            aria-live="polite"
            className={`mb-4 grid gap-4 rounded-lg border px-5 py-3.5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center ${
              error
                ? "sui-border-negative sui-bg-section"
                : "sui-border-positive sui-bg-section"
            }`}
          >
            <div>
              <div
                className={`text-xs font-bold uppercase tracking-wide ${
                  error ? "sui-color-negative" : "sui-color-positive"
                }`}
              >
                {scanEyebrow}
              </div>
              <h2 className="mt-0.5 text-lg font-bold sui-color-active">
                {scanHeading}
              </h2>
              <p className="mt-0.5 text-sm sui-color-default">
                {error || "Only review definitions when an index looks unexpected."}
              </p>
              <a
                href="#setup-data-model-readiness"
                className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold sui-color-info sui-hover-color-info"
              >
                {accelerationCheckInProgress
                  ? "Checking recommended data-model acceleration…"
                  : `${acceleratedDataModelCount} of ${dataModelReadiness.length} recommended data models accelerated`}
                <ChevronRight size={13} />
              </a>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {setupMetrics.map(({ value, label, colorClass }) => (
                <div
                  key={label}
                  className="min-w-[72px] rounded-md sui-bg-section px-3 py-2 text-center"
                >
                  <div className={`text-lg font-bold ${colorClass}`}>
                    {formatNumber(value)}
                  </div>
                  <div className="text-xs font-bold uppercase tracking-wide sui-color-muted">
                    {label}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {setupStatus.state === "error" && setupStatus.message && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border sui-border-notification-negative sui-bg-notification-negative px-4 py-3 text-sm sui-color-default"
            >
              <AlertTriangle className="mt-0.5 shrink-0 sui-color-negative" size={17} />
              <div>
                <div className="font-bold">Setup was not completed.</div>
                <div className="mt-0.5">{setupStatus.message}</div>
              </div>
            </div>
          )}

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
            <section className="rounded-lg border sui-border-weak sui-bg-section p-5">
              <div className="text-xs font-bold uppercase tracking-wide sui-color-info">
                Index macro plan
              </div>
              <h2 className="mt-1 text-lg font-bold sui-color-active">
                Review only what needs attention
              </h2>
              <p className="mt-1 text-xs sui-color-default">
                Detected definitions are saved together when setup finishes.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <div className="flex min-h-9 items-center gap-2 rounded-md sui-bg-section px-3 text-xs sui-color-default">
                  <span className="font-semibold">Range</span>
                  <TimeRangeDropdown
                    earliest={timeRange.earliest}
                    latest={timeRange.latest}
                    onChange={handleFastTimeRangeChange}
                    realTimeDisabled
                    presets={TIME_PRESETS}
                    onRequestParseEarliest={
                      fastTimeParser.handleRequestParseEarliest
                    }
                    onRequestParseLatest={
                      fastTimeParser.handleRequestParseLatest
                    }
                    parseEarliest={fastTimeParser.parseEarliest}
                    parseLatest={fastTimeParser.parseLatest}
                    labelMaxChars={26}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void runScan();
                  }}
                  disabled={setupScanInProgress}
                  className={`${compactButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info`}
                >
                  {setupScanInProgress ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <RefreshCw size={14} />
                  )}
                  {setupScanInProgress ? "Scanning" : "Run scan again"}
                </button>
              </div>

              {setupScanReady && (
                <div
                  className={`mt-4 flex items-start gap-3 rounded-md border px-3 py-3 ${
                    hasUnknown
                      ? "sui-border-warning sui-bg-section"
                      : "sui-border-positive sui-bg-section"
                  }`}
                >
                  {hasUnknown ? (
                    <AlertTriangle
                      className="mt-0.5 shrink-0 sui-color-warning"
                      size={18}
                    />
                  ) : (
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full sui-bg-status-positive sui-color-inverted">
                      <Check size={14} />
                    </span>
                  )}
                  <div>
                    <div className="text-sm font-bold sui-color-active">
                      {hasUnknown
                        ? `${unknownSourcetypeGroups} unmapped sourcetype group${
                            unknownSourcetypeGroups === 1 ? "" : "s"
                          } need review`
                        : "No unmapped sourcetypes found"}
                    </div>
                    <div className="mt-0.5 text-xs sui-color-default">
                      {hasUnknown
                        ? "Open the definitions below and map unexpected data before finishing."
                        : "All detected Cisco data maps to a known routing macro."}
                    </div>
                  </div>
                </div>
              )}

              <details className="group mt-4 overflow-hidden rounded-md border sui-border-weak sui-bg-page">
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-bold sui-color-active sui-hover-bg-section [&::-webkit-details-marker]:hidden">
                  <span>
                    Review {setupScdRowsToSave.length} dashboard macro
                    {setupScdRowsToSave.length === 1 ? "" : "s"}
                  </span>
                  <ChevronDown
                    size={16}
                    className="ml-auto transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="border-t sui-border-weak sui-bg-section">
                  {setupScdRowsToSave.length ? (
                    <div className="overflow-x-auto">
                      <table className="min-w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b sui-border-weak sui-bg-page text-xs uppercase tracking-wide sui-color-muted">
                            <th className="w-[190px] px-4 py-3 font-bold">
                              Macro
                            </th>
                            <th className="min-w-[330px] px-4 py-3 font-bold">
                              Definition
                            </th>
                            <th className="min-w-[220px] px-4 py-3 font-bold">
                              Indexes
                            </th>
                            <th className="min-w-[260px] px-4 py-3 font-bold">
                              Sourcetypes
                            </th>
                            <th className="w-[110px] px-4 py-3 text-right font-bold">
                              Events
                            </th>
                            <th className="w-[130px] px-4 py-3 text-right font-bold">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody>{renderTableRows(setupScdRowGroups)}</tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="px-4 py-8 text-center text-sm sui-color-muted">
                      No detected index macro definitions are ready yet.
                    </div>
                  )}
                </div>
              </details>

              <section
                aria-labelledby="setup-external-app-macros-heading"
                className="mt-5 overflow-hidden rounded-lg border sui-border-info sui-bg-section"
              >
                <div className="px-4 py-4">
                  <div className="text-xs font-bold uppercase tracking-wide sui-color-info">
                    Installed Cisco apps
                  </div>
                  {metricsWarning && <Message type="warning">{metricsWarning}</Message>}
                  <h3
                    id="setup-external-app-macros-heading"
                    className="mt-1 text-base font-bold sui-color-active"
                  >
                    Tune app-owned routing macros
                  </h3>
                  <p className="mt-1 text-sm leading-6 sui-color-default">
                    Save detected indexes directly to each app&apos;s
                    local/macros.conf so its dashboards are ready when you open
                    them.
                  </p>
                </div>

                <details className="group border-t sui-border-info sui-bg-section">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-bold sui-color-active sui-hover-bg-page [&::-webkit-details-marker]:hidden">
                    <span>
                      Review {setupExternalRowsToSave.length} app macro
                      {setupExternalRowsToSave.length === 1 ? "" : "s"}
                    </span>
                    <ChevronDown
                      size={16}
                      className="ml-auto transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <div className="border-t sui-border-weak">
                    {setupExternalRowsToSave.length ? (
                      <div className="overflow-x-auto">
                        <table className="min-w-full border-collapse text-left text-sm">
                          <thead>
                            <tr className="border-b sui-border-weak sui-bg-page text-xs uppercase tracking-wide sui-color-muted">
                              <th className="w-[190px] px-4 py-3 font-bold">
                                Macro
                              </th>
                              <th className="min-w-[330px] px-4 py-3 font-bold">
                                Definition
                              </th>
                              <th className="min-w-[220px] px-4 py-3 font-bold">
                                Indexes
                              </th>
                              <th className="min-w-[260px] px-4 py-3 font-bold">
                                Sourcetypes
                              </th>
                              <th className="w-[110px] px-4 py-3 text-right font-bold">
                                Events
                              </th>
                              <th className="w-[130px] px-4 py-3 text-right font-bold">
                                Action
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {renderTableRows(setupExternalRowGroups)}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="px-4 py-6 text-center text-sm sui-color-muted">
                        No installed Cisco app macros have matching data in this
                        range yet.
                      </div>
                    )}
                  </div>
                </details>
              </section>

              {setupCimAvailable && (
                <section className="mt-4 rounded-lg border sui-border-notification-info sui-bg-notification-info p-4">
                  <div className="text-xs font-bold uppercase tracking-wide sui-color-default">
                    Optional · Highly recommended after setup
                  </div>
                  <h3 className="mt-1 text-base font-bold sui-color-active">
                    Tune CIM index macros on their own screen
                  </h3>
                  <p className="mt-1 text-sm leading-6 sui-color-default">
                    This scan is separate because tag-based discovery can take
                    several minutes. Install and update the relevant Cisco TAs
                    first so their sourcetypes, eventtypes, tags, and field
                    normalization let CIM place the data in the appropriate data
                    models. Main Cisco macros remain safe if this optional scan is
                    interrupted or fails.
                  </p>
                  <a
                    href={`${splunkAppViewUrl(APP_SETUP_VIEW)}?setup=1#tune-cim`}
                    className={`${compactButtonBase} mt-3 sui-border-info sui-bg-section sui-color-info sui-hover-border-info sui-hover-color-info`}
                  >
                    <ChevronRight size={14} />
                    Open recommended CIM tuning
                  </a>
                </section>
              )}
            </section>

            <aside className="grid gap-4">
              <section
                id="setup-data-model-readiness"
                className="scroll-mt-4 rounded-lg border sui-border-weak sui-bg-section p-5"
              >
                <div className="text-xs font-bold uppercase tracking-wide sui-color-info">
                  Search performance
                </div>
                <h2 className="mt-1 text-lg font-bold sui-color-active">
                  Choose how searches run
                </h2>
                <p className="mt-1 text-sm leading-6 sui-color-default">
                  You can revisit this choice later from Setup.
                </p>

                <div className="mt-4 grid gap-3">
                  <label
                    htmlFor="setup-performance-balanced"
                    className="flex cursor-pointer items-start gap-3 rounded-md border sui-border-weak sui-bg-page p-3 sui-hover-border-info"
                  >
                    <input
                      id="setup-performance-balanced"
                      type="radio"
                      name="setup-search-performance"
                      checked={!summariesOnlyEnabled}
                      onChange={() => selectSetupPerformanceMode(false)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-sky-700"
                    />
                    <span>
                      <span className="block text-sm font-bold sui-color-active">
                        Balanced (recommended)
                      </span>
                      <span className="mt-0.5 block text-sm leading-5 sui-color-default">
                        Use acceleration when available and fall back to raw
                        events.
                      </span>
                    </span>
                  </label>
                  <label
                    htmlFor="setup-performance-accelerated"
                    className="flex cursor-pointer items-start gap-3 rounded-md border sui-border-weak sui-bg-page p-3 sui-hover-border-info"
                  >
                    <input
                      id="setup-performance-accelerated"
                      type="radio"
                      name="setup-search-performance"
                      checked={summariesOnlyEnabled}
                      onChange={() => selectSetupPerformanceMode(true)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-sky-700"
                    />
                    <span>
                      <span className="block text-sm font-bold sui-color-active">
                        Accelerated summaries only
                      </span>
                      <span className="mt-0.5 block text-sm leading-5 sui-color-default">
                        Fastest, but requires every required Cisco data model
                        to be accelerated.
                      </span>
                    </span>
                  </label>
                </div>

                <div
                  className={`mt-3 rounded-md px-3 py-2 text-xs ${performanceStatusClass}`}
                >
                  {performanceStatusMessage}
                </div>
              </section>

              <section className="rounded-lg border sui-border-weak sui-bg-section p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wide sui-color-info">
                      Performance readiness
                    </div>
                    <h2 className="mt-1 text-lg font-bold sui-color-active">
                      Accelerate recommended data models
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={checkDataModelAcceleration}
                    disabled={accelerationCheckInProgress}
                    className={`${compactButtonBase} shrink-0 sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info disabled:cursor-wait disabled:opacity-60`}
                  >
                    <RefreshCw
                      size={14}
                      className={
                        accelerationCheckInProgress ? "animate-spin" : ""
                      }
                    />
                    {accelerationCheckInProgress
                      ? "Refreshing"
                      : "Refresh status"}
                  </button>
                </div>
                <p className="mt-1 text-xs leading-5 sui-color-default">
                  Acceleration makes the app&apos;s data-model searches return
                  faster. Setup can finish in Balanced mode while you complete
                  these recommendations.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a
                    href={openAccelerationSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open acceleration check in Search"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border sui-border-default sui-bg-section px-2.5 text-xs font-bold sui-color-info sui-hover-border-info sui-hover-color-info"
                  >
                    <ExternalLink size={12} />
                    Open in Search
                  </a>
                  <a
                    href={DATA_MODEL_ACCELERATION_DOCS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open Splunk ${SPLUNK_DOCS_VERSION} data model acceleration documentation`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border sui-border-default sui-bg-section px-2.5 text-xs font-bold sui-color-info sui-hover-border-info sui-hover-color-info"
                  >
                    <ExternalLink size={12} />
                    Splunk acceleration guide
                  </a>
                </div>

                <div
                  className={`mt-3 rounded-md px-3 py-2 text-xs font-semibold ${
                    accelerationBannerClass
                  }`}
                  role="status"
                >
                  {accelerationProgressLabel}
                </div>
                <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs sui-color-muted">
                  <p>
                    After enabling a model, return here and refresh. This check
                    confirms acceleration is enabled; Splunk may still be
                    building its summaries in the background.
                  </p>
                  {dataModelReadinessCheckedAt !== null && (
                    <p className="shrink-0">
                      Last checked{" "}
                      {new Date(dataModelReadinessCheckedAt).toLocaleTimeString(
                        [],
                        { hour: "numeric", minute: "2-digit" },
                      )}
                    </p>
                  )}
                </div>

                <div
                  className="mt-3 grid gap-2"
                  aria-label="Recommended data model acceleration status"
                >
                  <p className="text-xs sui-color-muted">
                    Expand a product only when you need its model-level actions.
                  </p>
                  {dataModelGroups.map((group) => (
                    <details
                      key={`${group.app}:${group.enabledCount}:${group.attentionCount}:${group.checkingCount}`}
                      className="group overflow-hidden rounded-md border sui-border-weak"
                    >
                      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-xs [&::-webkit-details-marker]:hidden">
                        <AccelerationGroupIcon checking={group.checkingCount > 0} needsAttention={group.attentionCount > 0} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold sui-color-active">
                            {group.label}
                          </span>
                          <span className="block text-xs sui-color-muted">
                            {group.checkingCount
                              ? "Checking acceleration"
                              : `${group.enabledCount} of ${group.items.length} accelerated`}
                          </span>
                        </span>
                        <ChevronDown
                          size={14}
                          className="shrink-0 sui-color-muted transition-transform group-open:rotate-180"
                        />
                      </summary>
                      <div className="divide-y sui-divide-weak border-t sui-border-weak sui-bg-page">
                        {group.items.map((item) => {
                          const enabled = item.state === "enabled";
                          const checking = item.state === "checking";
                          let modelStatusClass;
                          if (enabled) {
                            modelStatusClass = "sui-color-positive";
                          } else if (checking) {
                            modelStatusClass = "sui-color-muted";
                          } else {
                            modelStatusClass = "sui-color-warning";
                          }
                          const renderModelStatus = () => {
                            if (checking) {
                              return (
                                    <Loader2
                                      size={12}
                                      className="shrink-0 animate-spin sui-color-info"
                                    />
                                  );
                            }
                            if (enabled) {
                              return (
                                    <Check
                                      size={12}
                                      className="shrink-0 sui-color-positive"
                                    />
                                  );
                            }
                            return (
                                    <AlertTriangle
                                      size={12}
                                      className="shrink-0 sui-color-warning"
                                    />
                                  );
                          };
                          return (
                            <div
                              key={item.key}
                              className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-3 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  {renderModelStatus()}
                                  <span className="truncate font-bold sui-color-active">
                                    {item.label}
                                  </span>
                                </div>
                                <code className="mt-0.5 block truncate font-mono text-xs sui-color-muted">
                                  {item.model}
                                </code>
                                <div
                                  className={`mt-0.5 text-xs ${
                                    modelStatusClass
                                  }`}
                                >
                                  {item.message}
                                  {enabled && item.earliestTime
                                    ? ` · ${item.earliestTime}`
                                    : ""}
                                </div>
                              </div>
                              <a
                                href={splunkDataModelManagerUrl(item)}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${
                                  enabled ? "Open" : "Accelerate"
                                } ${item.label} data model`}
                                className="mt-0.5 inline-flex h-7 items-center gap-1 rounded border sui-border-default sui-bg-section px-2 font-bold sui-color-info sui-hover-border-info sui-hover-color-info"
                              >
                                {enabled ? "Open" : "Accelerate"}
                                <ExternalLink size={11} />
                              </a>
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  ))}
                </div>
              </section>

              <details className="group overflow-hidden rounded-lg border sui-border-weak sui-bg-section">
                <summary className="flex min-h-14 cursor-pointer list-none items-center px-4 text-sm font-bold sui-color-active sui-hover-bg-page [&::-webkit-details-marker]:hidden">
                  <span>
                    <span className="block text-xs uppercase tracking-wide sui-color-muted">
                      Optional
                    </span>
                    Advanced tuning
                  </span>
                  <ChevronDown
                    size={16}
                    className="ml-auto transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="grid gap-3 border-t sui-border-weak p-4 text-sm leading-6 sui-color-default">
                  <p>
                    Inspect raw SPL or use per-macro diagnostics without leaving
                    Setup. The slower CIM workflow stays on its optional page.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {setupCimAvailable ? (
                      <a
                        href={`${splunkAppViewUrl(APP_SETUP_VIEW)}?setup=1#tune-cim`}
                        className={`${compactButtonBase} sui-border-info sui-bg-section sui-color-info sui-hover-border-info sui-hover-color-info`}
                      >
                        <ChevronRight size={14} />
                        Optional CIM tuning
                      </a>
                    ) : null}
                    <a
                      href={openSearchUrl || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-disabled={!openSearchUrl}
                      className={`${compactButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info ${
                        openSearchUrl ? "" : "pointer-events-none opacity-55"
                      }`}
                    >
                      <ExternalLink size={14} />
                      Open in Search
                    </a>
                  </div>
                </div>
              </details>
            </aside>
          </div>
        </div>

        <section
          aria-label="Initial setup actions"
          className="scd-setup-action-bar fixed bottom-0 right-0 z-[80] flex flex-wrap items-center justify-between gap-3 border-t sui-border-default sui-bg-section px-6 py-3 sui-shadow-overlay backdrop-blur"
          style={{ left: "var(--scd-setup-footer-left, 0px)" }}
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wide sui-color-info">
              Step 3 of 3 ·{" "}
              {completionLabel}
            </div>
            <div className="mt-0.5 text-sm sui-color-default">
              {setupActionMessage}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => returnToSetupStep(3)}
              className={`${lightButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info`}
            >
              <ArrowLeft size={16} />
              Back to recommendations
            </button>
            <button
              type="button"
              onClick={finishInitialSetup}
              disabled={
                setupStatus.state === "saving" ||
                isSavingAll ||
                setupScanInProgress ||
                summariesOnlyBlocked
              }
              className={`${lightButtonBase} scd-action-primary`}
            >
              {setupStatus.state === "saving" ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Check size={16} />
              )}
              {setupStatus.state === "saving"
                ? setupStatus.message || "Finishing setup"
                : "Save and finish setup"}
            </button>
          </div>
        </section>
      </main>
    );
  }

  const renderCimSettings = () => {
    if (isCimLoading && cimRows.length === 0) {
      return (
              <div className="grid min-h-[180px] content-center gap-3 px-6 text-sm sui-color-default">
                <Progress
                  appearance="accent"
                  percentage={Math.round(
                    (cimDiscoveryProgress.completed /
                      Math.max(1, cimDiscoveryProgress.total)) *
                      100,
                  )}
                  tooltip={`${cimDiscoveryProgress.completed} of ${cimDiscoveryProgress.total} models checked`}
                />
                <p className="text-center">
                  {cimDiscoveryProgress.completed} of {cimDiscoveryProgress.total}{" "}
                  CIM data models checked
                </p>
              </div>
            );
    }
    if (cimRows.length === 0) {
      return (
              <div className="min-h-[160px] px-4 py-12 text-center text-sm sui-color-muted">
                No CIM macro rows loaded.
              </div>
            );
    }
    if (filteredCimRows.length === 0) {
      return (
              <div className="min-h-[160px] px-4 py-12 text-center text-sm sui-color-muted">
                No CIM macro rows match the current search.
              </div>
            );
    }
    return (
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b sui-border-weak sui-bg-page text-xs uppercase tracking-wide sui-color-muted">
                      <th className="w-[190px] px-4 py-3 font-bold">Macro</th>
                      <th className="min-w-[330px] px-4 py-3 font-bold">
                        Definition
                      </th>
                      <th className="min-w-[220px] px-4 py-3 font-bold">
                        Indexes
                      </th>
                      <th className="min-w-[260px] px-4 py-3 font-bold">
                        Sourcetypes
                      </th>
                      <th className="w-[110px] px-4 py-3 text-right font-bold">
                        Events
                      </th>
                      <th className="w-[130px] px-4 py-3 text-right font-bold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>{filteredCimRows.map(renderEditableRow)}</tbody>
                </table>
              </div>
            );
  };
  const renderExternalMacros = () => {
    if (isLoading && externalAppMacroRows.length === 0) {
      return (
          <div className="flex min-h-[220px] items-center justify-center gap-3 text-sm sui-color-default">
            <Loader2 size={18} className="animate-spin sui-color-info" />
            Scanning app-owned macros...
          </div>
        );
    }
    if (externalAppMacroRows.length === 0) {
      return (
          <div className="min-h-[180px] px-4 py-12 text-center text-sm sui-color-muted">
            No supported Cisco app macro definitions are available.
          </div>
        );
    }
    if (filteredExternalAppMacroRows.length === 0) {
      return (
          <div className="min-h-[180px] px-4 py-12 text-center text-sm sui-color-muted">
            No Cisco app macro rows match the current search.
          </div>
        );
    }
    return (
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b sui-border-weak sui-bg-page text-xs uppercase tracking-wide sui-color-muted">
                  <th className="w-[190px] px-4 py-3 font-bold">Macro</th>
                  <th className="min-w-[330px] px-4 py-3 font-bold">
                    Definition
                  </th>
                  <th className="min-w-[220px] px-4 py-3 font-bold">Indexes</th>
                  <th className="min-w-[260px] px-4 py-3 font-bold">
                    Sourcetypes
                  </th>
                  <th className="w-[110px] px-4 py-3 text-right font-bold">
                    Events
                  </th>
                  <th className="w-[130px] px-4 py-3 text-right font-bold">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>{renderTableRows(filteredExternalAppMacroGroups)}</tbody>
            </table>
          </div>
        );
  };
  const renderDashboardMacros = () => {
    if (isLoading && dashboardMacroRows.length === 0) {
      return (
          <div className="flex min-h-[260px] items-center justify-center gap-3 text-sm sui-color-default">
            <Loader2 size={18} className="animate-spin sui-color-info" />
            Scanning indexes and sourcetypes...
          </div>
        );
    }
    if (dashboardMacroRows.length === 0) {
      return (
          <div className="min-h-[220px] px-4 py-12 text-center text-sm sui-color-muted">
            No dashboard macro rows returned for the selected range.
          </div>
        );
    }
    if (filteredDashboardMacroRows.length === 0) {
      return (
          <div className="min-h-[220px] px-4 py-12 text-center text-sm sui-color-muted">
            No dashboard macro rows match the current search.
          </div>
        );
    }
    return (
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b sui-border-weak sui-bg-page text-xs uppercase tracking-wide sui-color-muted">
                  <th className="w-[190px] px-4 py-3 font-bold">Macro</th>
                  <th className="min-w-[330px] px-4 py-3 font-bold">
                    Definition
                  </th>
                  <th className="min-w-[220px] px-4 py-3 font-bold">Indexes</th>
                  <th className="min-w-[260px] px-4 py-3 font-bold">
                    Sourcetypes
                  </th>
                  <th className="w-[110px] px-4 py-3 text-right font-bold">
                    Events
                  </th>
                  <th className="w-[130px] px-4 py-3 text-right font-bold">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>{renderTableRows(filteredDashboardMacroGroups)}</tbody>
            </table>
          </div>
        );
  };
  const renderAccelerationNotice = () => {
    if (summariesOnlyEnabled && accelerationCheckInProgress) {
      return (
            <div
              role="status"
              className="mt-3 flex items-start gap-2 border sui-border-notification-info sui-bg-notification-info px-3 py-2 text-sm sui-color-default"
            >
              <Loader2 className="mt-0.5 shrink-0 animate-spin sui-color-info" size={16} />
              Checking the required data-model acceleration settings.
            </div>
          );
    }
    if (summariesOnlyBlocked) {
      return (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 border sui-border-notification-negative sui-bg-notification-negative px-3 py-2 text-sm sui-color-default"
            >
              <AlertTriangle className="mt-0.5 shrink-0 sui-color-negative" size={16} />
              <span>
                <code className="font-mono">summariesonly=true</code> cannot be
                saved yet. Enable acceleration for every required Cisco data
                model, then check again.
              </span>
            </div>
          );
    }
    if (summariesOnlyEnabled) {
      return (
            <div
              role="status"
              className="mt-3 flex items-start gap-2 border sui-border-notification-positive sui-bg-notification-positive px-3 py-2 text-sm sui-color-default"
            >
              <Check className="mt-0.5 shrink-0 sui-color-positive" size={16} />
              All required Cisco data models have acceleration enabled.
            </div>
          );
    }
    return (
            <div className="mt-3 flex items-start gap-2 border sui-border-weak sui-bg-section px-3 py-2 text-sm sui-color-default">
              <Info className="mt-0.5 shrink-0 sui-color-info" size={16} />
              <span>
                <code className="font-mono">summariesonly=false</code> may fall
                back to raw events while acceleration is being prepared.
              </span>
            </div>
          );
  };
  let accelerationSummary;
  if (accelerationCheckInProgress) {
    accelerationSummary = "Checking recommended data models…";
  } else if (dataModelsNeedingAttention.length) {
    accelerationSummary = `${acceleratedDataModelCount} of ${dataModelReadiness.length} accelerated · ${dataModelsNeedingAttention.length} need attention`;
  } else {
    accelerationSummary = `All ${dataModelReadiness.length} recommended data models are accelerated.`;
  }
  let accelerationStatusClass;
  if (accelerationCheckInProgress) {
    accelerationStatusClass = "border sui-border-info sui-bg-section sui-color-info";
  } else if (dataModelsNeedingAttention.length) {
    accelerationStatusClass = "border sui-border-warning sui-bg-section sui-color-warning";
  } else {
    accelerationStatusClass = "border sui-border-positive sui-bg-section sui-color-positive";
  }
  let completionDescription;
  if (summariesOnlyBlocked) {
    completionDescription = "Enable acceleration for the required Cisco data models before finishing.";
  } else if (scanState === "loading") {
    completionDescription = "Waiting for the automatic index scan to finish.";
  } else if (scanState === "error") {
    completionDescription = "The index scan did not complete. Finish setup now and retry macro tuning later.";
  } else {
    completionDescription = `${setupRowsToSave.length} detected routing macro${
                      setupRowsToSave.length === 1 ? "" : "s"
                    } will be saved when setup finishes.`;
  }
  return (
    <main
      className={`${colorScheme === "dark" ? "scd-admin-dark " : ""}scd-c3-atmosphere min-h-screen sui-bg-section px-6 py-5 sui-color-active ${
        setupMode ? "pb-28" : ""
      }`}
    >
      {setupMode && (
        <section className="mb-4 border sui-border-info sui-bg-section">
          <div className="px-5 py-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide sui-color-info">
                Initial setup · Step 3 of 3
              </div>
              <h1 className="mt-1 text-lg font-bold sui-color-active">
                Tune the indexes discovered for your Cisco data
              </h1>
              <p className="mt-1 max-w-3xl text-sm leading-6 sui-color-default">
                The fast scan runs automatically. Review the proposed{" "}
                <code className="rounded sui-bg-section px-1 py-0.5 font-mono text-xs">
                  index_*
                </code>{" "}
                definitions, edit them if needed, then finish setup. Finishing
                saves detected dashboard and installed-app routing macros before
                unlocking the landing page. Optional CIM tuning remains available
                on its own page.
              </p>
              {setupStatus.state === "error" && setupStatus.message && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 border sui-border-notification-negative sui-bg-notification-negative px-3 py-2 text-sm sui-color-default"
                >
                  <AlertTriangle className="mt-0.5 shrink-0 sui-color-negative" size={16} />
                  <span>{setupStatus.message}</span>
                </div>
              )}
            </div>
          </div>
          <ol className="grid grid-cols-3 border-t sui-border-info text-xs font-bold sui-color-default">
            <li className="flex min-h-10 items-center gap-2 border-r sui-border-positive sui-bg-section px-4 sui-color-positive">
              <Check size={14} /> Discover data
            </li>
            <li className="flex min-h-10 items-center gap-2 border-r sui-border-positive sui-bg-section px-4 sui-color-positive">
              <Check size={14} /> Validate add-ons
            </li>
            <li className="flex min-h-10 items-center gap-2 sui-bg-section px-4 sui-color-info">
              <span className="grid h-5 w-5 place-items-center rounded-full sui-bg-notification-info text-xs sui-color-active">
                3
              </span>
              Tune indexes
            </li>
          </ol>
        </section>
      )}
      {setupMode && (
        <section
          aria-label="Initial setup actions"
          className="fixed bottom-0 left-0 right-0 z-[80] flex flex-wrap items-center justify-between gap-3 border-t sui-border-default sui-bg-section px-6 py-3 sui-shadow-overlay md:left-[72px]"
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wide sui-color-info">
              Step 3 of 3 · Tune indexes
            </div>
            <div className="mt-0.5 text-sm sui-color-default">
              {completionDescription}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => returnToSetupStep(3)}
              className={`${lightButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info`}
            >
              <ArrowLeft size={16} />
              Back to recommendations
            </button>
            <button
              type="button"
              onClick={finishInitialSetup}
              disabled={
                setupStatus.state === "saving" ||
                isSavingAll ||
                summariesOnlyBlocked
              }
              className={`${lightButtonBase} scd-action-primary`}
            >
              {setupStatus.state === "saving" ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Check size={16} />
              )}
              {setupStatus.state === "saving"
                ? setupStatus.message || "Finishing setup"
                : "Finish setup"}
            </button>
          </div>
        </section>
      )}
      <section className="mb-4 rounded-xl border sui-border-weak sui-bg-section px-5 py-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="m-0 text-xl font-bold tracking-normal sui-color-active">
              Macro Index Tuning
            </h1>
            <p className="mt-1 max-w-3xl text-sm sui-color-default">
              Scan known Cisco sourcetypes, review routing coverage, and save
              only the macro changes you need.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PageThemeToggle confirmReload />
            <div className="flex h-10 items-center gap-3 text-sm font-semibold sui-color-default">
              <span>Range</span>
              <TimeRangeDropdown
                earliest={timeRange.earliest}
                latest={timeRange.latest}
                onChange={handleFastTimeRangeChange}
                realTimeDisabled
                presets={TIME_PRESETS}
                onRequestParseEarliest={
                  fastTimeParser.handleRequestParseEarliest
                }
                onRequestParseLatest={fastTimeParser.handleRequestParseLatest}
                parseEarliest={fastTimeParser.parseEarliest}
                parseLatest={fastTimeParser.parseLatest}
                labelMaxChars={32}
              />
            </div>
            <button
              type="button"
              onClick={runScan}
              disabled={isLoading}
              className={`${lightButtonBase} scd-action-secondary`}
            >
              {isLoading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Play size={16} />
              )}
              {isLoading ? "Running" : "Run fast scan"}
            </button>
            <a
              href={openSearchUrl || undefined}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!openSearchUrl}
              className={`${lightButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info ${
                openSearchUrl ? "" : "pointer-events-none opacity-55"
              }`}
            >
              <ExternalLink size={16} />
              Open in Search
            </a>
            <button
              type="button"
              onClick={saveAll}
              title="Save dashboard and companion-app routing macros"
              disabled={!rowsToSave.length || isLoading || isSavingAll}
              className={`${lightButtonBase} scd-action-primary`}
            >
              {isSavingAll ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              Save all
            </button>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="scan-overview-heading"
        className="mb-4 rounded-xl border sui-border-weak sui-bg-section px-5 py-4 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="scan-overview-heading"
              className="m-0 text-base font-bold sui-color-active"
            >
              Scan overview
            </h2>
            <p className="mt-1 text-xs sui-color-muted">
              One quick read on routing coverage, events, and acceleration.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setAllDashboardSections(true)}
              className="sui-color-info sui-hover-color-info"
            >
              Expand all
            </button>
            <span className="sui-color-default">·</span>
            <button
              type="button"
              onClick={() => setAllDashboardSections(false)}
              className="sui-color-default sui-hover-color-active"
            >
              Collapse all
            </button>
          </div>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border sui-border-info sui-bg-section px-4 py-3">
            <div className="text-lg font-bold sui-color-info">
              {formatNumber(externalAppMacroSummaries.length)} apps
            </div>
            <div className="text-xs sui-color-muted">Cisco app coverage</div>
          </div>
          <div className="rounded-lg sui-bg-section px-4 py-3">
            <div className="text-lg font-bold sui-color-active">
              {formatNumber(totalIndexValues)} indexes
            </div>
            <div className="text-xs sui-color-muted">Known routing targets</div>
          </div>
          <div className="rounded-lg border sui-border-positive sui-bg-section px-4 py-3">
            <div className="text-lg font-bold sui-color-positive">
              {formatNumber(totalEvents)} events
            </div>
            <div className="text-xs sui-color-muted">Selected range</div>
          </div>
          <div className="rounded-lg border sui-border-positive sui-bg-section px-4 py-3">
            <div className="text-lg font-bold sui-color-positive">
              {formatNumber(acceleratedDataModelCount)} /{" "}
              {formatNumber(dataModelReadiness.length)}
            </div>
            <div className="text-xs sui-color-muted">
              Data models accelerated
            </div>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="external-app-macro-readiness-heading"
        className="mb-4 overflow-hidden rounded-xl border sui-border-weak sui-bg-section shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-4">
          <button
            type="button"
            onClick={() => toggleDashboardSection("appCoverage")}
            aria-expanded={expandedDashboardSections.appCoverage}
            aria-controls="external-app-macro-readiness-content"
            className="flex min-w-0 flex-1 items-start gap-2 text-left"
          >
            {expandedDashboardSections.appCoverage ? (
              <ChevronDown size={18} className="mt-0.5 shrink-0 sui-color-muted" />
            ) : (
              <ChevronRight size={18} className="mt-0.5 shrink-0 sui-color-muted" />
            )}
            <span>
              <span
                id="external-app-macro-readiness-heading"
                className="block text-sm font-bold sui-color-active"
              >
                Cisco app macro coverage
              </span>
              <span className="mt-1 block text-xs sui-color-muted">
                {formatNumber(externalAppMacroSummaries.length)} companion apps ·{" "}
                {formatNumber(externalAppMacroRows.length)} macros ·{" "}
                {formatNumber(
                  externalAppMacroSummaries.filter(
                    (summary) => summary.matchedMacroCount > 0,
                  ).length,
                )}{" "}
                apps with detected data
              </span>
            </span>
          </button>
          <span className="rounded-full border sui-border-positive sui-bg-section px-3 py-1 text-xs font-semibold sui-color-positive">
            Ready to review
          </span>
        </div>

        {expandedDashboardSections.appCoverage && (
          <div id="external-app-macro-readiness-content">
            {isLoading && externalAppMacroRows.length === 0 ? (
              <div className="flex min-h-24 items-center justify-center gap-3 border-t sui-border-weak text-sm sui-color-default">
                <Loader2 size={18} className="animate-spin sui-color-info" />
                Checking Cisco app macro coverage...
              </div>
            ) : (
              <div
                className="divide-y sui-divide-weak border-t sui-border-weak"
                role="list"
                aria-label="Cisco app-owned routing macro coverage"
              >
                {externalAppMacroSummaries.map((summary) => {
                  const managerLink = externalAppMacroManagerLinks.find(
                    (item) => item.targetApp === summary.targetApp,
                  );
                  const hasMatchingData = summary.matchedMacroCount > 0;
                  return (
                    <article
                      key={summary.targetApp}
                      role="listitem"
                      className="flex flex-wrap items-center gap-3 px-4 py-3 text-xs"
                    >
                      {hasMatchingData ? (
                        <Check size={15} className="shrink-0 sui-color-positive" />
                      ) : (
                        <Info size={15} className="shrink-0 sui-color-muted" />
                      )}
                      <div className="min-w-[240px] flex-1">
                        <div className="font-bold sui-color-active">{summary.label}</div>
                        <code className="font-mono text-xs sui-color-muted">
                          {summary.targetApp}
                        </code>
                      </div>
                      <div className="sui-color-default">
                        <strong className="sui-color-active">
                          {formatNumber(summary.rows.length)}
                        </strong>{" "}
                        macros · <strong>{formatNumber(summary.indexCount)}</strong>{" "}
                        indexes · <strong>{formatNumber(summary.eventCount)}</strong>{" "}
                        events
                      </div>
                      {managerLink && (
                        <a
                          href={managerLink.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold sui-color-info sui-hover-color-info"
                        >
                          Manage
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
            {metricsWarning && <Message type="warning">{metricsWarning}</Message>}
            {appInventoryError && (
              <div className="border-t sui-border-notification-warning sui-bg-notification-warning px-4 py-3 text-sm sui-color-default">
                {appInventoryError}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="mb-4 overflow-hidden rounded-xl border sui-border-weak sui-bg-section shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b sui-border-weak px-4 py-3">
          <button
            type="button"
            onClick={() => toggleDashboardSection("performance")}
            aria-expanded={expandedDashboardSections.performance}
            aria-controls="search-performance-content"
            className="flex min-w-0 flex-1 items-start gap-2 text-left"
          >
            {expandedDashboardSections.performance ? (
              <ChevronDown size={18} className="mt-0.5 shrink-0 sui-color-muted" />
            ) : (
              <ChevronRight size={18} className="mt-0.5 shrink-0 sui-color-muted" />
            )}
            <span>
              <span className="block text-sm font-bold sui-color-active">
                Search performance
              </span>
              <span className="mt-1 block text-xs sui-color-muted">
                Control ad hoc search mode and inspect acceleration only when needed.
              </span>
            </span>
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                dataModelsNeedingAttention.length
                  ? "border sui-border-notification-warning sui-bg-notification-warning sui-color-default"
                  : "border sui-border-notification-positive sui-bg-notification-positive sui-color-default"
              }`}
            >
              {formatNumber(acceleratedDataModelCount)} /{" "}
              {formatNumber(dataModelReadiness.length)} accelerated
            </span>
            <button
              type="button"
              onClick={() => {
                void loadAdhocMacro();
                void checkDataModelAcceleration();
              }}
              disabled={
                adhocStatus.state === "saving" || accelerationCheckInProgress
              }
              className={`${compactButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info`}
            >
              <RefreshCw
                size={14}
                className={
                  adhocStatus.state === "saving" || accelerationCheckInProgress
                    ? "animate-spin"
                    : ""
                }
              />
              Refresh
            </button>
          </div>
        </div>
        {expandedDashboardSections.performance && (
          <div id="search-performance-content">
        <div className="grid gap-3 px-4 py-4 lg:grid-cols-[180px_minmax(0,1fr)_auto] lg:items-start">
          <div>
            <div className="font-mono text-sm font-bold sui-color-info">
              {ADHOC_MACRO_NAME}
            </div>
            <MacroInfoBox
              macro={ADHOC_MACRO_NAME}
              description={adhocDescription}
            />
            <div className="mt-1 text-xs sui-color-muted">
              tstats acceleration options
            </div>
          </div>
          <div>
            <input
              aria-label={`${ADHOC_MACRO_NAME} definition`}
              value={adhocDefinition}
              onChange={(event) => {
                setAdhocDefinition(event.target.value);
                setAdhocStatus({ state: "idle" });
              }}
              className="h-9 w-full rounded border sui-border-default sui-bg-section px-2 font-mono text-xs sui-color-active"
            />
            {adhocStatus.state === "error" && adhocStatus.message && (
              <div className="mt-1 text-xs sui-color-negative">
                {adhocStatus.message}
              </div>
            )}
            {adhocStatus.state === "saved" && (
              <div className="mt-1 text-xs font-semibold sui-color-positive">
                Saved
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={saveAdhocMacro}
            disabled={
              adhocStatus.state === "saving" ||
              !adhocDefinition.trim() ||
              summariesOnlyBlocked
            }
            className={`${lightButtonBase} scd-action-primary`}
          >
            {adhocStatus.state === "saving" ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            Save
          </button>
        </div>
        <div className="border-t sui-border-weak sui-bg-page px-4 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => toggleDashboardSection("acceleration")}
              aria-expanded={expandedDashboardSections.acceleration}
              aria-controls="data-model-acceleration-content"
              className="flex min-w-0 flex-1 items-start gap-2 text-left"
            >
              {expandedDashboardSections.acceleration ? (
                <ChevronDown size={17} className="mt-0.5 shrink-0 sui-color-muted" />
              ) : (
                <ChevronRight size={17} className="mt-0.5 shrink-0 sui-color-muted" />
              )}
              <span>
                <span className="block text-sm font-bold sui-color-active">
                  Data model acceleration readiness
                </span>
                <span className="mt-1 block text-xs sui-color-default">
                  {accelerationCheckInProgress
                    ? "Checking recommended models…"
                    : `${acceleratedDataModelCount} of ${dataModelReadiness.length} accelerated`}
                </span>
              </span>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={openAccelerationSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open acceleration check in Search"
                className={`${compactButtonBase} sui-border-default sui-bg-section sui-color-info sui-hover-border-info sui-hover-color-info`}
              >
                <ExternalLink size={13} />
                Open in Search
              </a>
              <a
                href={DATA_MODEL_ACCELERATION_DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open Splunk ${SPLUNK_DOCS_VERSION} data model acceleration documentation`}
                className={`${compactButtonBase} sui-border-default sui-bg-section sui-color-info sui-hover-border-info sui-hover-color-info`}
              >
                <ExternalLink size={13} />
                Acceleration guide
              </a>
              <button
                type="button"
                onClick={checkDataModelAcceleration}
                disabled={accelerationCheckInProgress}
                className={`${compactButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info`}
              >
                <RefreshCw
                  size={14}
                  className={accelerationCheckInProgress ? "animate-spin" : ""}
                />
                Check again
              </button>
            </div>
          </div>

          {expandedDashboardSections.acceleration && (
            <div id="data-model-acceleration-content">
          <div
            className={`mt-3 rounded-md px-3 py-2 text-xs font-semibold ${
              accelerationStatusClass
            }`}
            role="status"
          >
            {accelerationSummary}
          </div>

          <div
            className="mt-3 grid gap-2"
            aria-label="Data model acceleration requirements grouped by app"
          >
            {dataModelGroups.map((group) => (
              <details
                key={group.app}
                open={group.attentionCount > 0}
                className="group overflow-hidden rounded-md border sui-border-weak sui-bg-section"
              >
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-xs [&::-webkit-details-marker]:hidden">
                  <AccelerationGroupIcon checking={group.checkingCount > 0} needsAttention={group.attentionCount > 0} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold sui-color-active">
                      {group.label}
                    </span>
                    <span className="block text-xs sui-color-muted">
                      {group.checkingCount
                        ? "Checking acceleration"
                        : `${group.enabledCount} of ${group.items.length} accelerated`}
                    </span>
                  </span>
                  <ChevronDown
                    size={14}
                    className="shrink-0 sui-color-muted transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="divide-y sui-divide-weak border-t sui-border-weak sui-bg-page">
                  {group.items.map((item) => {
                    const enabled = item.state === "enabled";
                    const checking = item.state === "checking";
                    let modelStatusClass;
                    if (enabled) {
                        modelStatusClass = "sui-color-positive";
                    } else if (checking) {
                        modelStatusClass = "sui-color-muted";
                    } else {
                        modelStatusClass = "sui-color-warning";
                    }
                    const renderModelStatus = () => {
                        if (checking) {
                            return (
                              <Loader2 size={12} className="shrink-0 animate-spin sui-color-info" />
                            );
                        }
                        if (enabled) {
                            return (
                              <Check size={12} className="shrink-0 sui-color-positive" />
                            );
                        }
                        return (
                              <AlertTriangle size={12} className="shrink-0 sui-color-warning" />
                            );
                    };
                    return (
                      <div
                        key={item.key}
                        className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {renderModelStatus()}
                            <span className="truncate font-bold sui-color-active">
                              {item.label}
                            </span>
                          </div>
                          <code className="mt-0.5 block truncate font-mono text-xs sui-color-muted">
                            {item.model}
                          </code>
                          <div
                            className={`mt-0.5 text-xs ${
                              modelStatusClass
                            }`}
                          >
                            {item.message}
                            {enabled && item.earliestTime
                              ? ` · ${item.earliestTime}`
                              : ""}
                          </div>
                        </div>
                        <a
                          href={splunkDataModelManagerUrl(item)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-0.5 inline-flex h-7 items-center gap-1 rounded border sui-border-default sui-bg-section px-2 font-bold sui-color-info sui-hover-border-info sui-hover-color-info"
                        >
                          {enabled ? "Open" : "Accelerate"}
                          <ExternalLink size={11} />
                        </a>
                      </div>
                    );
                  })}
                </div>
              </details>
            ))}
          </div>

          {renderAccelerationNotice()}
            </div>
          )}
        </div>
          </div>
        )}
      </section>

      {error && (
        <section className="mb-4 flex items-start gap-2 border sui-border-notification-negative sui-bg-notification-negative px-4 py-3 text-sm sui-color-default">
          <AlertTriangle className="mt-0.5 shrink-0 sui-color-negative" size={17} />
          <div>
            <div className="font-bold">Macro tuning scan failed.</div>
            <div>{error}</div>
          </div>
        </section>
      )}

      {hasUnknown && (
        <section className="mb-4 flex items-start gap-2 border sui-border-notification-warning sui-bg-notification-warning px-4 py-3 text-sm sui-color-default">
          <AlertTriangle className="mt-0.5 shrink-0 sui-color-warning" size={17} />
          <div>
            <div className="font-bold">
              One or more sourcetypes were classified as unknown.
            </div>
            <div>
              Review those rows before saving so high-volume data does not keep
              falling back to broad searches.
            </div>
          </div>
        </section>
      )}

      <section className="mb-4 overflow-hidden rounded-xl border sui-border-weak sui-bg-section shadow-sm">
        <div
          className={`px-4 py-3 ${
            expandedDashboardSections.dashboardMacros
              ? "border-b sui-border-weak"
              : ""
          }`}
        >
          <button
            type="button"
            onClick={() => toggleDashboardSection("dashboardMacros")}
            aria-expanded={expandedDashboardSections.dashboardMacros}
            aria-controls="dashboard-macro-definitions-content"
            className="flex w-full items-start gap-2 text-left"
          >
            {expandedDashboardSections.dashboardMacros ? (
              <ChevronDown size={18} className="mt-0.5 shrink-0 sui-color-muted" />
            ) : (
              <ChevronRight size={18} className="mt-0.5 shrink-0 sui-color-muted" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold sui-color-active">
                Dashboard index macros
              </span>
              <span className="mt-0.5 block text-xs sui-color-muted">
                {formatNumber(dashboardMacroRows.length)} macros ·{" "}
                {formatNumber(totalIndexValues)} indexes · owned by {APP_NAME}
              </span>
            </span>
          </button>
          {expandedDashboardSections.dashboardMacros && (
          <div className="mt-3 grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <label
              htmlFor="macro-index-tuning-search"
              className="relative min-w-0 w-full lg:max-w-2xl"
            >
              <span className="sr-only">
                Search macro, definition, indexes, and sourcetypes
              </span>
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 sui-color-default"
              />
              <input
                id="macro-index-tuning-search"
                type="search"
                value={filterText}
                onChange={(event) => setFilterText(event.target.value)}
                placeholder="Search macro, definition, indexes, sourcetypes"
                className={tableSearchInputBase}
              />
            </label>
            <div className="flex min-w-0 flex-wrap items-center gap-2 lg:justify-end">
              <CopyButton
                text={macroStanzas}
                label="Copy macros.conf"
                targetRef={macroPreviewRef}
              />
              <a
                href={macrosManagerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${lightButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info`}
              >
                <ExternalLink size={16} />
                Open SSNE macros
              </a>
            </div>
          </div>
          )}
        </div>

        {expandedDashboardSections.dashboardMacros && (
          <div id="dashboard-macro-definitions-content">
        {renderDashboardMacros()}
          </div>
        )}
      </section>

      <section
        id="external-app-macro-definitions"
        aria-labelledby="external-app-macro-definitions-heading"
        className="mb-4 scroll-mt-4 overflow-hidden rounded-xl border sui-border-weak sui-bg-section shadow-sm"
      >
        <div
          className={`px-4 py-3 ${
            expandedDashboardSections.externalMacros
              ? "border-b sui-border-weak"
              : ""
          }`}
        >
          <button
            type="button"
            onClick={() => toggleDashboardSection("externalMacros")}
            aria-expanded={expandedDashboardSections.externalMacros}
            aria-controls="external-app-macro-definitions-content"
            className="flex w-full items-start gap-2 text-left"
          >
            {expandedDashboardSections.externalMacros ? (
              <ChevronDown size={18} className="mt-0.5 shrink-0 sui-color-muted" />
            ) : (
              <ChevronRight size={18} className="mt-0.5 shrink-0 sui-color-muted" />
            )}
            <span className="min-w-0 flex-1">
              <span
                id="external-app-macro-definitions-heading"
                className="block text-sm font-bold sui-color-active"
              >
                Cisco app macros
              </span>
              <span className="mt-0.5 block text-xs sui-color-muted">
                {formatNumber(externalAppMacroRows.length)} macros across{" "}
                {formatNumber(externalAppMacroSummaries.length)} companion apps
              </span>
            </span>
          </button>
        </div>

        {expandedDashboardSections.externalMacros && (
          <div id="external-app-macro-definitions-content">
        {renderExternalMacros()}
          </div>
        )}
      </section>

      {isTargetAppInstalled(CIM_APP_NAME) && (
        <section className="mb-4 overflow-hidden rounded-xl border sui-border-weak sui-bg-section shadow-sm">
          <div
            className={`grid gap-3 px-4 py-3 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center ${
              isCimGroupCollapsed ? "" : "border-b sui-border-weak"
            }`}
          >
            <div className="min-w-0">
              <button
              type="button"
              onClick={() => toggleRowGroup(CIM_APP_NAME)}
              aria-expanded={!isCimGroupCollapsed}
              className="flex h-9 max-w-full items-center gap-2 text-left text-xs font-bold uppercase tracking-wide sui-color-default sui-hover-color-info"
            >
              {isCimGroupCollapsed ? (
                <ChevronRight size={15} className="shrink-0" />
              ) : (
                <ChevronDown size={15} className="shrink-0" />
              )}
              <span className="flex min-w-0 items-center gap-2 normal-case tracking-normal">
                <span className="truncate text-sm font-semibold sui-color-default">
                  {getTargetAppLabel(CIM_APP_NAME)}
                </span>
                <code className="shrink-0 font-mono text-xs font-medium sui-color-muted">
                  {CIM_APP_NAME}/local/macros.conf
                </code>
              </span>
              <span className="shrink-0 rounded sui-bg-section px-2 py-0.5 text-xs font-semibold normal-case tracking-normal sui-color-muted">
                {formatNumber(cimMacroRows.length)} macros
              </span>
            </button>
            {!isCimGroupCollapsed && (
              <p className="mt-1 text-sm sui-color-default">
                CIM data model discovery. Discover all {CIM_MACRO_NAMES.length}{" "}
                Splunk_SA_CIM index macros with exact Configure data indexes and
                independently bounded model searches.
              </p>
            )}
          </div>
          {!isCimGroupCollapsed && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 xl:justify-end">
            <div className="flex h-10 items-center gap-2 text-sm font-semibold sui-color-default">
              <span>CIM range</span>
              <TimeRangeDropdown
                earliest={cimTimeRange.earliest}
                latest={cimTimeRange.latest}
                onChange={handleCimTimeRangeChange}
                realTimeDisabled
                presets={TIME_PRESETS}
                onRequestParseEarliest={
                  cimTimeParser.handleRequestParseEarliest
                }
                onRequestParseLatest={cimTimeParser.handleRequestParseLatest}
                parseEarliest={cimTimeParser.parseEarliest}
                parseLatest={cimTimeParser.parseLatest}
                labelMaxChars={28}
              />
            </div>
            <button
              type="button"
              onClick={isCimLoading ? cancelCimDiscovery : runCimDiscovery}
              disabled={isCimBulkSaving}
              className={`${lightButtonBase} scd-action-secondary`}
            >
              {isCimLoading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Play size={16} />
              )}
              {isCimLoading ? "Cancel discovery" : "Run all CIM discovery"}
            </button>
            <button
              type="button"
              onClick={saveAllCim}
              disabled={
                !cimRowsToSave.length || isCimLoading || isSavingCim
              }
              title="Save all loaded CIM definitions without description or iseval settings"
              className={`${lightButtonBase} scd-action-primary`}
            >
              {isSavingCim ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              {isSavingCim ? "Saving CIM" : "Save all CIM"}
            </button>
            {openCimSearchUrl ? (
              <a
                href={openCimSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${lightButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info`}
              >
                <ExternalLink size={16} />
                Open example model search
              </a>
            ) : null}
            <a
              href={cimMacrosManagerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${lightButtonBase} sui-border-default sui-bg-section sui-color-default sui-hover-border-info sui-hover-color-info`}
            >
              <ExternalLink size={16} />
              Open CIM macros
            </a>
          </div>
          )}
        </div>

        {!isCimGroupCollapsed && (
          <>
            {isCimLoading ? (
              <div className="grid gap-2 border-b sui-border-weak px-4 py-3" role="status">
                <Progress
                  appearance="accent"
                  percentage={Math.round(
                    (cimDiscoveryProgress.completed /
                      Math.max(1, cimDiscoveryProgress.total)) *
                      100,
                  )}
                  tooltip={`${cimDiscoveryProgress.completed} of ${cimDiscoveryProgress.total} models checked`}
                />
                <p className="text-xs sui-color-muted">
                  {cimDiscoveryProgress.completed} of {cimDiscoveryProgress.total}{" "}
                  checked
                  {cimDiscoveryProgress.activeModels.length
                    ? ` · ${cimDiscoveryProgress.activeModels.join(" and ")}`
                    : ""}
                </p>
              </div>
            ) : null}
            {cimError && (
              <div className="flex items-start gap-2 border-b sui-border-negative sui-bg-section px-4 py-3 text-sm sui-color-negative">
                <AlertTriangle className="mt-0.5 shrink-0" size={17} />
                <div>
                  <div className="font-bold">CIM discovery failed.</div>
                  <div>{cimError}</div>
                </div>
              </div>
            )}

            {renderCimSettings()}
          </>
        )}
        </section>
      )}

      <section className="overflow-hidden rounded-xl border sui-border-weak sui-bg-section shadow-sm">
        <button
          type="button"
          onClick={() => toggleDashboardSection("diagnostics")}
          aria-expanded={expandedDashboardSections.diagnostics}
          aria-controls="macro-diagnostics-content"
          className="flex w-full items-start gap-2 px-4 py-3 text-left"
        >
          {expandedDashboardSections.diagnostics ? (
            <ChevronDown size={18} className="mt-0.5 shrink-0 sui-color-muted" />
          ) : (
            <ChevronRight size={18} className="mt-0.5 shrink-0 sui-color-muted" />
          )}
          <span>
            <span className="block text-sm font-bold sui-color-active">
              Preview & diagnostics
            </span>
            <span className="mt-0.5 block text-xs sui-color-muted">
              macros.conf preview, fast scan SPL, and CIM discovery SPL
            </span>
          </span>
        </button>
        {expandedDashboardSections.diagnostics && (
        <div
          id="macro-diagnostics-content"
          className="grid gap-4 border-t sui-border-weak sui-bg-page p-4 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]"
        >
        <details className="rounded-lg border sui-border-weak sui-bg-section">
          <summary className="cursor-pointer border-b sui-border-weak px-4 py-3 text-base font-bold sui-color-active">
            macros.conf preview
          </summary>
          <textarea
            ref={macroPreviewRef}
            readOnly
            value={
              macroStanzas || "# Run the scan to populate macro definitions."
            }
            aria-label="macros.conf preview"
            className="m-0 h-[320px] w-full resize-y overflow-auto border-0 sui-bg-section p-4 font-mono text-xs leading-relaxed sui-color-active outline-none"
          />
        </details>

        <div className="grid gap-4">
          <details className="rounded-lg border sui-border-weak sui-bg-section">
            <summary className="cursor-pointer border-b sui-border-weak px-4 py-3 text-base font-bold sui-color-active">
              Fast scan SPL
            </summary>
            <pre className="m-0 max-h-[220px] overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-relaxed sui-color-active">
              <SplSyntax spl={searchSpl || "# Loading searchbase SPL..."} />
            </pre>
          </details>

          <details className="rounded-lg border sui-border-weak sui-bg-section">
            <summary className="cursor-pointer border-b sui-border-weak px-4 py-3 text-base font-bold sui-color-active">
              CIM discovery SPL
            </summary>
            <pre className="m-0 max-h-[220px] overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-relaxed sui-color-active">
              <SplSyntax spl={resolvedCimSearchSpl} />
            </pre>
          </details>
        </div>
        </div>
        )}
      </section>
    </main>
  );
}
