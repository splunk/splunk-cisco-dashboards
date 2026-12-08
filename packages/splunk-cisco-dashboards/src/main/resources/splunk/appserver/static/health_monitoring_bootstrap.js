/**
 * Bootstrap loader for the Health Monitoring Dashboard React bundle.
 */
require([
    `/static/app/splunk-cisco-dashboards/pages/health_monitoring.js?v=${Date.now()}`,
], () => {
    // The React bundle self-initializes on load.
});
