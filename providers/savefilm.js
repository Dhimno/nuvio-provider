/**
 * savefilm - Nuvio SubIndo Provider
 * Built from src/savefilm/index.js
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

// src/shared/muvipro.js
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
function pickSearchQueries(titles, maxCount = 4) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const push = (val) => {
    const clean = String(val || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  };
  const latinTitles = (titles || []).filter((t) => /[a-zA-Z]/.test(foldDiacritics(t)));
  for (const rawTitle of latinTitles) {
    const folded = foldDiacritics(rawTitle);
    push(folded);
    if (/shippuden/i.test(folded)) {
      push(folded.replace(/shippuden/gi, "Shippuuden"));
    }
    if (/\b[a-zA-Z]{2,4}\s+[a-zA-Z]{2,4}\s+[a-zA-Z]{2,4}\b/.test(folded)) {
      push(folded.replace(/\s+/g, ""));
    }
  }
  for (const t of titles || []) {
    push(foldDiacritics(t));
  }
  return out.slice(0, maxCount);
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
function base64UrlToUint8Array(b64url) {
  let b64 = String(b64url || "").trim().replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) b64 += "=";
  const raw = decodeBase64String(b64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i) & 255;
  }
  return bytes;
}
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
function extractByse(embedUrl) {
  return __async(this, null, function* () {
    try {
      const domainMatch = String(embedUrl || "").match(/^https?:\/\/([^/]+)/i);
      const codeMatch = String(embedUrl || "").match(/\/e\/([a-zA-Z0-9_-]+)/);
      if (!domainMatch || !codeMatch) return [];
      if (typeof crypto === "undefined" || !crypto.subtle) return [];
      const domain = domainMatch[1];
      const code = codeMatch[1];
      const json = yield fetchJson(`https://${domain}/api/videos/${code}/`, {
        headers: { Referer: embedUrl }
      });
      const playback = json && json.playback;
      if (!playback || !playback.iv || !playback.payload || !Array.isArray(playback.key_parts)) return [];
      const version = parseInt(playback.version || "1", 10) || 1;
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
      const cryptoKey = yield crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["decrypt"]);
      const decryptedBuf = yield crypto.subtle.decrypt({ name: "AES-GCM", iv: ivBytes }, cryptoKey, payloadBytes);
      const decryptedText = new TextDecoder().decode(new Uint8Array(decryptedBuf));
      const parsed = JSON.parse(decryptedText);
      const sources = parsed && parsed.sources;
      if (!Array.isArray(sources)) return [];
      return sources.filter((s) => s && s.url).map((s) => ({
        url: s.url,
        quality: parseQualityLabel(s.label || "1080p"),
        serverLabel: `Byse ${s.label || ""}`.trim(),
        headers: { Referer: `https://${domain}/` },
        subtitles: []
      }));
    } catch (_) {
      return [];
    }
  });
}
function unpackPackedScript(html) {
  const regex = /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\}\(\s*(['"])([\s\S]*?)\1\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(['"])([\s\S]*?)\5\.split\(\s*['"]\|['"]\s*\)/g;
  let out = "";
  let match;
  while ((match = regex.exec(String(html || ""))) !== null) {
    const p = match[2];
    const a = parseInt(match[3], 10);
    const c = parseInt(match[4], 10);
    const k = match[6].split("|");
    if (!a || !c) continue;
    const encode = (n) => (n < a ? "" : encode(Math.floor(n / a))) + ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
    const dict = {};
    for (let i = c - 1; i >= 0; i--) {
      dict[encode(i)] = k[i] || encode(i);
    }
    out += p.replace(/\b\w+\b/g, (w) => dict[w] !== void 0 ? dict[w] : w) + "\n";
  }
  return out || null;
}
function extractPackedEmbed(embedUrl, refererUrl, labelPrefix = "Stream") {
  return __async(this, null, function* () {
    try {
      let targetUrl = String(embedUrl || "").trim();
      targetUrl = targetUrl.replace("/d/", "/v/").replace("/download/", "/v/").replace("/file/", "/v/").replace("/f/", "/v/");
      const origin = extractOrigin(targetUrl);
      const html = yield fetchText(targetUrl, {
        headers: {
          Referer: refererUrl || `${origin}/`,
          Origin: origin
        }
      });
      const unpacked = unpackPackedScript(html) || html;
      const m3u8Matches = [...unpacked.matchAll(/["']((?:https?:)?\/\/[^"']+\.m3u8[^"']*)["']/gi)].map(
        (m) => normalizeUrl(m[1], origin)
      );
      const uniqueUrls = [...new Set(m3u8Matches)].filter((u) => /^https?:\/\//i.test(u));
      return uniqueUrls.map((u, idx) => ({
        url: u,
        quality: "1080p",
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
  });
}
function decodeVoePayload(encoded) {
  let s = String(encoded || "").replace(/[a-zA-Z]/g, (c) => {
    const base = c <= "Z" ? 65 : 97;
    return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base);
  });
  const tokens = ["@$", "^^", "~@", "%?", "*~", "!!", "#&"];
  for (let i = 0; i < tokens.length; i++) {
    s = s.split(tokens[i]).join("");
  }
  const b1 = decodeBase64String(s);
  let shifted = "";
  for (let i = 0; i < b1.length; i++) {
    shifted += String.fromCharCode(b1.charCodeAt(i) - 3);
  }
  const rev = shifted.split("").reverse().join("");
  return JSON.parse(decodeBase64String(rev));
}
function extractVoe(embedUrl, refererUrl) {
  return __async(this, null, function* () {
    try {
      let currentUrl = String(embedUrl || "").trim();
      let html = yield fetchText(currentUrl, {
        timeoutMs: 5500,
        headers: { Referer: refererUrl || "https://voe.sx/" }
      });
      const redirMatch = html.match(/window\.location\.href\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
      if (redirMatch && redirMatch[1]) {
        currentUrl = redirMatch[1];
        html = yield fetchText(currentUrl, {
          timeoutMs: 5500,
          headers: { Referer: "https://voe.sx/" }
        });
      }
      const origin = extractOrigin(currentUrl) || "https://voe.sx";
      const streams = [];
      const seen = /* @__PURE__ */ new Set();
      const jsonScript = html.match(/<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/i);
      if (jsonScript && jsonScript[1]) {
        try {
          const arr = JSON.parse(jsonScript[1]);
          const payload = Array.isArray(arr) ? arr[0] : arr;
          if (typeof payload === "string" && payload.length > 20) {
            const data = decodeVoePayload(payload);
            const hls = data && (data.source || data.hls || data.file && data.file.hls);
            const mp4 = data && (data.direct_access_url || data.mp4);
            if (hls && /^https?:\/\//i.test(hls) && !seen.has(hls)) {
              seen.add(hls);
              streams.push({
                url: hls,
                quality: "1080p",
                serverLabel: "VOE HLS",
                headers: { Referer: `${origin}/`, Origin: origin },
                subtitles: []
              });
            }
            if (mp4 && /^https?:\/\//i.test(mp4) && !seen.has(mp4)) {
              seen.add(mp4);
              streams.push({
                url: mp4,
                quality: "720p",
                serverLabel: "VOE MP4",
                headers: { Referer: `${origin}/`, Origin: origin },
                subtitles: []
              });
            }
          }
        } catch (_) {
        }
      }
      if (streams.length === 0) {
        const hlsMatch = html.match(/['"]hls['"]\s*:\s*['"]([^'"]+)['"]/i);
        if (hlsMatch && hlsMatch[1]) {
          let u = hlsMatch[1];
          if (!/^https?:\/\//i.test(u)) {
            try {
              u = decodeBase64String(u);
            } catch (_) {
            }
          }
          if (/^https?:\/\//i.test(u)) {
            streams.push({
              url: u,
              quality: "1080p",
              serverLabel: "VOE HLS",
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

// src/shared/muvipro.js
var CLOUDX_DOMAINS_URL = "https://raw.githubusercontent.com/Asm0d3usX/CloudX/builds/Website.json";
var PACKED_HOSTS_RE = /dingtezuni|movearnpre|dintezuvio|mivalyo|ryderjet|morencius|bingezove|smoothpre|hglink|ghbrisk|dhcplay|streamwish|playerwish/i;
var cloudxCache = null;
var cloudxCacheAt = 0;
var CLOUDX_TTL_MS = 10 * 60 * 1e3;
function resolveMuviProBaseUrl(defaultUrl, cloudxKey = null) {
  return __async(this, null, function* () {
    const settings = getSettings();
    if (settings.baseUrl && String(settings.baseUrl).trim()) {
      return String(settings.baseUrl).trim().replace(/\/+$/, "");
    }
    if (cloudxKey) {
      try {
        const now = Date.now();
        if (!cloudxCache || now - cloudxCacheAt >= CLOUDX_TTL_MS) {
          const json = yield fetchJson(CLOUDX_DOMAINS_URL, { timeoutMs: 3e3 });
          if (json && typeof json === "object") {
            cloudxCache = json;
            cloudxCacheAt = now;
          }
        }
        const arr = cloudxCache && cloudxCache[cloudxKey];
        const dynamicUrl = Array.isArray(arr) ? arr[0] : arr;
        if (dynamicUrl && /^https?:\/\//i.test(dynamicUrl)) {
          return String(dynamicUrl).replace(/\/+$/, "");
        }
      } catch (_) {
      }
    }
    return String(defaultUrl).replace(/\/+$/, "");
  });
}
function searchMuviPro(query, baseUrl) {
  return __async(this, null, function* () {
    const seen = /* @__PURE__ */ new Set();
    const results = [];
    const primaryUrl = `${baseUrl}/?s=${encodeURIComponent(query)}&post_type[]=post&post_type[]=tv`;
    const fallbackUrl = `${baseUrl}/?s=${encodeURIComponent(query)}`;
    let html = "";
    try {
      html = yield fetchText(primaryUrl, { timeoutMs: 6e3, headers: { Referer: `${baseUrl}/` } });
    } catch (_) {
      try {
        html = yield fetchText(fallbackUrl, { timeoutMs: 6e3, headers: { Referer: `${baseUrl}/` } });
      } catch (__) {
        return results;
      }
    }
    if (!html || /One moment, please|Just a moment|cf-chl/i.test(html)) {
      return results;
    }
    const $ = import_cheerio_without_node_native.default.load(html);
    $("article.item-infinite, article.item, article").each((_, el) => {
      const a = $(el).find("h2.entry-title a, .entry-title a, .content-thumbnail a, a[href]").first();
      const href = a.attr("href");
      if (!href || href.startsWith("#")) return;
      const fullUrl = normalizeUrl(href, baseUrl);
      if (seen.has(fullUrl)) return;
      seen.add(fullUrl);
      const title = $(el).find("h2.entry-title a, .entry-title a").first().text().trim() || a.attr("title") || "";
      if (!title) return;
      const isSeries = fullUrl.includes("/tv/") || fullUrl.includes("/eps/") || $(el).find(".gmr-numbeps").length > 0 || /\bSeason\s*\d+\b/i.test(title);
      results.push({
        title,
        year: extractYear(title),
        isSeries,
        url: fullUrl
      });
    });
    return results;
  });
}
function findEpisodeUrl(seriesHtml, targetSeason, targetEpisode, baseUrl) {
  const $ = import_cheerio_without_node_native.default.load(seriesHtml);
  const episodes = [];
  $('.gmr-listseries a[href*="/eps/"], .gmr-listseries a[href], .episodelist a[href]').each((idx, el) => {
    const href = $(el).attr("href");
    if (!href || href.startsWith("#") || href.endsWith("/#")) return;
    const text = $(el).text().trim();
    if (/lihat\s+semua\s+episode/i.test(text)) return;
    const seMatch = text.match(/S(\d+)\s*Eps?\s*(\d+)/i);
    const epMatch = text.match(/Eps(?:isode)?\s*(\d+)/i);
    const urlMatch = href.match(/season-(\d+)-episode-(\d+)/i) || href.match(/episode-(\d+)/i);
    const seasonNum = seMatch ? parseInt(seMatch[1], 10) : urlMatch && urlMatch[2] ? parseInt(urlMatch[1], 10) : null;
    const epNum = seMatch ? parseInt(seMatch[2], 10) : epMatch ? parseInt(epMatch[1], 10) : urlMatch ? parseInt(urlMatch[2] || urlMatch[1], 10) : idx + 1;
    episodes.push({
      seasonNum,
      epNum,
      url: normalizeUrl(href, baseUrl)
    });
  });
  const sNum = Number(targetSeason || 1);
  const eNum = Number(targetEpisode || 1);
  const exactBoth = episodes.find((x) => x.seasonNum === sNum && x.epNum === eNum);
  if (exactBoth) return exactBoth.url;
  const exactEp = episodes.find((x) => x.epNum === eNum);
  if (exactEp) return exactEp.url;
  return null;
}
function collectIframeUrls(pageUrl, baseUrl) {
  return __async(this, null, function* () {
    const html = yield fetchText(pageUrl, { headers: { Referer: `${baseUrl}/` } });
    if (!html || /One moment, please|Just a moment|cf-chl/i.test(html)) {
      return [];
    }
    const $ = import_cheerio_without_node_native.default.load(html);
    const iframeUrls = /* @__PURE__ */ new Set();
    const extractFramesFromDoc = ($doc) => {
      $doc("div.gmr-embed-responsive iframe, .player-embed iframe, #player iframe").each((_, el) => {
        const src = $doc(el).attr("data-litespeed-src") || $doc(el).attr("src");
        if (src && !src.startsWith("about:") && !src.startsWith("javascript:")) {
          iframeUrls.add(normalizeUrl(src, baseUrl));
        }
      });
    };
    extractFramesFromDoc($);
    const tabUrls = /* @__PURE__ */ new Set();
    $("ul.muvipro-player-tabs a[href]").each((_, el) => {
      const href = $(el).attr("href");
      if (!href || href.startsWith("#")) return;
      const resolved = normalizeUrl(href, baseUrl);
      if (resolved !== pageUrl) tabUrls.add(resolved);
    });
    if (tabUrls.size > 0) {
      const tabPages = yield Promise.allSettled(
        [...tabUrls].slice(0, 3).map((u) => fetchText(u, { timeoutMs: 5e3, headers: { Referer: pageUrl } }))
      );
      for (const res of tabPages) {
        if (res.status === "fulfilled" && res.value) {
          extractFramesFromDoc(import_cheerio_without_node_native.default.load(res.value));
        }
      }
    }
    return [...iframeUrls];
  });
}
function extractFromIframes(iframes, pageUrl) {
  return __async(this, null, function* () {
    const jobs = iframes.map((src) => {
      if (/abyssplayer|playhydrax|hydrax|abyss\.to|superplayer\.my\.id/i.test(src)) {
        return extractAbyss(src, pageUrl).then((r) => r.streams);
      }
      if (/voe\.sx|voe\./i.test(src)) {
        return extractVoe(src, pageUrl);
      }
      if (/byse/i.test(src)) {
        return extractByse(src);
      }
      if (PACKED_HOSTS_RE.test(src)) {
        const hostMatch = src.match(/^https?:\/\/(?:[^.]+\.)?([^./]+)\./i);
        const hostLabel = hostMatch ? hostMatch[1] : "Embed";
        return extractPackedEmbed(src, pageUrl, hostLabel);
      }
      return Promise.resolve([]);
    });
    if (jobs.length === 0) return [];
    return yield new Promise((resolve) => {
      const rawStreams = [];
      let pending = jobs.length;
      let resolved = false;
      let graceTimer = null;
      const finish = () => {
        if (resolved) return;
        resolved = true;
        if (graceTimer) clearTimeout(graceTimer);
        resolve(rawStreams);
      };
      jobs.forEach((p) => {
        Promise.resolve(p).then((val) => {
          if (Array.isArray(val) && val.length > 0) {
            rawStreams.push(...val);
            if (!graceTimer && pending > 1) {
              graceTimer = setTimeout(finish, 2500);
            }
          }
        }).catch(() => {
        }).finally(() => {
          pending -= 1;
          if (pending <= 0) finish();
        });
      });
    });
  });
}
function runMuviProProvider(_0, _1, _2, _3, _4) {
  return __async(this, arguments, function* ({ providerName, defaultUrl, cloudxKey = null }, tmdbId, mediaType, season, episode) {
    try {
      const meta = yield resolveMediaMeta(tmdbId, mediaType);
      if (!meta || !meta.title) return [];
      const openSubsPromise = meta.imdbId ? fetchOpenSubtitlesIndo(meta.imdbId, meta.mediaType, season, episode).catch(() => []) : Promise.resolve([]);
      const baseUrl = yield resolveMuviProBaseUrl(defaultUrl, cloudxKey);
      const wantSeries = meta.mediaType === "tv";
      const sNum = Number(season || 1);
      const targetTitles = wantSeries ? [`${meta.title} Season ${sNum}`, ...meta.titles] : meta.titles;
      const queries = pickSearchQueries(meta.titles || [meta.title], 2);
      let bestMatch = null;
      let bestScore = 0;
      for (const query of queries) {
        const candidates = yield searchMuviPro(query, baseUrl);
        for (const cand of candidates) {
          if (wantSeries && !cand.isSeries && !/\bSeason\b/i.test(cand.title)) continue;
          if (!wantSeries && cand.isSeries) continue;
          let score = scoreCandidate(cand.title, targetTitles, meta.year, cand.year);
          if (wantSeries) {
            if (new RegExp(`Season\\s*${sNum}\\b`, "i").test(cand.title)) {
              score += 0.25;
            }
            if (cand.url.includes("/tv/")) {
              score += 0.12;
            } else if (cand.url.includes("/eps/")) {
              const epNum = Number(episode || 1);
              const matchEp = new RegExp(`episode[\\s-]*0?${epNum}(?:\\b|[^0-9])`, "i").test(cand.url) || new RegExp(`Episode\\s*0?${epNum}\\b`, "i").test(cand.title);
              score += matchEp ? 0.2 : -0.15;
            }
          }
          if (score > bestScore) {
            bestScore = score;
            bestMatch = cand;
          }
        }
        if (bestScore >= 0.85 || candidates.length === 0) break;
      }
      if (!bestMatch || bestScore < 0.55) return [];
      let targetUrl = bestMatch.url;
      if (wantSeries && !bestMatch.url.includes("/eps/")) {
        const seriesHtml = yield fetchText(bestMatch.url, { timeoutMs: 6e3, headers: { Referer: `${baseUrl}/` } });
        const epUrl = findEpisodeUrl(seriesHtml, season, episode, baseUrl);
        if (!epUrl) return [];
        targetUrl = epUrl;
      }
      const iframes = yield collectIframeUrls(targetUrl, baseUrl);
      if (iframes.length === 0) return [];
      const rawStreams = yield extractFromIframes(iframes, targetUrl);
      const displayTitle = wantSeries ? `${meta.title} S${String(sNum).padStart(2, "0")}E${String(episode || 1).padStart(2, "0")}` : meta.title;
      return yield finalizeNuvioStreams(providerName, displayTitle, rawStreams, meta, season, episode, {
        openSubsPromise
      });
    } catch (err) {
      console.error(`[${providerName}] Error:`, err.message);
      return [];
    }
  });
}

// src/savefilm/index.js
var DEFAULT_URL = "https://new13.savefilm21info.com";
function getStreams(tmdbId, mediaType, season, episode) {
  return __async(this, null, function* () {
    return runMuviProProvider(
      { providerName: "Savefilm21", defaultUrl: DEFAULT_URL, cloudxKey: "savefilm" },
      tmdbId,
      mediaType,
      season,
      episode
    );
  });
}
function onSettings() {
  return __async(this, null, function* () {
    return buildCommonSettings(DEFAULT_URL);
  });
}
module.exports = { getStreams, onSettings };
