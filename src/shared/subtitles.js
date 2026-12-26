/**
 * Indonesian subtitle parsing, normalization, and OpenSubtitles v3 enrichment.
 * Emits Nuvio-compliant subtitle objects: { url, language: "id", name, headers? }.
 */

import { fetchJson } from './http.js';
import { getSettings } from './settings.js';

export function normalizeSubtitleLang(raw) {
    const val = String(raw || '').trim().toLowerCase();
    if (!val) return 'id';
    if (['id', 'ind', 'in', 'id-id', 'indonesian', 'indonesia', 'bahasa indonesia'].includes(val)) {
        return 'id';
    }
    if (['en', 'eng', 'english'].includes(val)) return 'en';
    if (['ms', 'may', 'msa', 'malay', 'melayu'].includes(val)) return 'ms';
    return val;
}

export function subtitleDisplayName(langCode, rawLabel, sourceLabel) {
    const code = normalizeSubtitleLang(langCode);
    let base = rawLabel || code.toUpperCase();
    if (code === 'id') base = 'Indonesian';
    else if (code === 'en') base = 'English';
    else if (code === 'ms') base = 'Malay';
    return sourceLabel ? `${base} (${sourceLabel})` : base;
}

/**
 * Decodes base64 safely in both QuickJS/Hermes and Node without requiring Buffer.
 */
export function decodeBase64String(b64) {
    if (typeof atob === 'function') {
        return atob(b64);
    }
    if (typeof Buffer !== 'undefined') {
        return Buffer.from(b64, 'base64').toString('latin1');
    }
    throw new Error('No base64 decoder available');
}

/**
 * Extracts soft subtitle URLs embedded inside Abyss/HydraX encrypted payload.
 */
export function extractAbyssSubtitles(encPayload, sourceLabel = 'Abyss') {
    try {
        const decoded = decodeBase64String(encPayload);
        const parsed = JSON.parse(decoded);
        const md5Id = parsed && parsed.md5_id;
        const subs = parsed && parsed.config && parsed.config.subtitles;
        if (!md5Id || !Array.isArray(subs)) return [];

        return subs
            .map((sub) => {
                if (!sub || !sub.slug) return null;
                const ext = sub.type || 'srt';
                const lang = normalizeSubtitleLang(sub.lang || sub.language || 'id');
                return {
                    url: `https://cdn.iamcdn.net/subtitle/${md5Id}/${sub.slug}.${ext}`,
                    language: lang,
                    name: subtitleDisplayName(lang, sub.label || sub.lang, sourceLabel)
                };
            })
            .filter(Boolean);
    } catch (_) {
        return [];
    }
}

/**
 * Fetches Indonesian soft subtitles from OpenSubtitles v3 public Stremio endpoint (no API key required).
 */
const openSubCache = new Map();
const SUB_CACHE_TTL_MS = 10 * 60 * 1000;

export async function fetchOpenSubtitlesIndo(imdbId, mediaType = 'movie', season = null, episode = null) {
    const settings = getSettings();
    if (settings.enableOpenSubtitles === false) return [];
    if (!imdbId || !String(imdbId).startsWith('tt')) return [];

    const stremioType = mediaType === 'tv' || mediaType === 'series' ? 'series' : 'movie';
    const contentId =
        stremioType === 'series' && season && episode
            ? `${imdbId}:${season}:${episode}`
            : imdbId;

    const cacheKey = `${stremioType}:${contentId}`;
    const cached = openSubCache.get(cacheKey);
    if (cached && Date.now() - cached.at < SUB_CACHE_TTL_MS) {
        return cached.value;
    }

    const url = `https://opensubtitles-v3.strem.io/subtitles/${stremioType}/${contentId}.json`;
    try {
        const data = await fetchJson(url, { timeoutMs: 3500 });
        const list = (data && data.subtitles) || [];
        const indoSubs = list.filter((s) => {
            const lang = normalizeSubtitleLang(s.lang || s.language);
            return lang === 'id' && s.url;
        });

        const formatted = indoSubs.slice(0, 4).map((s, idx) => {
            const release = s.subtitleFileName || s.movieReleaseName || '';
            const suffix = release ? `OpenSubtitles #${idx + 1}` : `OpenSubtitles #${idx + 1}`;
            return {
                url: s.url,
                language: 'id',
                name: `Indonesian (${suffix})`
            };
        });
        openSubCache.set(cacheKey, { at: Date.now(), value: formatted });
        return formatted;
    } catch (_) {
        return [];
    }
}

/**
 * Deduplicates subtitles by URL and prioritizes Indonesian ("id") first.
 */
export function mergeSubtitles(...lists) {
    const seen = new Set();
    const merged = [];

    for (const list of lists) {
        if (!Array.isArray(list)) continue;
        for (const sub of list) {
            if (!sub || !sub.url) continue;
            if (seen.has(sub.url)) continue;
            seen.add(sub.url);
            const language = normalizeSubtitleLang(sub.language || sub.lang);
            merged.push({
                url: sub.url,
                language,
                name: sub.name || subtitleDisplayName(language),
                ...(sub.headers ? { headers: sub.headers } : {})
            });
        }
    }

    merged.sort((a, b) => {
        if (a.language === 'id' && b.language !== 'id') return -1;
        if (a.language !== 'id' && b.language === 'id') return 1;
        return 0;
    });

    return merged;
}
