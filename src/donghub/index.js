/**
 * Donghub Nuvio Provider (Donghua & Anime - Sub Indo)
 */

import { runAnimeStreamProvider } from '../shared/animestream.js';
import { buildCommonSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://donghive.vip';

async function getStreams(tmdbId, mediaType, season, episode) {
    return await runAnimeStreamProvider(
        {
            providerName: 'Donghub',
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
