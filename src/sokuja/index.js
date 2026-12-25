/**
 * Sokuja Nuvio Provider (Anime TV & Movie - Sub Indo)
 */

import cheerio from 'cheerio-without-node-native';
import { fetchText, fetchJson, normalizeUrl } from '../shared/http.js';
import { resolveMediaMeta } from '../shared/tmdb.js';
import { scoreCandidate, parseQualityLabel, pickSearchQueries } from '../shared/titleMatch.js';
import { extractGenericEmbed } from '../shared/extractors.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://x6.sokuja.uk';

function getBaseUrl() {
    const settings = getSettings();
    const custom = settings.baseUrl && String(settings.baseUrl).trim();
    return (custom || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

async function searchSokuja(query, baseUrl) {
    try {
        const json = await fetchJson(`${baseUrl}/api/search?q=${encodeURIComponent(query)}`, {
            headers: { Referer: `${baseUrl}/` }
        });
        const items = (json && json.results) || [];
        return items
            .filter((it) => it && it.slug && it.title)
            .map((it) => ({
                title: String(it.title).trim(),
                year: it.year ? parseInt(String(it.year), 10) || null : null,
                url: `${baseUrl}/anime/${it.slug}`
            }));
    } catch (_) {
        return [];
    }
}

function findSokujaEpisodeUrl(animeHtml, targetEp, baseUrl) {
    const $ = cheerio.load(animeHtml);
    const episodes = [];
    const seen = new Set();

    $('a[href*="episode-"]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href || href.startsWith('#')) return;
        const fullUrl = normalizeUrl(href, baseUrl);
        if (seen.has(fullUrl)) return;
        seen.add(fullUrl);

        const m = href.match(/episode-(\d+)/i) || $(el).text().match(/Episode\s*(\d+)/i);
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
        const baseTitles = pickSearchQueries(meta.titles || [meta.title], 4);

        const plans = [];
        for (const t of baseTitles) {
            if (meta.mediaType === 'tv' && sNum > 1) {
                plans.push({
                    query: `${t} Season ${sNum}`,
                    targets: [`${t} Season ${sNum}`, `${t} ${sNum}nd Season`, `${t} S${sNum}`, t]
                });
            }
            plans.push({ query: t, targets: baseTitles });
        }

        let bestMatch = null;
        let bestScore = 0;

        for (const plan of plans) {
            const candidates = await searchSokuja(plan.query, baseUrl);
            for (const cand of candidates) {
                let score = scoreCandidate(cand.title, plan.targets, meta.year, cand.year);
                if (meta.mediaType === 'tv' && sNum > 1 && new RegExp(`(?:season\\s*${sNum}|\\bS${sNum}\\b)`, 'i').test(cand.title)) {
                    score += 0.22;
                }
                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = cand;
                }
            }
            if (bestScore >= 0.88) break;
        }

        if (!bestMatch || bestScore < 0.62) return [];

        const animeHtml = await fetchText(bestMatch.url, { headers: { Referer: `${baseUrl}/` } });
        const epUrl = findSokujaEpisodeUrl(animeHtml, epNum, baseUrl);
        if (!epUrl) return [];

        const epHtml = await fetchText(epUrl, { headers: { Referer: bestMatch.url } });
        const idMatch = epHtml.match(/\\?"episodeId\\?"\s*:\s*(\d+)/);
        if (!idMatch || !idMatch[1]) return [];

        const mirrorJson = await fetchJson(`${baseUrl}/api/video-mirrors?e=${idMatch[1]}`, {
            headers: { Referer: epUrl }
        });
        const mirrors = (mirrorJson && mirrorJson.mirrors) || [];
        const rawStreams = [];

        const jobs = mirrors.slice(0, 8).map(async (m) => {
            if (!m || !m.embedUrl) return [];
            const url = normalizeUrl(m.embedUrl, baseUrl);
            const quality = parseQualityLabel(m.quality || m.serverName || url);
            if (String(m.embedType || '').toLowerCase() === 'mp4' || /\.(mp4|m3u8)(\?|$)/i.test(url)) {
                return [
                    {
                        url,
                        quality,
                        serverLabel: m.serverName || 'Sokuja Direct',
                        headers: { Referer: `${baseUrl}/` },
                        subtitles: []
                    }
                ];
            }
            return await extractGenericEmbed(url, epUrl, m.serverName || quality);
        });

        const settled = await Promise.allSettled(jobs);
        for (const r of settled) {
            if (r.status === 'fulfilled' && Array.isArray(r.value)) {
                rawStreams.push(...r.value);
            }
        }

        const displayTitle =
            meta.mediaType === 'tv'
                ? `${meta.title} S${String(sNum).padStart(2, '0')}E${String(epNum).padStart(2, '0')}`
                : meta.title;

        return await finalizeNuvioStreams('Sokuja', displayTitle, rawStreams, meta, season, episode, {
            includeOpenSubtitles: false
        });
    } catch (err) {
        console.error('[Sokuja] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_BASE_URL, { defaultOpenSubtitles: false });
}

module.exports = { getStreams, onSettings };
