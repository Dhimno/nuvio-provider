/**
 * BlurayUFR Nuvio Provider (Movies & TV Series BluRay/WEB-DL - Sub Indo)
 */

import { runMuviProProvider } from '../shared/muvipro.js';
import { buildCommonSettings } from '../shared/settings.js';

const DEFAULT_URL = 'https://blurayufr.site';

async function getStreams(tmdbId, mediaType, season, episode) {
    return runMuviProProvider(
        { providerName: 'BlurayUFR', defaultUrl: DEFAULT_URL, cloudxKey: null },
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
