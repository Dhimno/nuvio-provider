/**
 * Indomax21 Nuvio Provider (Movies & TV Series - Sub Indo)
 */

import { runMuviProProvider } from '../shared/muvipro.js';
import { buildCommonSettings } from '../shared/settings.js';

const DEFAULT_URL = 'https://idmxl.ink';

async function getStreams(tmdbId, mediaType, season, episode) {
    return runMuviProProvider(
        { providerName: 'Indomax21', defaultUrl: DEFAULT_URL, cloudxKey: 'indomax' },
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
