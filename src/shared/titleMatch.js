/**
 * Title normalization, similarity scoring, and quality formatting helpers.
 */

export function foldDiacritics(str) {
    let s = String(str || '');
    if (typeof s.normalize === 'function') {
        s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    return s
        .replace(/[ūûúù]/gi, 'u')
        .replace(/[ōôóò]/gi, 'o')
        .replace(/[āâáà]/gi, 'a')
        .replace(/[īîíì]/gi, 'i')
        .replace(/[ēêéè]/gi, 'e');
}

export function cleanIndoTitle(raw) {
    if (!raw) return '';
    return String(raw)
        .replace(/^Nonton\s+(?:Film|Movie|Serial|Drama|Anime)?\s*(?:Sub\s*Indo(?:nesia)?)?\s*/i, '')
        .replace(/^Streaming\s+(?:Film|Movie|Anime)?\s*/i, '')
        .replace(/^Lk21\s*/i, '')
        .replace(/\((?:Episode|Eps?)\s*\d+\s*[-–—]\s*\d+[^)]*\)/gi, '')
        .replace(/\bEpisode\s*\d+\b/gi, '')
        .replace(/\b(?:Sub(?:title)?\s*Indo(?:nesia)?|Batch)\b/gi, '')
        .replace(/\s*[-|/]\s*(?:LK21|NontonDrama|PusatFilm21?|IDLIX|LayarAsia|Otakudesu|Kuramanime).*$/i, '')
        .replace(/\s*streaming\s*gratis$/i, '')
        .replace(/\s+/g, ' ')
        .replace(/^[\s\-|/]+|[\s\-|/]+$/g, '')
        .trim();
}

export function pickSearchQueries(titles, maxCount = 4) {
    const out = [];
    const seen = new Set();
    const push = (val) => {
        const clean = String(val || '').trim();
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
        // Romaji long-vowel alias: "Shippuden" <-> "Shippuuden"
        if (/shippuden/i.test(folded)) {
            push(folded.replace(/shippuden/gi, 'Shippuuden'));
        }
        // Handle spaced titles like "Dan Da Dan" -> "Dandadan"
        if (/\b[a-zA-Z]{2,4}\s+[a-zA-Z]{2,4}\s+[a-zA-Z]{2,4}\b/.test(folded)) {
            push(folded.replace(/\s+/g, ''));
        }
    }
    for (const t of titles || []) {
        push(foldDiacritics(t));
    }
    return out.slice(0, maxCount);
}

export function normalizeTitle(title) {
    if (!title) return '';
    return foldDiacritics(cleanIndoTitle(title))
        .toLowerCase()
        .replace(/\bshippuuden\b/g, 'shippuden')
        .replace(/\(\d{4}\)/g, ' ')
        .replace(/[.,!?;:()[\]{}"'`~_/-]+/g, ' ')
        .replace(/\b(season|bagian|part)\s*\d+\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function extractYear(text) {
    const match = String(text || '').match(/\b(19\d{2}|20\d{2})\b/);
    return match ? parseInt(match[1], 10) : null;
}

function tokenOverlapScore(a, b) {
    const tokensA = a.split(' ').filter((w) => w.length > 0);
    const tokensB = b.split(' ').filter((w) => w.length > 0);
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

/**
 * Scores how closely a candidate result matches target media titles + optional year.
 */
export function scoreCandidate(candidateTitle, targetTitles, targetYear = null, candidateYear = null) {
    const normCand = normalizeTitle(candidateTitle);
    if (!normCand) return 0;

    let bestTitleScore = 0;
    for (const target of targetTitles) {
        const normTarget = normalizeTitle(target);
        if (!normTarget) continue;

        if (normCand === normTarget) {
            bestTitleScore = 1.0;
            break;
        }

        const overlap = tokenOverlapScore(normTarget, normCand);
        const containsBonus =
            normCand.includes(normTarget) || normTarget.includes(normCand)
                ? Math.min(normCand.length, normTarget.length) / Math.max(normCand.length, normTarget.length)
                : 0;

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

export function parseQualityLabel(raw) {
    const text = String(raw || '').toLowerCase();
    if (text.includes('2160') || text.includes('4k')) return '4K';
    if (text.includes('1080') || text.includes('fhd')) return '1080p';
    if (text.includes('720') || text === 'hd') return '720p';
    if (text.includes('480') || text === 'sd') return '480p';
    if (text.includes('360')) return '360p';
    if (text.includes('240')) return '240p';
    if (text.includes('cam')) return 'CAM';
    return 'Auto';
}

export function qualityRank(qualityLabel) {
    const q = String(qualityLabel || '').toLowerCase();
    if (q.includes('4k') || q.includes('2160')) return 2160;
    const match = q.match(/(\d{3,4})p?/);
    if (match) return parseInt(match[1], 10);
    if (q.includes('auto') || q.includes('multi')) return 900;
    return 100;
}
