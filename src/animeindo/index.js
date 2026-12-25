/**
 * AnimeIndo Nuvio Provider (Anime TV & Movie - Sub Indo)
 */

import cheerio from 'cheerio-without-node-native';
import { fetchText, normalizeUrl } from '../shared/http.js';
import { resolveMediaMeta, computeAbsoluteEpisode } from '../shared/tmdb.js';
import { scoreCandidate, pickSearchQueries } from '../shared/titleMatch.js';
import { extractGenericEmbed } from '../shared/extractors.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://anime-indo.lol';

function getBaseUrl() {
    const settings = getSettings();
    const custom = settings.baseUrl && String(settings.baseUrl).trim();
    return (custom || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

async function searchAnimeIndo(query, baseUrl) {
    const html = await fetchText(`${baseUrl}/search.php?q=${encodeURIComponent(query)}`, {
        headers: { Referer: `${baseUrl}/` }
    });
    const $ = cheerio.load(html);
    const seen = new Set();
    const results = [];

    $('table.otable').each((_, table) => {
        const link = $(table).find('td.videsc a[href]').first();
        const fallback = $(table).find('td.vithumb a[href]').first();
        const a = link.length ? link : fallback;
        const href = a.attr('href');
        if (!href) return;
        const fullUrl = normalizeUrl(href, baseUrl);
        if (seen.has(fullUrl)) return;
        seen.add(fullUrl);

        const title = (link.text().trim() || a.attr('title') || '').replace(/\s+/g, ' ').trim();
        if (!title) return;
        results.push({ title, url: fullUrl });
    });

    if (results.length === 0) {
        $('a[href*="/anime/"]').each((_, el) => {
            const href = $(el).attr('href');
            const title = ($(el).text().trim() || $(el).attr('title') || '').replace(/\s+/g, ' ').trim();
            if (!href || !title) return;
            const fullUrl = normalizeUrl(href, baseUrl);
            if (seen.has(fullUrl)) return;
            seen.add(fullUrl);
            results.push({ title, url: fullUrl });
        });
    }

    return results;
}

function findEpisodeUrl(animeHtml, targetEp, baseUrl) {
    const $ = cheerio.load(animeHtml);
    const episodes = [];
    const seen = new Set();

    $('.ep a[href], .list-episode a[href], a[href*="-episode-"]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href || href.startsWith('#')) return;
        const fullUrl = normalizeUrl(href, baseUrl);
        if (seen.has(fullUrl)) return;
        seen.add(fullUrl);

        const text = $(el).text().trim();
        const m = href.match(/episode-(\d+)/i) || text.match(/(?:Episode|Eps?\.?)\s*(\d+)/i) || text.match(/^(\d+)$/);
        const epNum = m ? parseInt(m[1], 10) : null;
        episodes.push({ epNum, url: fullUrl });
    });

    const exact = episodes.find((e) => e.epNum === targetEp);
    if (exact) return exact.url;
    if (episodes.length === 1 && targetEp === 1) return episodes[0].url;
    return null;
}

async function getStreams(tmdbId, mediaType, season, episode) {
    try {
        const meta = await resolveMediaMeta(tmdbId, mediaType);
        if (!meta || !meta.title) return [];
        if (meta.isAnimation === false) return [];

        const baseUrl = getBaseUrl();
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
            plans.push({
                query: t,
                targets:
                    meta.mediaType === 'tv' && sNum > 1
                        ? [...baseTitles.map((x) => `${x} Season ${sNum}`), ...baseTitles.map((x) => `${x} ${sNum}nd Season`), ...baseTitles.map((x) => `${x} ${sNum}rd Season`), ...baseTitles]
                        : baseTitles
            });
        }

        let bestMatch = null;
        let bestScore = 0;

        for (const plan of plans) {
            try {
                const candidates = await searchAnimeIndo(plan.query, baseUrl);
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

        if (!bestMatch || bestScore < 0.62) return [];

        let targetEpUrl = bestMatch.url;
        if (!/-episode-\d+/i.test(bestMatch.url)) {
            const animeHtml = await fetchText(bestMatch.url, { headers: { Referer: `${baseUrl}/` } });
            const isSeasonSpecific =
                sNum > 1 &&
                new RegExp(`(?:season\\s*${sNum}|\\b${sNum}(?:nd|rd|th)\\s*season|\\bS${sNum}\\b)`, 'i').test(
                    bestMatch.title
                );
            const preferredEp = !isSeasonSpecific && absEpNum !== epNum ? absEpNum : epNum;
            const foundEp =
                findEpisodeUrl(animeHtml, preferredEp, baseUrl) ||
                (preferredEp !== epNum ? findEpisodeUrl(animeHtml, epNum, baseUrl) : null);
            if (!foundEp) return [];
            targetEpUrl = foundEp;
        }

        const epHtml = await fetchText(targetEpUrl, { headers: { Referer: bestMatch.url } });
        const $ = cheerio.load(epHtml);
        const targets = [];
        const seen = new Set();

        const add = (rawUrl, label) => {
            if (!rawUrl) return;
            let url = String(rawUrl).trim();
            const yupMatch = url.match(/yup\.php\?url=(https?:\/\/.+)/i);
            if (yupMatch && yupMatch[1]) {
                url = yupMatch[1];
            }
            const norm = normalizeUrl(url, baseUrl);
            if (!/^https?:\/\//i.test(norm) || seen.has(norm)) return;
            seen.add(norm);
            targets.push({ url: norm, label: label || 'Server' });
        };

        $('iframe#tontonin, iframe[src]').each((_, el) => {
            add($(el).attr('src'), 'Player');
        });
        $('a.server[data-video]').each((_, el) => {
            add($(el).attr('data-video'), $(el).text().trim());
        });

        const settled = await Promise.allSettled(
            targets.slice(0, 8).map((t) => extractGenericEmbed(t.url, targetEpUrl, t.label))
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

        return await finalizeNuvioStreams('AnimeIndo', displayTitle, rawStreams, meta, season, episode, {
            includeOpenSubtitles: false
        });
    } catch (err) {
        console.error('[AnimeIndo] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_BASE_URL, { defaultOpenSubtitles: false });
}

module.exports = { getStreams, onSettings };
