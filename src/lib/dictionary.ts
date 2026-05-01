// Dictionary lookup powered by WordNet 3.1 (offline, no API).
// Uses the wordpos npm package which bundles wordnet-db.

// @ts-expect-error — wordpos has no first-class TS types
import WordPOS from "wordpos";

const wp = new WordPOS();

const POS_LABEL: Record<string, string> = {
  n: "noun",
  v: "verb",
  a: "adjective",
  s: "adjective",
  r: "adverb",
};

interface WordNetResult {
  pos: string;
  def: string;
  exp?: string[];
  synonyms?: string[];
  lemma?: string;
}

export interface WordSense {
  partOfSpeech: string;
  definitions: string[];
  examples: string[];
  synonyms: string[];
}

export interface WordEntry {
  word: string;
  phonetic: string | null;
  senses: WordSense[];
  difficulty: "easy" | "medium" | "hard";
  source: "wordnet" | "fallback";
  notFound?: boolean;
}

function lookup(word: string): Promise<WordNetResult[]> {
  return new Promise((resolve) => {
    wp.lookup(word, (results: WordNetResult[]) => resolve(results || []));
  });
}

function difficultyFromWord(word: string): "easy" | "medium" | "hard" {
  if (word.length <= 4) return "easy";
  if (word.length <= 7) return "medium";
  return "hard";
}

/**
 * Get the dictionary entry for a word. Synchronous-feeling, but actually awaits
 * a WordNet lookup. Group results by part of speech for cleaner display.
 */
export async function getWordEntry(rawWord: string): Promise<WordEntry> {
  const word = rawWord.toLowerCase().replace(/[^a-z]/g, "");
  if (!word) {
    return {
      word: rawWord,
      phonetic: null,
      senses: [],
      difficulty: "easy",
      source: "fallback",
      notFound: true,
    };
  }

  const results = await lookup(word);
  if (results.length === 0) {
    return {
      word,
      phonetic: null,
      senses: [],
      difficulty: difficultyFromWord(word),
      source: "fallback",
      notFound: true,
    };
  }

  // Group raw WordNet senses by part of speech.
  const byPos = new Map<string, WordSense>();
  for (const r of results) {
    const pos = POS_LABEL[r.pos] ?? r.pos ?? "";
    let bucket = byPos.get(pos);
    if (!bucket) {
      bucket = { partOfSpeech: pos, definitions: [], examples: [], synonyms: [] };
      byPos.set(pos, bucket);
    }
    if (r.def && bucket.definitions.length < 4) bucket.definitions.push(r.def.trim());
    if (Array.isArray(r.exp)) {
      for (const ex of r.exp.slice(0, 2)) {
        if (typeof ex === "string" && ex.trim() && bucket.examples.length < 4) {
          bucket.examples.push(ex.trim());
        }
      }
    }
    if (Array.isArray(r.synonyms)) {
      for (const syn of r.synonyms) {
        if (
          typeof syn === "string" &&
          syn !== word &&
          !bucket.synonyms.includes(syn) &&
          bucket.synonyms.length < 6
        ) {
          bucket.synonyms.push(syn);
        }
      }
    }
  }

  // Sort by a "show nouns/verbs first" preference.
  const order = ["noun", "verb", "adjective", "adverb"];
  const senses = [...byPos.values()].sort((a, b) => {
    const ai = order.indexOf(a.partOfSpeech);
    const bi = order.indexOf(b.partOfSpeech);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

  return {
    word,
    phonetic: null,
    senses,
    difficulty: difficultyFromWord(word),
    source: "wordnet",
    notFound: senses.length === 0,
  };
}
