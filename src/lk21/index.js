/**
 * LK21 & NontonDrama Nuvio Provider (Movies & TV Series - Sub Indo)
 */

import cheerio from 'cheerio-without-node-native';
import { fetchText, fetchJson, resolveRedirectUrl, normalizeUrl } from '../shared/http.js';
import { resolveMediaMeta } from '../shared/tmdb.js';
import { scoreCandidate, extractYear } from '../shared/titleMatch.js';
import { extractVideonode } from '../shared/extractors.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const MOVIE_MIRRORS = ['https://tv13.lk21official.cc', 'https://tv12.lk21official.cc'];
const SERIES_MIRRORS = ['https://tv1.nontondrama.vip', 'https://tv.nontondrama.vip', 'https://tv9.nontondrama.my'];
const DEFAULT_MOVIE_URL = MOVIE_MIRRORS[0];
const DEFAULT_SERIES_URL = SERIES_MIRRORS[0];
const DEFAULT_SEARCH_API = 'https://gudangvape.com';

async function probeMirror(mirrors) {
    for (const candidate of mirrors) {
        const redirected = await resolveRedirectUrl(candidate + '/');
        if (redirected) return redirected.replace(/\/+$/, '');
        try {
            const res = await fetch(candidate + '/', { method: 'HEAD' });
            if (res && res.status < 500) return candidate.replace(/\/+$/, '');
        } catch (_) {}
    }
    return mirrors[0];
}

async function resolveActiveOrigins() {
    const settings = getSettings();
    if (settings.baseUrl && String(settings.baseUrl).trim()) {
        const custom = String(settings.baseUrl).trim().replace(/\/+$/, '');
        return { movieOrigin: custom, seriesOrigin: custom };
    }

    const [movieOrigin, seriesOrigin] = await Promise.all([
        probeMirror(MOVIE_MIRRORS),
        probeMirror(SERIES_MIRRORS)
    ]);

    return { movieOrigin, seriesOrigin };
}

async function discoverSearchApi(seriesOrigin) {
    try {
        const html = await fetchText(seriesOrigin + '/', { headers: { Referer: seriesOrigin + '/' } });
        const match = html.match(/data-search_url=["']([^"']+)["']/i);
        if (match && match[1]) return match[1].replace(/\/+$/, '');
    } catch (_) {}
    return DEFAULT_SEARCH_API;
}

async function searchCandidates(query, movieOrigin, seriesOrigin) {
    const apiBase = await discoverSearchApi(seriesOrigin);
    try {
        const json = await fetchJson(`${apiBase}/search.php?s=${encodeURIComponent(query)}&page=1`, {
            headers: {
                Referer: seriesOrigin + '/',
                Origin: seriesOrigin
            }
        });
        const items = (json && json.data) || [];
        if (items.length > 0) {
            return items.map((item) => {
                const isSeries = String(item.type || '').toLowerCase() === 'series';
                const slug = String(item.slug || '').replace(/^\/+/, '');
                return {
                    title: item.title || slug,
                    year: item.year ? parseInt(item.year, 10) || null : extractYear(item.title),
                    isSeries,
                    url: `${isSeries ? seriesOrigin : movieOrigin}/${slug}`
                };
            });
        }
    } catch (_) {}

    // HTML fallback
    try {
        const html = await fetchText(`${seriesOrigin}/search?s=${encodeURIComponent(query)}`, {
            headers: { Referer: seriesOrigin + '/' }
        });
        const $ = cheerio.load(html);
        const results = [];
        $('article').each((_, el) => {
            const link = $(el).find('a[itemprop="url"], figure a, a').first();
            const href = link.attr('href');
            if (!href || href.startsWith('#')) return;
            const title =
                $(el).find('h3.poster-title, [itemprop="name"], h3').first().text().trim() ||
                link.attr('title') ||
                '';
            const isSeries = $(el).find('span.episode').length > 0 || href.includes('nontondrama');
            results.push({
                title,
                year: extractYear($(el).find('span.year, [itemprop="datePublished"]').text() || title),
                isSeries,
                url: normalizeUrl(href, isSeries ? seriesOrigin : movieOrigin)
            });
        });
        return results;
    } catch (_) {
        return [];
    }
}

