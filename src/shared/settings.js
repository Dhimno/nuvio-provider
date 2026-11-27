/**
 * Shared provider settings schema builder and settings reader.
 * Reads values injected into globalThis.SCRAPER_SETTINGS by Nuvio.
 */

export function getSettings() {
    return (typeof globalThis !== 'undefined' && globalThis.SCRAPER_SETTINGS) || {};
}

export function buildCommonSettings(defaultUrl, options = {}) {
    const items = [
        { type: 'header', label: 'Koneksi & Mirror' },
        {
            type: 'text',
            key: 'baseUrl',
            label: 'Custom Mirror URL (Opsional)',
            placeholder: defaultUrl,
            description: 'Isi jika domain utama terblokir ISP atau sudah berpindah mirror.'
        },
        { type: 'header', label: 'Subtitle & Metadata' },
        {
            type: 'toggle',
            key: 'enableOpenSubtitles',
            label: 'Lampirkan Soft Subtitle Indonesia (OpenSubtitles)',
            defaultValue: options.defaultOpenSubtitles !== undefined ? options.defaultOpenSubtitles : true
        },
        {
            type: 'text',
            key: 'tmdbApiKey',
            label: 'TMDB API Key (Opsional)',
            placeholder: 'Gunakan default jika kosong',
            isPassword: true
        }
    ];

    if (options.includeCloudflare) {
        items.push(
            { type: 'header', label: 'Cloudflare Bypass (Opsional)' },
            {
                type: 'text',
                key: 'cfClearance',
                label: 'Cookie cf_clearance',
                placeholder: 'Tempel nilai cookie cf_clearance dari browser',
                description: 'Diperlukan jika situs memblokir permintaan langsung dengan Cloudflare Turnstile.'
            },
            {
                type: 'text',
                key: 'userAgent',
                label: 'Custom User-Agent (harus cocok dengan cookie)',
                placeholder: 'Mozilla/5.0 ...'
            }
        );
    }

    return items;
}
