/**
 * DutaMovie21 Nuvio Provider (Movies & TV Series - Sub Indo)
 */

import { runMuviProProvider } from '../shared/muvipro.js';
import { buildCommonSettings } from '../shared/settings.js';

const DEFAULT_URL = 'https://dutamovie21.stream';

async function getStreams(tmdbId, mediaType, season, episode) {
    return runMuviProProvider(
        { providerName: 'DutaMovie21', defaultUrl: DEFAULT_URL },
        tmdbId,
        mediaType,
        season,
        episode
    );
}

async function onSettings() {
    return buildCommonSettings(DEFAULT_URL);
}

module.exports = { getStreams, onSettings };
