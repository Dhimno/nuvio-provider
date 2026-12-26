/**
 * idlix - Nuvio SubIndo Provider
 * Built from src/idlix/index.js
 */
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};

// src/shared/http.js
var DEFAULT_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36";
function normalizeUrl(url, baseUrl) {
  if (!url) return "";
  const trimmed = String(url).trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("//")) return "https:" + trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (!baseUrl) return trimmed;
  const cleanBase = baseUrl.replace(/\/+$/, "");
  if (trimmed.startsWith("/")) return cleanBase + trimmed;
  return `${cleanBase}/${trimmed}`;
}
function extractOrigin(url) {
  const match = String(url || "").match(/^(https?:\/\/[^/]+)/i);
  return match ? match[1] : "";
}
function fetchRaw(_0) {
  return __async(this, arguments, function* (url, options = {}) {
    const headers = __spreadValues({
      "User-Agent": DEFAULT_USER_AGENT,
      "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7"
    }, options.headers || {});
    const timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 7e3;
    const fetchOpts = __spreadProps(__spreadValues({}, options), { headers });
    delete fetchOpts.timeoutMs;
    if (!fetchOpts.signal && timeoutMs > 0 && typeof AbortController !== "undefined") {
      const controller = new AbortController();
      fetchOpts.signal = controller.signal;
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return yield fetch(url, fetchOpts);
      } finally {
        clearTimeout(timer);
      }
    }
    return fetch(url, fetchOpts);
  });
}
function fetchJson(_0) {
  return __async(this, arguments, function* (url, options = {}) {
    const res = yield fetchRaw(url, __spreadProps(__spreadValues({}, options), {
      headers: __spreadValues({
        Accept: "application/json, text/plain, */*"
      }, options.headers || {})
    }));
    const text = yield res.text();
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
  });
}
function postJson(_0, _1) {
  return __async(this, arguments, function* (url, payload, headers = {}) {
    return fetchJson(url, {
      method: "POST",
      headers: __spreadValues({
        "Content-Type": "application/json"
      }, headers),
      body: typeof payload === "string" ? payload : JSON.stringify(payload)
    });
  });
}
function resolveRedirectUrl(_0) {
  return __async(this, arguments, function* (url, headers = {}) {
    try {
      const res = yield fetchRaw(url, {
        method: "GET",
        redirect: "manual",
        headers
      });
      const loc = res.headers && typeof res.headers.get === "function" ? res.headers.get("location") : null;
      if (loc) return normalizeUrl(loc, extractOrigin(url));
      if (res.url && res.url !== url) return res.url;
    } catch (_) {
    }
    return null;
  });
}

// src/shared/settings.js
function getSettings() {
  return typeof globalThis !== "undefined" && globalThis.SCRAPER_SETTINGS || {};
}
function buildCommonSettings(defaultUrl, options = {}) {
  const items = [
    { type: "header", label: "Koneksi & Mirror" },
    {
      type: "text",
      key: "baseUrl",
      label: "Custom Mirror URL (Opsional)",
      placeholder: defaultUrl,
      description: "Isi jika domain utama terblokir ISP atau sudah berpindah mirror."
    },
    { type: "header", label: "Subtitle & Metadata" },
    {
      type: "toggle",
      key: "enableOpenSubtitles",
      label: "Lampirkan Soft Subtitle Indonesia (OpenSubtitles)",
      defaultValue: options.defaultOpenSubtitles !== void 0 ? options.defaultOpenSubtitles : true
    },
    {
      type: "text",
      key: "tmdbApiKey",
      label: "TMDB API Key (Opsional)",
      placeholder: "Gunakan default jika kosong",
      isPassword: true
    }
  ];
  if (options.includeCloudflare) {
    items.push(
      { type: "header", label: "Cloudflare Bypass (Opsional)" },
      {
        type: "text",
        key: "cfClearance",
        label: "Cookie cf_clearance",
        placeholder: "Tempel nilai cookie cf_clearance dari browser",
        description: "Diperlukan jika situs memblokir permintaan langsung dengan Cloudflare Turnstile."
      },
      {
        type: "text",
        key: "userAgent",
        label: "Custom User-Agent (harus cocok dengan cookie)",
        placeholder: "Mozilla/5.0 ..."
      }
    );
  }
  return items;
}

