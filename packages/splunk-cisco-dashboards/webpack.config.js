const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const webpack = require('webpack');
const { merge: webpackMerge } = require('webpack-merge');
const baseConfig = require('@splunk/webpack-configs').default;
const CopyPlugin = require('copy-webpack-plugin');
const MinimizerPlugin = require('minimizer-webpack-plugin');
const { readCommandCenters, commandCenterFiles, destinations } = require('./src/main/webapp/pages/command_center/definitions.cjs');

/**
 * Inject the app version from the repo-root VERSION file and a unique build
 * marker for the React bundles to read. Packaging replaces that marker only in
 * its temporary archive copy after allocating the final [install] build.
 *
 * Why version comes from VERSION (not package.json or app.conf):
 *   • VERSION is the single source of truth for releases —
 *     package_app.sh stamps it into staged app.conf at package
 *     time, matching the packaged Splunk app identity.
 *   • package.json's `version` field belongs to the npm
 *     workspace ("0.1.0" today) and intentionally isn't kept
 *     in lock-step with the Splunk app version.
 *
 * Why compile-time injection (not a runtime fetch):
 *   • The displayed value MATCHES the JS bytes that printed
 *     it. A runtime fetch would describe the SERVER's
 *     app.conf today, which can differ from the bundle the
 *     browser is executing if a cache mismatch exists. The
 *     whole point of surfacing the build tag is to detect
 *     exactly that mismatch (see Build 115.20 follow-up).
 *
 * VERSION falls back to the source app.conf template only when the root file
 * cannot be read; that template intentionally remains 0.0.0.
 */
const readAppConfField = (key) => {
    try {
        const appConf = fs.readFileSync(
            path.join(__dirname, 'src/main/resources/splunk/default/app.conf'),
            'utf8'
        );
        // Anchor on a [stanza] header and a `key =` LHS so we
        // only match keys at column 0 — avoids false positives
        // on keys that happen to appear in comments or
        // explanation = blocks.
        const re = new RegExp(`^\\s*${key}\\s*=\\s*(\\S.*?)\\s*$`, 'm');
        const m = appConf.match(re);
        return m ? m[1] : null;
    } catch (_e) {
        return null;
    }
};
const readBuildVersion = () => {
    const versionPath = path.join(__dirname, '..', '..', 'VERSION');
    try {
        const version = fs.readFileSync(versionPath, 'utf8').trim();
        if (version) return version;
    } catch (_e) {
        /* fall through */
    }
    return readAppConfField('version') || '0.0.0';
};
// Packaging replaces this unique marker with the allocated package build.
// Reading source app.conf here would make watcher output look release-ready
// before packaging has validated the identity and copied the bundle.
const APP_BUILD = process.env.SCD_APP_BUILD || '__SCD_PACKAGE_BUILD__';
const APP_VERSION = readBuildVersion();
const MEBIBYTE = 1024 * 1024;
const FAST_UNMINIFIED_BUILD = process.argv.includes('--no-optimization-minimize');

/**
 * Multi-entry config: each Splunk dashboard ("view") has its own React
 * entrypoint that mounts into a `#scan-root` div inside an `<html>` panel
 * of the matching Simple XML view.
 *
 * Build output:
 *   stage/appserver/static/pages/<entry>.js
 *
 * The `default/` Splunk app config (app.conf, nav, views, static assets)
 * is copied verbatim into stage/ via CopyWebpackPlugin so that
 * `bin/build.js` can package the directory as a Splunk .tar.gz.
 *
 * TypeScript is handled by @babel/preset-typescript (declared in
 * .babelrc.js) — Babel strips types in-process; full type-checking is
 * available via `yarn typecheck` (tsc --noEmit).
 */

const webappRoot = path.join(__dirname, 'src/main/webapp');
const splunkRoot = path.join(__dirname, 'src/main/resources/splunk');
const stageRoot = path.join(__dirname, 'stage');
const packagedSearchbasePath = path.join(splunkRoot, 'default/searchbase.conf');

// Ship only the packaged overview definitions required by workspace reset.
const readPackagedOverviewDefinitions = () => {
    const definitions = {};
    let stanza;
    for (const line of fs.readFileSync(packagedSearchbasePath, 'utf8').split(/\r?\n/)) {
        const header = line.match(/^\[([^\]]+)\]$/);
        if (header) stanza = header[1];
        const options = line.match(/^viz_options\s*=\s*(.+)$/);
        if (!stanza || !options || !options[1].includes('"overview"')) continue;
        const { overview } = JSON.parse(options[1]);
        if (overview) definitions[stanza] = overview;
    }
    return JSON.stringify(definitions);
};

const workspaceRoot = path.resolve(__dirname, '..', '..');

const { stripSourceMapDirectives } = require('./bin/source_map_directives');

