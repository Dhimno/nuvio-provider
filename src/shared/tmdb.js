/**
 * TMDB & Cinemeta metadata lookup.
 * Accepts either numeric TMDB IDs (e.g. "299534") or IMDb IDs (e.g. "tt4154796").
 */

import { fetchJson } from './http.js';
import { getSettings } from './settings.js';
import { extractYear } from './titleMatch.js';

const DEFAULT_TMDB_API_KEY = '68e094699525b18a70bab2f86b1fa706';
const metaCache = new Map();
const META_CACHE_TTL_MS = 10 * 60 * 1000;

function resolveApiKey() {
    const settings = getSettings();
    if (settings.tmdbApiKey && String(settings.tmdbApiKey).trim()) {
        return String(settings.tmdbApiKey).trim();
    }
    if (typeof process !== 'undefined' && process.env && process.env.TMDB_API_KEY) {
        return process.env.TMDB_API_KEY;
    }
    return DEFAULT_TMDB_API_KEY;
}

async function resolveTmdbIdFromImdb(imdbId, mediaType, apiKey) {
    const findUrl = `https://api.themoviedb.org/3/find/${encodeURIComponent(imdbId)}?api_key=${apiKey}&external_source=imdb_id`;
    const data = await fetchJson(findUrl);
    if (!data) return null;

    const isTv = mediaType === 'tv' || mediaType === 'series';
    const primaryList = isTv ? data.tv_results : data.movie_results;
    const fallbackList = isTv ? data.movie_results : data.tv_results;
    const hit = (primaryList && primaryList[0]) || (fallbackList && fallbackList[0]);
    if (!hit || !hit.id) return null;

    return {
        tmdbId: String(hit.id),
        resolvedType: hit.first_air_date !== undefined || isTv ? 'tv' : 'movie'
    };
}

async function fetchCinemetaFallback(imdbId, mediaType) {
    const type = mediaType === 'tv' || mediaType === 'series' ? 'series' : 'movie';
    try {
        const data = await fetchJson(`https://v3-cinemeta.strem.io/meta/${type}/${encodeURIComponent(imdbId)}.json`);
        const meta = data && data.meta;
        if (!meta || !meta.name) return null;
        return {
            tmdbId: null,
            imdbId,
            mediaType: type === 'series' ? 'tv' : 'movie',
            title: meta.name,
            originalTitle: meta.name,
            alternativeTitles: [],
            year: extractYear(meta.releaseInfo || meta.year),
            isAnime: Array.isArray(meta.genres) && meta.genres.some((g) => /anime|animation/i.test(g)),
            isAnimation: Array.isArray(meta.genres) && meta.genres.some((g) => /anime|animation/i.test(g))
        };
    } catch (_) {
        return null;
    }
}

export async function resolveMediaMeta(id, mediaType = 'movie') {
    const apiKey = resolveApiKey();
    const rawId = String(id || '').trim();
    if (!rawId) return null;

    const cacheKey = `${mediaType}:${rawId}`;
    const cached = metaCache.get(cacheKey);
    if (cached && Date.now() - cached.at < META_CACHE_TTL_MS) {
        return cached.value;
    }

    let tmdbId = rawId;
    let normalizedType = mediaType === 'series' || mediaType === 'tv' ? 'tv' : 'movie';
    let imdbId = null;

    if (rawId.startsWith('tt')) {
        imdbId = rawId;
        try {
            const resolved = await resolveTmdbIdFromImdb(rawId, normalizedType, apiKey);
            if (resolved) {
                tmdbId = resolved.tmdbId;
                normalizedType = resolved.resolvedType;
            } else {
                return await fetchCinemetaFallback(rawId, normalizedType);
            }
        } catch (_) {
            return await fetchCinemetaFallback(rawId, normalizedType);
        }
    }

    const endpoint = normalizedType === 'tv' ? 'tv' : 'movie';
    const detailUrl = `https://api.themoviedb.org/3/${endpoint}/${encodeURIComponent(tmdbId)}?api_key=${apiKey}&append_to_response=external_ids,alternative_titles`;

    try {
        const data = await fetchJson(detailUrl, { timeoutMs: 5000 });
        if (!data || (!data.title && !data.name)) {
            return imdbId ? await fetchCinemetaFallback(imdbId, normalizedType) : null;
        }

        const title = normalizedType === 'tv' ? data.name : data.title;
        const originalTitle = normalizedType === 'tv' ? data.original_name : data.original_title;
        const dateStr = normalizedType === 'tv' ? data.first_air_date : data.release_date;
        const year = dateStr ? parseInt(String(dateStr).slice(0, 4), 10) || null : null;

        const altObj = data.alternative_titles || {};
        const altList = (altObj.titles || altObj.results || []).map((t) => t.title).filter(Boolean);

        const resolvedImdb = imdbId || (data.external_ids && data.external_ids.imdb_id) || null;
        const genres = Array.isArray(data.genres) ? data.genres : [];
        const originCountries = Array.isArray(data.origin_country) ? data.origin_country : [];
        const isAnimation = genres.some((g) => g.id === 16 || /animation|anime/i.test(g.name || ''));
        const isAnime = isAnimation && (data.original_language === 'ja' || originCountries.includes('JP'));

        const latinAlt = altList.filter((t) => /^[a-zA-Z0-9\s:.'!?&\-()/]+$/.test(t));
        const otherAlt = altList.filter((t) => !latinAlt.includes(t));

        const uniqueTitles = [];
        for (const t of [title, ...latinAlt, originalTitle, ...otherAlt]) {
            if (t && !uniqueTitles.includes(t)) uniqueTitles.push(t);
        }

        const seasons = Array.isArray(data.seasons)
            ? data.seasons
                  .filter((s) => s && typeof s.season_number === 'number' && s.season_number > 0)
                  .map((s) => ({
                      seasonNumber: s.season_number,
                      episodeCount: Number(s.episode_count) || 0
                  }))
                  .sort((a, b) => a.seasonNumber - b.seasonNumber)
            : [];

        const result = {
            tmdbId,
            imdbId: resolvedImdb,
            mediaType: normalizedType,
            title,
            originalTitle: originalTitle || title,
            titles: uniqueTitles,
            year,
            isAnime,
            isAnimation,
            originCountries,
            originalLanguage: data.original_language || '',
            seasons
        };
        metaCache.set(cacheKey, { at: Date.now(), value: result });
        return result;
    } catch (_) {
        return imdbId ? await fetchCinemetaFallback(imdbId, normalizedType) : null;
    }
}

export function computeAbsoluteEpisode(meta, season, episode) {
    const sNum = Number(season || 1);
    const eNum = Number(episode || 1);
    if (sNum <= 1 || !meta || !Array.isArray(meta.seasons) || meta.seasons.length === 0) {
        return eNum;
    }
    let offset = 0;
    for (const s of meta.seasons) {
        if (s.seasonNumber > 0 && s.seasonNumber < sNum) {
            offset += s.episodeCount;
        }
    }
    return offset > 0 ? offset + eNum : eNum;
}
