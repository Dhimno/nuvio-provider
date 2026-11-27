/**
 * Stremio / Nuvio HTTP Addon Bridge
 * Reuses the compiled providers in ./providers/ and exposes:
 *   - Stremio Addon Manifest
 *   - /stream/:type/:id.json (with proxyHeaders for Nuvio/Stremio players)
 *   - /subtitles/:type/:id.json (Indonesian soft subtitles from providers + OpenSubtitles v3)
 */

const fs = require('fs');
const path = require('path');

const manifestMeta = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8')
);

const PROVIDER_TIMEOUT_MS = 18000;
const CACHE_TTL_MS = 15 * 60 * 1000;
const responseCache = new Map();

function loadBuiltProviders() {
    const map = {};
    for (const scraper of manifestMeta.scrapers || []) {
        const filePath = path.join(__dirname, scraper.filename);
        if (fs.existsSync(filePath)) {
            map[scraper.id] = {
                meta: scraper,
                mod: require(filePath)
            };
        }
    }
    return map;
}

function getStremioManifest(selectedProviders = null) {
    const activeNames = (manifestMeta.scrapers || [])
        .filter((s) => !selectedProviders || selectedProviders.includes(s.id))
        .map((s) => s.name);

    return {
        id: 'id.nuvio.subindo',
        version: manifestMeta.version || '1.0.0',
        name: 'Nuvio SubIndo',
        description: `Provider webstream Indonesia (${activeNames.join(', ')}) dengan dukungan Subtitle Indonesia.`,
        logo: 'https://www.google.com/s2/favicons?domain=lk21official.cc&sz=128',
        resources: ['stream', 'subtitles'],
        types: ['movie', 'series'],
        idPrefixes: ['tt', 'tmdb'],
        catalogs: [],
        behaviorHints: {
            adult: false,
            p2pNotSupported: true,
            configurable: true
        }
    };
}

function parseStremioId(rawId, type) {
    const cleaned = decodeURIComponent(String(rawId || '')).replace(/\.json$/i, '');
    const parts = cleaned.split(':');
    let contentId = parts[0] || '';
    if (contentId.startsWith('tmdb')) {
        contentId = parts[1] && parts[0] === 'tmdb' ? parts[1] : contentId.replace(/^tmdb:?/, '');
        const season = parts[0] === 'tmdb' && parts[2] ? parseInt(parts[2], 10) : null;
        const episode = parts[0] === 'tmdb' && parts[3] ? parseInt(parts[3], 10) : null;
        return {
            contentId,
            mediaType: type === 'series' || type === 'tv' ? 'tv' : 'movie',
            season: Number.isFinite(season) ? season : null,
            episode: Number.isFinite(episode) ? episode : null,
            imdbId: null
        };
    }

    const season = parts[1] ? parseInt(parts[1], 10) : null;
    const episode = parts[2] ? parseInt(parts[2], 10) : null;
    return {
        contentId,
        mediaType: type === 'series' || type === 'tv' ? 'tv' : 'movie',
        season: Number.isFinite(season) ? season : null,
        episode: Number.isFinite(episode) ? episode : null,
        imdbId: contentId.startsWith('tt') ? contentId : null
    };
}

function withTimeout(promise, ms, label) {
    let timer;
    return Promise.race([
        Promise.resolve(promise).finally(() => clearTimeout(timer)),
        new Promise((resolve) => {
            timer = setTimeout(() => {
                console.warn(`[Addon] Timeout (${ms}ms) on provider ${label}`);
                resolve([]);
            }, ms);
            if (typeof timer.unref === 'function') timer.unref();
        })
    ]);
}

function getCached(key) {
    const entry = responseCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
        responseCache.delete(key);
        return null;
    }
    return entry.value;
}

function setCached(key, value) {
    responseCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function runProviders(type, rawId, selectedProviders = null) {
    const parsed = parseStremioId(rawId, type);
    const cacheKey = `${type}::${rawId}::${(selectedProviders || []).join(',')}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    const providers = loadBuiltProviders();
    const targetIds = Object.keys(providers).filter((id) => {
        if (selectedProviders && selectedProviders.length > 0) {
            return selectedProviders.includes(id);
        }
        return providers[id].meta.enabled !== false;
    });

    const tasks = targetIds.map(async (id) => {
        const entry = providers[id];
        if (!entry || typeof entry.mod.getStreams !== 'function') return [];
        const supported = (entry.meta.supportedTypes || ['movie', 'tv']).includes(parsed.mediaType);
        if (!supported) return [];
        try {
            const res = await withTimeout(
                entry.mod.getStreams(parsed.contentId, parsed.mediaType, parsed.season, parsed.episode),
                PROVIDER_TIMEOUT_MS,
                id
            );
            return Array.isArray(res) ? res : [];
        } catch (err) {
            console.error(`[Addon] Provider ${id} failed:`, err.message);
            return [];
        }
    });

    const results = await Promise.all(tasks);
    const flatStreams = results.flat();
    setCached(cacheKey, flatStreams);
    return flatStreams;
}

async function getAddonStreams(type, rawId, selectedProviders = null) {
    const rawStreams = await runProviders(type, rawId, selectedProviders);
    const stremioStreams = rawStreams.map((s) => {
        const streamObj = {
            name: s.name || s.provider || 'SubIndo',
            title: s.title || `${s.quality || 'Auto'} [Sub Indo]`,
            description: `${s.quality || 'Auto'} • Sub Indo • ${s.provider || 'Webstream'}`,
            url: s.url
        };
        if (s.headers && Object.keys(s.headers).length > 0) {
            streamObj.behaviorHints = {
                notWebReady: true,
                proxyHeaders: { request: s.headers }
            };
        }
        return streamObj;
    });
    return { streams: stremioStreams };
}

async function getAddonSubtitles(type, rawId, selectedProviders = null) {
    const parsed = parseStremioId(rawId, type);
    const subSeen = new Set();
    const subtitles = [];

    const addSub = (url, lang = 'ind', label = '') => {
        if (!url || subSeen.has(url)) return;
        subSeen.add(url);
        const mappedLang = lang === 'id' || lang === 'indonesian' ? 'ind' : lang;
        subtitles.push({
            id: `subindo_${subtitles.length + 1}`,
            url,
            lang: mappedLang,
            ...(label ? { title: label } : {})
        });
    };

    // 1. Collect subtitles attached to provider streams (if already cached or fetched)
    const rawStreams = await runProviders(type, rawId, selectedProviders);
    for (const s of rawStreams) {
        if (!Array.isArray(s.subtitles)) continue;
        for (const sub of s.subtitles) {
            addSub(sub.url, sub.language || 'ind', sub.name);
        }
    }

    // 2. Also query OpenSubtitles v3 directly if IMDb ID is known
    if (parsed.imdbId) {
        try {
            const stremioType = parsed.mediaType === 'tv' ? 'series' : 'movie';
            const osId =
                stremioType === 'series' && parsed.season && parsed.episode
                    ? `${parsed.imdbId}:${parsed.season}:${parsed.episode}`
                    : parsed.imdbId;
            const res = await fetch(`https://opensubtitles-v3.strem.io/subtitles/${stremioType}/${osId}.json`);
            if (res.ok) {
                const json = await res.json();
                for (const s of json.subtitles || []) {
                    if (s.lang === 'ind' || s.lang === 'id') {
                        addSub(s.url, 'ind', s.subtitleFileName || 'Indonesian');
                    }
                }
            }
        } catch (_) {}
    }

    return { subtitles };
}

module.exports = {
    getStremioManifest,
    getAddonStreams,
    getAddonSubtitles,
    parseStremioId
};
