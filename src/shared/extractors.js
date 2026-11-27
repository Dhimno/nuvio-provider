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

export async function extractAbyss(embedUrl, refererUrl) {
    try {
        const html = await fetchText(embedUrl, {
            headers: refererUrl ? { Referer: refererUrl } : {}
        });
        const match = html.match(/(?:const|var|let)\s+datas\s*=\s*["']([^"']*)["']/);
        if (!match || !match[1]) return { streams: [], subtitles: [] };

        const enc = match[1];
        const subtitles = extractAbyssSubtitles(enc, 'Abyss');

        const decJson = await postJson(
            'https://enc-dec.app/api/dec-abyss',
            { text: enc },
            {
                Origin: 'https://playhydrax.com',
                Referer: 'https://playhydrax.com/'
            }
        );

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

        return { streams, subtitles };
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

                if (/hydrax|abyss/i.test(targetUrl)) {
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
