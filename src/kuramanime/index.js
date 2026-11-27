/**
 * Kuramanime Nuvio Provider (Anime TV & Movie - Sub Indo)
 */

import cheerio from 'cheerio-without-node-native';
import { fetchRaw, fetchText, extractCookieHeader, normalizeUrl } from '../shared/http.js';
import { resolveMediaMeta } from '../shared/tmdb.js';
import { scoreCandidate, parseQualityLabel, pickSearchQueries } from '../shared/titleMatch.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://v20.kuramanime.ing';
const KURAMA_AUTH_VALUE = 'kJuHHkaqcBFXiGMHQf6bJw8YAyDcwGD8Ur';

function getBaseUrl() {
    const settings = getSettings();
    const custom = settings.baseUrl && String(settings.baseUrl).trim();
    return (custom || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

async function searchKuramanime(query, baseUrl) {
    const html = await fetchText(`${baseUrl}/anime?search=${encodeURIComponent(query)}`, {
        headers: { Referer: `${baseUrl}/` }
    });
    const $ = cheerio.load(html);
    const results = [];
    const seen = new Set();

    $('div.product__item').each((_, el) => {
        const a = $(el).find('a[href*="/anime/"]').first();
        const href = a.attr('href');
        if (!href) return;
        const animeUrl = normalizeUrl(href, baseUrl).replace(/\/episode\/\d+.*$/, '');
        if (seen.has(animeUrl)) return;
        seen.add(animeUrl);

        const title = $(el).find('h5 a, h5').first().text().trim() || $(el).find('a').last().text().trim();
        if (!title) return;
        results.push({ title, url: animeUrl });
    });

    return results;
}

function buildSearchQueries(meta, season) {
    const queries = [];
    const baseTitles = pickSearchQueries(meta.titles || [meta.title], 4);
    const sNum = Number(season || 1);

    for (const t of baseTitles) {
        if (meta.mediaType === 'tv' && sNum > 1) {
            queries.push({ query: `${t} Season ${sNum}`, targets: [`${t} Season ${sNum}`, `${t} ${sNum}`, t] });
        }
        queries.push({ query: t, targets: baseTitles });
    }
    return queries;
}

async function extractKuramaDriveStreams(episodeUrl, baseUrl) {
    const res = await fetchRaw(episodeUrl, { headers: { Referer: `${baseUrl}/` } });
    if (!res.ok) return [];
    const cookie = extractCookieHeader(res);
    const html = await res.text();

    const csrf = html.match(/<meta\s+name=["']csrf-token["']\s+content=["']([^"']+)["']/i)?.[1];
    const kk = html.match(/data-kk=["']([^"']+)["']/i)?.[1];
    if (!csrf || !kk) return [];

    const cfg = await fetchText(`${baseUrl}/assets/js/${kk}.js`, {
        headers: { Referer: episodeUrl, ...(cookie ? { Cookie: cookie } : {}) }
    });

    const cfgValue = (key) => cfg.match(new RegExp(`${key}:\\s*'([^']+)'`))?.[1] || '';
    const authParam = cfgValue('MIX_AUTH_ROUTE_PARAM');
    const pageTokenKey = cfgValue('MIX_PAGE_TOKEN_KEY');
    const serverKey = cfgValue('MIX_STREAM_SERVER_KEY');
    const fuckId = `${cfgValue('MIX_AUTH_KEY')}:${cfgValue('MIX_AUTH_TOKEN')}`;
    if (!authParam || !pageTokenKey || !serverKey) return [];

    const requestId = Math.random().toString(36).slice(2, 8).padEnd(6, 'a');
    const token = (
        await fetchText(`${baseUrl}/assets/${authParam}`, {
            headers: {
                Referer: episodeUrl,
                ...(cookie ? { Cookie: cookie } : {}),
                'X-Fuck-ID': fuckId,
                'X-Request-ID': requestId,
                'X-Request-Index': '0'
            }
        })
    ).trim();
    if (!token) return [];

    const postHtml = await fetchText(`${episodeUrl}?${pageTokenKey}=${encodeURIComponent(token)}&${serverKey}=kuramadrive&page=1`, {
        method: 'POST',
        headers: {
            Accept: 'text/html, */*; q=0.01',
            'Content-Type': 'application/x-www-form-urlencoded',
            'X-Requested-With': 'XMLHttpRequest',
            'X-CSRF-TOKEN': csrf,
            Origin: baseUrl,
            Referer: episodeUrl,
            ...(cookie ? { Cookie: cookie } : {})
        },
        body: `authorization=${encodeURIComponent(KURAMA_AUTH_VALUE)}`
    });

    const $ = cheerio.load(postHtml);
    const streams = [];

    $('video source[src], source[src]').each((_, el) => {
        const src = $(el).attr('src');
        if (!src || !/^https?:\/\//i.test(src)) return;
        const sizeAttr = $(el).attr('size') || '';
        const quality = parseQualityLabel(sizeAttr || src);
        streams.push({
            url: src,
            quality,
            serverLabel: 'KuramaDrive',
            headers: { Referer: `${baseUrl}/` },
            subtitles: []
        });
    });

    return streams;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];
        // Skip clearly non-animated content to avoid irrelevant title matches
        if (meta.isAnimation === false) return [];

        const baseUrl = getBaseUrl();
        const queryPlans = buildSearchQueries(meta, season);

        let bestMatch = null;
        let bestScore = 0;

        for (const plan of queryPlans) {
            const candidates = await searchKuramanime(plan.query, baseUrl);
            for (const cand of candidates) {
                const score = scoreCandidate(cand.title, plan.targets, meta.year, null);
                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = cand;
                }
            }
            if (bestScore >= 0.88) break;
        }

        if (!bestMatch || bestScore < 0.65) return [];

        const epNum = Number(episode || 1);
        const epUrl = `${bestMatch.url.replace(/\/+$/, '')}/episode/${epNum}`;
        const rawStreams = await extractKuramaDriveStreams(epUrl, baseUrl);

        const displayTitle = meta.mediaType === 'tv'
            ? `${meta.title} S${String(season || 1).padStart(2, '0')}E${String(epNum).padStart(2, '0')}`
            : meta.title;

        return await finalizeNuvioStreams('Kuramanime', displayTitle, rawStreams, meta, season, episode, {
            includeOpenSubtitles: false
        });
    } catch (err) {
        console.error('[Kuramanime] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_BASE_URL, { defaultOpenSubtitles: false });
}

module.exports = { getStreams, onSettings };
