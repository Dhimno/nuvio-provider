/**
 * Shared stream formatting, deduplication, and Indonesian subtitle attachment.
 */

import { fetchOpenSubtitlesIndo, mergeSubtitles } from './subtitles.js';
import { qualityRank } from './titleMatch.js';

export async function finalizeNuvioStreams(providerName, mediaTitle, rawStreams, meta, season = null, episode = null, opts = {}) {
    if (!Array.isArray(rawStreams) || rawStreams.length === 0) return [];

    const includeOpenSubs = opts.includeOpenSubtitles !== false;
    const openSubs = includeOpenSubs && meta && meta.imdbId
        ? await (opts.openSubsPromise || fetchOpenSubtitlesIndo(meta.imdbId, meta.mediaType, season, episode))
        : [];

    const seenUrls = new Set();
    const formatted = [];

    for (const item of rawStreams) {
        if (!item || !item.url) continue;
        if (seenUrls.has(item.url)) continue;
        seenUrls.add(item.url);

        const quality = item.quality || 'Auto';
        const serverLabel = item.serverLabel || 'Direct';
        const subTag = item.subLabel || 'Sub Indo';
        const subtitles = mergeSubtitles(item.subtitles || [], openSubs);

        const streamObj = {
            name: `${providerName} • ${serverLabel}`,
            title: `${mediaTitle} [${quality}] [${subTag}]`,
            url: item.url,
            quality,
            language: 'id',
            provider: providerName,
            type: item.url.includes('.m3u8') ? 'hls' : 'direct'
        };

        if (item.headers && Object.keys(item.headers).length > 0) {
            streamObj.headers = item.headers;
        }
        if (subtitles.length > 0) {
            streamObj.subtitles = subtitles;
        }

        formatted.push(streamObj);
    }

    formatted.sort((a, b) => qualityRank(b.quality) - qualityRank(a.quality));
    return formatted;
}
