/**
 * Loads the React bundle for the Secure Operations Glass Simple XML view.
 */
require([
    `/static/app/splunk-cisco-dashboards/pages/secure_operations_glass.js?v=${Date.now()}`,
], () => {
    // The React bundle mounts itself into #scan-root.
});
