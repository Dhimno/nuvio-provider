/**
 * AnimeSail Nuvio Provider (Anime TV & Movie Archive - Sub Indo)
 * Termasuk anime panjang seperti Naruto, Naruto Shippuden, Detective Conan, One Piece, dll.
 */

import { runAnimeStreamProvider } from '../shared/animestream.js';
import { buildCommonSettings } from '../shared/settings.js';

const DEFAULT_BASE_URL = 'https://anisail.com';

async function getStreams(tmdbId, mediaType, season, episode) {
    return await runAnimeStreamProvider(
        {
            providerName: 'AnimeSail',
            defaultUrl: DEFAULT_BASE_URL,
            requireAnimation: true,
            tryDirectSlug: true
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
