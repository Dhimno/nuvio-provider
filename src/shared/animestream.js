/**
 * Shared WordPress AnimeStream engine for Indonesian Anime & Donghua sites
 * (Samehadaku, Oploverz, Anichin, Donghub).
 */

import cheerio from 'cheerio-without-node-native';
import { fetchText, normalizeUrl } from './http.js';
import { resolveMediaMeta, computeAbsoluteEpisode } from './tmdb.js';
import { scoreCandidate, parseQualityLabel, pickSearchQueries, foldDiacritics } from './titleMatch.js';
import { decodeBase64String } from './subtitles.js';
import { extractGenericEmbed } from './extractors.js';
import { finalizeNuvioStreams } from './streams.js';
import { getSettings } from './settings.js';

function resolveBaseUrl(defaultUrl) {
    const settings = getSettings();
    const custom = settings.baseUrl && String(settings.baseUrl).trim();
    return (custom || defaultUrl).replace(/\/+$/, '');
}

async function searchAnimeStream(query, baseUrl) {
    const html = await fetchText(`${baseUrl}/?s=${encodeURIComponent(query)}`, {
        headers: { Referer: `${baseUrl}/` }
    });
    const $ = cheerio.load(html);
    const seen = new Set();
    const results = [];

    $('div.listupd article.bs, div.bsx, article.bs').each((_, el) => {
        const a = $(el).find('a[href]').first();
        const href = a.attr('href');
        if (!href || href.startsWith('#')) return;
        const fullUrl = normalizeUrl(href, baseUrl);
        if (seen.has(fullUrl)) return;
        seen.add(fullUrl);

        let title =
            $(el).find('h2[itemprop="headline"], .entry-title').first().text().trim() ||
            a.attr('title') ||
            $(el).find('h2').first().text().trim() ||
            $(el).find('.tt').first().text().trim() ||
            '';
        title = title
            .replace(/\s*Subtitle Indonesia.*$/i, '')
            .replace(/\s*Sub Indo.*$/i, '')
            .replace(/\s+/g, ' ')
            .trim();
        if (!title) return;

        results.push({ title, url: fullUrl });
    });

    return results;
}

function findAnimeStreamEpisodeUrl(seriesHtml, targetEp, baseUrl) {
    const $ = cheerio.load(seriesHtml);
    const episodes = [];
    const seen = new Set();

    $('.eplister ul li a[href], .episodelist ul li a[href], .bixbox.bxcl a[href]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href || href.startsWith('#')) return;
        const fullUrl = normalizeUrl(href, baseUrl);
        if (seen.has(fullUrl)) return;
        seen.add(fullUrl);

        const numText = $(el).find('.epl-num').first().text().trim();
        const fullText = $(el).text().trim();
        const m =
            numText.match(/(\d+)/) ||
            fullText.match(/Episode\s*(\d+)/i) ||
            href.match(/episode-(\d+)/i);
        const epNum = m ? parseInt(m[1], 10) : null;
        episodes.push({ epNum, url: fullUrl });
    });

    if (episodes.length === 0) {
        // Fallback: scan any anchor containing episode-N
        $('a[href*="episode-"]').each((_, el) => {
            const href = $(el).attr('href');
            if (!href) return;
            const fullUrl = normalizeUrl(href, baseUrl);
            if (seen.has(fullUrl)) return;
            seen.add(fullUrl);
            const m = href.match(/episode-(\d+)/i);
            episodes.push({ epNum: m ? parseInt(m[1], 10) : null, url: fullUrl });
        });
    }

    const exact = episodes.find((e) => e.epNum === targetEp);
    if (exact) return exact.url;
    if (episodes.length === 1 && targetEp === 1) return episodes[0].url;
    return null;
}

