import { prepareDashboardTheme } from './classicTheme';

// The static wizard runs before React. Other app views start this check
// from their mount helper. Never take over a customer's own XML dashboard.
if (typeof window !== 'undefined' && /\/app\/splunk-cisco-dashboards\/setup(?:_v1)?\/?$/.test(window.location.pathname)) {
    void prepareDashboardTheme();
}
