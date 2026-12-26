/**
 * lk21 - Nuvio SubIndo Provider
 * Built from src/lk21/index.js
 */
var __create = Object.create;
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __getProtoOf = Object.getPrototypeOf;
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
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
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

// src/lk21/index.js
var import_cheerio_without_node_native = __toESM(require("cheerio-without-node-native"));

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
function fetchText(_0) {
  return __async(this, arguments, function* (url, options = {}) {
    const res = yield fetchRaw(url, options);
    const text = yield res.text();
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status} for ${url}`);
      err.status = res.status;
      err.body = text;
      throw err;
    }
    return text;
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
function postFormJson(_0, _1) {
  return __async(this, arguments, function* (url, formData, headers = {}) {
    const body = Object.keys(formData).map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(formData[k])}`).join("&");
    return fetchJson(url, {
      method: "POST",
      headers: __spreadValues({
        "Content-Type": "application/x-www-form-urlencoded"
      }, headers),
      body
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
function decodeBase64String(b64) {
  if (typeof atob === "function") {
    return atob(b64);
  }
  if (typeof Buffer !== "undefined") {
    return Buffer.from(b64, "base64").toString("latin1");
  }
  throw new Error("No base64 decoder available");
}
function extractAbyssSubtitles(encPayload, sourceLabel = "Abyss") {
  try {
    const decoded = decodeBase64String(encPayload);
    const parsed = JSON.parse(decoded);
    const md5Id = parsed && parsed.md5_id;
    const subs = parsed && parsed.config && parsed.config.subtitles;
    if (!md5Id || !Array.isArray(subs)) return [];
    return subs.map((sub) => {
      if (!sub || !sub.slug) return null;
      const ext = sub.type || "srt";
      const lang = normalizeSubtitleLang(sub.lang || sub.language || "id");
      return {
        url: `https://cdn.iamcdn.net/subtitle/${md5Id}/${sub.slug}.${ext}`,
        language: lang,
        name: subtitleDisplayName(lang, sub.label || sub.lang, sourceLabel)
      };
    }).filter(Boolean);
  } catch (_) {
    return [];
  }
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

// src/shared/extractors.js
var abyssCache = /* @__PURE__ */ new Map();
var ABYSS_CACHE_TTL_MS = 5 * 60 * 1e3;
function extractAbyss(embedUrl, refererUrl) {
  return __async(this, null, function* () {
    try {
      const cached = abyssCache.get(embedUrl);
      if (cached && Date.now() - cached.at < ABYSS_CACHE_TTL_MS) {
        return cached.value;
      }
      const html = yield fetchText(embedUrl, {
        timeoutMs: 6e3,
        headers: refererUrl ? { Referer: refererUrl } : {}
      });
      const match = html.match(/(?:const|var|let)\s+datas\s*=\s*["']([^"']*)["']/);
      if (!match || !match[1]) return { streams: [], subtitles: [] };
      const enc = match[1];
      const subtitles = extractAbyssSubtitles(enc, "Abyss");
      let decJson = null;
      for (const attemptTimeout of [8e3, 8e3]) {
        try {
          decJson = yield fetchJson("https://enc-dec.app/api/dec-abyss", {
            method: "POST",
            timeoutMs: attemptTimeout,
            headers: {
              "Content-Type": "application/json",
              Origin: "https://playhydrax.com",
              Referer: "https://playhydrax.com/"
            },
            body: JSON.stringify({ text: enc })
          });
          if (decJson && decJson.result && Array.isArray(decJson.result.sources)) break;
        } catch (_) {
        }
      }
      const sources = decJson && decJson.result && decJson.result.sources || [];
      const streams = sources.filter((s) => s && s.status !== false && s.url && /^https?:\/\//i.test(s.url)).map((s) => ({
        url: s.url,
        quality: parseQualityLabel(s.type || s.label || ""),
        serverLabel: `HydraX ${s.type || ""}`.trim(),
        headers: { Referer: "https://abyssplayer.com/" },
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
  });
}
function extractPlayCdn(embedUrl) {
  return __async(this, null, function* () {
    try {
      const slug = String(embedUrl).split("/").pop().split("?")[0];
      if (!slug) return [];
      const res = yield fetchJson(`https://playcdn.de/verify/${slug}`, {
        headers: {
          Referer: embedUrl,
          "X-Requested-With": "XMLHttpRequest"
        }
      });
      if (!res || !res.fileUrl) return [];
      return [
        {
          url: res.fileUrl,
          quality: "1080p",
          serverLabel: "PlayCDN HLS",
          headers: { Referer: "https://playcdn.de/" },
          subtitles: []
        }
      ];
    } catch (_) {
      return [];
    }
  });
}
function extractVideonode(playerUrl) {
  return __async(this, null, function* () {
    const match = String(playerUrl || "").match(/\/iframe3\/([^/]+)\/([^/?&]+)/);
    if (!match) return { streams: [], subtitles: [] };
    const host = match[1];
    const id = match[2];
    try {
      const res = yield postFormJson(
        "https://videonode.de/api.php",
        { host, id },
        {
          Referer: playerUrl,
          Origin: "https://videonode.de"
        }
      );
      const embedUrl = res && res.embedUrl;
      if (!embedUrl) return { streams: [], subtitles: [] };
      if (/hydrax|abyssplayer|playhydrax/i.test(host) || /hydrax|abyss/i.test(embedUrl)) {
        return yield extractAbyss(embedUrl, playerUrl);
      }
      if (/playcdn\.de/i.test(embedUrl)) {
        const streams = yield extractPlayCdn(embedUrl);
        return { streams, subtitles: [] };
      }
      return { streams: [], subtitles: [] };
    } catch (_) {
      return { streams: [], subtitles: [] };
    }
  });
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

// src/lk21/index.js
var MOVIE_MIRRORS = ["https://tv13.lk21official.cc", "https://tv12.lk21official.cc"];
var SERIES_MIRRORS = ["https://tv1.nontondrama.vip", "https://tv.nontondrama.vip", "https://tv9.nontondrama.my"];
var DEFAULT_MOVIE_URL = MOVIE_MIRRORS[0];
var DEFAULT_SERIES_URL = SERIES_MIRRORS[0];
var DEFAULT_SEARCH_API = "https://gudangvape.com";
function probeMirror(mirrors) {
  return __async(this, null, function* () {
    for (const candidate of mirrors) {
      const redirected = yield resolveRedirectUrl(candidate + "/");
      if (redirected) return redirected.replace(/\/+$/, "");
      try {
        const res = yield fetch(candidate + "/", { method: "HEAD" });
        if (res && res.status < 500) return candidate.replace(/\/+$/, "");
      } catch (_) {
      }
    }
    return mirrors[0];
  });
}
function resolveActiveOrigins() {
  return __async(this, null, function* () {
    const settings = getSettings();
    if (settings.baseUrl && String(settings.baseUrl).trim()) {
      const custom = String(settings.baseUrl).trim().replace(/\/+$/, "");
      return { movieOrigin: custom, seriesOrigin: custom };
    }
    const [movieOrigin, seriesOrigin] = yield Promise.all([
      probeMirror(MOVIE_MIRRORS),
      probeMirror(SERIES_MIRRORS)
    ]);
    return { movieOrigin, seriesOrigin };
  });
}
function discoverSearchApi(seriesOrigin) {
  return __async(this, null, function* () {
    try {
      const html = yield fetchText(seriesOrigin + "/", { headers: { Referer: seriesOrigin + "/" } });
      const match = html.match(/data-search_url=["']([^"']+)["']/i);
      if (match && match[1]) return match[1].replace(/\/+$/, "");
    } catch (_) {
    }
    return DEFAULT_SEARCH_API;
  });
}
function searchCandidates(query, movieOrigin, seriesOrigin) {
  return __async(this, null, function* () {
    const apiBase = yield discoverSearchApi(seriesOrigin);
    try {
      const json = yield fetchJson(`${apiBase}/search.php?s=${encodeURIComponent(query)}&page=1`, {
        headers: {
          Referer: seriesOrigin + "/",
          Origin: seriesOrigin
        }
      });
      const items = json && json.data || [];
      if (items.length > 0) {
        return items.map((item) => {
          const isSeries = String(item.type || "").toLowerCase() === "series";
          const slug = String(item.slug || "").replace(/^\/+/, "");
          return {
            title: item.title || slug,
            year: item.year ? parseInt(item.year, 10) || null : extractYear(item.title),
            isSeries,
            url: `${isSeries ? seriesOrigin : movieOrigin}/${slug}`
          };
        });
      }
    } catch (_) {
    }
    try {
      const html = yield fetchText(`${seriesOrigin}/search?s=${encodeURIComponent(query)}`, {
        headers: { Referer: seriesOrigin + "/" }
      });
      const $ = import_cheerio_without_node_native.default.load(html);
      const results = [];
      $("article").each((_, el) => {
        const link = $(el).find('a[itemprop="url"], figure a, a').first();
        const href = link.attr("href");
        if (!href || href.startsWith("#")) return;
        const title = $(el).find('h3.poster-title, [itemprop="name"], h3').first().text().trim() || link.attr("title") || "";
        const isSeries = $(el).find("span.episode").length > 0 || href.includes("nontondrama");
        results.push({
          title,
          year: extractYear($(el).find('span.year, [itemprop="datePublished"]').text() || title),
          isSeries,
          url: normalizeUrl(href, isSeries ? seriesOrigin : movieOrigin)
        });
      });
      return results;
    } catch (_) {
      return [];
    }
  });
}
function resolveSeriesEpisodeUrl(html, season, episode, seriesOrigin) {
  const $ = import_cheerio_without_node_native.default.load(html);
  const seasonDataRaw = $("script#season-data").html() || $("script#season-data").text();
  if (!seasonDataRaw) return null;
  try {
    const seasonsJson = JSON.parse(seasonDataRaw);
    const seasonKey = String(season || 1);
    const list = seasonsJson[seasonKey] || seasonsJson[Number(seasonKey)] || [];
    const targetEp = Number(episode || 1);
    const found = list.find((ep) => Number(ep.episode_no || ep.episode) === targetEp);
    if (found && found.slug) {
      return `${seriesOrigin}/${String(found.slug).replace(/^\/+/, "")}`;
    }
  } catch (_) {
  }
  return null;
}
function collectPlayerUrls(html) {
  const $ = import_cheerio_without_node_native.default.load(html);
  const players = [];
  $("#player-list li a").each((_, el) => {
    const url = $(el).attr("data-url") || $(el).attr("href");
    const server = $(el).attr("data-server") || $(el).text().trim() || "";
    if (url && /^https?:\/\//i.test(url)) {
      players.push({ server, url });
    }
  });
  if (players.length === 0) {
    const iframeSrc = $("iframe#main-player").attr("src") || $('iframe[src*="videonode"]').attr("src");
    if (iframeSrc) players.push({ server: "Main", url: normalizeUrl(iframeSrc, "https://videonode.de") });
  }
  return players.sort((a, b) => {
    const score = (p) => /hydrax/i.test(p.url) || /hydrax/i.test(p.server) ? 2 : /p2p/i.test(p.url) ? 1 : 0;
    return score(b) - score(a);
  });
}
function getStreams(tmdbId, mediaType, season, episode) {
  return __async(this, null, function* () {
    try {
      const meta = yield resolveMediaMeta(tmdbId, mediaType);
      if (!meta || !meta.title) return [];
      const { movieOrigin, seriesOrigin } = yield resolveActiveOrigins();
      const wantSeries = meta.mediaType === "tv";
      let bestMatch = null;
      let bestScore = 0;
      for (const query of meta.titles.slice(0, 2)) {
        const candidates = yield searchCandidates(query, movieOrigin, seriesOrigin);
        for (const cand of candidates) {
          if (cand.isSeries !== wantSeries) continue;
          const score = scoreCandidate(cand.title, meta.titles, meta.year, cand.year);
          if (score > bestScore) {
            bestScore = score;
            bestMatch = cand;
          }
        }
        if (bestScore >= 0.85) break;
      }
      if (!bestMatch || bestScore < 0.55) return [];
      let targetUrl = bestMatch.url;
      const referer = wantSeries ? `${seriesOrigin}/` : `${movieOrigin}/`;
      if (wantSeries) {
        const seriesHtml = yield fetchText(bestMatch.url, { headers: { Referer: referer } });
        const epUrl = resolveSeriesEpisodeUrl(seriesHtml, season, episode, seriesOrigin);
        if (!epUrl) return [];
        targetUrl = epUrl;
      }
      const pageHtml = yield fetchText(targetUrl, { headers: { Referer: referer } });
      const players = collectPlayerUrls(pageHtml);
      if (players.length === 0) return [];
      const extractedResults = yield Promise.allSettled(
        players.slice(0, 4).map((p) => extractVideonode(p.url))
      );
      const rawStreams = [];
      for (const res of extractedResults) {
        if (res.status === "fulfilled" && res.value && Array.isArray(res.value.streams)) {
          rawStreams.push(...res.value.streams);
        }
      }
      const displayTitle = wantSeries ? `${meta.title} S${String(season || 1).padStart(2, "0")}E${String(episode || 1).padStart(2, "0")}` : meta.title;
      return yield finalizeNuvioStreams("LK21", displayTitle, rawStreams, meta, season, episode);
    } catch (err) {
      console.error("[LK21] Error:", err.message);
      return [];
    }
  });
}
function onSettings() {
  return __async(this, null, function* () {
    return buildCommonSettings(DEFAULT_MOVIE_URL);
  });
}
module.exports = { getStreams, onSettings };
