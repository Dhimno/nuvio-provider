/**
 * Oploverz Nuvio Provider (Anime TV & Movie - Sub Indo)
 */

import { runAnimeStreamProvider } from '../shared/animestream.js';
import { buildCommonSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://oploverz.ch';

async function getStreams(tmdbId, mediaType, season, episode) {
    return await runAnimeStreamProvider(
        {
            providerName: 'Oploverz',
            defaultUrl: DEFAULT_BASE_URL,
            requireAnimation: true
        },
        tmdbId,
        mediaType,
        season,
        episode
    );
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_BASE_URL, { defaultOpenSubtitles: false });
}

module.exports = { getStreams, onSettings };