function resolveSeriesEpisodeUrl(html, season, episode, seriesOrigin) {
    const $ = cheerio.load(html);
    const seasonDataRaw = $('script#season-data').html() || $('script#season-data').text();
    if (!seasonDataRaw) return null;

    try {
        const seasonsJson = JSON.parse(seasonDataRaw);
        const seasonKey = String(season || 1);
        const list = seasonsJson[seasonKey] || seasonsJson[Number(seasonKey)] || [];
        const targetEp = Number(episode || 1);
        const found = list.find((ep) => Number(ep.episode_no || ep.episode) === targetEp);
        if (found && found.slug) {
            return `${seriesOrigin}/${String(found.slug).replace(/^\/+/, '')}`;
        }
    } catch (_) {}
    return null;
}

function collectPlayerUrls(html) {
    const $ = cheerio.load(html);
    const players = [];

    $('#player-list li a').each((_, el) => {
        const url = $(el).attr('data-url') || $(el).attr('href');
        const server = $(el).attr('data-server') || $(el).text().trim() || '';
        if (url && /^https?:\/\//i.test(url)) {
            players.push({ server, url });
        }
    });

    if (players.length === 0) {
        const iframeSrc =
            $('iframe#main-player').attr('src') ||
            $('iframe[src*="videonode"]').attr('src');
        if (iframeSrc) players.push({ server: 'Main', url: normalizeUrl(iframeSrc, 'https://videonode.de') });
    }

    // Prioritize PlayCDN (p2p) and HydraX/Abyss
    return players.sort((a, b) => {
        const score = (p) => (/hydrax/i.test(p.url) || /hydrax/i.test(p.server) ? 2 : /p2p/i.test(p.url) ? 1 : 0);
        return score(b) - score(a);
    });
}

async function getStreams(tmdbId, mediaType, season, episode) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];

        const { movieOrigin, seriesOrigin } = await resolveActiveOrigins();
        const wantSeries = meta.mediaType === 'tv';

        let bestMatch = null;
        let bestScore = 0;

        for (const query of meta.titles.slice(0, 2)) {
            const candidates = await searchCandidates(query, movieOrigin, seriesOrigin);
            for (const cand of candidates) {
                if (cand.isSeries !== wantSeries) continue;
                const score = scoreCandidate(cand.title, meta.titles, meta.year, cand.year);
                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = cand;
                }
            }
            if (bestScore >= 0.85) break;
        }

        if (!bestMatch || bestScore < 0.55) return [];

        let targetUrl = bestMatch.url;
        const referer = wantSeries ? `${seriesOrigin}/` : `${movieOrigin}/`;

        if (wantSeries) {
            const seriesHtml = await fetchText(bestMatch.url, { headers: { Referer: referer } });
            const epUrl = resolveSeriesEpisodeUrl(seriesHtml, season, episode, seriesOrigin);
            if (!epUrl) return [];
            targetUrl = epUrl;
        }

        const pageHtml = await fetchText(targetUrl, { headers: { Referer: referer } });
        const players = collectPlayerUrls(pageHtml);
        if (players.length === 0) return [];

        const extractedResults = await Promise.allSettled(
            players.slice(0, 4).map((p) => extractVideonode(p.url))
        );

        const rawStreams = [];
        for (const res of extractedResults) {
            if (res.status === 'fulfilled' && res.value && Array.isArray(res.value.streams)) {
                rawStreams.push(...res.value.streams);
            }
        }

        const displayTitle = wantSeries
            ? `${meta.title} S${String(season || 1).padStart(2, '0')}E${String(episode || 1).padStart(2, '0')}`
            : meta.title;

        return await finalizeNuvioStreams('LK21', displayTitle, rawStreams, meta, season, episode);
    } catch (err) {
        console.error('[LK21] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_MOVIE_URL);
}

module.exports = { getStreams, onSettings };