function extractIframeFromMaybeBase64(val, baseUrl) {
    const trimmed = String(val || '').trim();
    if (!trimmed || trimmed.length < 8) return null;
    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('//')) {
        return normalizeUrl(trimmed, baseUrl);
    }
    let decoded = trimmed;
    if (/^[A-Za-z0-9+/=_-]+$/.test(trimmed)) {
        try {
            decoded = decodeBase64String(trimmed);
        } catch (_) {}
    }
    const iframeMatch = decoded.match(/src=["']([^"']+)["']/i);
    if (iframeMatch && iframeMatch[1]) {
        return normalizeUrl(iframeMatch[1].replace(/&amp;/g, '&'), baseUrl);
    }
    if (/^https?:\/\//i.test(decoded)) {
        return decoded.trim();
    }
    return null;
}

function collectEpisodeTargets(epHtml, baseUrl) {
    const $ = cheerio.load(epHtml);
    const targets = [];
    const seen = new Set();

    const add = (url, label) => {
        if (!url) return;
        const norm = normalizeUrl(url, baseUrl);
        if (!/^https?:\/\//i.test(norm) || seen.has(norm)) return;
        seen.add(norm);
        targets.push({ url: norm, label: label || '' });
    };

    $('#pembed iframe, #embed_holder iframe, .player-embed iframe, .video-content iframe').each((_, el) => {
        add($(el).attr('data-litespeed-src') || $(el).attr('src'), 'Player');
    });

    const pembedDefault = $('#pembed').attr('data-default');
    if (pembedDefault) {
        const url = extractIframeFromMaybeBase64(pembedDefault, baseUrl);
        if (url) add(url, 'Default');
    }

    $('select.mirror option').each((_, el) => {
        const val = $(el).attr('value');
        const label = $(el).text().trim();
        const url = extractIframeFromMaybeBase64(val, baseUrl);
        if (url) add(url, label);
    });

    $('[data-em], [data-content]').each((_, el) => {
        const raw = $(el).attr('data-em') || $(el).attr('data-content');
        const label = $(el).text().trim();
        const url = extractIframeFromMaybeBase64(raw, baseUrl);
        if (url) add(url, label);
    });

    $('button.dsu-server').each((_, el) => {
        const label = $(el).text().trim();
        const dataUrl = $(el).attr('data-url');
        if (dataUrl) add(dataUrl, label);
        const dataEmbed = $(el).attr('data-embed');
        if (dataEmbed) {
            const url = extractIframeFromMaybeBase64(dataEmbed, baseUrl);
            if (url) add(url, label);
        }
    });

    // Direct download mirrors (PixelDrain, KrakenFiles, Google Drive)
    $('a[href]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href || !/pixeldrain\.com\/u\/|krakenfiles\.com\/view\/|drive\.google\.com\/file\/d\//i.test(href)) {
            return;
        }
        const text = $(el).text().trim();
        const rowText = $(el).parent().text().trim();
        const q = parseQualityLabel(`${rowText} ${text} ${href}`);
        add(href, q || text);
    });

    return targets;
}

