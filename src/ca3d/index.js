/**
 * CA3D Nuvio Provider (Donghua 3D & Anime - Sub Indo)
 */

import { fetchJson, normalizeUrl } from '../shared/http.js';
import { resolveMediaMeta } from '../shared/tmdb.js';
import { scoreCandidate, pickSearchQueries } from '../shared/titleMatch.js';
import { extractGenericEmbed } from '../shared/extractors.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://ca3d.site';

let catalogCache = null;
let catalogCacheAt = 0;
const CATALOG_TTL_MS = 5 * 60 * 1000;

function getBaseUrl() {
    const settings = getSettings();
    const custom = settings.baseUrl && String(settings.baseUrl).trim();
    return (custom || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

/**
 * Unflattens SvelteKit __data.json (devalue) indexed payloads into plain JS values.
 */
function unflattenDevalue(values) {
    if (!Array.isArray(values) || values.length === 0) return null;
    const cache = {};

    function hydrate(idx) {
        if (typeof idx !== 'number' || idx < 0 || idx >= values.length) return null;
        if (Object.prototype.hasOwnProperty.call(cache, idx)) return cache[idx];

        const raw = values[idx];
        if (raw === null || typeof raw !== 'object') {
            cache[idx] = raw;
            return raw;
        }
        if (Array.isArray(raw)) {
            const arr = [];
            cache[idx] = arr;
            for (let i = 0; i < raw.length; i++) {
                arr.push(hydrate(raw[i]));
            }
            return arr;
        }
        const obj = {};
        cache[idx] = obj;
        const keys = Object.keys(raw);
        for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            obj[k] = hydrate(raw[k]);
        }
        return obj;
    }

    return hydrate(0);
}

async function loadCatalog(baseUrl) {
    const now = Date.now();
    if (catalogCache && now - catalogCacheAt < CATALOG_TTL_MS) {
        return catalogCache;
    }
    const payload = await fetchJson(`${baseUrl}/__data.json`, {
        headers: { Referer: `${baseUrl}/` }
    });
    const nodes = (payload && payload.nodes) || [];
    for (const node of nodes) {
        if (!node || !Array.isArray(node.data)) continue;
        const root = unflattenDevalue(node.data);
        if (root && Array.isArray(root.donghua) && root.donghua.length > 0) {
            catalogCache = root.donghua;
            catalogCacheAt = now;
            return catalogCache;
        }
    }
    return [];
}

function parseServerEntries(raw, baseUrl) {
    const text = String(raw || '').trim();
    if (!text) return [];
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out = [];
    const seen = new Set();

    for (const line of lines) {
        let label = '';
        let url = line;
        const pipeIdx = line.indexOf('|');
        if (pipeIdx > 0 && pipeIdx < 32) {
            label = line.slice(0, pipeIdx).trim();
            url = line.slice(pipeIdx + 1).trim();
        }
        const norm = normalizeUrl(url, baseUrl);
        if (!/^https?:\/\//i.test(norm) || seen.has(norm)) continue;
        seen.add(norm);
        out.push({ label, url: norm });
    }
    return out;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];
        if (meta.isAnimation === false) return [];

        const baseUrl = getBaseUrl();
        const sNum = Number(season || 1);
        const epNum = Number(episode || 1);
        const catalog = await loadCatalog(baseUrl);
        if (!catalog.length) return [];

        const baseTitles = pickSearchQueries(meta.titles || [meta.title], 6);
        const targetTitles =
            meta.mediaType === 'tv' && sNum > 1
                ? [...baseTitles.map((t) => `${t} Season ${sNum}`), ...baseTitles.map((t) => `${t} ${sNum}`), ...baseTitles]
                : baseTitles;

        let bestMatch = null;
        let bestScore = 0;

        for (const item of catalog) {
            if (!item || !item.title) continue;
            let score = scoreCandidate(item.title, targetTitles, meta.year, null);
            if (meta.mediaType === 'tv' && sNum > 1 && new RegExp(`(?:season\\s*${sNum}|\\bS${sNum}\\b|\\b${sNum}$)`, 'i').test(item.title)) {
                score += 0.2;
            }
            if (score > bestScore) {
                bestScore = score;
                bestMatch = item;
            }
        }

        if (!bestMatch || bestScore < 0.62) return [];

        const episodes = Array.isArray(bestMatch.episodes) ? bestMatch.episodes : [];
        let epObj = episodes.find((e) => e && parseInt(String(e.ep || ''), 10) === epNum);
        if (!epObj && meta.mediaType === 'movie' && episodes.length > 0) {
            epObj = episodes[0];
        }
        if (!epObj && episodes.length === 1 && epNum === 1) {
            epObj = episodes[0];
        }
        if (!epObj) return [];

        const rawServerText = epObj.video || epObj.url || '';
        const servers = parseServerEntries(rawServerText, baseUrl);
        if (servers.length === 0) return [];

        const settled = await Promise.allSettled(
            servers.slice(0, 8).map((s) => extractGenericEmbed(s.url, `${baseUrl}/`, s.label))
        );
        const rawStreams = [];
        for (const r of settled) {
            if (r.status === 'fulfilled' && Array.isArray(r.value)) {
                rawStreams.push(...r.value);
            }
        }

        const displayTitle =
            meta.mediaType === 'tv'
                ? `${meta.title} S${String(sNum).padStart(2, '0')}E${String(epNum).padStart(2, '0')}`
                : meta.title;

        return await finalizeNuvioStreams('CA3D', displayTitle, rawStreams, meta, season, episode, {
            includeOpenSubtitles: false
        });
    } catch (err) {
        console.error('[CA3D] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_BASE_URL, { defaultOpenSubtitles: false });
}

module.exports = { getStreams, onSettings };
