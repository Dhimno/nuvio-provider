/**
 * Portable HTTP helpers compatible with Nuvio QuickJS/Hermes and Node.js.
 */

export const DEFAULT_USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';

export function normalizeUrl(url, baseUrl) {
    if (!url) return '';
    const trimmed = String(url).trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('//')) return 'https:' + trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (!baseUrl) return trimmed;
    const cleanBase = baseUrl.replace(/\/+$/, '');
    if (trimmed.startsWith('/')) return cleanBase + trimmed;
    return `${cleanBase}/${trimmed}`;
}

export function extractOrigin(url) {
    const match = String(url || '').match(/^(https?:\/\/[^/]+)/i);
    return match ? match[1] : '';
}

export async function fetchRaw(url, options = {}) {
    const headers = {
        'User-Agent': DEFAULT_USER_AGENT,
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        ...(options.headers || {})
    };
    const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : 15000;
    const fetchOpts = { ...options, headers };
    delete fetchOpts.timeoutMs;

    if (!fetchOpts.signal && timeoutMs > 0 && typeof AbortController !== 'undefined') {
        const controller = new AbortController();
        fetchOpts.signal = controller.signal;
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetch(url, fetchOpts);
        } finally {
            clearTimeout(timer);
        }
    }

    return fetch(url, fetchOpts);
}

export async function fetchText(url, options = {}) {
    const res = await fetchRaw(url, options);
    const text = await res.text();
    if (!res.ok) {
        const err = new Error(`HTTP ${res.status} for ${url}`);
        err.status = res.status;
        err.body = text;
        throw err;
    }
    return text;
}

export async function fetchJson(url, options = {}) {
    const res = await fetchRaw(url, {
        ...options,
        headers: {
            Accept: 'application/json, text/plain, */*',
            ...(options.headers || {})
        }
    });
    const text = await res.text();
    if (!res.ok) {
        const err = new Error(`HTTP ${res.status} for ${url}`);
        err.status = res.status;
        err.body = text;
        throw err;
    }
    try {
        return JSON.parse(text);
    } catch (_) {
        return null;
    }
}

export async function postFormJson(url, formData, headers = {}) {
    const body = Object.keys(formData)
        .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(formData[k])}`)
        .join('&');
    return fetchJson(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            ...headers
        },
        body
    });
}

export async function postJson(url, payload, headers = {}) {
    return fetchJson(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...headers
        },
        body: typeof payload === 'string' ? payload : JSON.stringify(payload)
    });
}

export async function resolveRedirectUrl(url, headers = {}) {
    try {
        const res = await fetchRaw(url, {
            method: 'GET',
            redirect: 'manual',
            headers
        });
        const loc = res.headers && typeof res.headers.get === 'function' ? res.headers.get('location') : null;
        if (loc) return normalizeUrl(loc, extractOrigin(url));
        if (res.url && res.url !== url) return res.url;
    } catch (_) {}
    return null;
}

export function extractCookieHeader(response) {
    try {
        const raw = response.headers && typeof response.headers.get === 'function'
            ? response.headers.get('set-cookie')
            : '';
        if (!raw) return '';
        return raw
            .split(/,\s*(?=[^;]+=[^;]+)/)
            .map((part) => part.split(';')[0].trim())
            .filter(Boolean)
            .join('; ');
    } catch (_) {
        return '';
    }
}
