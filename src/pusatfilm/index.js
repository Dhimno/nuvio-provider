/**
 * PusatFilm21 Nuvio Provider (Movies & TV Series - Sub Indo)
 */

import cheerio from 'cheerio-without-node-native';
import { fetchText, postJson, normalizeUrl } from '../shared/http.js';
import { resolveMediaMeta } from '../shared/tmdb.js';
import { scoreCandidate, extractYear, pickSearchQueries } from '../shared/titleMatch.js';
import { extractKotakAjaib, extractAbyss } from '../shared/extractors.js';
import { fetchOpenSubtitlesIndo } from '../shared/subtitles.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://new3.pusatfilm21info.com';

function getBaseUrl() {
    const settings = getSettings();
    const custom = settings.baseUrl && String(settings.baseUrl).trim();
    return (custom || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

async function searchPusatFilm(query, baseUrl, wantSeries) {
    const html = await fetchText(`${baseUrl}/search?q=${encodeURIComponent(query)}`, {
        headers: { Referer: `${baseUrl}/` }
    });
    const $ = cheerio.load(html);
    const seen = new Set();
    const results = [];

    $('a[href*="/movie/"], a[href*="/series/"]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href || seen.has(href)) return;
        if ($(el).find('img').length === 0) return;
        seen.add(href);

        const isSeries = href.includes('/series/');
        if (wantSeries !== undefined && isSeries !== wantSeries) return;

        const img = $(el).find('img').first();
        const rawText = $(el).text().trim();
        const title =
            img.attr('alt') ||
            $(el).find('h2, h3, h4, p').first().text().trim() ||
            rawText;

        results.push({
            title: title.trim(),
            year: extractYear(rawText) || extractYear(href),
            isSeries,
            url: normalizeUrl(href, baseUrl)
        });
    });

    return results;
}

function findEpisodeEmbedFromNextData(html, season, episode, baseUrl) {
    const unescaped = html.replace(/\\"/g, '"').replace(/\\\//g, '/');
    const targetSeason = Number(season || 1);
    const targetEpisode = Number(episode || 1);

    // Look for Next.js season blocks containing episode entries with number and non-YouTube embedUrl
    const epRegex = new RegExp(
        `"number"\\s*:\\s*${targetEpisode}[^}]*?"embedUrl"\\s*:\\s*"([^"]+)"`,
        'g'
    );
    const matches = [...unescaped.matchAll(epRegex)].filter((m) => !/youtube\.com|youtu\.be/i.test(m[1]));
    if (matches.length === 1) return matches[0][1];

    // If multiple seasons matched the same episode number, try narrowing by seasonNumber
    const seasonMarker = `"seasonNumber":${targetSeason}`;
    const sIdx = unescaped.indexOf(seasonMarker);
    if (sIdx >= 0) {
        const slice = unescaped.slice(sIdx, sIdx + 16000);
        const sMatch = slice.match(
            new RegExp(`"number"\\s*:\\s*${targetEpisode}[\\s\\S]{0,600}?"embedUrl"\\s*:\\s*"([^"]+)"`)
        );
        if (sMatch && sMatch[1] && !/youtube\.com|youtu\.be/i.test(sMatch[1])) return sMatch[1];
    }

    // Fallback: look for direct episode path /series/.../season/S/episode/E
    const pathMatch = unescaped.match(
        new RegExp(`(/series/[^"'\\\\]+/season/${targetSeason}/episode/${targetEpisode})`)
    );
    if (pathMatch && pathMatch[1]) return `${baseUrl}${pathMatch[1]}`;

    return matches[0] ? matches[0][1] : null;
}

async function extractPageEmbeds(pageUrl) {
    const html = await fetchText(pageUrl, { headers: { Referer: pageUrl } });
    const unescaped = html.replace(/\\"/g, '"').replace(/\\\//g, '/');

    const kotakIds = new Set();
    const activeMatch = unescaped.match(/["']embedUrl["']\s*:\s*["'](https?:\/\/kotakajaib\.me\/(?:embed|file)\/[^"']+)["']/);
    if (activeMatch) kotakIds.add(activeMatch[1]);

    for (const m of unescaped.matchAll(/https?:\/\/kotakajaib\.me\/(?:embed|file)\/[a-zA-Z0-9_-]+/g)) {
        kotakIds.add(m[0]);
        if (kotakIds.size >= 2) break;
    }

    const abyssUrls = new Set();
    for (const m of unescaped.matchAll(/["']embedUrl["']\s*:\s*["'](https?:\/\/(?:playhydrax\.com|[^"']*abyssplayer\.com)[^"']+)["']/g)) {
        abyssUrls.add(m[1]);
    }

    // Next-Action gate fallback when embedUrl isn't pre-populated
    if (kotakIds.size === 0 && abyssUrls.size === 0) {
        const gateMatch = unescaped.match(/"titleId"\s*:\s*(\d+)\s*,\s*"episodeId"\s*:\s*(\d+)/);
        if (gateMatch) {
            try {
                const actionText = await fetchText(pageUrl, {
                    method: 'POST',
                    headers: {
                        'Next-Action': '60a2b66e983b238072e46c78cb7ec6ecf3696283d1',
                        'Content-Type': 'application/json',
                        Accept: 'text/x-component'
                    },
                    body: `[${gateMatch[1]},${gateMatch[2]}]`
                });
                const embed = actionText.match(/"embedUrl"\s*:\s*"([^"]+)"/)?.[1];
                if (embed) {
                    if (/kotakajaib\.me/i.test(embed)) kotakIds.add(embed);
                    else if (/hydrax|abyss/i.test(embed)) abyssUrls.add(embed);
                }
            } catch (_) {}
        }
    }

    const jobs = [
        ...[...kotakIds].map((u) => extractKotakAjaib(u, pageUrl)),
        ...[...abyssUrls].map((u) => extractAbyss(u, pageUrl))
    ];

    const settled = await Promise.allSettled(jobs);
    const streams = [];
    for (const r of settled) {
        if (r.status === 'fulfilled' && r.value && Array.isArray(r.value.streams)) {
            streams.push(...r.value.streams);
        }
    }
    return streams;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];

        const baseUrl = getBaseUrl();
        const wantSeries = meta.mediaType === 'tv';
        const openSubsPromise = meta.imdbId
            ? fetchOpenSubtitlesIndo(meta.imdbId, meta.mediaType, season, episode).catch(() => [])
            : Promise.resolve([]);

        let bestMatch = null;
        let bestScore = 0;

        for (const query of pickSearchQueries(meta.titles || [meta.title], 2)) {
            const candidates = await searchPusatFilm(query, baseUrl, wantSeries);
            for (const cand of candidates) {
                const score = scoreCandidate(cand.title, meta.titles, meta.year, cand.year);
                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = cand;
                }
            }
            if (bestScore >= 0.85 || candidates.length === 0) break;
        }

        if (!bestMatch || bestScore < 0.55) return [];

        let rawStreams = [];
        if (wantSeries) {
            const seriesHtml = await fetchText(bestMatch.url, { headers: { Referer: `${baseUrl}/` } });
            const resolved = findEpisodeEmbedFromNextData(seriesHtml, season, episode, baseUrl);
            if (resolved && /kotakajaib\.me/i.test(resolved)) {
                const extracted = await extractKotakAjaib(resolved, bestMatch.url);
                rawStreams = extracted.streams;
            } else if (resolved && /hydrax|abyss|superplayer/i.test(resolved)) {
                const extracted = await extractAbyss(resolved, bestMatch.url);
                rawStreams = extracted.streams;
            } else {
                const isInternalPage = resolved && resolved.startsWith(baseUrl);
                const fallbackEpUrl =
                    (isInternalPage ? resolved : null) ||
                    `${bestMatch.url.replace(/\/+$/, '')}/season/${season || 1}/episode/${episode || 1}`;
                rawStreams = await extractPageEmbeds(fallbackEpUrl);
            }
        } else {
            rawStreams = await extractPageEmbeds(bestMatch.url);
        }

        const displayTitle = wantSeries
            ? `${meta.title} S${String(season || 1).padStart(2, '0')}E${String(episode || 1).padStart(2, '0')}`
            : meta.title;

        return await finalizeNuvioStreams('PusatFilm', displayTitle, rawStreams, meta, season, episode, {
            openSubsPromise
        });
    } catch (err) {
        console.error('[PusatFilm] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_BASE_URL);
}

module.exports = { getStreams, onSettings };
