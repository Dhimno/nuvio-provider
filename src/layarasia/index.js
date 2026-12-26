/**
 * LayarAsia Nuvio Provider (Drakor, Drachin, Asian Drama & Movies - Sub Indo)
 */

import cheerio from 'cheerio-without-node-native';
import { fetchText, normalizeUrl } from '../shared/http.js';
import { resolveMediaMeta } from '../shared/tmdb.js';
import { scoreCandidate, extractYear } from '../shared/titleMatch.js';
import { extractAbyss, extractByse } from '../shared/extractors.js';
import { decodeBase64String } from '../shared/subtitles.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://server-1.layar.asia';

function getBaseUrl() {
    const settings = getSettings();
    const custom = settings.baseUrl && String(settings.baseUrl).trim();
    return (custom || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

async function searchLayarAsia(query, baseUrl) {
    const html = await fetchText(`${baseUrl}/?s=${encodeURIComponent(query)}`, {
        headers: { Referer: `${baseUrl}/` }
    });
    const $ = cheerio.load(html);
    const results = [];
    const seen = new Set();

    $('article.bs, .listupd article, article').each((_, el) => {
        const a = $(el).find('a').first();
        const href = a.attr('href');
        if (!href || seen.has(href) || href.includes('/cdn-cgi/')) return;
        seen.add(href);

        const title =
            a.attr('title') ||
            $(el).find('.tt h2, h2, h3').first().text().trim() ||
            $(el).find('.tt').first().text().trim() ||
            '';
        if (!title) return;

        results.push({
            title,
            year: extractYear(title),
            url: normalizeUrl(href, baseUrl)
        });
    });

    return results;
}

function decodeMirrorOption(valStr) {
    const trimmed = String(valStr || '').trim();
    if (!trimmed) return null;

    const direct = trimmed.match(/src\s*=\s*["']([^"']+)["']/i)?.[1];
    if (direct) return direct;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;

    try {
        const decoded = decodeBase64String(trimmed);
        const m = decoded.match(/src\s*=\s*["']([^"']+)["']/i)?.[1];
        if (m) return m.trim();
        if (/^https?:\/\//i.test(decoded.trim())) return decoded.trim();
    } catch (_) {}
    return null;
}

function collectEmbeds(html, baseUrl) {
    const $ = cheerio.load(html);
    const embeds = new Set();

    $('#embed_holder iframe, #pembed iframe, .player-embed iframe').each((_, el) => {
        const src = $(el).attr('src');
        if (src && !src.startsWith('about:') && !src.startsWith('javascript:')) {
            embeds.add(normalizeUrl(src, baseUrl));
        }
    });

    $('select.mirror option, select[name="mirror"] option').each((_, el) => {
        const val = $(el).attr('value');
        const decoded = decodeMirrorOption(val);
        if (decoded) embeds.add(normalizeUrl(decoded, baseUrl));
    });

    return [...embeds];
}

function findEpisodeUrl(seriesHtml, episodeNum, baseUrl) {
    const $ = cheerio.load(seriesHtml);
    const targetEp = Number(episodeNum || 1);
    const epLinks = [];

    $('.eplister li a, .episodelst li a, ul.clstyle li a').each((_, el) => {
        const href = $(el).attr('href');
        if (!href) return;
        const text = $(el).text().trim();
        const m =
            text.match(/(?:Episode|Ep)\s*(\d+)/i) ||
            href.match(/-episode-(\d+)/i) ||
            href.match(/\/(\d+)\/?$/);
        const ep = m ? parseInt(m[1], 10) : null;
        epLinks.push({ ep, url: normalizeUrl(href, baseUrl) });
    });

    const exact = epLinks.find((x) => x.ep === targetEp);
    if (exact) return exact.url;
    if (epLinks.length === 1 && targetEp === 1) return epLinks[0].url;
    return null;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];

        // Skip non-Asian titles immediately to avoid wasted requests on Hollywood movies/shows
        const asianCountries = new Set(['KR', 'CN', 'TW', 'HK', 'JP', 'TH', 'ID', 'PH', 'MY', 'VN', 'SG']);
        const asianLangs = new Set(['ko', 'zh', 'ja', 'th', 'id', 'tl', 'ms', 'vi', 'cn']);
        const isAsian =
            asianLangs.has(String(meta.originalLanguage || '').toLowerCase()) ||
            (Array.isArray(meta.originCountries) && meta.originCountries.some((c) => asianCountries.has(c)));
        if (!isAsian) return [];

        const baseUrl = getBaseUrl();
        const wantSeries = meta.mediaType === 'tv';

        let bestMatch = null;
        let bestScore = 0;

        for (const query of meta.titles.slice(0, 2)) {
            const candidates = await searchLayarAsia(query, baseUrl);
            for (const cand of candidates) {
                const score = scoreCandidate(cand.title, meta.titles, meta.year, cand.year);
                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = cand;
                }
            }
            if (bestScore >= 0.85) break;
        }

        if (!bestMatch || bestScore < 0.55) return [];

        let targetHtml = await fetchText(bestMatch.url, { headers: { Referer: `${baseUrl}/` } });
        let targetUrl = bestMatch.url;

        if (wantSeries) {
            // If search result points to an episode page, resolve its parent series page first
            if (!bestMatch.url.includes('/series/')) {
                const $ep = cheerio.load(targetHtml);
                const seriesHref = $ep('.ts-breadcrumb a[href*="/series/"], .nvs.nvsc a[href*="/series/"], a[href*="/series/"]').first().attr('href');
                if (seriesHref) {
                    const parentUrl = normalizeUrl(seriesHref, baseUrl);
                    const parentHtml = await fetchText(parentUrl, { headers: { Referer: targetUrl } });
                    if (findEpisodeUrl(parentHtml, episode, baseUrl)) {
                        targetHtml = parentHtml;
                    }
                }
            }
            const epUrl = findEpisodeUrl(targetHtml, episode, baseUrl);
            if (epUrl) {
                targetUrl = epUrl;
                targetHtml = await fetchText(epUrl, { headers: { Referer: bestMatch.url } });
            }
        } else {
            // Single-episode / movie links sometimes sit inside .eplister
            const epUrl = findEpisodeUrl(targetHtml, 1, baseUrl);
            if (epUrl && !collectEmbeds(targetHtml, baseUrl).length) {
                targetUrl = epUrl;
                targetHtml = await fetchText(epUrl, { headers: { Referer: bestMatch.url } });
            }
        }

        const embeds = collectEmbeds(targetHtml, baseUrl);
        if (embeds.length === 0) return [];

        const extractors = embeds.map((embedUrl) => {
            if (/abyss|hydrax/i.test(embedUrl)) {
                return extractAbyss(embedUrl, targetUrl).then((r) => r.streams);
            }
            if (/byse/i.test(embedUrl)) {
                return extractByse(embedUrl);
            }
            return Promise.resolve([]);
        });

        const settled = await Promise.allSettled(extractors);
        const rawStreams = [];
        for (const res of settled) {
            if (res.status === 'fulfilled' && Array.isArray(res.value)) {
                rawStreams.push(...res.value);
            }
        }

        const displayTitle = wantSeries
            ? `${meta.title} S${String(season || 1).padStart(2, '0')}E${String(episode || 1).padStart(2, '0')}`
            : meta.title;

        return await finalizeNuvioStreams('LayarAsia', displayTitle, rawStreams, meta, season, episode);
    } catch (err) {
        console.error('[LayarAsia] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_BASE_URL);
}

module.exports = { getStreams, onSettings };