class StripSourceMapDirectivesPlugin {
    apply(compiler) {
        compiler.hooks.thisCompilation.tap('StripSourceMapDirectivesPlugin', (compilation) => {
            compilation.hooks.processAssets.tap(
                {
                    name: 'StripSourceMapDirectivesPlugin',
                    stage: webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
                },
                (assets) => {
                    Object.keys(assets)
                        .filter((assetName) => assetName.endsWith('.js'))
                        .forEach((assetName) => {
                            const asset = compilation.getAsset(assetName);
                            const source = asset.source.source().toString();
                            if (!source.includes('sourceMappingURL')) return;
                            const stripped = stripSourceMapDirectives(source);
                            if (stripped !== source) {
                                compilation.updateAsset(assetName, new webpack.sources.RawSource(stripped));
                            }
                        });
                },
            );
        });
    }
}

class StampSplunkMetadataPlugin {
    apply(compiler) {
        compiler.hooks.afterEmit.tap('StampSplunkMetadataPlugin', () => {
            const result = spawnSync(
                'bash',
                [path.join(__dirname, 'bin/stamp_version.sh'), stageRoot],
                {
                    cwd: __dirname,
                    encoding: 'utf8',
                }
            );
            if (result.stdout) process.stdout.write(result.stdout);
            if (result.status !== 0) {
                throw new Error(
                    result.stderr || 'Could not stamp VERSION into staged Splunk metadata.'
                );
            }
        });
    }
}

