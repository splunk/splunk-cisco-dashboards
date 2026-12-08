module.exports = {
    extends: '@splunk/eslint-config/browser-prettier',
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
            'no-unused-vars': 'off',
            '@typescript-eslint/no-unused-vars': 'error',
            'no-shadow': 'off',
            '@typescript-eslint/no-shadow': 'error',
        },
    }],
};
