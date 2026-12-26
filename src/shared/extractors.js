/**
 * Shared video host extractors used by Indonesian webstream providers:
 * - Abyss / HydraX (via enc-dec.app/api/dec-abyss + cdn.iamcdn.net subtitles)
 * - PlayCDN (playcdn.de/verify/<slug> -> HLS m3u8)
 * - Videonode (videonode.de/api.php -> PlayCDN / HydraX)
 * - KotakAjaib (kotakajaib.me -> HydraX / Abyss)
 * - Byse (AES-GCM decrypted HLS via WebCrypto subtle)
 * - PixelDrain & KrakenFiles (direct MP4)
 */

import { fetchText, fetchJson, postFormJson, postJson, extractOrigin, normalizeUrl } from './http.js';
import { parseQualityLabel } from './titleMatch.js';
import { extractAbyssSubtitles, decodeBase64String } from './subtitles.js';

function base64UrlToUint8Array(b64url) {
    let b64 = String(b64url || '').trim().replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const raw = decodeBase64String(b64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
        bytes[i] = raw.charCodeAt(i) & 0xff;
    }
    return bytes;
}

const abyssCache = new Map();
const ABYSS_CACHE_TTL_MS = 5 * 60 * 1000;

export async function extractAbyss(embedUrl, refererUrl) {
    try {
        const cached = abyssCache.get(embedUrl);
        if (cached && Date.now() - cached.at < ABYSS_CACHE_TTL_MS) {
            return cached.value;
        }

        const html = await fetchText(embedUrl, {
            timeoutMs: 6000,
            headers: refererUrl ? { Referer: refererUrl } : {}
        });
        const match = html.match(/(?:const|var|let)\s+datas\s*=\s*["']([^"']*)["']/);
        if (!match || !match[1]) return { streams: [], subtitles: [] };

        const enc = match[1];
        const subtitles = extractAbyssSubtitles(enc, 'Abyss');

        let decJson = null;
        for (const attemptTimeout of [8000, 8000]) {
            try {
                decJson = await fetchJson('https://enc-dec.app/api/dec-abyss', {
                    method: 'POST',
                    timeoutMs: attemptTimeout,
                    headers: {
                        'Content-Type': 'application/json',
                        Origin: 'https://playhydrax.com',
                        Referer: 'https://playhydrax.com/'
                    },
                    body: JSON.stringify({ text: enc })
                });
                if (decJson && decJson.result && Array.isArray(decJson.result.sources)) break;
            } catch (_) {}
        }

        const sources = (decJson && decJson.result && decJson.result.sources) || [];
        const streams = sources
            .filter((s) => s && s.status !== false && s.url && /^https?:\/\//i.test(s.url))
            .map((s) => ({
                url: s.url,
                quality: parseQualityLabel(s.type || s.label || ''),
                serverLabel: `HydraX ${s.type || ''}`.trim(),
                headers: { Referer: 'https://abyssplayer.com/' },
                subtitles
            }));

        const result = { streams, subtitles };
        if (streams.length > 0) {
            abyssCache.set(embedUrl, { at: Date.now(), value: result });
        }
        return result;
    } catch (_) {
        return { streams: [], subtitles: [] };
    }
}

export async function extractPlayCdn(embedUrl) {
    try {
        const slug = String(embedUrl).split('/').pop().split('?')[0];
        if (!slug) return [];
        const res = await fetchJson(`https://playcdn.de/verify/${slug}`, {
            headers: {
                Referer: embedUrl,
                'X-Requested-With': 'XMLHttpRequest'
            }
        });
        if (!res || !res.fileUrl) return [];
        return [
            {
                url: res.fileUrl,
                quality: '1080p',
                serverLabel: 'PlayCDN HLS',
                headers: { Referer: 'https://playcdn.de/' },
                subtitles: []
            }
        ];
    } catch (_) {
        return [];
    }
}

export async function extractVideonode(playerUrl) {
    const match = String(playerUrl || '').match(/\/iframe3\/([^/]+)\/([^/?&]+)/);
    if (!match) return { streams: [], subtitles: [] };

    const host = match[1];
    const id = match[2];

    try {
        const res = await postFormJson(
            'https://videonode.de/api.php',
            { host, id },
            {
                Referer: playerUrl,
                Origin: 'https://videonode.de'
            }
        );
        const embedUrl = res && res.embedUrl;
        if (!embedUrl) return { streams: [], subtitles: [] };

        if (/hydrax|abyssplayer|playhydrax/i.test(host) || /hydrax|abyss/i.test(embedUrl)) {
            return await extractAbyss(embedUrl, playerUrl);
        }
        if (/playcdn\.de/i.test(embedUrl)) {
            const streams = await extractPlayCdn(embedUrl);
            return { streams, subtitles: [] };
        }
        return { streams: [], subtitles: [] };
    } catch (_) {
        return { streams: [], subtitles: [] };
    }
}

export async function extractKotakAjaib(embedUrl, refererUrl) {
    const shareMatch = String(embedUrl || '').match(/kotakajaib\.me\/(?:embed|file)\/([a-zA-Z0-9_-]+)/);
    if (!shareMatch) return { streams: [], subtitles: [] };
    const share = shareMatch[1];
    const targetEmbed = `https://kotakajaib.me/embed/${share}`;

    try {
        const html = await fetchText(targetEmbed, {
            headers: refererUrl ? { Referer: refererUrl } : {}
        });
        const tokenMatch = html.match(/data-token="([^"]+)"/);
        if (!tokenMatch || !tokenMatch[1]) return { streams: [], subtitles: [] };
        const token = tokenMatch[1];

        const providerMatches = [...html.matchAll(/data-p="([^"]+)"/g)].map((m) => m[1]);
        const uniqueProviders = [...new Set(providerMatches)].filter(
            (p) => !/vikingfile/i.test(p)
        );
        const ordered = (uniqueProviders.length ? uniqueProviders : ['hydrax']).sort((a, b) => {
            const aHydrax = /hydrax|abyss/i.test(a) ? 1 : 0;
            const bHydrax = /hydrax|abyss/i.test(b) ? 1 : 0;
            return bHydrax - aHydrax;
        });

        const allStreams = [];
        const allSubtitles = [];

        for (const provider of ordered) {
            if (!/hydrax|abyss/i.test(provider)) continue;
            try {
                const sourceUrl = `https://kotakajaib.me/embed/${share}/source/${provider}?t=${encodeURIComponent(token)}`;
                const sourceJson = await fetchJson(sourceUrl, {
                    headers: {
                        Referer: targetEmbed,
                        'X-Requested-With': 'XMLHttpRequest'
                    }
                });
                let targetUrl = sourceJson && sourceJson.u ? String(sourceJson.u).trim() : '';
                if (!targetUrl) continue;
                targetUrl = normalizeUrl(targetUrl, 'https://kotakajaib.me');

                if (/hydrax|abyss|superplayer|iamcdn/i.test(targetUrl) || /hydrax|abyss/i.test(provider)) {
                    const extracted = await extractAbyss(targetUrl, targetEmbed);
                    allStreams.push(...extracted.streams);
                    allSubtitles.push(...extracted.subtitles);
                }
            } catch (_) {}
        }

        return { streams: allStreams, subtitles: allSubtitles };
    } catch (_) {
        return { streams: [], subtitles: [] };
    }
}