function slugifyTitle(title) {
    return foldDiacritics(title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export async function runAnimeStreamProvider(
    { providerName, defaultUrl, requireAnimation = true, minScore = 0.62, tryDirectSlug = false },
    tmdbId,
    mediaType,
    season,
    episode
) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];
        if (requireAnimation && meta.isAnimation === false) return [];

        const baseUrl = resolveBaseUrl(defaultUrl);
        const sNum = Number(season || 1);
        const epNum = Number(episode || 1);
        const absEpNum = computeAbsoluteEpisode(meta, sNum, epNum);
        const baseTitles = pickSearchQueries(meta.titles || [meta.title], 5);

        const plans = [];
        for (const t of baseTitles) {
            if (meta.mediaType === 'tv' && sNum > 1) {
                plans.push({
                    query: `${t} Season ${sNum}`,
                    targets: [`${t} Season ${sNum}`, `${t} ${sNum}nd Season`, `${t} ${sNum}rd Season`, `${t} ${sNum}th Season`, `${t} S${sNum}`, t]
                });
            }
            plans.push({ query: t, targets: baseTitles });
        }

        let bestMatch = null;
        let bestScore = 0;

        for (const plan of plans) {
            try {
                const candidates = await searchAnimeStream(plan.query, baseUrl);
                for (const cand of candidates) {
                    let score = scoreCandidate(cand.title, plan.targets, meta.year, null);
                    if (meta.mediaType === 'tv') {
                        if (/\bmovie\b|\bova\b/i.test(cand.title)) {
                            score -= 0.35;
                        }
                        if (sNum > 1) {
                            const seasonRe = new RegExp(`(?:season\\s*${sNum}|\\b${sNum}(?:nd|rd|th)\\s*season|\\bS${sNum}\\b)`, 'i');
                            if (seasonRe.test(cand.title)) score += 0.25;
                        } else if (/(?:season\s*[2-9]|\b[2-9](?:nd|rd|th)\s*season|\bS[2-9]\b)/i.test(cand.title)) {
                            score -= 0.15;
                        }
                    }
                    if (score > bestScore) {
                        bestScore = score;
                        bestMatch = cand;
                    }
                }
            } catch (_) {}
            if (bestScore >= 0.88) break;
        }

        // Direct slug fallback (useful for long-running shows like Detective Conan where movies crowd page 1 of search)
        let preloadedSeriesHtml = null;
        if (tryDirectSlug && bestScore < 0.85) {
            const triedSlugs = new Set();
            for (const t of baseTitles.slice(0, 3)) {
                const slug = slugifyTitle(t);
                if (!slug || triedSlugs.has(slug)) continue;
                triedSlugs.add(slug);
                const candidateUrl = `${baseUrl}/anime/${slug}/`;
                try {
                    const html = await fetchText(candidateUrl, { headers: { Referer: `${baseUrl}/` } });
                    if (html && /episode-\d+/i.test(html)) {
                        bestMatch = { title: t, url: candidateUrl };
                        bestScore = 0.95;
                        preloadedSeriesHtml = html;
                        break;
                    }
                } catch (_) {}
            }
        }

        if (!bestMatch || bestScore < minScore) return [];

        let targetEpUrl = bestMatch.url;
        if (!/episode-\d+/i.test(bestMatch.url)) {
            const seriesHtml =
                preloadedSeriesHtml || (await fetchText(bestMatch.url, { headers: { Referer: `${baseUrl}/` } }));
            const isSeasonSpecific =
                sNum > 1 &&
                new RegExp(`(?:season\\s*${sNum}|\\b${sNum}(?:nd|rd|th)\\s*season|\\bS${sNum}\\b)`, 'i').test(
                    bestMatch.title
                );
            const preferredEp = !isSeasonSpecific && absEpNum !== epNum ? absEpNum : epNum;
            const foundEp =
                findAnimeStreamEpisodeUrl(seriesHtml, preferredEp, baseUrl) ||
                (preferredEp !== epNum ? findAnimeStreamEpisodeUrl(seriesHtml, epNum, baseUrl) : null);
            if (foundEp) {
                targetEpUrl = foundEp;
            } else if (meta.mediaType === 'tv') {
                return [];
            }
        }

        const epHtml = await fetchText(targetEpUrl, { headers: { Referer: bestMatch.url } });
        const targets = collectEpisodeTargets(epHtml, baseUrl);
        if (targets.length === 0) return [];

        const settled = await Promise.allSettled(
            targets.slice(0, 10).map((t) => extractGenericEmbed(t.url, targetEpUrl, t.label))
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

        return await finalizeNuvioStreams(providerName, displayTitle, rawStreams, meta, season, episode, {
            includeOpenSubtitles: false
        });
    } catch (err) {
        console.error(`[${providerName}] Error:`, err.message);
        return [];
    }
}