// src/shared/titleMatch.js
function foldDiacritics(str) {
  let s = String(str || "");
  if (typeof s.normalize === "function") {
    s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  return s.replace(/[ūûúù]/gi, "u").replace(/[ōôóò]/gi, "o").replace(/[āâáà]/gi, "a").replace(/[īîíì]/gi, "i").replace(/[ēêéè]/gi, "e");
}
function cleanIndoTitle(raw) {
  if (!raw) return "";
  return String(raw).replace(/^Nonton\s+(?:Film|Movie|Serial|Drama|Anime)?\s*(?:Sub\s*Indo(?:nesia)?)?\s*/i, "").replace(/^Streaming\s+(?:Film|Movie|Anime)?\s*/i, "").replace(/^Lk21\s*/i, "").replace(/\((?:Episode|Eps?)\s*\d+\s*[-–—]\s*\d+[^)]*\)/gi, "").replace(/\bEpisode\s*\d+\b/gi, "").replace(/\b(?:Sub(?:title)?\s*Indo(?:nesia)?|Batch)\b/gi, "").replace(/\s*[-|/]\s*(?:LK21|NontonDrama|PusatFilm21?|IDLIX|LayarAsia|Otakudesu|Kuramanime).*$/i, "").replace(/\s*streaming\s*gratis$/i, "").replace(/\s+/g, " ").replace(/^[\s\-|/]+|[\s\-|/]+$/g, "").trim();
}
function normalizeTitle(title) {
  if (!title) return "";
  return foldDiacritics(cleanIndoTitle(title)).toLowerCase().replace(/\bshippuuden\b/g, "shippuden").replace(/\(\d{4}\)/g, " ").replace(/[.,!?;:()[\]{}"'`~_/-]+/g, " ").replace(/\b(season|bagian|part)\s*\d+\b/g, " ").replace(/\s+/g, " ").trim();
}
function extractYear(text) {
  const match = String(text || "").match(/\b(19\d{2}|20\d{2})\b/);
  return match ? parseInt(match[1], 10) : null;
}
function tokenOverlapScore(a, b) {
  const tokensA = a.split(" ").filter((w) => w.length > 0);
  const tokensB = b.split(" ").filter((w) => w.length > 0);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  let hits = 0;
  for (const wordA of tokensA) {
    if (tokensB.includes(wordA)) {
      hits += 1;
    } else if (tokensB.some((wordB) => wordB.length > 2 && wordA.length > 2 && (wordB.includes(wordA) || wordA.includes(wordB)))) {
      hits += 0.7;
    }
  }
  return hits / Math.max(tokensA.length, tokensB.length);
}
function scoreCandidate(candidateTitle, targetTitles, targetYear = null, candidateYear = null) {
  const normCand = normalizeTitle(candidateTitle);
  if (!normCand) return 0;
  let bestTitleScore = 0;
  for (const target of targetTitles) {
    const normTarget = normalizeTitle(target);
    if (!normTarget) continue;
    if (normCand === normTarget) {
      bestTitleScore = 1;
      break;
    }
    const overlap = tokenOverlapScore(normTarget, normCand);
    const containsBonus = normCand.includes(normTarget) || normTarget.includes(normCand) ? Math.min(normCand.length, normTarget.length) / Math.max(normCand.length, normTarget.length) : 0;
    const score = Math.max(overlap, containsBonus * 0.9);
    if (score > bestTitleScore) bestTitleScore = score;
  }
  if (bestTitleScore < 0.45) return bestTitleScore;
  if (targetYear && candidateYear) {
    const diff = Math.abs(targetYear - candidateYear);
    if (diff === 0) bestTitleScore += 0.2;
    else if (diff === 1) bestTitleScore += 0.08;
    else if (diff >= 3) bestTitleScore -= 0.25;
  }
  return bestTitleScore;
}
function parseQualityLabel(raw) {
  const text = String(raw || "").toLowerCase();
  if (text.includes("2160") || text.includes("4k")) return "4K";
  if (text.includes("1080") || text.includes("fhd")) return "1080p";
  if (text.includes("720") || text === "hd") return "720p";
  if (text.includes("480") || text === "sd") return "480p";
  if (text.includes("360")) return "360p";
  if (text.includes("240")) return "240p";
  if (text.includes("cam")) return "CAM";
  return "Auto";
}
function qualityRank(qualityLabel) {
  const q = String(qualityLabel || "").toLowerCase();
  if (q.includes("4k") || q.includes("2160")) return 2160;
  const match = q.match(/(\d{3,4})p?/);
  if (match) return parseInt(match[1], 10);
  if (q.includes("auto") || q.includes("multi")) return 900;
  return 100;
}

// src/shared/tmdb.js
var DEFAULT_TMDB_API_KEY = "68e094699525b18a70bab2f86b1fa706";
var metaCache = /* @__PURE__ */ new Map();
var META_CACHE_TTL_MS = 10 * 60 * 1e3;
function resolveApiKey() {
  const settings = getSettings();
  if (settings.tmdbApiKey && String(settings.tmdbApiKey).trim()) {
    return String(settings.tmdbApiKey).trim();
  }
  if (typeof process !== "undefined" && process.env && process.env.TMDB_API_KEY) {
    return process.env.TMDB_API_KEY;
  }
  return DEFAULT_TMDB_API_KEY;
}
function resolveTmdbIdFromImdb(imdbId, mediaType, apiKey) {
  return __async(this, null, function* () {
    const findUrl = `https://api.themoviedb.org/3/find/${encodeURIComponent(imdbId)}?api_key=${apiKey}&external_source=imdb_id`;
    const data = yield fetchJson(findUrl);
    if (!data) return null;
    const isTv = mediaType === "tv" || mediaType === "series";
    const primaryList = isTv ? data.tv_results : data.movie_results;
    const fallbackList = isTv ? data.movie_results : data.tv_results;
    const hit = primaryList && primaryList[0] || fallbackList && fallbackList[0];
    if (!hit || !hit.id) return null;
    return {
      tmdbId: String(hit.id),
      resolvedType: hit.first_air_date !== void 0 || isTv ? "tv" : "movie"
    };
  });
}
function fetchCinemetaFallback(imdbId, mediaType) {
  return __async(this, null, function* () {
    const type = mediaType === "tv" || mediaType === "series" ? "series" : "movie";
    try {
      const data = yield fetchJson(`https://v3-cinemeta.strem.io/meta/${type}/${encodeURIComponent(imdbId)}.json`);
      const meta = data && data.meta;
      if (!meta || !meta.name) return null;
      return {
        tmdbId: null,
        imdbId,
        mediaType: type === "series" ? "tv" : "movie",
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
  });
}
function resolveMediaMeta(id, mediaType = "movie") {
  return __async(this, null, function* () {
    const apiKey = resolveApiKey();
    const rawId = String(id || "").trim();
    if (!rawId) return null;
    const cacheKey = `${mediaType}:${rawId}`;
    const cached = metaCache.get(cacheKey);
    if (cached && Date.now() - cached.at < META_CACHE_TTL_MS) {
      return cached.value;
    }
    let tmdbId = rawId;
    let normalizedType = mediaType === "series" || mediaType === "tv" ? "tv" : "movie";
    let imdbId = null;
    if (rawId.startsWith("tt")) {
      imdbId = rawId;
      try {
        const resolved = yield resolveTmdbIdFromImdb(rawId, normalizedType, apiKey);
        if (resolved) {
          tmdbId = resolved.tmdbId;
          normalizedType = resolved.resolvedType;
        } else {
          return yield fetchCinemetaFallback(rawId, normalizedType);
        }
      } catch (_) {
        return yield fetchCinemetaFallback(rawId, normalizedType);
      }
    }
    const endpoint = normalizedType === "tv" ? "tv" : "movie";
    const detailUrl = `https://api.themoviedb.org/3/${endpoint}/${encodeURIComponent(tmdbId)}?api_key=${apiKey}&append_to_response=external_ids,alternative_titles`;
    try {
      const data = yield fetchJson(detailUrl, { timeoutMs: 5e3 });
      if (!data || !data.title && !data.name) {
        return imdbId ? yield fetchCinemetaFallback(imdbId, normalizedType) : null;
      }
      const title = normalizedType === "tv" ? data.name : data.title;
      const originalTitle = normalizedType === "tv" ? data.original_name : data.original_title;
      const dateStr = normalizedType === "tv" ? data.first_air_date : data.release_date;
      const year = dateStr ? parseInt(String(dateStr).slice(0, 4), 10) || null : null;
      const altObj = data.alternative_titles || {};
      const altList = (altObj.titles || altObj.results || []).map((t) => t.title).filter(Boolean);
      const resolvedImdb = imdbId || data.external_ids && data.external_ids.imdb_id || null;
      const genres = Array.isArray(data.genres) ? data.genres : [];
      const originCountries = Array.isArray(data.origin_country) ? data.origin_country : [];
      const isAnimation = genres.some((g) => g.id === 16 || /animation|anime/i.test(g.name || ""));
      const isAnime = isAnimation && (data.original_language === "ja" || originCountries.includes("JP"));
      const latinAlt = altList.filter((t) => /^[a-zA-Z0-9\s:.'!?&\-()/]+$/.test(t));
      const otherAlt = altList.filter((t) => !latinAlt.includes(t));
      const uniqueTitles = [];
      for (const t of [title, ...latinAlt, originalTitle, ...otherAlt]) {
        if (t && !uniqueTitles.includes(t)) uniqueTitles.push(t);
      }
      const seasons = Array.isArray(data.seasons) ? data.seasons.filter((s) => s && typeof s.season_number === "number" && s.season_number > 0).map((s) => ({
        seasonNumber: s.season_number,
        episodeCount: Number(s.episode_count) || 0
      })).sort((a, b) => a.seasonNumber - b.seasonNumber) : [];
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
        originalLanguage: data.original_language || "",
        seasons
      };
      metaCache.set(cacheKey, { at: Date.now(), value: result });
      return result;
    } catch (_) {
      return imdbId ? yield fetchCinemetaFallback(imdbId, normalizedType) : null;
    }
  });
}

// src/shared/subtitles.js
function normalizeSubtitleLang(raw) {
  const val = String(raw || "").trim().toLowerCase();
  if (!val) return "id";
  if (["id", "ind", "in", "id-id", "indonesian", "indonesia", "bahasa indonesia"].includes(val)) {
    return "id";
  }
  if (["en", "eng", "english"].includes(val)) return "en";
  if (["ms", "may", "msa", "malay", "melayu"].includes(val)) return "ms";
  return val;
}
function subtitleDisplayName(langCode, rawLabel, sourceLabel) {
  const code = normalizeSubtitleLang(langCode);
  let base = rawLabel || code.toUpperCase();
  if (code === "id") base = "Indonesian";
  else if (code === "en") base = "English";
  else if (code === "ms") base = "Malay";
  return sourceLabel ? `${base} (${sourceLabel})` : base;
}
var openSubCache = /* @__PURE__ */ new Map();
var SUB_CACHE_TTL_MS = 10 * 60 * 1e3;
function fetchOpenSubtitlesIndo(imdbId, mediaType = "movie", season = null, episode = null) {
  return __async(this, null, function* () {
    const settings = getSettings();
    if (settings.enableOpenSubtitles === false) return [];
    if (!imdbId || !String(imdbId).startsWith("tt")) return [];
    const stremioType = mediaType === "tv" || mediaType === "series" ? "series" : "movie";
    const contentId = stremioType === "series" && season && episode ? `${imdbId}:${season}:${episode}` : imdbId;
    const cacheKey = `${stremioType}:${contentId}`;
    const cached = openSubCache.get(cacheKey);
    if (cached && Date.now() - cached.at < SUB_CACHE_TTL_MS) {
      return cached.value;
    }
    const url = `https://opensubtitles-v3.strem.io/subtitles/${stremioType}/${contentId}.json`;
    try {
      const data = yield fetchJson(url, { timeoutMs: 3500 });
      const list = data && data.subtitles || [];
      const indoSubs = list.filter((s) => {
        const lang = normalizeSubtitleLang(s.lang || s.language);
        return lang === "id" && s.url;
      });
      const formatted = indoSubs.slice(0, 4).map((s, idx) => {
        const release = s.subtitleFileName || s.movieReleaseName || "";
        const suffix = release ? `OpenSubtitles #${idx + 1}` : `OpenSubtitles #${idx + 1}`;
        return {
          url: s.url,
          language: "id",
          name: `Indonesian (${suffix})`
        };
      });
      openSubCache.set(cacheKey, { at: Date.now(), value: formatted });
      return formatted;
    } catch (_) {
      return [];
    }
  });
}
function mergeSubtitles(...lists) {
  const seen = /* @__PURE__ */ new Set();
  const merged = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const sub of list) {
      if (!sub || !sub.url) continue;
      if (seen.has(sub.url)) continue;
      seen.add(sub.url);
      const language = normalizeSubtitleLang(sub.language || sub.lang);
      merged.push(__spreadValues({
        url: sub.url,
        language,
        name: sub.name || subtitleDisplayName(language)
      }, sub.headers ? { headers: sub.headers } : {}));
    }
  }
  merged.sort((a, b) => {
    if (a.language === "id" && b.language !== "id") return -1;
    if (a.language !== "id" && b.language === "id") return 1;
    return 0;
  });
  return merged;
}

// src/shared/streams.js
function finalizeNuvioStreams(_0, _1, _2, _3) {
  return __async(this, arguments, function* (providerName, mediaTitle, rawStreams, meta, season = null, episode = null, opts = {}) {
    if (!Array.isArray(rawStreams) || rawStreams.length === 0) return [];
    const includeOpenSubs = opts.includeOpenSubtitles !== false;
    const openSubs = includeOpenSubs && meta && meta.imdbId ? yield opts.openSubsPromise || fetchOpenSubtitlesIndo(meta.imdbId, meta.mediaType, season, episode) : [];
    const seenUrls = /* @__PURE__ */ new Set();
    const formatted = [];
    for (const item of rawStreams) {
      if (!item || !item.url) continue;
      if (seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);
      const quality = item.quality || "Auto";
      const serverLabel = item.serverLabel || "Direct";
      const subTag = item.subLabel || "Sub Indo";
      const subtitles = mergeSubtitles(item.subtitles || [], openSubs);
      const streamObj = {
        name: `${providerName} \u2022 ${serverLabel}`,
        title: `${mediaTitle} [${quality}] [${subTag}]`,
        url: item.url,
        quality,
        language: "id",
        provider: providerName,
        type: item.url.includes(".m3u8") ? "hls" : "direct"
      };
      if (item.headers && Object.keys(item.headers).length > 0) {
        streamObj.headers = item.headers;
      }
      if (subtitles.length > 0) {
        streamObj.subtitles = subtitles;
      }
      formatted.push(streamObj);
    }
    formatted.sort((a, b) => qualityRank(b.quality) - qualityRank(a.quality));
    return formatted;
  });
}

// src/idlix/index.js
var BACKUP_HOSTS = ["https://idlixian.com", "https://idlix.com"];
var DEFAULT_IDLIX_URL = "https://z3.idlixku.com";
function buildIdlixHeaders(baseUrl, extra = {}) {
  const settings = getSettings();
  const headers = __spreadValues({
    Accept: "application/json, text/plain, */*",
    Referer: `${baseUrl}/`,
    Origin: baseUrl
  }, extra);
  if (settings.userAgent && String(settings.userAgent).trim()) {
    headers["User-Agent"] = String(settings.userAgent).trim();
  }
  if (settings.cfClearance && String(settings.cfClearance).trim()) {
    const rawCookie = String(settings.cfClearance).trim();
    headers.Cookie = rawCookie.includes("cf_clearance=") ? rawCookie : `cf_clearance=${rawCookie}`;
  }
  return headers;
}
function resolveIdlixOrigin() {
  return __async(this, null, function* () {
    const settings = getSettings();
    if (settings.baseUrl && String(settings.baseUrl).trim()) {
      return String(settings.baseUrl).trim().replace(/\/+$/, "");
    }
    for (const backup of BACKUP_HOSTS) {
      const target = yield resolveRedirectUrl(`${backup}/`);
      if (target && !BACKUP_HOSTS.some((b) => target.startsWith(b))) {
        return target.replace(/\/+$/, "");
      }
    }
    return DEFAULT_IDLIX_URL;
  });
}
function resolveContentId(baseUrl, bestMatch, wantSeries, season, episode, headers) {
  return __async(this, null, function* () {
    const slug = bestMatch.slug;
    if (!wantSeries) {
      const movieData = yield fetchJson(`${baseUrl}/api/movies/${slug}`, { headers });
      return movieData && movieData.id ? String(movieData.id) : null;
    }
    const sNum = Number(season || 1);
    const eNum = Number(episode || 1);
    try {
      const seasonData = yield fetchJson(`${baseUrl}/api/series/${slug}/season/${sNum}`, { headers });
      const episodes = seasonData && seasonData.season && seasonData.season.episodes || seasonData && seasonData.episodes || [];
      const matched = episodes.find((ep) => Number(ep.episodeNumber) === eNum);
      if (matched && matched.id) return String(matched.id);
    } catch (_) {
    }
    try {
      const seriesData = yield fetchJson(`${baseUrl}/api/series/${slug}`, { headers });
      const defEps = seriesData && seriesData.defaultSeason && seriesData.defaultSeason.episodes || [];
      const matched = defEps.find((ep) => Number(ep.episodeNumber) === eNum);
      if (matched && matched.id) return String(matched.id);
    } catch (_) {
    }
    try {
      const seriesAlt = yield fetchJson(`${baseUrl}/api/serieses/${slug}`, { headers });
      const seasons = seriesAlt && seriesAlt.seasons || [];
      const targetS = seasons.find((s) => Number(s.seasonNumber) === sNum);
      const eps = targetS && targetS.episodes || [];
      const matched = eps.find((ep) => Number(ep.episodeNumber) === eNum);
      if (matched && matched.id) return String(matched.id);
    } catch (_) {
    }
    return null;
  });
}
function mapRedeemSubtitles(subsArray, baseUrl) {
  if (!Array.isArray(subsArray)) return [];
  return subsArray.map((sub) => {
    if (!sub || !sub.path) return null;
    const language = normalizeSubtitleLang(sub.lang || sub.label || "id");
    const url = normalizeUrl(sub.path, baseUrl);
    return {
      url,
      language,
      name: subtitleDisplayName(language, sub.label || sub.lang, "IDLIX")
    };
  }).filter(Boolean);
}
function sleepMs(ms) {
  if (typeof setTimeout !== "function" || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function fetchIdlixSessionStreams(baseUrl, contentId, wantSeries, pageUrl) {
  return __async(this, null, function* () {
    const headers = buildIdlixHeaders(baseUrl, { Referer: pageUrl });
    const playInfoType = wantSeries ? "episode" : "movie";
    const playInfo = yield fetchJson(`${baseUrl}/api/watch/play-info/${playInfoType}/${contentId}`, { headers });
    if (!playInfo || !playInfo.gateToken) return [];
    if (playInfo.verification) {
      console.warn("[IDLIX] Turnstile verification required for guest playback; configure cf_clearance or try another provider.");
      return [];
    }
    if (playInfo.kind === "gate" && playInfo.unlockAt && playInfo.serverNow) {
      const waitMs = Math.max(0, Number(playInfo.unlockAt) - Number(playInfo.serverNow));
      if (waitMs > 0 && waitMs <= 16500) {
        yield sleepMs(waitMs + 300);
      }
    }
    let claimJson = yield postJson(`${baseUrl}/api/watch/session/claim`, { gateToken: playInfo.gateToken }, headers);
    let retries = 0;
    while (claimJson && claimJson.kind === "pending" && retries < 3) {
      const rem = Math.min(Math.max(500, Number(claimJson.remainingMs || 1e3) + 200), 3e3);
      yield sleepMs(rem);
      claimJson = yield postJson(`${baseUrl}/api/watch/session/claim`, { gateToken: playInfo.gateToken }, headers);
      retries++;
    }
    const claim = claimJson && claimJson.claim;
    let streamUrl = claimJson && claimJson.initialMasterUrl;
    let subtitles = [];
    if (claim) {
      const rawRedeem = claimJson && claimJson.redeemUrl || "";
      const redeemUrl = rawRedeem.startsWith("http") ? rawRedeem : rawRedeem ? `${baseUrl}${rawRedeem.startsWith("/api") ? "" : "/api"}${rawRedeem}` : `${baseUrl}/api/watch/session/redeem`;
      try {
        const redeemRes = yield postJson(redeemUrl, { claim, mode: "browser" }, headers);
        if (redeemRes && redeemRes.url) {
          streamUrl = redeemRes.url;
          subtitles = mapRedeemSubtitles(redeemRes.subtitles, baseUrl);
        }
      } catch (_) {
      }
      if (!streamUrl && !redeemUrl.includes("majorplay.net")) {
        try {
          const pentos = yield postJson("https://e2e.majorplay.net/api/play", { claim, mode: "browser" }, headers);
          if (pentos && pentos.url) {
            streamUrl = pentos.url;
            subtitles = mapRedeemSubtitles(pentos.subtitles, baseUrl);
          }
        } catch (_) {
        }
      }
    }
    if (!streamUrl) return [];
    const maxH = claimJson && claimJson.maxHeight || 720;
    return [
      {
        url: streamUrl,
        quality: parseQualityLabel(String(maxH)),
        serverLabel: "Majorplay HLS",
        headers: {
          Origin: baseUrl,
          Referer: `${baseUrl}/`
        },
        subtitles
      }
    ];
  });
}
function getStreams(tmdbId, mediaType, season, episode) {
  return __async(this, null, function* () {
    try {
      const meta = yield resolveMediaMeta(tmdbId, mediaType);
      if (!meta || !meta.title) return [];
      const baseUrl = yield resolveIdlixOrigin();
      const headers = buildIdlixHeaders(baseUrl);
      const wantSeries = meta.mediaType === "tv";
      let bestMatch = null;
      let bestScore = 0;
      for (const query of meta.titles.slice(0, 2)) {
        let searchJson = null;
        try {
          const res = yield fetchRaw(`${baseUrl}/api/search?q=${encodeURIComponent(query)}`, { headers });
          if (res.status === 403 || res.status === 503) {
            console.warn(`[IDLIX] Blocked by Cloudflare (${res.status}) on ${baseUrl}. Set cf_clearance + User-Agent or mirror URL in Settings.`);
            return [];
          }
          if (!res.ok) continue;
          searchJson = yield res.json();
        } catch (err) {
          console.warn("[IDLIX] Search request failed:", err.message);
          return [];
        }
        const results = searchJson && searchJson.results || [];
        for (const item of results) {
          const isSeries = item.contentType === "tv_series" || item.contentType === "series";
          if (isSeries !== wantSeries) continue;
          const candYear = extractYear(item.releaseDate || item.firstAirDate || item.title);
          const score = scoreCandidate(item.title, meta.titles, meta.year, candYear);
          if (score > bestScore && item.slug) {
            bestScore = score;
            bestMatch = item;
          }
        }
        if (bestScore >= 0.85) break;
      }
      if (!bestMatch || bestScore < 0.55) return [];
      const contentId = yield resolveContentId(baseUrl, bestMatch, wantSeries, season, episode, headers);
      if (!contentId) return [];
      const pageUrl = wantSeries ? `${baseUrl}/series/${bestMatch.slug}/season/${season || 1}/episode/${episode || 1}` : `${baseUrl}/movie/${bestMatch.slug}`;
      const rawStreams = yield fetchIdlixSessionStreams(baseUrl, contentId, wantSeries, pageUrl);
      const displayTitle = wantSeries ? `${meta.title} S${String(season || 1).padStart(2, "0")}E${String(episode || 1).padStart(2, "0")}` : meta.title;
      return yield finalizeNuvioStreams("IDLIX", displayTitle, rawStreams, meta, season, episode);
    } catch (err) {
      console.error("[IDLIX] Error:", err.message);
      return [];
    }
  });
}
function onSettings() {
  return __async(this, null, function* () {
    return buildCommonSettings(DEFAULT_IDLIX_URL, { includeCloudflare: true });
  });
}
module.exports = { getStreams, onSettings };
