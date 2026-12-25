/**
 * YunshanID Nuvio Provider (Donghua - Sub Indo)
 */

import { fetchText, fetchJson, normalizeUrl, extractOrigin } from '../shared/http.js';
import { resolveMediaMeta } from '../shared/tmdb.js';
import { scoreCandidate, parseQualityLabel, pickSearchQueries } from '../shared/titleMatch.js';
import { extractGenericEmbed, extractGoogleDriveUrl } from '../shared/extractors.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://yunshanid.site';

function getBaseUrl() {
    const settings = getSettings();
    const custom = settings.baseUrl && String(settings.baseUrl).trim();
    return (custom || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

/**
 * Unwraps Astro island serialized prop trees: [0, primitiveOrObj] or [1, array].
 */
function unwrapAstroProp(node) {
    if (!Array.isArray(node)) return node;
    const tag = node[0];
    const val = node[1];
    if (tag === 1 && Array.isArray(val)) {
        return val.map(unwrapAstroProp);
    }
    if (tag === 0) {
        if (val && typeof val === 'object' && !Array.isArray(val)) {
            const out = {};
            const keys = Object.keys(val);
            for (let i = 0; i < keys.length; i++) {
                out[keys[i]] = unwrapAstroProp(val[keys[i]]);
            }
            return out;
        }
        return val;
    }
    return node;
}

function parseWatchClientIsland(html) {
    const match = html.match(/component-url="[^"]*WatchClient[^"]*"[^>]*props="([^"]+)"/i);
    if (!match || !match[1]) return null;
    try {
        const decoded = match[1]
            .replace(/&quot;/g, '"')
            .replace(/&amp;/g, '&')
            .replace(/&#39;/g, "'")
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>');
        const raw = JSON.parse(decoded);
        return unwrapAstroProp([0, raw]);
    } catch (_) {
        return null;
    }
}

async function extractWebsiteku(embedUrl, siteBaseUrl) {
    try {
        const idMatch = String(embedUrl || '').match(/\/embed\/([a-zA-Z0-9_-]+)/);
        if (!idMatch || !idMatch[1]) return [];
        const origin = extractOrigin(embedUrl);
        const json = await fetchJson(`${origin}/api/public/videos/${encodeURIComponent(idMatch[1])}/playback`, {
            headers: {
                Referer: embedUrl,
                'X-Embed-Referer': `${siteBaseUrl}/`
            }
        });
        if (!json) return [];

        const streams = [];
        const seen = new Set();
        const add = (url, quality, label) => {
            if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) return;
            seen.add(url);
            streams.push({
                url,
                quality: parseQualityLabel(quality || label || '1080p'),
                serverLabel: label || 'Yunshan CDN',
                headers: { Referer: `${origin}/` },
                subtitles: []
            });
        };

        if (json.hlsUrl) add(json.hlsUrl, '1080p', 'Yunshan HLS');
        if (json.publicHlsUrl) add(json.publicHlsUrl, '1080p', 'Yunshan HLS Backup');
        if (Array.isArray(json.qualities)) {
            for (const q of json.qualities) {
                if (q && q.url) add(q.url, q.label || '1080p', `Yunshan ${q.label || 'Direct'}`);
            }
        }
        if (json.directStreamUrl) add(json.directStreamUrl, '1080p', 'Yunshan Direct');
        if (json.rawUrl) add(json.rawUrl, '1080p', 'Yunshan Raw');
        return streams;
    } catch (_) {
        return [];
    }
}

async function getStreams(tmdbId, mediaType, season, episode) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];
        if (meta.isAnimation === false) return [];

        const baseUrl = getBaseUrl();
        const sNum = Number(season || 1);
        const epNum = Number(episode || 1);
        const baseTitles = pickSearchQueries(meta.titles || [meta.title], 4);

        const plans = [];
        for (const t of baseTitles) {
            if (meta.mediaType === 'tv' && sNum > 1) {
                plans.push({
                    query: `${t} ${sNum}`,
                    targets: [`${t} Season ${sNum}`, `${t} ${sNum}`, t]
                });
            }
            plans.push({ query: t, targets: baseTitles });
        }

        let bestMatch = null;
        let bestScore = 0;

        for (const plan of plans) {
            try {
                const list = await fetchJson(`${baseUrl}/ipa/search?q=${encodeURIComponent(plan.query)}`, {
                    headers: { Referer: `${baseUrl}/` }
                });
                if (Array.isArray(list)) {
                    for (const item of list) {
                        if (!item || !item.id || !item.title) continue;
                        let score = scoreCandidate(item.title, plan.targets, meta.year, null);
                        if (meta.mediaType === 'tv' && sNum > 1 && new RegExp(`(?:season\\s*${sNum}|\\b${sNum}\\b)`, 'i').test(item.title)) {
                            score += 0.2;
                        }
                        if (score > bestScore) {
                            bestScore = score;
                            bestMatch = item;
                        }
                    }
                }
            } catch (_) {}
            if (bestScore >= 0.88) break;
        }

        if (!bestMatch || bestScore < 0.62) return [];

        const epUrl = `${baseUrl}/episode/${bestMatch.id}/${epNum}`;
        const epHtml = await fetchText(epUrl, { headers: { Referer: `${baseUrl}/` } });
        const props = parseWatchClientIsland(epHtml);
        if (!props) return [];

        const servers = Array.isArray(props.servers) ? props.servers : [];
        const downloads = Array.isArray(props.downloads) ? props.downloads : [];
        const jobs = [];

        for (const srv of servers.slice(0, 6)) {
            if (!srv || !srv.embed_url) continue;
            const url = normalizeUrl(srv.embed_url, baseUrl);
            if (/player\.websiteku\.site|\/embed\/[0-9a-f-]{32,}/i.test(url)) {
                jobs.push(extractWebsiteku(url, baseUrl));
            } else {
                jobs.push(extractGenericEmbed(url, epUrl, srv.name || 'Server'));
            }
        }

        const rawStreams = [];
        const settled = await Promise.allSettled(jobs);
        for (const r of settled) {
            if (r.status === 'fulfilled' && Array.isArray(r.value)) {
                rawStreams.push(...r.value);
            }
        }

        for (const dl of downloads) {
            if (!dl || !dl.url) continue;
            const gd = extractGoogleDriveUrl(dl.url);
            if (gd) {
                rawStreams.push({
                    url: gd,
                    quality: parseQualityLabel(dl.resolution || '1080p'),
                    serverLabel: `GDrive ${dl.resolution || ''}`.trim(),
                    headers: {},
                    subtitles: []
                });
            }
        }

        const displayTitle =
            meta.mediaType === 'tv'
                ? `${meta.title} S${String(sNum).padStart(2, '0')}E${String(epNum).padStart(2, '0')}`
                : meta.title;

        return await finalizeNuvioStreams('YunshanID', displayTitle, rawStreams, meta, season, episode, {
            includeOpenSubtitles: false
        });
    } catch (err) {
        console.error('[YunshanID] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_BASE_URL, { defaultOpenSubtitles: false });
}

module.exports = { getStreams, onSettings };
