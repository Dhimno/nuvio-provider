#!/usr/bin/env node
/**
 * Unified HTTP server for Nuvio SubIndo:
 *  - Plugin Repository mode (Nuvio Settings -> Plugins):
 *      GET /manifest.json
 *      GET /providers/<name>.js
 *  - Stremio / Nuvio Addon mode (Nuvio Settings -> Addons / Stremio):
 *      GET /stremio/manifest.json
 *      GET /stremio/stream/:type/:id.json
 *      GET /stremio/subtitles/:type/:id.json
 *      (also supports /stremio/providers=lk21,pusatfilm/... and /addon/... alias)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { getStremioManifest, getAddonStreams, getAddonSubtitles } = require('./addon');

const PORT = parseInt(process.env.PORT || '3000', 10);

function getLocalIp() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return 'localhost';
}

function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data, null, 2));
}

function renderLandingPage(req) {
    const host = req.headers.host || `${getLocalIp()}:${PORT}`;
    const proto = req.headers['x-forwarded-proto'] || 'http';
    const origin = `${proto}://${host}`;
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

    const rows = (manifest.scrapers || [])
        .map(
            (s) =>
                `<tr><td><strong>${s.name}</strong><br><small>${s.id}</small></td><td>${(s.supportedTypes || []).join(', ')}</td><td>${(s.formats || []).join(', ')}</td><td>${s.description}</td></tr>`
        )
        .join('');

    return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Nuvio SubIndo — Webstream Addon & Plugin Repo</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #e2e8f0; max-width: 860px; margin: 40px auto; padding: 0 20px; line-height: 1.5; }
  h1 { color: #38bdf8; margin-bottom: 6px; }
  .card { background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 18px 20px; margin: 16px 0; }
  code { display: block; background: #020617; color: #34d399; padding: 10px 12px; border-radius: 6px; margin-top: 8px; word-break: break-all; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #334155; vertical-align: top; font-size: 14px; }
  th { color: #94a3b8; }
  small { color: #94a3b8; }
</style>
</head>
<body>
  <h1>Nuvio SubIndo</h1>
  <p>Provider webstream Indonesia dengan dukungan Subtitle Indonesia untuk aplikasi Nuvio &amp; Stremio.</p>

  <div class="card">
    <strong>1. Mode Nuvio Plugin Repository</strong> (Nuvio &rarr; Settings &rarr; Plugins):
    <code>${origin}/manifest.json</code>
  </div>

  <div class="card">
    <strong>2. Mode Stremio / Nuvio HTTP Addon</strong> (Nuvio &rarr; Settings &rarr; Addons):
    <code>${origin}/stremio/manifest.json</code>
  </div>

  <div class="card">
    <strong>Daftar Provider Aktif</strong>
    <table>
      <thead><tr><th>Provider</th><th>Tipe</th><th>Format</th><th>Deskripsi</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
</body>
</html>`;
}

function parseAddonRequest(pathname, queryObj) {
    const cleaned = pathname.replace(/^\/(stremio|addon)/, '') || '/';
    const segments = cleaned.split('/').filter(Boolean);

    let selectedProviders = null;
    if (queryObj.providers) {
        selectedProviders = String(queryObj.providers)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
    }

    const filteredSegments = [];
    for (const seg of segments) {
        if (seg.startsWith('providers=')) {
            selectedProviders = seg
                .slice('providers='.length)
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
        } else {
            filteredSegments.push(seg);
        }
    }

    return { segments: filteredSegments, selectedProviders };
}

async function handleRequest(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    const urlObj = new URL(req.url, 'http://localhost');
    const pathname = urlObj.pathname;
    const queryObj = Object.fromEntries(urlObj.searchParams.entries());

    if (pathname === '/' || pathname === '/configure' || pathname === '/stremio/configure') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderLandingPage(req));
        return;
    }

    // Mode 1: Nuvio Plugin Repository (/manifest.json + /providers/*.js)
    if (pathname === '/manifest.json') {
        const content = fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(content);
        return;
    }

    if (pathname.startsWith('/providers/')) {
        const safeName = path.basename(pathname);
        const filePath = path.join(__dirname, 'providers', safeName);
        if (!filePath.endsWith('.js') || !fs.existsSync(filePath)) {
            res.writeHead(404);
            res.end('Provider not found');
            return;
        }
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(fs.readFileSync(filePath, 'utf8'));
        return;
    }

    // Mode 2: Stremio / Nuvio HTTP Addon (/stremio/* or /addon/*)
    if (pathname.startsWith('/stremio') || pathname.startsWith('/addon')) {
        const { segments, selectedProviders } = parseAddonRequest(pathname, queryObj);

        if (segments.length === 1 && segments[0] === 'manifest.json') {
            sendJson(res, 200, getStremioManifest(selectedProviders));
            return;
        }

        if (segments.length === 3 && segments[0] === 'stream' && segments[2].endsWith('.json')) {
            const type = segments[1];
            const id = segments[2];
            const payload = await getAddonStreams(type, id, selectedProviders);
            sendJson(res, 200, payload);
            return;
        }

        if (segments.length === 3 && segments[0] === 'subtitles' && segments[2].endsWith('.json')) {
            const type = segments[1];
            const id = segments[2];
            const payload = await getAddonSubtitles(type, id, selectedProviders);
            sendJson(res, 200, payload);
            return;
        }
    }

    res.writeHead(404);
    res.end('Not Found');
}

const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
        console.error('[Server] Error:', err);
        if (!res.headersSent) {
            res.writeHead(500);
            res.end('Internal Server Error');
        }
    });
});

if (require.main === module) {
    server.listen(PORT, '0.0.0.0', () => {
        const ip = getLocalIp();
        console.log(`\nNuvio SubIndo Server running on port ${PORT}`);
        console.log(`  Plugin Repo URL : http://${ip}:${PORT}/manifest.json`);
        console.log(`  Stremio Addon   : http://${ip}:${PORT}/stremio/manifest.json`);
        console.log(`  Web Dashboard   : http://${ip}:${PORT}/\n`);
    });
}

module.exports = server;
module.exports.handleRequest = handleRequest;
