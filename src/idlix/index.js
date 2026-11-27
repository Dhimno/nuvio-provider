/**
 * IDLIX Nuvio Provider (Movies & TV Series - Sub Indo)
 * Supports dynamic mirror resolution via idlixian.com/idlix.com + optional cf_clearance cookie.
 */

import { fetchRaw, fetchJson, postJson, resolveRedirectUrl, normalizeUrl } from '../shared/http.js';
import { resolveMediaMeta } from '../shared/tmdb.js';
import { scoreCandidate, extractYear, parseQualityLabel } from '../shared/titleMatch.js';
import { normalizeSubtitleLang, subtitleDisplayName } from '../shared/subtitles.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const BACKUP_HOSTS = ['https://idlixian.com', 'https://idlix.com'];
const DEFAULT_IDLIX_URL = 'https://z3.idlixku.com';

function buildIdlixHeaders(baseUrl, extra = {}) {
    const settings = getSettings();
    const headers = {
        Accept: 'application/json, text/plain, */*',
        Referer: `${baseUrl}/`,
        Origin: baseUrl,
        ...extra
    };
    if (settings.userAgent && String(settings.userAgent).trim()) {
        headers['User-Agent'] = String(settings.userAgent).trim();
    }
    if (settings.cfClearance && String(settings.cfClearance).trim()) {
        const rawCookie = String(settings.cfClearance).trim();
        headers.Cookie = rawCookie.includes('cf_clearance=') ? rawCookie : `cf_clearance=${rawCookie}`;
    }
    return headers;
}

async function resolveIdlixOrigin() {
    const settings = getSettings();
    if (settings.baseUrl && String(settings.baseUrl).trim()) {
        return String(settings.baseUrl).trim().replace(/\/+$/, '');
    }

    for (const backup of BACKUP_HOSTS) {
        const target = await resolveRedirectUrl(`${backup}/`);
        if (target && !BACKUP_HOSTS.some((b) => target.startsWith(b))) {
            return target.replace(/\/+$/, '');
        }
    }
    return DEFAULT_IDLIX_URL;
}

async function resolveContentId(baseUrl, bestMatch, wantSeries, season, episode, headers) {
    const slug = bestMatch.slug;
    if (!wantSeries) {
        const movieData = await fetchJson(`${baseUrl}/api/movies/${slug}`, { headers });
        return movieData && movieData.id ? String(movieData.id) : null;
    }

    const sNum = Number(season || 1);
    const eNum = Number(episode || 1);
    try {
        const seasonData = await fetchJson(`${baseUrl}/api/series/${slug}/season/${sNum}`, { headers });
        const episodes = (seasonData && seasonData.season && seasonData.season.episodes) || (seasonData && seasonData.episodes) || [];
        const matched = episodes.find((ep) => Number(ep.episodeNumber) === eNum);
        if (matched && matched.id) return String(matched.id);
    } catch (_) {}

    try {
        const seriesData = await fetchJson(`${baseUrl}/api/series/${slug}`, { headers });
        const defEps = (seriesData && seriesData.defaultSeason && seriesData.defaultSeason.episodes) || [];
        const matched = defEps.find((ep) => Number(ep.episodeNumber) === eNum);
        if (matched && matched.id) return String(matched.id);
    } catch (_) {}

    try {
        const seriesAlt = await fetchJson(`${baseUrl}/api/serieses/${slug}`, { headers });
        const seasons = (seriesAlt && seriesAlt.seasons) || [];
        const targetS = seasons.find((s) => Number(s.seasonNumber) === sNum);
        const eps = (targetS && targetS.episodes) || [];
        const matched = eps.find((ep) => Number(ep.episodeNumber) === eNum);
        if (matched && matched.id) return String(matched.id);
    } catch (_) {}

    return null;
}

function mapRedeemSubtitles(subsArray, baseUrl) {
    if (!Array.isArray(subsArray)) return [];
    return subsArray
        .map((sub) => {
            if (!sub || !sub.path) return null;
            const language = normalizeSubtitleLang(sub.lang || sub.label || 'id');
            const url = normalizeUrl(sub.path, baseUrl);
            return {
                url,
                language,
                name: subtitleDisplayName(language, sub.label || sub.lang, 'IDLIX')
            };
        })
        .filter(Boolean);
}

