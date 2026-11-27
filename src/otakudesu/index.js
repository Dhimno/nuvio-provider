/**
 * Otakudesu Nuvio Provider (Anime TV & Movie - Sub Indo)
 */

import cheerio from 'cheerio-without-node-native';
import { fetchText, resolveRedirectUrl, normalizeUrl } from '../shared/http.js';
import { resolveMediaMeta } from '../shared/tmdb.js';
import { scoreCandidate, parseQualityLabel, pickSearchQueries } from '../shared/titleMatch.js';
import { extractPixelDrainUrl, extractKrakenFilesUrl } from '../shared/extractors.js';
import { finalizeNuvioStreams } from '../shared/streams.js';
import { buildCommonSettings, getSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://otakudesu.blog';

function getBaseUrl() {
    const settings = getSettings();
    const custom = settings.baseUrl && String(settings.baseUrl).trim();
    return (custom || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

async function searchOtakudesu(query, baseUrl) {
    const html = await fetchText(`${baseUrl}/?s=${encodeURIComponent(query)}&post_type=anime`, {
        headers: { Referer: `${baseUrl}/` }
    });
    const $ = cheerio.load(html);
    const results = [];

    $('ul.chivsrc > li').each((_, el) => {
        const a = $(el).find('h2 a').first();
        const href = a.attr('href');
        const title = a.text().replace(/Subtitle Indonesia/i, '').trim();
        if (href && title) {
            results.push({ title, url: normalizeUrl(href, baseUrl) });
        }
    });

    return results;
}

function findEpisodeUrl(animeHtml, targetEp, baseUrl) {
    const $ = cheerio.load(animeHtml);
    const lists = $('div.episodelist');
    // index 1 = episode list (index 0 is batch download)
    const targetList = lists.length > 1 ? lists.eq(1) : lists.first();
    const links = [];

    targetList.find('li a[href]').each((_, el) => {
        const href = $(el).attr('href');
        const text = $(el).text().trim();
        if (!href) return;
        const m =
            text.match(/Episode\s*(\d+)/i) ||
            href.match(/episode-(\d+)/i);
        const epNum = m ? parseInt(m[1], 10) : null;
        links.push({ epNum, url: normalizeUrl(href, baseUrl) });
    });

    const exact = links.find((x) => x.epNum === targetEp);
    if (exact) return exact.url;
    if (links.length === 1 && targetEp === 1) return links[0].url;
    return null;
}

async function resolveDownloadLink(href, pageUrl) {
    let realUrl = href;
    if (href.includes('link.desustream.com')) {
        const loc = await resolveRedirectUrl(href, { Referer: pageUrl });
        if (!loc) return null;
        realUrl = loc;
    }

    if (/\.(mp4|mkv|webm|m3u8)(\?|$)/i.test(realUrl) || realUrl.includes('pixeldrain.com/api/file/')) {
        return { url: realUrl, server: 'Direct', headers: { Referer: pageUrl } };
    }
    if (/pixeldrain\.com\/u\//i.test(realUrl)) {
        const direct = extractPixelDrainUrl(realUrl);
        return direct ? { url: direct, server: 'PixelDrain', headers: { Referer: realUrl } } : null;
    }
    if (/krakenfiles\.com/i.test(realUrl)) {
        const direct = await extractKrakenFilesUrl(realUrl);
        return direct ? { url: direct, server: 'KrakenFiles', headers: { Referer: realUrl } } : null;
    }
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
                plans.push({ query: `${t} Season ${sNum}`, targets: [`${t} Season ${sNum}`, `${t} S${sNum}`, t] });
            }
            plans.push({ query: t, targets: baseTitles });
        }

        let bestMatch = null;
        let bestScore = 0;

        for (const plan of plans) {
            const candidates = await searchOtakudesu(plan.query, baseUrl);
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

        const animeHtml = await fetchText(bestMatch.url, { headers: { Referer: `${baseUrl}/` } });
        const epUrl = findEpisodeUrl(animeHtml, epNum, baseUrl);
        if (!epUrl) return [];

        const epHtml = await fetchText(epUrl, { headers: { Referer: bestMatch.url } });
        const $ = cheerio.load(epHtml);
        const jobs = [];

        $('div.download li').each((_, li) => {
            const quality = parseQualityLabel($(li).find('strong').first().text());
            $(li)
                .find('a[href]')
                .each((__, a) => {
                    const href = $(a).attr('href');
                    const label = $(a).text().trim();
                    if (!href || !/pdrain|pixel|kraken/i.test(label + ' ' + href)) return;
                    jobs.push(
                        resolveDownloadLink(href, epUrl).then((resolved) => {
                            if (!resolved) return null;
                            return {
                                url: resolved.url,
                                quality,
                                serverLabel: resolved.server,
                                headers: resolved.headers,
                                subtitles: []
                            };
                        })
                    );
                });
        });

        const settled = await Promise.allSettled(jobs);
        const rawStreams = settled
            .filter((r) => r.status === 'fulfilled' && r.value)
            .map((r) => r.value);

        const displayTitle = meta.mediaType === 'tv'
            ? `${meta.title} S${String(sNum).padStart(2, '0')}E${String(epNum).padStart(2, '0')}`
            : meta.title;

        return await finalizeNuvioStreams('Otakudesu', displayTitle, rawStreams, meta, season, episode, {
            includeOpenSubtitles: false
        });
    } catch (err) {
        console.error('[Otakudesu] Error:', err.message);
        return [];
    }
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_BASE_URL, { defaultOpenSubtitles: false });
}

module.exports = { getStreams, onSettings };
