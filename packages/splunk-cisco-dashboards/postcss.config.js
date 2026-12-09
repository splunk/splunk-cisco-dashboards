const path = require('node:path');

const entry = path.resolve(__dirname, 'src/main/webapp/common/styles/tailwind.css');
const mount = ':is(#scan-root, .scd-insights-layer-content, [data-workspace-modal-portal="document"])';

// Tailwind 4 emits utilities, theme variables, and fallback property resets.
// Keep all three within the dashboards and their portals in the shared Splunk page.
const scopeDashboardStyles = {
    postcssPlugin: 'scope-dashboard-styles',
    OnceExit(root) {
        if (root.source.input.file !== entry) return;
        // @property registrations and keyframe names are document-wide even
        // when every selector that consumes them is scoped to the dashboard.
        const privateVars = value => value.replace(/--tw-/g, '--scd-tw-');
        const privateAnimations = value => value.replace(/\b(spin|ping|pulse|bounce)\b/g, 'scd-tw-$1');
        root.walkAtRules('property', rule => { rule.params = privateVars(rule.params); });
        root.walkAtRules('keyframes', rule => {
            if (/^(spin|ping|pulse|bounce)$/.test(rule.params)) rule.params = privateAnimations(rule.params);
        });
        root.walkDecls(declaration => {
            declaration.prop = privateVars(declaration.prop);
            declaration.value = privateVars(declaration.value);
            if (declaration.prop === 'animation' || declaration.prop.startsWith('--animate-')) {
                declaration.value = declaration.value.replace(/(?<![-\w])(spin|ping|pulse|bounce)(?![-\w])/g, 'scd-tw-$1');
            }
        });

        root.walkAtRules('layer', layer => {
            if (!['scd-theme', 'scd-utilities', 'properties'].includes(layer.params)) return;
            layer.walkRules(rule => {
                for (let parent = rule.parent; parent !== layer; parent = parent.parent) {
                    if (parent.type === 'rule' || parent.name === 'keyframes') return;
                }
                if (layer.params === 'scd-utilities' && rule.selector.includes('outline-none')) {
                    rule.walkDecls('outline-style', declaration => {
                        if (declaration.value !== 'none') return;
                        declaration.cloneBefore({ prop: 'outline', value: '2px solid transparent' });
                        declaration.replaceWith({ prop: 'outline-offset', value: '2px' });
                    });
                }
                if (layer.params === 'scd-theme' && rule.selectors.includes(':root')) {
                    rule.selector = mount;
                } else if (layer.params === 'properties') {
                    rule.selectors = [mount, ...rule.selectors.map(selector => `${mount} ${selector}`)];
                } else {
                    rule.selectors = rule.selectors.map(selector => `${mount} ${selector}`);
                }
            });
            // Keep utility precedence relative to the app's unlayered overrides.
            if (layer.params === 'scd-utilities') layer.replaceWith(...layer.nodes.slice());
        });
    },
};

module.exports = {
    plugins: [require('@tailwindcss/postcss')(), require('autoprefixer')(), scopeDashboardStyles],
};