const commonConfig = webpackMerge(baseConfig, {
    // SplunkBase archives must not expose source maps. Keep this explicit so a
    // future inherited webpack-default change cannot silently publish them.
    devtool: false,
    // This multi-entry production build values predictable memory use over
    // retaining a compiler cache across watch rebuilds.
    cache: false,
    // Each dashboard entry includes large shared dependencies. Serial
    // minification avoids multiplying their ASTs across worker processes.
    // Keep webpack's default compression passes and the existing --no-
    // optimization-minimize fast-build override.
    optimization: {
        minimizer: [new MinimizerPlugin({
            parallel: false,
            terserOptions: { compress: { passes: 2 } },
        })],
    },
    // Keep watch mode scoped to source inputs. In particular, avoid watching
    // dependency trees and generated output, which can otherwise cause
    // unnecessary rebuild work and retain large dependency graphs.
    watchOptions: {
        ignored: ['**/node_modules/**', '**/.git/**', '**/stage/**', '**/dist/**'],
        aggregateTimeout: 300,
    },
    entry: {
        // Simple XML loads its default extension before view scripts. Bundle
        // the real optional C3 dependency here, ahead of setup and React, with
        // no extra network round trip or changes to shared platform files.
        dashboard_compat: {
            import: [
                path.join(webappRoot, 'common/shims/requirejs-emotion-shim.ts'),
                path.join(splunkRoot, 'appserver/static/dashboard.js'),
            ],
            filename: '../dashboard.js',
        },
        // The wizard loads this versioned entry directly. Do not depend on
        // the platform's independently cached dashboard.js for its startup.
        setup_bootstrap: {
            import: [
                path.join(webappRoot, 'common/theme/initializeDashboard.ts'),
                path.join(splunkRoot, 'appserver/static/start_bootstrap.js'),
            ],
            filename: '../start_bootstrap.js',
        },
        executive_insights: path.join(
            webappRoot,
            'pages/executive_insights/render.tsx'
        ),
        workspace_insights: path.join(
            webappRoot,
            'pages/workspace_insights/render.tsx'
        ),
        command_center: path.join(webappRoot, 'pages/command_center/render.tsx'),
        health_monitoring: path.join(
            webappRoot,
            'pages/health_monitoring/render.tsx'
        ),
        topology_canvas_v1: path.join(
            webappRoot,
            'pages/topology_canvas_v1/render.tsx'
        ),
        network_diagram: path.join(
            webappRoot,
            'pages/network_diagram/render.tsx'
        ),
        searchbase_canvas: path.join(
            webappRoot,
            'pages/searchbase_canvas/render.tsx'
        ),
        expandable_search_example: path.join(webappRoot, 'pages/expandable_search_example/render.tsx'),
        m365_activity_monitoring: path.join(
            webappRoot,
            'pages/m365_activity_monitoring/render.tsx'
        ),
        ask_ai_setup: path.join(webappRoot, 'pages/ask_ai_setup/render.tsx'),
        macro_index_tuning: path.join(
            webappRoot,
            'pages/macro_index_tuning/render.tsx'
        ),
        user_guide: path.join(webappRoot, 'pages/user_guide/render.tsx'),
        secure_operations_glass: path.join(
            webappRoot,
            'pages/secure_operations_glass/render.tsx'
        ),
        secure_networking_pillars: path.join(
            webappRoot,
            'pages/secure_networking_pillars/render.tsx'
        ),
        dashboardbuilder: path.join(webappRoot, 'pages/dashboardbuilder/index.jsx'),
    },
    output: {
        path: path.join(stageRoot, 'appserver', 'static', 'pages'),
        filename: '[name].js',
        // Independent entry compilations can assign the same numeric chunk
        // ID to different contents. Keep their asynchronous chunks distinct.
        chunkFilename: '[name].[contenthash].js',
    },
    stats: 'errors-warnings',
    // Webpack's default 244 KiB budget targets small public web pages. These
    // are intentionally self-contained Splunk application entrypoints, and
    // watch mode is deliberately unminified for fast rebuilds. Keep warnings
    // meaningful by applying explicit JavaScript-only budgets with modest
    // headroom over the measured baseline instead of warning on every build
    // (or disabling performance hints altogether).
    performance: {
        hints: 'warning',
        maxAssetSize: (FAST_UNMINIFIED_BUILD ? 42 : 12) * MEBIBYTE,
        maxEntrypointSize: (FAST_UNMINIFIED_BUILD ? 42 : 12) * MEBIBYTE,
        assetFilter: (assetFilename) => assetFilename.endsWith('.js'),
    },
    module: {
        rules: [
            {
                test: /\.(t|j)sx?$/,
                exclude: /node_modules/,
                use: {
                    loader: 'babel-loader',
                    options: { compact: true },
                },
            },
            {
                test: /\.css$/,
                use: [
                    'style-loader',
                    {
                        loader: 'css-loader',
                        // Disable url()/asset rewriting. Leaflet's CSS
                        // references a couple of PNGs (layers control, marker
                        // shadow) under a relative `images/` path; bundling
                        // them produces oddly-named assets in non-served
                        // locations. We override marker icons via the cdnjs
                        // CDN in CustomerTopologyMap.tsx and don't render the layers
                        // control, so the few remaining missing-image
                        // requests are harmless 404s rather than visible
                        // breakage.
                        options: { url: false, importLoaders: 1 },
                    },
                    'postcss-loader',
                ],
            },
            {
                test: /\.md$/,
                type: 'asset/source',
            },
        ],
    },
    resolve: {
        extensions: ['.ts', '.tsx', '.js', '.jsx', '.md'],
        alias: {
            '@': webappRoot,
            // Splunk visualizations still CJS-require maplibre-gl. 6.x is
            // ESM-only, so point the require at the published module file.
            'maplibre-gl$': path.join(
                workspaceRoot,
                'node_modules/maplibre-gl/dist/maplibre-gl.mjs'
            ),
        },
    },
    plugins: [
        new StripSourceMapDirectivesPlugin(),
        new StampSplunkMetadataPlugin(),
        new CopyPlugin({
            patterns: [
                {
                    from: splunkRoot,
                    to: stageRoot,
                    globOptions: {
                        // Keep common local-secret artifacts out of every staged app,
                        // including watcher-linked development installs. SplunkBase
                        // packaging independently rejects *all* ignored source inputs
                        // below src/main/resources/splunk so a clean Git status cannot
                        // mask an archive-only secret.
                        ignore: [
                            '**/appserver/static/dashboard.js',
                            '**/appserver/static/start_bootstrap.js',
                            '**/.DS_Store',
                            '**/__pycache__/**',
                            '**/*.pyc',
                            '**/.env',
                            '**/.env.*',
                            '**/*.key',
                            '**/*.pem',
                            '**/*.p12',
                            '**/*.pfx',
                        ],
                    },
                },
                {
                    from: path.join(workspaceRoot, 'LICENSE'),
                    to: path.join(stageRoot, 'LICENSE'),
                    toType: 'file',
                },
                {
                    from: path.join(workspaceRoot, 'NOTICE'),
                    to: path.join(stageRoot, 'NOTICE'),
                    toType: 'file',
                },
            ],
        }),
        new webpack.DefinePlugin({
            'process.env.APP_BUILD': JSON.stringify(APP_BUILD),
            'process.env.APP_VERSION': JSON.stringify(APP_VERSION),
            PACKAGED_CENTER_BOOKMARKS: JSON.stringify(destinations),
            PACKAGED_COMMAND_CENTERS: webpack.DefinePlugin.runtimeValue(
                readCommandCenters,
                { fileDependencies: commandCenterFiles }
            ),
            __PACKAGED_OVERVIEW_DEFINITIONS__: webpack.DefinePlugin.runtimeValue(
                readPackagedOverviewDefinitions,
                { fileDependencies: [packagedSearchbasePath] }
            ),
        }),
    ],
});

module.exports = (env = {}) => {
    if (!env.buildEntry) return commonConfig;
    if (!Object.prototype.hasOwnProperty.call(commonConfig.entry, env.buildEntry)) {
        throw new Error(`Unknown build entry: ${env.buildEntry}`);
    }
    return {
        ...commonConfig,
        entry: { [env.buildEntry]: commonConfig.entry[env.buildEntry] },
        output: {
            ...commonConfig.output,
            uniqueName: `splunk-cisco-dashboards-${env.buildEntry}`,
        },
    };
};
