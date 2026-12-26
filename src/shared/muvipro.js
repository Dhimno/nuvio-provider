/**
 * Shared WordPress MuviPro engine for Indonesian Film & Series sites
 * (DutaMovie, Savefilm, Ngefilm, Indomax, BlurayUFR).
 */

import cheerio from 'cheerio-without-node-native';
import { fetchText, fetchJson, normalizeUrl } from './http.js';
import { resolveMediaMeta } from './tmdb.js';
import { scoreCandidate, extractYear, pickSearchQueries } from './titleMatch.js';
import { extractAbyss, extractByse, extractPackedEmbed, extractVoe } from './extractors.js';
import { fetchOpenSubtitlesIndo } from './subtitles.js';
import { finalizeNuvioStreams } from './streams.js';
import { getSettings } from './settings.js';

const CLOUDX_DOMAINS_URL = 'https://raw.githubusercontent.com/Asm0d3usX/CloudX/builds/Website.json';
const PACKED_HOSTS_RE = /dingtezuni|movearnpre|dintezuvio|mivalyo|ryderjet|morencius|bingezove|smoothpre|hglink|ghbrisk|dhcplay|streamwish|playerwish/i;

let cloudxCache = null;
let cloudxCacheAt = 0;
const CLOUDX_TTL_MS = 10 * 60 * 1000;

export async function resolveMuviProBaseUrl(defaultUrl, cloudxKey = null) {
    const settings = getSettings();
    if (settings.baseUrl && String(settings.baseUrl).trim()) {
        return String(settings.baseUrl).trim().replace(/\/+$/, '');
    }

    if (cloudxKey) {
        try {
            const now = Date.now();
            if (!cloudxCache || now - cloudxCacheAt >= CLOUDX_TTL_MS) {
                const json = await fetchJson(CLOUDX_DOMAINS_URL, { timeoutMs: 3000 });
                if (json && typeof json === 'object') {
                    cloudxCache = json;
                    cloudxCacheAt = now;
                }
            }
            const arr = cloudxCache && cloudxCache[cloudxKey];
            const dynamicUrl = Array.isArray(arr) ? arr[0] : arr;
            if (dynamicUrl && /^https?:\/\//i.test(dynamicUrl)) {
                return String(dynamicUrl).replace(/\/+$/, '');
            }
        } catch (_) {}
    }

    return String(defaultUrl).replace(/\/+$/, '');
}

async function searchMuviPro(query, baseUrl) {
    const seen = new Set();
    const results = [];
    const primaryUrl = `${baseUrl}/?s=${encodeURIComponent(query)}&post_type[]=post&post_type[]=tv`;
    const fallbackUrl = `${baseUrl}/?s=${encodeURIComponent(query)}`;

    let html = '';
    try {
        html = await fetchText(primaryUrl, { timeoutMs: 6000, headers: { Referer: `${baseUrl}/` } });
    } catch (_) {
        try {
            html = await fetchText(fallbackUrl, { timeoutMs: 6000, headers: { Referer: `${baseUrl}/` } });
        } catch (__) {
            return results;
        }
    }

    if (!html || /One moment, please|Just a moment|cf-chl/i.test(html)) {
        return results;
    }

    const $ = cheerio.load(html);
    $('article.item-infinite, article.item, article').each((_, el) => {
        const a = $(el).find('h2.entry-title a, .entry-title a, .content-thumbnail a, a[href]').first();
        const href = a.attr('href');
        if (!href || href.startsWith('#')) return;
        const fullUrl = normalizeUrl(href, baseUrl);
        if (seen.has(fullUrl)) return;
        seen.add(fullUrl);

        const title =
            $(el).find('h2.entry-title a, .entry-title a').first().text().trim() ||
            a.attr('title') ||
            '';
        if (!title) return;

        const isSeries =
            fullUrl.includes('/tv/') ||
            fullUrl.includes('/eps/') ||
            $(el).find('.gmr-numbeps').length > 0 ||
            /\bSeason\s*\d+\b/i.test(title);

        results.push({
            title,
            year: extractYear(title),
            isSeries,
            url: fullUrl
        });
    });

    return results;
}

