/**
 * Savefilm21 Nuvio Provider (Movies & TV Series - Sub Indo)
 */

import { runMuviProProvider } from '../shared/muvipro.js';
import { buildCommonSettings } from '../shared/settings.js';

const DEFAULT_URL = 'https://new13.savefilm21info.com';

async function getStreams(tmdbId, mediaType, season, episode) {
    return runMuviProProvider(
        { providerName: 'Savefilm21', defaultUrl: DEFAULT_URL, cloudxKey: 'savefilm' },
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
