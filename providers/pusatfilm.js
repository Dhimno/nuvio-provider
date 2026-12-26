/**
 * pusatfilm - Nuvio SubIndo Provider
 * Built from src/pusatfilm/index.js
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

// src/pusatfilm/index.js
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
function extractKotakAjaib(embedUrl, refererUrl) {
  return __async(this, null, function* () {
    const shareMatch = String(embedUrl || "").match(/kotakajaib\.me\/(?:embed|file)\/([a-zA-Z0-9_-]+)/);
    if (!shareMatch) return { streams: [], subtitles: [] };
    const share = shareMatch[1];
    const targetEmbed = `https://kotakajaib.me/embed/${share}`;
    try {
      const html = yield fetchText(targetEmbed, {
        headers: refererUrl ? { Referer: refererUrl } : {}
      });
      const tokenMatch = html.match(/data-token="([^"]+)"/);
      if (!tokenMatch || !tokenMatch[1]) return { streams: [], subtitles: [] };
      const token = tokenMatch[1];
      const providerMatches = [...html.matchAll(/data-p="([^"]+)"/g)].map((m) => m[1]);
      const uniqueProviders = [...new Set(providerMatches)].filter(
        (p) => !/vikingfile/i.test(p)
      );
      const ordered = (uniqueProviders.length ? uniqueProviders : ["hydrax"]).sort((a, b) => {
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
          const sourceJson = yield fetchJson(sourceUrl, {
            headers: {
              Referer: targetEmbed,
              "X-Requested-With": "XMLHttpRequest"
            }
          });
          let targetUrl = sourceJson && sourceJson.u ? String(sourceJson.u).trim() : "";
          if (!targetUrl) continue;
          targetUrl = normalizeUrl(targetUrl, "https://kotakajaib.me");
          if (/hydrax|abyss|superplayer|iamcdn/i.test(targetUrl) || /hydrax|abyss/i.test(provider)) {
            const extracted = yield extractAbyss(targetUrl, targetEmbed);
            allStreams.push(...extracted.streams);
            allSubtitles.push(...extracted.subtitles);
          }
        } catch (_) {
        }
      }
      return { streams: allStreams, subtitles: allSubtitles };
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

// src/pusatfilm/index.js
var DEFAULT_BASE_URL = "https://new3.pusatfilm21info.com";
function getBaseUrl() {
  const settings = getSettings();
  const custom = settings.baseUrl && String(settings.baseUrl).trim();
  return (custom || DEFAULT_BASE_URL).replace(/\/+$/, "");
}
function searchPusatFilm(query, baseUrl, wantSeries) {
  return __async(this, null, function* () {
    const html = yield fetchText(`${baseUrl}/search?q=${encodeURIComponent(query)}`, {
      headers: { Referer: `${baseUrl}/` }
    });
    const $ = import_cheerio_without_node_native.default.load(html);
    const seen = /* @__PURE__ */ new Set();
    const results = [];
    $('a[href*="/movie/"], a[href*="/series/"]').each((_, el) => {
      const href = $(el).attr("href");
      if (!href || seen.has(href)) return;
      if ($(el).find("img").length === 0) return;
      seen.add(href);
      const isSeries = href.includes("/series/");
      if (wantSeries !== void 0 && isSeries !== wantSeries) return;
      const img = $(el).find("img").first();
      const rawText = $(el).text().trim();
      const title = img.attr("alt") || $(el).find("h2, h3, h4, p").first().text().trim() || rawText;
      results.push({
        title: title.trim(),
        year: extractYear(rawText) || extractYear(href),
        isSeries,
        url: normalizeUrl(href, baseUrl)
      });
    });
    return results;
  });
}
function findEpisodeEmbedFromNextData(html, season, episode, baseUrl) {
  const unescaped = html.replace(/\\"/g, '"').replace(/\\\//g, "/");
  const targetSeason = Number(season || 1);
  const targetEpisode = Number(episode || 1);
  const epRegex = new RegExp(
    `"number"\\s*:\\s*${targetEpisode}[^}]*?"embedUrl"\\s*:\\s*"([^"]+)"`,
    "g"
  );
  const matches = [...unescaped.matchAll(epRegex)].filter((m) => !/youtube\.com|youtu\.be/i.test(m[1]));
  if (matches.length === 1) return matches[0][1];
  const seasonMarker = `"seasonNumber":${targetSeason}`;
  const sIdx = unescaped.indexOf(seasonMarker);
  if (sIdx >= 0) {
    const slice = unescaped.slice(sIdx, sIdx + 16e3);
    const sMatch = slice.match(
      new RegExp(`"number"\\s*:\\s*${targetEpisode}[\\s\\S]{0,600}?"embedUrl"\\s*:\\s*"([^"]+)"`)
    );
    if (sMatch && sMatch[1] && !/youtube\.com|youtu\.be/i.test(sMatch[1])) return sMatch[1];
  }
  const pathMatch = unescaped.match(
    new RegExp(`(/series/[^"'\\\\]+/season/${targetSeason}/episode/${targetEpisode})`)
  );
  if (pathMatch && pathMatch[1]) return `${baseUrl}${pathMatch[1]}`;
  return matches[0] ? matches[0][1] : null;
}
function extractPageEmbeds(pageUrl) {
  return __async(this, null, function* () {
    var _a;
    const html = yield fetchText(pageUrl, { headers: { Referer: pageUrl } });
    const unescaped = html.replace(/\\"/g, '"').replace(/\\\//g, "/");
    const kotakIds = /* @__PURE__ */ new Set();
    const activeMatch = unescaped.match(/["']embedUrl["']\s*:\s*["'](https?:\/\/kotakajaib\.me\/(?:embed|file)\/[^"']+)["']/);
    if (activeMatch) kotakIds.add(activeMatch[1]);
    for (const m of unescaped.matchAll(/https?:\/\/kotakajaib\.me\/(?:embed|file)\/[a-zA-Z0-9_-]+/g)) {
      kotakIds.add(m[0]);
      if (kotakIds.size >= 2) break;
    }
    const abyssUrls = /* @__PURE__ */ new Set();
    for (const m of unescaped.matchAll(/["']embedUrl["']\s*:\s*["'](https?:\/\/(?:playhydrax\.com|[^"']*abyssplayer\.com)[^"']+)["']/g)) {
      abyssUrls.add(m[1]);
    }
    if (kotakIds.size === 0 && abyssUrls.size === 0) {
      const gateMatch = unescaped.match(/"titleId"\s*:\s*(\d+)\s*,\s*"episodeId"\s*:\s*(\d+)/);
      if (gateMatch) {
        try {
          const actionText = yield fetchText(pageUrl, {
            method: "POST",
            headers: {
              "Next-Action": "60a2b66e983b238072e46c78cb7ec6ecf3696283d1",
              "Content-Type": "application/json",
              Accept: "text/x-component"
            },
            body: `[${gateMatch[1]},${gateMatch[2]}]`
          });
          const embed = (_a = actionText.match(/"embedUrl"\s*:\s*"([^"]+)"/)) == null ? void 0 : _a[1];
          if (embed) {
            if (/kotakajaib\.me/i.test(embed)) kotakIds.add(embed);
            else if (/hydrax|abyss/i.test(embed)) abyssUrls.add(embed);
          }
        } catch (_) {
        }
      }
    }
    const jobs = [
      ...[...kotakIds].map((u) => extractKotakAjaib(u, pageUrl)),
      ...[...abyssUrls].map((u) => extractAbyss(u, pageUrl))
    ];
    const settled = yield Promise.allSettled(jobs);
    const streams = [];
    for (const r of settled) {
      if (r.status === "fulfilled" && r.value && Array.isArray(r.value.streams)) {
        streams.push(...r.value.streams);
      }
    }
    return streams;
  });
}
function getStreams(tmdbId, mediaType, season, episode) {
  return __async(this, null, function* () {
    try {
      const meta = yield resolveMediaMeta(tmdbId, mediaType);
      if (!meta || !meta.title) return [];
      const baseUrl = getBaseUrl();
      const wantSeries = meta.mediaType === "tv";
      const openSubsPromise = meta.imdbId ? fetchOpenSubtitlesIndo(meta.imdbId, meta.mediaType, season, episode).catch(() => []) : Promise.resolve([]);
      let bestMatch = null;
      let bestScore = 0;
      for (const query of pickSearchQueries(meta.titles || [meta.title], 2)) {
        const candidates = yield searchPusatFilm(query, baseUrl, wantSeries);
        for (const cand of candidates) {
          const score = scoreCandidate(cand.title, meta.titles, meta.year, cand.year);
          if (score > bestScore) {
            bestScore = score;
            bestMatch = cand;
          }
        }
        if (bestScore >= 0.85 || candidates.length === 0) break;
      }
      if (!bestMatch || bestScore < 0.55) return [];
      let rawStreams = [];
      if (wantSeries) {
        const seriesHtml = yield fetchText(bestMatch.url, { headers: { Referer: `${baseUrl}/` } });
        const resolved = findEpisodeEmbedFromNextData(seriesHtml, season, episode, baseUrl);
        if (resolved && /kotakajaib\.me/i.test(resolved)) {
          const extracted = yield extractKotakAjaib(resolved, bestMatch.url);
          rawStreams = extracted.streams;
        } else if (resolved && /hydrax|abyss|superplayer/i.test(resolved)) {
          const extracted = yield extractAbyss(resolved, bestMatch.url);
          rawStreams = extracted.streams;
        } else {
          const isInternalPage = resolved && resolved.startsWith(baseUrl);
          const fallbackEpUrl = (isInternalPage ? resolved : null) || `${bestMatch.url.replace(/\/+$/, "")}/season/${season || 1}/episode/${episode || 1}`;
          rawStreams = yield extractPageEmbeds(fallbackEpUrl);
        }
      } else {
        rawStreams = yield extractPageEmbeds(bestMatch.url);
      }
      const displayTitle = wantSeries ? `${meta.title} S${String(season || 1).padStart(2, "0")}E${String(episode || 1).padStart(2, "0")}` : meta.title;
      return yield finalizeNuvioStreams("PusatFilm", displayTitle, rawStreams, meta, season, episode, {
        openSubsPromise
      });
    } catch (err) {
      console.error("[PusatFilm] Error:", err.message);
      return [];
    }
  });
}
function onSettings() {
  return __async(this, null, function* () {
    return buildCommonSettings(DEFAULT_BASE_URL);
  });
}
module.exports = { getStreams, onSettings };
