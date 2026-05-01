// wordcoach unscrambler core
// Strategy: build an index keyed by "sorted letters" (anagram signature).
// All anagrams of a word share the same signature, so finding all valid words
// from N input letters reduces to: for every subset of those letters, look up
// the signature.

// Inline the wordlist at build time so the bundle is self-contained.
// Vite's `?raw` import returns the file contents as a string.
import enableRaw from "../data/enable.txt?raw";

let cachedIndex: Map<string, string[]> | null = null;
let cachedWordSet: Set<string> | null = null;

/** Sorted-letter signature (e.g. "EATING" -> "AEGINT"). */
export function signature(word: string): string {
  return [...word.toLowerCase()].sort().join("");
}

/** Load the dictionary once and build the anagram index. */
function loadIndex(): { index: Map<string, string[]>; words: Set<string> } {
  if (cachedIndex && cachedWordSet) return { index: cachedIndex, words: cachedWordSet };
  const raw = enableRaw;
  const index = new Map<string, string[]>();
  const words = new Set<string>();
  for (const rawWord of raw.split(/\r?\n/)) {
    const word = rawWord.trim().toLowerCase();
    if (!word) continue;
    if (word.length < 2) continue;
    if (!/^[a-z]+$/.test(word)) continue;
    words.add(word);
    const sig = signature(word);
    const bucket = index.get(sig);
    if (bucket) bucket.push(word);
    else index.set(sig, [word]);
  }
  cachedIndex = index;
  cachedWordSet = words;
  return { index, words };
}

/** Generate all unique non-empty subsets of a multiset of letters, as sorted-letter strings. */
function* subsetSignatures(sortedLetters: string): Generator<string> {
  const n = sortedLetters.length;
  // Bitmask over indexes; deduplicate by emitting only the lexicographically
  // smallest mask for each resulting signature.
  const seen = new Set<string>();
  // Cap to prevent runaway: 2^15 subsets max (15 letters)
  const limit = Math.min(n, 15);
  for (let mask = 1; mask < 1 << limit; mask += 1) {
    let sub = "";
    for (let i = 0; i < limit; i += 1) {
      if (mask & (1 << i)) sub += sortedLetters[i];
    }
    if (seen.has(sub)) continue;
    seen.add(sub);
    yield sub;
  }
}

export interface UnscrambleResult {
  word: string;
  length: number;
  score: number;
  isAnagramOfInput: boolean;
}

const SCRABBLE_VALUES: Record<string, number> = {
  a: 1, b: 3, c: 3, d: 2, e: 1, f: 4, g: 2, h: 4, i: 1, j: 8, k: 5, l: 1,
  m: 3, n: 1, o: 1, p: 3, q: 10, r: 1, s: 1, t: 1, u: 1, v: 4, w: 4, x: 8,
  y: 4, z: 10,
};

export function scrabbleScore(word: string): number {
  let total = 0;
  for (const ch of word.toLowerCase()) {
    total += SCRABBLE_VALUES[ch] ?? 0;
  }
  return total;
}

/** Main entry: given input letters (e.g. "eating"), return all valid words you can build from a subset. */
export function unscramble(input: string, opts: { minLength?: number } = {}): UnscrambleResult[] {
  const minLength = opts.minLength ?? 2;
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .slice(0, 15);
  if (cleaned.length < minLength) return [];

  const { index } = loadIndex();
  const sortedInput = [...cleaned].sort().join("");
  const inputSig = sortedInput;

  const found = new Map<string, UnscrambleResult>();
  for (const sig of subsetSignatures(sortedInput)) {
    if (sig.length < minLength) continue;
    const bucket = index.get(sig);
    if (!bucket) continue;
    for (const word of bucket) {
      if (found.has(word)) continue;
      found.set(word, {
        word,
        length: word.length,
        score: scrabbleScore(word),
        isAnagramOfInput: sig === inputSig,
      });
    }
  }

  // Sort: longest first, then highest score, then alphabetical.
  return [...found.values()].sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length;
    if (b.score !== a.score) return b.score - a.score;
    return a.word.localeCompare(b.word);
  });
}

/** Group results by length for friendlier rendering. */
export function groupByLength(results: UnscrambleResult[]): Map<number, UnscrambleResult[]> {
  const groups = new Map<number, UnscrambleResult[]>();
  for (const r of results) {
    const arr = groups.get(r.length);
    if (arr) arr.push(r);
    else groups.set(r.length, [r]);
  }
  return groups;
}

/** Quick "is this a real word?" check, for the validator surface later. */
export function isWord(word: string): boolean {
  const { words } = loadIndex();
  return words.has(word.trim().toLowerCase());
}
