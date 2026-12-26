/**
 * TokusatsuIndo Nuvio Provider (Tokusatsu Series & Movies - Sub Indo)
 */

import cheerio from 'cheerio-without-node-native';
import { fetchText, normalizeUrl, extractOrigin } from '../shared/http.js';
import { resolveMediaMeta } from '../shared/tmdb.js';
import { scoreCandidate, pickSearchQueries } from '../shared/titleMatch.js';
import { decodeBase64String } from '../shared/subtitles.js';
import { extractGenericEmbed, extractGoogleDriveUrl } from '../shared/extractors.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://www.tokusatsuindo.com';

function getBaseUrl() {
    const settings = getSettings();
    const custom = settings.baseUrl && String(settings.baseUrl).trim();
    return (custom || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

async function searchTokusatsu(query, baseUrl) {
    const html = await fetchText(`${baseUrl}/?s=${encodeURIComponent(query)}`, {
        headers: { Referer: `${baseUrl}/` }
    });
    const $ = cheerio.load(html);
    const seen = new Set();
    const results = [];

    $('article').each((_, el) => {
        const headingA = $(el).find('h2 a[href], h3 a[href], .entry-title a[href]').first();
        const fallbackA = $(el).find('a[href]').first();
        const a = headingA.length ? headingA : fallbackA;
        const href = a.attr('href');
        if (!href || href.startsWith('#')) return;
        const fullUrl = normalizeUrl(href, baseUrl);
        if (seen.has(fullUrl)) return;
        seen.add(fullUrl);

        let title = (
            headingA.text().trim() ||
            $(el).find('h2, h3, .entry-title').first().text().trim() ||
            a.attr('title') ||
            fallbackA.attr('title') ||
            ''
        ).replace(/\s+/g, ' ').trim();
        if (!title) {
            const slug = fullUrl.replace(/\/+$/, '').split('/').pop() || '';
            title = slug.replace(/-/g, ' ').trim();
        }
        if (!title) return;
        results.push({ title, url: fullUrl });
    });

    return results;
}

async function extractTokusatsuPlayer(xUrl, refererUrl) {
    try {
        const origin = extractOrigin(xUrl);
        const outerHtml = await fetchText(xUrl, { headers: { Referer: refererUrl } });
        const innerMatch =
            outerHtml.match(/src=["']([^"']*\/p\/\?[^"']+)["']/i) ||
            outerHtml.match(/<iframe[^>]+src=["']([^"']+)["']/i);
        if (!innerMatch || !innerMatch[1]) return [];

        const innerUrl = normalizeUrl(innerMatch[1].replace(/&amp;/g, '&'), origin);
        const innerHtml = await fetchText(innerUrl, { headers: { Referer: `${origin}/` } });

        const streams = [];
        const seen = new Set();

        const proxyMatches = [...innerHtml.matchAll(/https?:\/\/[^"'\s<>]*\/stream\.php\?t=[^"'\s<>]+/gi)];
        for (const m of proxyMatches) {
            const u = m[0].replace(/&amp;/g, '&');
            if (seen.has(u)) continue;
            seen.add(u);
            streams.push({
                url: u,
                quality: '720p',
                serverLabel: 'Tokusatsu Direct',
                headers: { Referer: `${origin}/` },
                subtitles: []
            });
        }

        const gdMatches = [...innerHtml.matchAll(/https?:\/\/drive\.google\.com\/file\/d\/[a-zA-Z0-9_-]+/gi)];
        for (const m of gdMatches) {
            const gd = extractGoogleDriveUrl(m[0]);
            if (gd && !seen.has(gd)) {
                seen.add(gd);
                streams.push({
                    url: gd,
                    quality: '720p',
                    serverLabel: 'Google Drive',
                    headers: {},
                    subtitles: []
                });
            }
        }

        return streams;
    } catch (_) {
        return [];
    }
}

function extractEmbedUrlsFromPage(html, baseUrl) {
    const urls = [];
    const seen = new Set();
    const add = (u) => {
        const norm = normalizeUrl(String(u || '').replace(/&amp;/g, '&'), baseUrl);
        if (!/^https?:\/\//i.test(norm) || seen.has(norm)) return;
        seen.add(norm);
        urls.push(norm);
    };

    const dataEmbedMatches = [...html.matchAll(/data-embed=["']([A-Za-z0-9+/=]+)["']/gi)];
    for (const m of dataEmbedMatches) {
        try {
            const decoded = decodeBase64String(m[1]);
            const srcMatch = decoded.match(/src=["']([^"']+)["']/i);
            if (srcMatch && srcMatch[1]) add(srcMatch[1]);
        } catch (_) {}
    }

    const $ = cheerio.load(html);
    $('iframe[src]').each((_, el) => {
        const src = $(el).attr('src');
        if (src && !/ads|doubleclick|facebook|twitter/i.test(src)) add(src);
    });

    return urls;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];

        // Skip non-Japanese / non-tokusatsu titles immediately to avoid wasted searches
        const isJpOrigin =
            meta.originalLanguage === 'ja' ||
            (Array.isArray(meta.originCountries) && meta.originCountries.includes('JP'));
        const isTokuTitle =
            /kamen\s*rider|super\s*sentai|ultraman|garo|metal\s*hero|tokusatsu|power\s*rangers|godzilla|gavan|sharivan|shaider|jiban|winspector|solbrain|kikaider|inazuman|masked\s*rider|sentai/i.test(
                meta.title
            );
        if (!isJpOrigin && !isTokuTitle) return [];

        const baseUrl = getBaseUrl();
        const sNum = Number(season || 1);
        const epNum = Number(episode || 1);
        const baseTitles = pickSearchQueries(meta.titles || [meta.title], 3);

        // Quick relevance guard: TokusatsuIndo specializes in tokusatsu & Japanese superhero shows/movies
        const queries = [];
        for (const t of baseTitles) {
            if (meta.mediaType === 'tv') {
                queries.push({ query: `${t} episode ${epNum}`, targets: [`${t} episode ${epNum}`, t], directEp: true });
            }
            queries.push({ query: t, targets: baseTitles, directEp: false });
        }

        let targetPageUrl = null;
        let bestScore = 0;

        for (const plan of queries) {
            try {
                const candidates = await searchTokusatsu(plan.query, baseUrl);
                for (const cand of candidates) {
                    const hasEpNum = new RegExp(`episode\\s*0?${epNum}\\b`, 'i').test(cand.title) ||
                        new RegExp(`episode-0?${epNum}\\b`, 'i').test(cand.url);
                    let score = scoreCandidate(
                        cand.title.replace(/\s*episode\s*\d+.*$/i, '').replace(/\s*sub\s*indonesia.*$/i, ''),
                        baseTitles,
                        meta.year,
                        null
                    );
                    if (meta.mediaType === 'tv' && hasEpNum) score += 0.25;
                    if (score > bestScore) {
                        bestScore = score;
                        targetPageUrl = cand.url;
                    }
                }
            } catch (_) {}
            if (bestScore >= 0.85) break;
        }

        if (!targetPageUrl || bestScore < 0.62) return [];

        let pageHtml = await fetchText(targetPageUrl, { headers: { Referer: `${baseUrl}/` } });
        let embeds = extractEmbedUrlsFromPage(pageHtml, baseUrl);

        // If landed on series index page, locate specific episode link
        if (embeds.length === 0 && meta.mediaType === 'tv') {
            const $ = cheerio.load(pageHtml);
            let epLink = null;
            $('a[href]').each((_, el) => {
                if (epLink) return;
                const href = $(el).attr('href') || '';
                const text = $(el).text().trim();
                const re = new RegExp(`(?:episode|eps?)[\\s-]*0?${epNum}(?:\\b|-)`, 'i');
                if (re.test(href) || re.test(text)) {
                    epLink = normalizeUrl(href, baseUrl);
                }
            });
            if (epLink) {
                targetPageUrl = epLink;
                pageHtml = await fetchText(targetPageUrl, { headers: { Referer: `${baseUrl}/` } });
                embeds = extractEmbedUrlsFromPage(pageHtml, baseUrl);
            }
        }

        if (embeds.length === 0) return [];

        const jobs = embeds.slice(0, 6).map((src) => {
            if (/player\.tokusatsuindo\.com/i.test(src)) {
                return extractTokusatsuPlayer(src, targetPageUrl);
            }
            return extractGenericEmbed(src, targetPageUrl, 'Tokusatsu');
        });

        const settled = await Promise.allSettled(jobs);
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

        return await finalizeNuvioStreams('TokusatsuIndo', displayTitle, rawStreams, meta, season, episode, {
            includeOpenSubtitles: false
        });
    } catch (err) {
        console.error('[TokusatsuIndo] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_BASE_URL, { defaultOpenSubtitles: false });
}

module.exports = { getStreams, onSettings };
