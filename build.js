#!/usr/bin/env node
/**
 * Build script for nuvio-subindo-addon
 * Bundles each provider in src/<name>/index.js -> providers/<name>.js
 * Transpiled to ES2016 CommonJS so Nuvio's Hermes/QuickJS runtime executes async/await safely.
 */

const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, 'src');
const outDir = path.join(__dirname, 'providers');

// Modules provided natively by Nuvio's runtime (and installed locally for Node usage)
const EXTERNAL_MODULES = [
    'cheerio-without-node-native',
    'react-native-cheerio',
    'cheerio',
    'crypto-js',
    'axios'
];

function getProvidersToBuild() {
    const args = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
    if (args.length > 0) return args;

    if (!fs.existsSync(srcDir)) {
        console.error('src/ directory not found.');
        process.exit(1);
    }

    return fs
        .readdirSync(srcDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name !== 'shared')
        .map((d) => d.name);
}

async function buildProvider(providerName) {
    const entryPoint = path.join(srcDir, providerName, 'index.js');
    const outFile = path.join(outDir, `${providerName}.js`);

    if (!fs.existsSync(entryPoint)) {
        console.warn(`Skipping ${providerName}: missing src/${providerName}/index.js`);
        return false;
    }

    await esbuild.build({
        entryPoints: [entryPoint],
        bundle: true,
        outfile: outFile,
        format: 'cjs',
        platform: 'neutral',
        target: 'es2016',
        minify: false,
        sourcemap: false,
        external: EXTERNAL_MODULES,
        banner: {
            js: `/**\n * ${providerName} - Nuvio SubIndo Provider\n * Built from src/${providerName}/index.js\n */`
        },
        logLevel: 'warning'
    });

    const stats = fs.statSync(outFile);
    console.log(`Built providers/${providerName}.js (${(stats.size / 1024).toFixed(1)} KB)`);
    return true;
}

async function main() {
    if (!fs.existsSync(outDir)) {
        fs.mkdirSync(outDir, { recursive: true });
    }

    const providers = getProvidersToBuild();
    let built = 0;
    for (const provider of providers) {
        if (await buildProvider(provider)) built++;
    }
    console.log(`Done: ${built}/${providers.length} provider(s) built.`);
}

main().catch((err) => {
    console.error('Build failed:', err);
    process.exit(1);
});