export async function extractByse(embedUrl) {
    try {
        const domainMatch = String(embedUrl || '').match(/^https?:\/\/([^/]+)/i);
        const codeMatch = String(embedUrl || '').match(/\/e\/([a-zA-Z0-9_-]+)/);
        if (!domainMatch || !codeMatch) return [];
        if (typeof crypto === 'undefined' || !crypto.subtle) return [];

        const domain = domainMatch[1];
        const code = codeMatch[1];
        const json = await fetchJson(`https://${domain}/api/videos/${code}/`, {
            headers: { Referer: embedUrl }
        });

        const playback = json && json.playback;
        if (!playback || !playback.iv || !playback.payload || !Array.isArray(playback.key_parts)) return [];

        const version = parseInt(playback.version || '1', 10) || 1;
        const idx1 = version - 1;
        const idx2 = 30 - version;
        if (idx1 < 0 || idx2 < 0 || idx1 >= playback.key_parts.length || idx2 >= playback.key_parts.length) {
            return [];
        }

        const p1 = base64UrlToUint8Array(playback.key_parts[idx1]);
        const p2 = base64UrlToUint8Array(playback.key_parts[idx2]);
        const keyBytes = new Uint8Array(p1.length + p2.length);
        keyBytes.set(p1, 0);
        keyBytes.set(p2, p1.length);

        const ivBytes = base64UrlToUint8Array(playback.iv);
        const payloadBytes = base64UrlToUint8Array(playback.payload);

        const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['decrypt']);
        const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, cryptoKey, payloadBytes);

        const decryptedText = new TextDecoder().decode(new Uint8Array(decryptedBuf));
        const parsed = JSON.parse(decryptedText);
        const sources = parsed && parsed.sources;
        if (!Array.isArray(sources)) return [];

        return sources
            .filter((s) => s && s.url)
            .map((s) => ({
                url: s.url,
                quality: parseQualityLabel(s.label || '1080p'),
                serverLabel: `Byse ${s.label || ''}`.trim(),
                headers: { Referer: `https://${domain}/` },
                subtitles: []
            }));
    } catch (_) {
        return [];
    }
}

