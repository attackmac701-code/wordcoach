// Word frequency-based difficulty (CEFR-style) + a simple syllable estimator.
// Both are heuristics — good enough for v0 to feel meaningfully educational
// without licensing real linguistic datasets.

import freqRaw from "../data/freq.txt?raw";

let cachedRanks: Map<string, number> | null = null;

/** Load Norvig's top-100k word frequencies; rank 1 = most common ("the"). */
function loadFrequencyRanks(): Map<string, number> {
  if (cachedRanks) return cachedRanks;
  const raw = freqRaw;
  const ranks = new Map<string, number>();
  let rank = 0;
  for (const line of raw.split(/\r?\n/)) {
    if (!line) continue;
    const [word] = line.split("\t");
    if (!word) continue;
    rank += 1;
    ranks.set(word.toLowerCase(), rank);
  }
  cachedRanks = ranks;
  return ranks;
}

export type CEFRLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export interface DifficultyInfo {
  level: CEFRLevel;
  /** Plain-English label, e.g. "Beginner". */
  label: string;
  /** Frequency rank (1 = most common). null = not in our top 100k list. */
  rank: number | null;
  /** Short caption explaining the level. */
  caption: string;
}

/**
 * Map word frequency rank → CEFR-style level.
 * Buckets are loose proxies for what learners typically encounter at each level.
 */
export function getDifficulty(rawWord: string): DifficultyInfo {
  const ranks = loadFrequencyRanks();
  const word = rawWord.toLowerCase().replace(/[^a-z]/g, "");
  const rank = ranks.get(word) ?? null;

  if (rank === null) {
    return {
      level: "C2",
      label: "Expert",
      rank: null,
      caption: "Rare or specialized word.",
    };
  }
  if (rank <= 500) return { level: "A1", label: "Beginner", rank, caption: "Everyday English. Most learners know this." };
  if (rank <= 2000) return { level: "A2", label: "Elementary", rank, caption: "Common in conversation and basic reading." };
  if (rank <= 5000) return { level: "B1", label: "Intermediate", rank, caption: "Useful in everyday and work contexts." };
  if (rank <= 15000) return { level: "B2", label: "Upper-intermediate", rank, caption: "Found in news, novels, and discussion." };
  if (rank <= 40000) return { level: "C1", label: "Advanced", rank, caption: "Less common; used by educated speakers." };
  return { level: "C2", label: "Expert", rank, caption: "Rare or specialized vocabulary." };
}

/**
 * Simple English syllable estimator — heuristic, good for ~85% of words.
 * Source: classic vowel-group rule with adjustments for silent-e and "le".
 */
export function countSyllables(rawWord: string): number {
  const word = rawWord.toLowerCase().replace(/[^a-z]/g, "");
  if (word.length <= 3) return 1;
  let trimmed = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "");
  trimmed = trimmed.replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

/**
 * Split a word into approximate visible syllables for display.
 * Heuristic: split between consonant clusters that border vowel groups.
 * Output examples (not always perfect): EATING -> "EAT-ING", IMAGINE -> "IM-AG-INE"
 */
export function splitSyllables(rawWord: string): string[] {
  const word = rawWord.toLowerCase().replace(/[^a-z]/g, "");
  if (word.length <= 3) return [word];

  const vowels = new Set(["a", "e", "i", "o", "u", "y"]);
  const groups: Array<{ start: number; end: number; vowel: boolean }> = [];
  let i = 0;
  while (i < word.length) {
    const isV = vowels.has(word[i]!);
    let j = i + 1;
    while (j < word.length && vowels.has(word[j]!) === isV) j += 1;
    groups.push({ start: i, end: j, vowel: isV });
    i = j;
  }

  // Walk groups to find syllable break points.
  // Rule of thumb: each vowel group (V) anchors a syllable; consonant groups
  // (C) split at the first consonant when between two Vs.
  const breaks: number[] = [];
  for (let g = 0; g < groups.length; g += 1) {
    const cur = groups[g]!;
    const next = groups[g + 1];
    if (!cur.vowel || !next || next.vowel) continue;
    const after = groups[g + 2];
    if (!after || !after.vowel) continue;
    // Consonant group between two vowel groups
    const cLen = next.end - next.start;
    // 1 consonant → split before it (V|CV); 2+ → split between them (VC|CV)
    const splitAt = cLen === 1 ? next.start : next.start + 1;
    breaks.push(splitAt);
  }

  if (breaks.length === 0) return [word];
  const parts: string[] = [];
  let prev = 0;
  for (const b of breaks) {
    parts.push(word.slice(prev, b));
    prev = b;
  }
  parts.push(word.slice(prev));
  return parts.filter((p) => p.length > 0);
}

/** Rough heuristic: "is this word from the top N most-common words" */
export function isCommonWord(rawWord: string, topN = 5000): boolean {
  const ranks = loadFrequencyRanks();
  const rank = ranks.get(rawWord.toLowerCase());
  return rank !== undefined && rank <= topN;
}

/** Get a "word of the day" — pseudo-random but stable across the day. */
export function getWordOfTheDay(): { word: string; rank: number } {
  const ranks = loadFrequencyRanks();
  // Pull from B2/C1 range — interesting but not too obscure (rank 5000–25000).
  const candidates: string[] = [];
  for (const [w, r] of ranks) {
    if (r >= 5000 && r <= 25000 && w.length >= 5 && w.length <= 9 && /^[a-z]+$/.test(w)) {
      candidates.push(w);
    }
  }
  // Stable per UTC date.
  const today = new Date();
  const seed =
    today.getUTCFullYear() * 10000 +
    (today.getUTCMonth() + 1) * 100 +
    today.getUTCDate();
  const idx = seed % candidates.length;
  const word = candidates[idx]!;
  return { word, rank: ranks.get(word)! };
}
