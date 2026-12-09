module.exports = {
    extends: '@splunk/eslint-config/browser-prettier',
    settings: { react: { version: 'detect' } },
    rules: {
        // Iteration is native to the ES2020 runtime. Retain the other inherited syntax restrictions.
        'no-restricted-syntax': ['error', 'ForInStatement', 'LabeledStatement', 'WithStatement'],
        'no-continue': 'off',
        // Splunk UI Card.Header invokes actions as a render callback.
        'react/no-unstable-nested-components': ['error', { propNamePattern: '{render*,actions}' }],
        // Overflowing code samples and named scrolling regions need keyboard access.
        'jsx-a11y/no-noninteractive-tabindex': ['error', { tags: ['pre'], roles: ['region', 'tabpanel'], allowExpressionValues: true }],
        // Keep diagnostics for failures while rejecting debug dumps in customer consoles.
        'no-console': ['error', { allow: ['warn', 'error'] }],
        // References in callbacks can name outer bindings declared later. Same-scope initialization is checked.
        'no-use-before-define': ['error', { functions: false, variables: false }],
        // HTML supports both nesting a control and linking a label by ID.
        'jsx-a11y/label-has-associated-control': ['error', { assert: 'either', depth: 4 }],
        // Event handlers explicitly discard a Promise after arranging error handling.
        'no-void': ['error', { allowAsStatement: true }],
        // Splunk search result fields and platform-provided globals use these exact names.
        'no-underscore-dangle': ['error', { allow: ['_time', '__SPLUNK_RUNTIME__', '__PACKAGED_OVERVIEW_DEFINITIONS__', '__SCD_DEBUG_METRICS__'] }],
        'react/jsx-filename-extension': ['error', { extensions: ['.jsx', '.tsx'] }],
    },
    overrides: [{
        files: ['src/main/resources/splunk/appserver/static/*.js'],
        env: { amd: true },
        // Simple XML loads these entry points with the platform RequireJS loader.
        rules: { 'import/no-amd': 'off', 'import/no-dynamic-require': 'off', 'global-require': 'off' },
        globals: { module: 'readonly' },
    }, {
        files: ['*.ts', '*.tsx'],
        parser: '@typescript-eslint/parser',
        plugins: ['@typescript-eslint'],
        rules: {
            // TypeScript checks unresolved names. Core ESLint treats type positions as runtime names.
            'no-undef': 'off',
            // TS interfaces describe component props in these files.
            'react/prop-types': 'off',
            'no-unused-vars': 'off',
            '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true, argsIgnorePattern: '^_' }],
            'no-use-before-define': 'off',
            '@typescript-eslint/no-use-before-define': ['error', { functions: false, variables: false, ignoreTypeReferences: true }],
            'default-param-last': 'off',
            '@typescript-eslint/default-param-last': 'error',
            'no-shadow': 'off',
            '@typescript-eslint/no-shadow': 'error',
        },
    }],
};