export function extractPixelDrainUrl(url) {
    const match = String(url || '').match(/pixeldrain\.com\/u\/([a-zA-Z0-9_-]+)/i);
    if (!match) return null;
    return `https://pixeldrain.com/api/file/${match[1]}`;
}

export async function extractKrakenFilesUrl(url) {
    try {
        const html = await fetchText(url, {
            headers: { Referer: extractOrigin(url) || url }
        });
        const match =
            html.match(/<source[^>]+src=["']([^"']*krakencloud[^"']*)["']/i) ||
            html.match(/<source[^>]+type=["']video\/mp4["'][^>]+src=["']([^"']+)["']/i) ||
            html.match(/<source[^>]+src=["']([^"']+)["'][^>]+type=["']video\/mp4["']/i);
        return match ? normalizeUrl(match[1], extractOrigin(url)) : null;
    } catch (_) {
        return null;
    }
}

/**
 * Pure-JS Dean Edwards p,a,c,k,e,d unpacker (safe for Hermes/QuickJS without eval).
 */
export function unpackPackedScript(html) {
    const regex = /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\}\(\s*(['"])([\s\S]*?)\1\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(['"])([\s\S]*?)\5\.split\(\s*['"]\|['"]\s*\)/g;
    let out = '';
    let match;
    while ((match = regex.exec(String(html || ''))) !== null) {
        const p = match[2];
        const a = parseInt(match[3], 10);
        const c = parseInt(match[4], 10);
        const k = match[6].split('|');
        if (!a || !c) continue;

        const encode = (n) =>
            (n < a ? '' : encode(Math.floor(n / a))) +
            ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36));

        const dict = {};
        for (let i = c - 1; i >= 0; i--) {
            dict[encode(i)] = k[i] || encode(i);
        }
        out += p.replace(/\b\w+\b/g, (w) => (dict[w] !== undefined ? dict[w] : w)) + '\n';
    }
    return out || null;
}

/**
 * Extracts HLS .m3u8 streams from packed video hosts (Earnvids/Dingtezuni, Smoothpre, StreamWish, etc.).
 */
export async function extractPackedEmbed(embedUrl, refererUrl, labelPrefix = 'Stream') {
    try {
        let targetUrl = String(embedUrl || '').trim();
        targetUrl = targetUrl
            .replace('/d/', '/v/')
            .replace('/download/', '/v/')
            .replace('/file/', '/v/')
            .replace('/f/', '/v/');

        const origin = extractOrigin(targetUrl);
        const html = await fetchText(targetUrl, {
            headers: {
                Referer: refererUrl || `${origin}/`,
                Origin: origin
            }
        });

        const unpacked = unpackPackedScript(html) || html;
        const m3u8Matches = [...unpacked.matchAll(/["']((?:https?:)?\/\/[^"']+\.m3u8[^"']*)["']/gi)].map((m) =>
            normalizeUrl(m[1], origin)
        );
        const uniqueUrls = [...new Set(m3u8Matches)].filter((u) => /^https?:\/\//i.test(u));

        return uniqueUrls.map((u, idx) => ({
            url: u,
            quality: '1080p',
            serverLabel: uniqueUrls.length > 1 ? `${labelPrefix} #${idx + 1}` : labelPrefix,
            headers: {
                Referer: `${origin}/`,
                Origin: origin
            },
            subtitles: []
        }));
    } catch (_) {
        return [];
    }
}

function unescapeInlineUrl(raw) {
    return String(raw || '')
        .replace(/\\u003d/gi, '=')
        .replace(/\\u0026/gi, '&')
        .replace(/\\u002f/gi, '/')
        .replace(/\\\//g, '/')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .trim();
}

function mapItagQuality(url) {
    const m = String(url || '').match(/[?&]itag=(\d+)/);
    const itag = m ? m[1] : '';
    if (itag === '37' || itag === '137' || itag === '299') return '1080p';
    if (itag === '22' || itag === '136' || itag === '298') return '720p';
    if (itag === '59' || itag === '78' || itag === '135') return '480p';
    if (itag === '18' || itag === '134') return '360p';
    return '720p';
}

export async function extractBlogger(embedUrl, refererUrl) {
    try {
        const html = await fetchText(embedUrl, {
            headers: { Referer: refererUrl || 'https://www.blogger.com/' }
        });
        const matches = [...html.matchAll(/https?:(?:\\\/|\/){2}[^"'\s<>\\]*googlevideo\.com\/videoplayback[^"'\s<>]*/gi)];
        const seen = new Set();
        const streams = [];

        for (const m of matches) {
            const cleaned = unescapeInlineUrl(m[0]).replace(/\\+$/, '');
            if (!/^https?:\/\//i.test(cleaned) || seen.has(cleaned)) continue;
            seen.add(cleaned);
            const quality = mapItagQuality(cleaned);
            streams.push({
                url: cleaned,
                quality,
                serverLabel: `Blogger ${quality}`,
                headers: { Referer: 'https://www.blogger.com/' },
                subtitles: []
            });
        }
        return streams;
    } catch (_) {
        return [];
    }
}

export async function extractDailymotion(embedUrl) {
    try {
        const str = String(embedUrl || '');
        const match =
            str.match(/(?:dailymotion\.com\/(?:video\/|embed\/video\/|player\/[^?]+\.html\?video=)|dai\.ly\/|geo\.dailymotion\.com\/player\/[^?]+\.html\?video=)([a-zA-Z0-9]+)/i) ||
            str.match(/[?&]video=([a-zA-Z0-9]{6,25})/i);
        if (!match || !match[1]) return [];
        const videoId = match[1];

        const json = await fetchJson(`https://www.dailymotion.com/player/metadata/video/${videoId}`, {
            headers: {
                Referer: 'https://geo.dailymotion.com/',
                Origin: 'https://geo.dailymotion.com'
            }
        });
        const qualities = (json && json.qualities) || {};
        const streams = [];
        const seen = new Set();

        for (const qKey of Object.keys(qualities)) {
            const entries = Array.isArray(qualities[qKey]) ? qualities[qKey] : [];
            for (const item of entries) {
                if (!item || !item.url || seen.has(item.url)) continue;
                if (!/mpegurl|mp4/i.test(item.type || '') && !/\.(m3u8|mp4)/i.test(item.url)) continue;
                seen.add(item.url);
                streams.push({
                    url: item.url,
                    quality: qKey === 'auto' ? '1080p' : parseQualityLabel(qKey),
                    serverLabel: qKey === 'auto' ? 'Dailymotion HLS' : `Dailymotion ${qKey}p`,
                    headers: {
                        Referer: 'https://geo.dailymotion.com/',
                        Origin: 'https://geo.dailymotion.com'
                    },
                    subtitles: []
                });
            }
        }
        return streams;
    } catch (_) {
        return [];
    }
}

export function extractDTube(embedUrl) {
    const match = String(embedUrl || '').match(/play\.d\.tube\/?\?[^#]*\bv=([a-zA-Z0-9-]+)/i);
    if (!match || !match[1]) return [];
    return [
        {
            url: `https://nas1.d.tube/videos/${match[1]}/master.m3u8`,
            quality: '1080p',
            serverLabel: 'DTube HLS',
            headers: { Referer: 'https://play.d.tube/' },
            subtitles: []
        }
    ];
}

export async function extractOkRu(embedUrl, refererUrl) {
    try {
        const idMatch = String(embedUrl || '').match(/ok\.ru\/(?:videoembed|video)\/(\d+)/i);
        if (!idMatch) return [];
        const target = `https://ok.ru/videoembed/${idMatch[1]}`;
        const html = await fetchText(target, {
            headers: { Referer: refererUrl || 'https://ok.ru/' }
        });

        const optMatch = html.match(/data-options="([^"]+)"/i);
        if (!optMatch || !optMatch[1]) return [];

        const decoded = optMatch[1]
            .replace(/&quot;/g, '"')
            .replace(/&amp;/g, '&')
            .replace(/&#39;/g, "'");
        const outer = JSON.parse(decoded);
        const metaStr = outer && outer.flashvars && outer.flashvars.metadata;
        const meta = typeof metaStr === 'string' ? JSON.parse(metaStr) : metaStr;
        if (!meta) return [];

        const streams = [];
        const hlsUrl = meta.hlsManifestUrl || meta.ondemandHls || meta.hlsMasterPlaylistUrl;
        if (hlsUrl && /^https?:\/\//i.test(hlsUrl)) {
            streams.push({
                url: hlsUrl,
                quality: '1080p',
                serverLabel: 'OK.ru HLS',
                headers: { Referer: 'https://ok.ru/' },
                subtitles: []
            });
        }

        const qualityMap = { full: '1080p', hd: '720p', sd: '480p', low: '360p', lowest: '240p', mobile: '144p' };
        const videos = Array.isArray(meta.videos) ? meta.videos : [];
        for (const v of videos) {
            if (!v || !v.url || !/^https?:\/\//i.test(v.url)) continue;
            const q = qualityMap[String(v.name || '').toLowerCase()] || parseQualityLabel(v.name || '');
            streams.push({
                url: v.url,
                quality: q,
                serverLabel: `OK.ru ${q}`,
                headers: { Referer: 'https://ok.ru/' },
                subtitles: []
            });
        }

        return streams;
    } catch (_) {
        return [];
    }
}

export async function extractXtwap(embedUrl, refererUrl) {
    try {
        const html = await fetchText(embedUrl, {
            headers: { Referer: refererUrl || extractOrigin(embedUrl) + '/' }
        });
        const srcMatches = [
            ...html.matchAll(/<source[^>]+src=["']([^"']+)["']/gi),
            ...html.matchAll(/["'](https?:\/\/[^"']+(?:\.mp4|\.m3u8|videoplayback)[^"']*)["']/gi)
        ];
        const seen = new Set();
        const streams = [];
        const origin = extractOrigin(embedUrl);

        for (const m of srcMatches) {
            const url = unescapeInlineUrl(m[1]);
            if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
            if (/vjs\.zencdn|video\.js/i.test(url)) continue;
            seen.add(url);
            const quality = /googlevideo\.com/i.test(url) ? mapItagQuality(url) : '720p';
            streams.push({
                url,
                quality,
                serverLabel: /googlevideo\.com/i.test(url) ? `B-Tube ${quality}` : 'Direct MP4',
                headers: { Referer: /googlevideo\.com/i.test(url) ? 'https://www.blogger.com/' : `${origin}/` },
                subtitles: []
            });
        }
        return streams;
    } catch (_) {
        return [];
    }
}

export async function extractMp4Upload(embedUrl, refererUrl) {
    try {
        const html = await fetchText(embedUrl, {
            headers: { Referer: refererUrl || 'https://www.mp4upload.com/' }
        });
        if (/Video removed|File was deleted/i.test(html)) return [];

        const unpacked = unpackPackedScript(html) || html;
        const match =
            html.match(/<video[^>]+src=["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i) ||
            unpacked.match(/(?:player\.src|src)\s*\(?\s*\{?[^}]*src:\s*["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i) ||
            unpacked.match(/["'](https?:\/\/[^"']*mp4upload\.com[^"']*\/video\.mp4[^"']*)["']/i);
        if (!match || !match[1]) return [];

        const url = unescapeInlineUrl(match[1]);
        const quality = parseQualityLabel(html.match(/<title>([^<]+)<\/title>/i)?.[1] || '720p');
        return [
            {
                url,
                quality,
                serverLabel: `MP4Upload ${quality}`,
                headers: { Referer: 'https://www.mp4upload.com/' },
                subtitles: []
            }
        ];
    } catch (_) {
        return [];
    }
}

export async function extractYourUpload(embedUrl, refererUrl) {
    try {
        const html = await fetchText(embedUrl, {
            headers: { Referer: refererUrl || 'https://www.yourupload.com/' }
        });
        const match =
            html.match(/file\s*:\s*["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i) ||
            html.match(/<meta[^>]+property=["']og:video["'][^>]+content=["'](https?:\/\/[^"']+)["']/i);
        if (!match || !match[1]) return [];

        return [
            {
                url: unescapeInlineUrl(match[1]),
                quality: '480p',
                serverLabel: 'YourUpload MP4',
                headers: { Referer: 'https://www.yourupload.com/' },
                subtitles: []
            }
        ];
    } catch (_) {
        return [];
    }
}

function decodeVoePayload(encoded) {
    let s = String(encoded || '').replace(/[a-zA-Z]/g, (c) => {
        const base = c <= 'Z' ? 65 : 97;
        return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
    });
    const tokens = ['@$', '^^', '~@', '%?', '*~', '!!', '#&'];
    for (let i = 0; i < tokens.length; i++) {
        s = s.split(tokens[i]).join('');
    }
    const b1 = decodeBase64String(s);
    let shifted = '';
    for (let i = 0; i < b1.length; i++) {
        shifted += String.fromCharCode(b1.charCodeAt(i) - 3);
    }
    const rev = shifted.split('').reverse().join('');
    return JSON.parse(decodeBase64String(rev));
}

export async function extractVoe(embedUrl, refererUrl) {
    try {
        let currentUrl = String(embedUrl || '').trim();
        let html = await fetchText(currentUrl, {
            timeoutMs: 5500,
            headers: { Referer: refererUrl || 'https://voe.sx/' }
        });

        const redirMatch = html.match(/window\.location\.href\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
        if (redirMatch && redirMatch[1]) {
            currentUrl = redirMatch[1];
            html = await fetchText(currentUrl, {
                timeoutMs: 5500,
                headers: { Referer: 'https://voe.sx/' }
            });
        }

        const origin = extractOrigin(currentUrl) || 'https://voe.sx';
        const streams = [];
        const seen = new Set();

        const jsonScript = html.match(/<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/i);
        if (jsonScript && jsonScript[1]) {
            try {
                const arr = JSON.parse(jsonScript[1]);
                const payload = Array.isArray(arr) ? arr[0] : arr;
                if (typeof payload === 'string' && payload.length > 20) {
                    const data = decodeVoePayload(payload);
                    const hls = data && (data.source || data.hls || (data.file && data.file.hls));
                    const mp4 = data && (data.direct_access_url || data.mp4);
                    if (hls && /^https?:\/\//i.test(hls) && !seen.has(hls)) {
                        seen.add(hls);
                        streams.push({
                            url: hls,
                            quality: '1080p',
                            serverLabel: 'VOE HLS',
                            headers: { Referer: `${origin}/`, Origin: origin },
                            subtitles: []
                        });
                    }
                    if (mp4 && /^https?:\/\//i.test(mp4) && !seen.has(mp4)) {
                        seen.add(mp4);
                        streams.push({
                            url: mp4,
                            quality: '720p',
                            serverLabel: 'VOE MP4',
                            headers: { Referer: `${origin}/`, Origin: origin },
                            subtitles: []
                        });
                    }
                }
            } catch (_) {}
        }

        if (streams.length === 0) {
            const hlsMatch = html.match(/['"]hls['"]\s*:\s*['"]([^'"]+)['"]/i);
            if (hlsMatch && hlsMatch[1]) {
                let u = hlsMatch[1];
                if (!/^https?:\/\//i.test(u)) {
                    try {
                        u = decodeBase64String(u);
                    } catch (_) {}
                }
                if (/^https?:\/\//i.test(u)) {
                    streams.push({
                        url: u,
                        quality: '1080p',
                        serverLabel: 'VOE HLS',
                        headers: { Referer: `${origin}/`, Origin: origin },
                        subtitles: []
                    });
                }
            }
        }

        return streams;
    } catch (_) {
        return [];
    }
}

export function extractGoogleDriveUrl(url) {
    const str = String(url || '');
    const m =
        str.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
        str.match(/drive\.(?:usercontent\.)?google\.com\/(?:open|uc|download)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
    if (!m || !m[1]) return null;
    return `https://drive.usercontent.google.com/download?id=${m[1]}&export=download&confirm=t`;
}

const GENERIC_PACKED_RE =
    /dingtezuni|movearnpre|dintezuvio|mivalyo|ryderjet|morencius|bingezove|smoothpre|hglink|ghbrisk|dhcplay|streamwish|playerwish|nuvorel|rubyvidhub|vidhide|filemoon|streamruby/i;

export async function extractGenericEmbed(embedUrl, refererUrl, labelHint = '') {
    const url = String(embedUrl || '').trim();
    if (!url || !/^https?:\/\//i.test(url)) return [];

    if (/\.(mp4|m3u8|mkv|webm)(\?|$)/i.test(url) && !/\.html?\?/i.test(url)) {
        return [
            {
                url,
                quality: parseQualityLabel(labelHint || url),
                serverLabel: labelHint || 'Direct',
                headers: refererUrl ? { Referer: refererUrl } : {},
                subtitles: []
            }
        ];
    }
    if (/blogger\.com\/video\.g/i.test(url)) {
        return await extractBlogger(url, refererUrl);
    }
    if (/dailymotion\.com|dai\.ly|nunadrama\.sbs\/index\.php\?video=/i.test(url)) {
        return await extractDailymotion(url);
    }
    if (/play\.d\.tube/i.test(url)) {
        return extractDTube(url);
    }
    if (/ok\.ru\/(?:videoembed|video)\//i.test(url)) {
        return await extractOkRu(url, refererUrl);
    }
    if (/xtwap\.top/i.test(url)) {
        return await extractXtwap(url, refererUrl);
    }
    if (/voe\.sx|voe\./i.test(url)) {
        return await extractVoe(url, refererUrl);
    }
    if (/abyssplayer|playhydrax|hydrax|abyss\.to|superplayer\.my\.id/i.test(url)) {
        const res = await extractAbyss(url, refererUrl);
        return res.streams || [];
    }
    if (/byse/i.test(url)) {
        return await extractByse(url);
    }
    if (/pixeldrain\.com\/u\//i.test(url)) {
        const direct = extractPixelDrainUrl(url);
        return direct
            ? [{ url: direct, quality: parseQualityLabel(labelHint), serverLabel: 'PixelDrain', headers: { Referer: url }, subtitles: [] }]
            : [];
    }
    if (/mp4upload\.com/i.test(url)) {
        return await extractMp4Upload(url, refererUrl);
    }
    if (/yourupload\.com/i.test(url)) {
        return await extractYourUpload(url, refererUrl);
    }
    if (/krakenfiles\.com/i.test(url)) {
        const viewUrl = url.replace(/\/embed-video\//i, '/view/');
        const direct = (await extractKrakenFilesUrl(url)) || (viewUrl !== url ? await extractKrakenFilesUrl(viewUrl) : null);
        return direct
            ? [{ url: direct, quality: parseQualityLabel(labelHint), serverLabel: 'KrakenFiles', headers: { Referer: url }, subtitles: [] }]
            : [];
    }
    if (/drive\.google\.com\/file\/d\//i.test(url)) {
        const direct = extractGoogleDriveUrl(url);
        return direct
            ? [{ url: direct, quality: parseQualityLabel(labelHint || '720p'), serverLabel: 'Google Drive', headers: {}, subtitles: [] }]
            : [];
    }
    if (GENERIC_PACKED_RE.test(url)) {
        const hostMatch = url.match(/^https?:\/\/(?:[^.]+\.)?([^./]+)\./i);
        return await extractPackedEmbed(url, refererUrl, labelHint || (hostMatch ? hostMatch[1] : 'Embed'));
    }
    return [];
}