function sleepMs(ms) {
    if (typeof setTimeout !== 'function' || ms <= 0) return Promise.resolve();
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchIdlixSessionStreams(baseUrl, contentId, wantSeries, pageUrl) {
    const headers = buildIdlixHeaders(baseUrl, { Referer: pageUrl });
    const playInfoType = wantSeries ? 'episode' : 'movie';
    const playInfo = await fetchJson(`${baseUrl}/api/watch/play-info/${playInfoType}/${contentId}`, { headers });

    if (!playInfo || !playInfo.gateToken) return [];
    if (playInfo.verification) {
        console.warn('[IDLIX] Turnstile verification required for guest playback; configure cf_clearance or try another provider.');
        return [];
    }

    if (playInfo.kind === 'gate' && playInfo.unlockAt && playInfo.serverNow) {
        const waitMs = Math.max(0, Number(playInfo.unlockAt) - Number(playInfo.serverNow));
        if (waitMs > 0 && waitMs <= 16500) {
            await sleepMs(waitMs + 300);
        }
    }

    let claimJson = await postJson(`${baseUrl}/api/watch/session/claim`, { gateToken: playInfo.gateToken }, headers);
    let retries = 0;
    while (claimJson && claimJson.kind === 'pending' && retries < 3) {
        const rem = Math.min(Math.max(500, Number(claimJson.remainingMs || 1000) + 200), 3000);
        await sleepMs(rem);
        claimJson = await postJson(`${baseUrl}/api/watch/session/claim`, { gateToken: playInfo.gateToken }, headers);
        retries++;
    }

    const claim = claimJson && claimJson.claim;
    let streamUrl = claimJson && claimJson.initialMasterUrl;
    let subtitles = [];

    if (claim) {
        const rawRedeem = (claimJson && claimJson.redeemUrl) || '';
        const redeemUrl = rawRedeem.startsWith('http')
            ? rawRedeem
            : rawRedeem
            ? `${baseUrl}${rawRedeem.startsWith('/api') ? '' : '/api'}${rawRedeem}`
            : `${baseUrl}/api/watch/session/redeem`;

        try {
            const redeemRes = await postJson(redeemUrl, { claim, mode: 'browser' }, headers);
            if (redeemRes && redeemRes.url) {
                streamUrl = redeemRes.url;
                subtitles = mapRedeemSubtitles(redeemRes.subtitles, baseUrl);
            }
        } catch (_) {}

        if (!streamUrl && !redeemUrl.includes('majorplay.net')) {
            try {
                const pentos = await postJson('https://e2e.majorplay.net/api/play', { claim, mode: 'browser' }, headers);
                if (pentos && pentos.url) {
                    streamUrl = pentos.url;
                    subtitles = mapRedeemSubtitles(pentos.subtitles, baseUrl);
                }
            } catch (_) {}
        }
    }

    if (!streamUrl) return [];

    const maxH = (claimJson && claimJson.maxHeight) || 720;
    return [
        {
            url: streamUrl,
            quality: parseQualityLabel(String(maxH)),
            serverLabel: 'Majorplay HLS',
            headers: {
                Origin: baseUrl,
                Referer: `${baseUrl}/`
            },
            subtitles
        }
    ];
}

async function getStreams(tmdbId, mediaType, season, episode) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];

        const baseUrl = await resolveIdlixOrigin();
        const headers = buildIdlixHeaders(baseUrl);
        const wantSeries = meta.mediaType === 'tv';

        // Probe search API (will throw 403 if Cloudflare blocks without cf_clearance)
        let bestMatch = null;
        let bestScore = 0;

        for (const query of meta.titles.slice(0, 2)) {
            let searchJson = null;
            try {
                const res = await fetchRaw(`${baseUrl}/api/search?q=${encodeURIComponent(query)}`, { headers });
                if (res.status === 403 || res.status === 503) {
                    console.warn(`[IDLIX] Blocked by Cloudflare (${res.status}) on ${baseUrl}. Set cf_clearance + User-Agent or mirror URL in Settings.`);
                    return [];
                }
                if (!res.ok) continue;
                searchJson = await res.json();
            } catch (err) {
                console.warn('[IDLIX] Search request failed:', err.message);
                return [];
            }

            const results = (searchJson && searchJson.results) || [];
            for (const item of results) {
                const isSeries = item.contentType === 'tv_series' || item.contentType === 'series';
                if (isSeries !== wantSeries) continue;
                const candYear = extractYear(item.releaseDate || item.firstAirDate || item.title);
                const score = scoreCandidate(item.title, meta.titles, meta.year, candYear);
                if (score > bestScore && item.slug) {
                    bestScore = score;
                    bestMatch = item;
                }
            }
            if (bestScore >= 0.85) break;
        }

        if (!bestMatch || bestScore < 0.55) return [];

        const contentId = await resolveContentId(baseUrl, bestMatch, wantSeries, season, episode, headers);
        if (!contentId) return [];

        const pageUrl = wantSeries
            ? `${baseUrl}/series/${bestMatch.slug}/season/${season || 1}/episode/${episode || 1}`
            : `${baseUrl}/movie/${bestMatch.slug}`;

        const rawStreams = await fetchIdlixSessionStreams(baseUrl, contentId, wantSeries, pageUrl);
        const displayTitle = wantSeries
            ? `${meta.title} S${String(season || 1).padStart(2, '0')}E${String(episode || 1).padStart(2, '0')}`
            : meta.title;

        return await finalizeNuvioStreams('IDLIX', displayTitle, rawStreams, meta, season, episode);
    } catch (err) {
        console.error('[IDLIX] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_IDLIX_URL, { includeCloudflare: true });
}

module.exports = { getStreams, onSettings };
