/**
 * Bootstrap loader for the M365 Activity Monitoring React bundle.
 */
require([
    `/static/app/splunk-cisco-dashboards/pages/m365_activity_monitoring.js?v=${Date.now()}`,
], () => {
    // The React bundle self-initializes on load.
});
