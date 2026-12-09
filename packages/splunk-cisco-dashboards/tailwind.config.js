/** @type {import('tailwindcss').Config} */
module.exports = {
    // Class-based dark mode. We toggle the `dark` class on the page-level
    // wrapper (still inside #scan-root), so Splunk Web's own chrome is
    // unaffected — only the dashboard surface flips between palettes.
    darkMode: 'class',
    theme: {
        extend: {
            fontFamily: {
                sans: [
                    'var(--sui-font-family)',
                    'sans-serif',
                ],
                mono: [
                    'var(--sui-font-family-mono)',
                    'monospace',
                ],
            },
        },
    },
    plugins: [],
};
