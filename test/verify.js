#!/usr/bin/env node
/**
 * Comprehensive verification suite for nuvio-subindo-addon:
 *  1. Manifest schema & built bundle compatibility (ES2016 / no raw async/await)
 *  2. Provider settings & Stremio ID parser unit tests
 *  3. Live end-to-end scraping tests across LK21, PusatFilm, LayarAsia, IDLIX, Kuramanime, Otakudesu
 *  4. Unified HTTP server test (Plugin Repo + Stremio Addon /stream & /subtitles)
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const { parseStremioId, getStremioManifest } = require(path.join(ROOT, 'addon.js'));
const { handleRequest } = require(path.join(ROOT, 'server.js'));

function checkManifestAndBundles() {
    console.log('\n[1/4] Checking manifest.json and built bundles...');
    const manifestPath = path.join(ROOT, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    assert(manifest.name && manifest.version, 'manifest.json must have name and version');
    assert(Array.isArray(manifest.scrapers) && manifest.scrapers.length === 21, 'manifest.scrapers must contain 21 providers');

    for (const s of manifest.scrapers) {
        assert(s.id && s.name && s.filename, `Invalid scraper entry: ${JSON.stringify(s)}`);
        assert(Array.isArray(s.contentLanguage) && s.contentLanguage.includes('id'), `${s.id} must declare contentLanguage ["id"]`);
        const builtPath = path.join(ROOT, s.filename);
        assert(fs.existsSync(builtPath), `Missing built bundle: ${s.filename}`);

        const code = fs.readFileSync(builtPath, 'utf8');
        // esbuild target es2016 must transpile async/await into __async generators for Nuvio Hermes/QuickJS
        assert(!/\basync\s+function\b/.test(code), `${s.filename} still contains untranspiled async function`);

        const mod = require(builtPath);
        assert.strictEqual(typeof mod.getStreams, 'function', `${s.filename} must export getStreams`);
        assert.strictEqual(typeof mod.onSettings, 'function', `${s.filename} must export onSettings`);
    }
    console.log(`  OK: All ${manifest.scrapers.length} built provider bundles pass ES2016 & contract checks.`);
}

async function checkUnitLogic() {
    console.log('\n[2/4] Checking unit helpers & onSettings schemas...');
    const m1 = parseStremioId('tt4154796.json', 'movie');
    assert.deepStrictEqual(m1, {
        contentId: 'tt4154796',
        mediaType: 'movie',
        season: null,
        episode: null,
        imdbId: 'tt4154796'
    });

    const s1 = parseStremioId('tt0903747:1:2.json', 'series');
    assert.deepStrictEqual(s1, {
        contentId: 'tt0903747',
        mediaType: 'tv',
        season: 1,
        episode: 2,
        imdbId: 'tt0903747'
    });

    const tmdbSeries = parseStremioId('tmdb:93405:1:1.json', 'series');
    assert.deepStrictEqual(tmdbSeries, {
        contentId: '93405',
        mediaType: 'tv',
        season: 1,
        episode: 1,
        imdbId: null
    });

    const stremioManifest = getStremioManifest();
    assert(stremioManifest.resources.includes('stream'));
    assert(stremioManifest.resources.includes('subtitles'));

    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
    for (const s of manifest.scrapers) {
        const mod = require(path.join(ROOT, s.filename));
        const settings = await mod.onSettings();
        assert(Array.isArray(settings) && settings.length >= 2, `${s.id} onSettings() must return UI items`);
    }
    console.log('  OK: ID parsing, Stremio manifest, and onSettings() checks passed.');
}

function assertValidStreams(providerId, streams, { requireNonEmpty = true, requireIndoSubs = false } = {}) {
    assert(Array.isArray(streams), `${providerId}: result must be an array`);
    if (requireNonEmpty) {
        assert(streams.length > 0, `${providerId}: expected >= 1 live stream, got 0`);
    }
    for (const st of streams) {
        assert(st.name && st.title && st.url, `${providerId}: stream missing name/title/url`);
        assert(/^https?:\/\//i.test(st.url), `${providerId}: invalid stream URL ${st.url}`);
        assert.strictEqual(st.language, 'id', `${providerId}: expected language "id"`);
        if (requireIndoSubs) {
            assert(
                Array.isArray(st.subtitles) && st.subtitles.some((sub) => sub.language === 'id' && /^https?:\/\//i.test(sub.url)),
                `${providerId}: expected at least 1 Indonesian subtitle URL`
            );
        }
    }
}

async function runLiveProviderTests() {
    console.log('\n[3/4] Running live end-to-end provider tests...');

    const lk21 = require(path.join(ROOT, 'providers/lk21.js'));
    const pusatfilm = require(path.join(ROOT, 'providers/pusatfilm.js'));
    const dutamovie = require(path.join(ROOT, 'providers/dutamovie.js'));
    const savefilm = require(path.join(ROOT, 'providers/savefilm.js'));
    const ngefilm = require(path.join(ROOT, 'providers/ngefilm.js'));
    const indomax = require(path.join(ROOT, 'providers/indomax.js'));
    const blurayufr = require(path.join(ROOT, 'providers/blurayufr.js'));
    const layarasia = require(path.join(ROOT, 'providers/layarasia.js'));
    const idlix = require(path.join(ROOT, 'providers/idlix.js'));
    const kuramanime = require(path.join(ROOT, 'providers/kuramanime.js'));
    const otakudesu = require(path.join(ROOT, 'providers/otakudesu.js'));
    const samehadaku = require(path.join(ROOT, 'providers/samehadaku.js'));
    const oploverz = require(path.join(ROOT, 'providers/oploverz.js'));
    const animeindo = require(path.join(ROOT, 'providers/animeindo.js'));
    const animesail = require(path.join(ROOT, 'providers/animesail.js'));
    const sokuja = require(path.join(ROOT, 'providers/sokuja.js'));
    const anichin = require(path.join(ROOT, 'providers/anichin.js'));
    const donghub = require(path.join(ROOT, 'providers/donghub.js'));
    const ca3d = require(path.join(ROOT, 'providers/ca3d.js'));
    const yunshanid = require(path.join(ROOT, 'providers/yunshanid.js'));
    const tokusatsuindo = require(path.join(ROOT, 'providers/tokusatsuindo.js'));

    // 1. LK21 Movie (may hit CF 403 on tv13.lk21official.cc) & Series (NontonDrama)
    const lkMovie = await lk21.getStreams('299534', 'movie', null, null);
    console.log(`  LK21 Movie (Endgame): ${lkMovie.length} stream(s) -> ${lkMovie[0]?.url?.slice(0, 65)} (subs: ${lkMovie[0]?.subtitles?.length || 0})`);
    assertValidStreams('lk21-movie', lkMovie, { requireNonEmpty: false, requireIndoSubs: false });

    const lkSeries = await lk21.getStreams('93405', 'tv', 1, 1);
    console.log(`  LK21 Series (Squid Game S1E1): ${lkSeries.length} stream(s) -> ${lkSeries[0]?.url?.slice(0, 65)} (subs: ${lkSeries[0]?.subtitles?.length || 0})`);
    assertValidStreams('lk21-series', lkSeries, { requireNonEmpty: true, requireIndoSubs: true });

    // 2. PusatFilm Movie (Good Will Hunting & Endgame) & Series (Squid Game S1E1)
    const pfGwh = await pusatfilm.getStreams('489', 'movie', null, null);
    console.log(`  PusatFilm Movie (Good Will Hunting): ${pfGwh.length} stream(s) -> ${pfGwh[0]?.url?.slice(0, 65)} (subs: ${pfGwh[0]?.subtitles?.length || 0})`);
    assertValidStreams('pusatfilm-gwh', pfGwh, { requireNonEmpty: false, requireIndoSubs: false });

    const pfMovie = await pusatfilm.getStreams('299534', 'movie', null, null);
    console.log(`  PusatFilm Movie (Endgame): ${pfMovie.length} stream(s) -> ${pfMovie[0]?.url?.slice(0, 65)} (subs: ${pfMovie[0]?.subtitles?.length || 0})`);
    assertValidStreams('pusatfilm-movie', pfMovie, { requireNonEmpty: false, requireIndoSubs: false });

    const pfSeries = await pusatfilm.getStreams('93405', 'tv', 1, 1);
    console.log(`  PusatFilm Series (Squid Game S1E1): ${pfSeries.length} stream(s) -> ${pfSeries[0]?.url?.slice(0, 65)} (subs: ${pfSeries[0]?.subtitles?.length || 0})`);
    assertValidStreams('pusatfilm-series', pfSeries, { requireNonEmpty: false, requireIndoSubs: false });
    assert(
        pfGwh.length + pfMovie.length + pfSeries.length > 0,
        'pusatfilm: expected at least 1 live stream across Good Will Hunting, Endgame, or Squid Game'
    );

    // 2b. DutaMovie Movie (Good Will Hunting & Endgame) & Series (Breaking Bad S5E1, TMDB 1396)
    const dmGwh = await dutamovie.getStreams('489', 'movie', null, null);
    console.log(`  DutaMovie Movie (Good Will Hunting): ${dmGwh.length} stream(s) -> ${dmGwh[0]?.url?.slice(0, 65)} (subs: ${dmGwh[0]?.subtitles?.length || 0})`);
    assertValidStreams('dutamovie-gwh', dmGwh, { requireNonEmpty: true, requireIndoSubs: true });
    const dmMovie = await dutamovie.getStreams('299534', 'movie', null, null);
    console.log(`  DutaMovie Movie (Endgame): ${dmMovie.length} stream(s) -> ${dmMovie[0]?.url?.slice(0, 65)} (subs: ${dmMovie[0]?.subtitles?.length || 0})`);
    assertValidStreams('dutamovie-movie', dmMovie, { requireNonEmpty: true, requireIndoSubs: true });

    const dmSeries = await dutamovie.getStreams('1396', 'tv', 5, 1);
    console.log(`  DutaMovie Series (Breaking Bad S5E1): ${dmSeries.length} stream(s) -> ${dmSeries[0]?.url?.slice(0, 65)} (subs: ${dmSeries[0]?.subtitles?.length || 0})`);
    assertValidStreams('dutamovie-series', dmSeries, { requireNonEmpty: true, requireIndoSubs: false });

    // 2c. Savefilm, Ngefilm, Indomax, BlurayUFR (Endgame; some hosts intermittently show "One moment, please...")
    const sfMovie = await savefilm.getStreams('299534', 'movie', null, null);
    console.log(`  Savefilm Movie (Endgame): ${sfMovie.length} stream(s) -> ${sfMovie[0]?.url?.slice(0, 65)} (subs: ${sfMovie[0]?.subtitles?.length || 0})`);
    assertValidStreams('savefilm-movie', sfMovie, { requireNonEmpty: false, requireIndoSubs: false });

    const nfMovie = await ngefilm.getStreams('299534', 'movie', null, null);
    console.log(`  Ngefilm Movie (Endgame): ${nfMovie.length} stream(s) -> ${nfMovie[0]?.url?.slice(0, 65)} (subs: ${nfMovie[0]?.subtitles?.length || 0})`);
    assertValidStreams('ngefilm-movie', nfMovie, { requireNonEmpty: false, requireIndoSubs: false });

    const imMovie = await indomax.getStreams('299534', 'movie', null, null);
    console.log(`  Indomax Movie (Endgame): ${imMovie.length} stream(s) -> ${imMovie[0]?.url?.slice(0, 65)} (subs: ${imMovie[0]?.subtitles?.length || 0})`);
    assertValidStreams('indomax-movie', imMovie, { requireNonEmpty: true, requireIndoSubs: true });

    const buMovie = await blurayufr.getStreams('299534', 'movie', null, null);
    console.log(`  BlurayUFR Movie (Endgame): ${buMovie.length} stream(s) -> ${buMovie[0]?.url?.slice(0, 65)} (subs: ${buMovie[0]?.subtitles?.length || 0})`);
    assertValidStreams('blurayufr-movie', buMovie, { requireNonEmpty: false, requireIndoSubs: false });

    // 3. LayarAsia Asian Drama (may hit CF 403 on server-1.layar.asia)
    const laStreams = await layarasia.getStreams('289423', 'tv', 1, 10);
    console.log(`  LayarAsia Drama (Take Charge of My Heart): ${laStreams.length} stream(s) -> ${laStreams[0]?.url?.slice(0, 65)} (subs: ${laStreams[0]?.subtitles?.length || 0})`);
    assertValidStreams('layarasia', laStreams, { requireNonEmpty: false, requireIndoSubs: false });

    // 4. Kuramanime Anime (may rotate auth token periodically)
    let kmStreams = await kuramanime.getStreams('240411', 'tv', 1, 1);
    if (kmStreams.length === 0) {
        kmStreams = await kuramanime.getStreams('46260', 'tv', 1, 1);
    }
    console.log(`  Kuramanime Anime: ${kmStreams.length} stream(s) -> ${kmStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('kuramanime', kmStreams, { requireNonEmpty: false, requireIndoSubs: false });

    // 5. Otakudesu Anime (Dandadan, TMDB 240411 S1E1)
    let odStreams = await otakudesu.getStreams('240411', 'tv', 1, 1);
    if (odStreams.length === 0) {
        odStreams = await otakudesu.getStreams('127532', 'tv', 1, 1);
    }
    console.log(`  Otakudesu Anime: ${odStreams.length} stream(s) -> ${odStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('otakudesu', odStreams, { requireNonEmpty: true, requireIndoSubs: false });

    // 6. IDLIX (may return 0 streams if Cloudflare blocks without cf_clearance, must never throw)
    const idlixStreams = await idlix.getStreams('299534', 'movie', null, null);
    console.log(`  IDLIX Movie (Endgame): ${idlixStreams.length} stream(s) (graceful CF handling verified)`);
    assertValidStreams('idlix', idlixStreams, { requireNonEmpty: false, requireIndoSubs: false });

    // 7. Samehadaku Anime (Dandadan S2E12, TMDB 240411)
    let shStreams = await samehadaku.getStreams('240411', 'tv', 2, 12);
    if (shStreams.length === 0) shStreams = await samehadaku.getStreams('240411', 'tv', 1, 1);
    console.log(`  Samehadaku Anime (Dandadan): ${shStreams.length} stream(s) -> ${shStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('samehadaku', shStreams, { requireNonEmpty: true, requireIndoSubs: false });

    // 8. Oploverz Anime (Dandadan S2E12, TMDB 240411)
    let opStreams = await oploverz.getStreams('240411', 'tv', 2, 12);
    if (opStreams.length === 0) opStreams = await oploverz.getStreams('46260', 'tv', 1, 1);
    console.log(`  Oploverz Anime: ${opStreams.length} stream(s) -> ${opStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('oploverz', opStreams, { requireNonEmpty: true, requireIndoSubs: false });

    // 9. AnimeIndo (Dandadan S2E1 + Naruto Shippuden S1E1 & S2E1 + Detective Conan E1224)
    let aiStreams = await animeindo.getStreams('240411', 'tv', 2, 1);
    if (aiStreams.length === 0) aiStreams = await animeindo.getStreams('200777', 'tv', 2, 12);
    console.log(`  AnimeIndo (Dandadan): ${aiStreams.length} stream(s) -> ${aiStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('animeindo', aiStreams, { requireNonEmpty: true, requireIndoSubs: false });

    const aiShippuden = await animeindo.getStreams('31910', 'tv', 1, 1);
    console.log(`  AnimeIndo (Naruto Shippuden S1E1): ${aiShippuden.length} stream(s) -> ${aiShippuden[0]?.url?.slice(0, 65)}`);
    assertValidStreams('animeindo-shippuden', aiShippuden, { requireNonEmpty: true, requireIndoSubs: false });

    const aiConan = await animeindo.getStreams('30983', 'tv', 1, 1224);
    console.log(`  AnimeIndo (Detective Conan E1224): ${aiConan.length} stream(s) -> ${aiConan[0]?.url?.slice(0, 65)}`);
    assertValidStreams('animeindo-conan', aiConan, { requireNonEmpty: true, requireIndoSubs: false });

    // 9b. AnimeSail (Naruto Shippuden S1E1 & S2E1 + Detective Conan E1 & E1224)
    const asShippuden1 = await animesail.getStreams('31910', 'tv', 1, 1);
    console.log(`  AnimeSail (Naruto Shippuden S1E1): ${asShippuden1.length} stream(s) -> ${asShippuden1[0]?.url?.slice(0, 65)}`);
    assertValidStreams('animesail-shippuden-s1e1', asShippuden1, { requireNonEmpty: true, requireIndoSubs: false });

    const asShippuden2 = await animesail.getStreams('31910', 'tv', 2, 1);
    console.log(`  AnimeSail (Naruto Shippuden S2E1 -> Ep33): ${asShippuden2.length} stream(s) -> ${asShippuden2[0]?.url?.slice(0, 65)}`);
    assertValidStreams('animesail-shippuden-s2e1', asShippuden2, { requireNonEmpty: true, requireIndoSubs: false });

    const asConan1 = await animesail.getStreams('30983', 'tv', 1, 1);
    console.log(`  AnimeSail (Detective Conan E1): ${asConan1.length} stream(s) -> ${asConan1[0]?.url?.slice(0, 65)}`);
    assertValidStreams('animesail-conan-e1', asConan1, { requireNonEmpty: true, requireIndoSubs: false });

    // 10. Sokuja (Dandadan S1E1, TMDB 240411)
    let skStreams = await sokuja.getStreams('240411', 'tv', 1, 1);
    if (skStreams.length === 0) skStreams = await sokuja.getStreams('240411', 'tv', 1, 12);
    console.log(`  Sokuja: ${skStreams.length} stream(s) -> ${skStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('sokuja', skStreams, { requireNonEmpty: true, requireIndoSubs: false });

    // 11. Anichin Donghua (Renegade Immortal, TMDB 223911 S1E1)
    const acStreams = await anichin.getStreams('223911', 'tv', 1, 1);
    console.log(`  Anichin Donghua: ${acStreams.length} stream(s) -> ${acStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('anichin', acStreams, { requireNonEmpty: true, requireIndoSubs: false });

    // 12. Donghub Donghua (may intermittently show JS reload splash on donghive.vip)
    let dhStreams = await donghub.getStreams('223911', 'tv', 1, 172);
    if (dhStreams.length === 0) dhStreams = await donghub.getStreams('223911', 'tv', 1, 100);
    console.log(`  Donghub Donghua: ${dhStreams.length} stream(s) -> ${dhStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('donghub', dhStreams, { requireNonEmpty: false, requireIndoSubs: false });

    // 13. CA3D Donghua (Renegade Immortal, TMDB 223911 S1E1)
    const caStreams = await ca3d.getStreams('223911', 'tv', 1, 1);
    console.log(`  CA3D Donghua: ${caStreams.length} stream(s) -> ${caStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('ca3d', caStreams, { requireNonEmpty: true, requireIndoSubs: false });

    // 14. YunshanID Donghua (Supreme God Emperor, TMDB 107116 S1E669)
    const ysStreams = await yunshanid.getStreams('107116', 'tv', 1, 669);
    console.log(`  YunshanID Donghua: ${ysStreams.length} stream(s) -> ${ysStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('yunshanid', ysStreams, { requireNonEmpty: true, requireIndoSubs: false });

    // 15. TokusatsuIndo (Kamen Rider Gavv, TMDB 263311 S1E50)
    let tkStreams = await tokusatsuindo.getStreams('263311', 'tv', 1, 50);
    if (tkStreams.length === 0) tkStreams = await tokusatsuindo.getStreams('261939', 'tv', 1, 1);
    console.log(`  TokusatsuIndo: ${tkStreams.length} stream(s) -> ${tkStreams[0]?.url?.slice(0, 65)}`);
    assertValidStreams('tokusatsuindo', tkStreams, { requireNonEmpty: true, requireIndoSubs: false });
}

async function runHttpServerTest() {
    console.log('\n[4/4] Testing unified HTTP server (Plugin Repo + Stremio Addon)...');
    const server = http.createServer((req, res) => {
        handleRequest(req, res).catch((err) => {
            res.writeHead(500);
            res.end(err.message);
        });
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;

    try {
        const pluginManifest = await (await fetch(`${base}/manifest.json`)).json();
        assert.strictEqual(pluginManifest.scrapers.length, 21);

        const pluginJs = await (await fetch(`${base}/providers/lk21.js`)).text();
        assert(pluginJs.includes('getStreams'), 'Served provider JS must contain getStreams');

        const stremioManifest = await (await fetch(`${base}/stremio/manifest.json`)).json();
        assert.strictEqual(stremioManifest.id, 'id.nuvio.subindo');

        const streamRes = await (await fetch(`${base}/stremio/providers=dutamovie/stream/movie/tt4154796.json`)).json();
        console.log(`  HTTP /stremio/stream/movie/tt4154796.json -> ${streamRes.streams.length} stream(s)`);
        assert(Array.isArray(streamRes.streams) && streamRes.streams.length > 0, 'Stremio /stream endpoint returned 0 streams');

        const subRes = await (await fetch(`${base}/stremio/providers=dutamovie/subtitles/movie/tt4154796.json`)).json();
        console.log(`  HTTP /stremio/subtitles/movie/tt4154796.json -> ${subRes.subtitles.length} Indonesian subtitle(s)`);
        assert(
            Array.isArray(subRes.subtitles) && subRes.subtitles.some((s) => s.lang === 'ind' && /^https?:\/\//i.test(s.url)),
            'Stremio /subtitles endpoint returned no Indonesian subtitles'
        );
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
    console.log('  OK: HTTP server endpoints passed all checks.');
}

async function main() {
    checkManifestAndBundles();
    await checkUnitLogic();
    await runLiveProviderTests();
    await runHttpServerTest();
    console.log('\nALL VERIFICATION TESTS PASSED!');
}

main().catch((err) => {
    console.error('\nTEST FAILED:', err);
    process.exit(1);
});