function findEpisodeUrl(seriesHtml, targetSeason, targetEpisode, baseUrl) {
    const $ = cheerio.load(seriesHtml);
    const episodes = [];

    $('.gmr-listseries a[href*="/eps/"], .gmr-listseries a[href], .episodelist a[href]').each((idx, el) => {
        const href = $(el).attr('href');
        if (!href || href.startsWith('#') || href.endsWith('/#')) return;
        const text = $(el).text().trim();
        if (/lihat\s+semua\s+episode/i.test(text)) return;

        const seMatch = text.match(/S(\d+)\s*Eps?\s*(\d+)/i);
        const epMatch = text.match(/Eps(?:isode)?\s*(\d+)/i);
        const urlMatch = href.match(/season-(\d+)-episode-(\d+)/i) || href.match(/episode-(\d+)/i);

        const seasonNum = seMatch
            ? parseInt(seMatch[1], 10)
            : urlMatch && urlMatch[2]
            ? parseInt(urlMatch[1], 10)
            : null;
        const epNum = seMatch
            ? parseInt(seMatch[2], 10)
            : epMatch
            ? parseInt(epMatch[1], 10)
            : urlMatch
            ? parseInt(urlMatch[2] || urlMatch[1], 10)
            : idx + 1;

        episodes.push({
            seasonNum,
            epNum,
            url: normalizeUrl(href, baseUrl)
        });
    });

    const sNum = Number(targetSeason || 1);
    const eNum = Number(targetEpisode || 1);

    const exactBoth = episodes.find((x) => x.seasonNum === sNum && x.epNum === eNum);
    if (exactBoth) return exactBoth.url;

    const exactEp = episodes.find((x) => x.epNum === eNum);
    if (exactEp) return exactEp.url;

    return null;
}

async function collectIframeUrls(pageUrl, baseUrl) {
    const html = await fetchText(pageUrl, { headers: { Referer: `${baseUrl}/` } });
    if (!html || /One moment, please|Just a moment|cf-chl/i.test(html)) {
        return [];
    }

    const $ = cheerio.load(html);
    const iframeUrls = new Set();

    const extractFramesFromDoc = ($doc) => {
        $doc('div.gmr-embed-responsive iframe, .player-embed iframe, #player iframe').each((_, el) => {
            const src = $doc(el).attr('data-litespeed-src') || $doc(el).attr('src');
            if (src && !src.startsWith('about:') && !src.startsWith('javascript:')) {
                iframeUrls.add(normalizeUrl(src, baseUrl));
            }
        });
    };

    extractFramesFromDoc($);

    // Fetch additional player tabs (?player=2, ?player=3, ...)
    const tabUrls = new Set();
    $('ul.muvipro-player-tabs a[href]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href || href.startsWith('#')) return;
        const resolved = normalizeUrl(href, baseUrl);
        if (resolved !== pageUrl) tabUrls.add(resolved);
    });

    if (tabUrls.size > 0) {
        const tabPages = await Promise.allSettled(
            [...tabUrls].slice(0, 3).map((u) => fetchText(u, { timeoutMs: 5000, headers: { Referer: pageUrl } }))
        );
        for (const res of tabPages) {
            if (res.status === 'fulfilled' && res.value) {
                extractFramesFromDoc(cheerio.load(res.value));
            }
        }
    }

    return [...iframeUrls];
}

async function extractFromIframes(iframes, pageUrl) {
    const jobs = iframes.map((src) => {
        if (/abyssplayer|playhydrax|hydrax|abyss\.to|superplayer\.my\.id/i.test(src)) {
            return extractAbyss(src, pageUrl).then((r) => r.streams);
        }
        if (/voe\.sx|voe\./i.test(src)) {
            return extractVoe(src, pageUrl);
        }
        if (/byse/i.test(src)) {
            return extractByse(src);
        }
        if (PACKED_HOSTS_RE.test(src)) {
            const hostMatch = src.match(/^https?:\/\/(?:[^.]+\.)?([^./]+)\./i);
            const hostLabel = hostMatch ? hostMatch[1] : 'Embed';
            return extractPackedEmbed(src, pageUrl, hostLabel);
        }
        return Promise.resolve([]);
    });

    if (jobs.length === 0) return [];

    // Return early shortly after the first stream arrives so slow external decryptors don't stall Nuvio
    return await new Promise((resolve) => {
        const rawStreams = [];
        let pending = jobs.length;
        let resolved = false;
        let graceTimer = null;

        const finish = () => {
            if (resolved) return;
            resolved = true;
            if (graceTimer) clearTimeout(graceTimer);
            resolve(rawStreams);
        };

        jobs.forEach((p) => {
            Promise.resolve(p)
                .then((val) => {
                    if (Array.isArray(val) && val.length > 0) {
                        rawStreams.push(...val);
                        if (!graceTimer && pending > 1) {
                            graceTimer = setTimeout(finish, 2500);
                        }
                    }
                })
                .catch(() => {})
                .finally(() => {
                    pending -= 1;
                    if (pending <= 0) finish();
                });
        });
    });
}

export async function runMuviProProvider({ providerName, defaultUrl, cloudxKey = null }, tmdbId, mediaType, season, episode) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];

        const openSubsPromise = meta.imdbId
            ? fetchOpenSubtitlesIndo(meta.imdbId, meta.mediaType, season, episode).catch(() => [])
            : Promise.resolve([]);

        const baseUrl = await resolveMuviProBaseUrl(defaultUrl, cloudxKey);
        const wantSeries = meta.mediaType === 'tv';
        const sNum = Number(season || 1);

        const targetTitles = wantSeries
            ? [`${meta.title} Season ${sNum}`, ...meta.titles]
            : meta.titles;

        const queries = pickSearchQueries(meta.titles || [meta.title], 2);
        let bestMatch = null;
        let bestScore = 0;

        for (const query of queries) {
            const candidates = await searchMuviPro(query, baseUrl);
            for (const cand of candidates) {
                if (wantSeries && !cand.isSeries && !/\bSeason\b/i.test(cand.title)) continue;
                if (!wantSeries && cand.isSeries) continue;

                let score = scoreCandidate(cand.title, targetTitles, meta.year, cand.year);
                if (wantSeries) {
                    if (new RegExp(`Season\\s*${sNum}\\b`, 'i').test(cand.title)) {
                        score += 0.25;
                    }
                    if (cand.url.includes('/tv/')) {
                        score += 0.12;
                    } else if (cand.url.includes('/eps/')) {
                        const epNum = Number(episode || 1);
                        const matchEp =
                            new RegExp(`episode[\\s-]*0?${epNum}(?:\\b|[^0-9])`, 'i').test(cand.url) ||
                            new RegExp(`Episode\\s*0?${epNum}\\b`, 'i').test(cand.title);
                        score += matchEp ? 0.2 : -0.15;
                    }
                }
                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = cand;
                }
            }
            if (bestScore >= 0.85 || candidates.length === 0) break;
        }

        if (!bestMatch || bestScore < 0.55) return [];

        let targetUrl = bestMatch.url;
        if (wantSeries && !bestMatch.url.includes('/eps/')) {
            const seriesHtml = await fetchText(bestMatch.url, { timeoutMs: 6000, headers: { Referer: `${baseUrl}/` } });
            const epUrl = findEpisodeUrl(seriesHtml, season, episode, baseUrl);
            if (!epUrl) return [];
            targetUrl = epUrl;
        }

        const iframes = await collectIframeUrls(targetUrl, baseUrl);
        if (iframes.length === 0) return [];

        const rawStreams = await extractFromIframes(iframes, targetUrl);
        const displayTitle = wantSeries
            ? `${meta.title} S${String(sNum).padStart(2, '0')}E${String(episode || 1).padStart(2, '0')}`
            : meta.title;

        return await finalizeNuvioStreams(providerName, displayTitle, rawStreams, meta, season, episode, {
            openSubsPromise
        });
    } catch (err) {
        console.error(`[${providerName}] Error:`, err.message);
        return [];
    }
}
