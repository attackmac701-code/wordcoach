// Client-side unscrambler — runs in the visitor's browser.
// Loads /data/words.json once, then resolves queries instantly.

interface Bucket {
  [signature: string]: string; // space-separated words
}

interface UnscrambleResult {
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

let bucketsPromise: Promise<Bucket> | null = null;
let linkableWordsPromise: Promise<Set<string>> | null = null;

function loadBuckets(): Promise<Bucket> {
  if (!bucketsPromise) {
    bucketsPromise = fetch("/data/words.json")
      .then((r) => {
        if (!r.ok) throw new Error("dictionary fetch failed");
        return r.json();
      })
      .catch((err) => {
        bucketsPromise = null; // allow retry
        throw err;
      });
  }
  return bucketsPromise;
}

// Set of words we have pre-rendered word pages for. Used to decide which
// search results should be turned into clickable links vs plain text.
function loadLinkableWords(): Promise<Set<string>> {
  if (!linkableWordsPromise) {
    linkableWordsPromise = fetch("/data/common.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((arr: Array<{ word: string }>) => new Set(arr.map((x) => x.word)))
      .catch(() => new Set<string>());
  }
  return linkableWordsPromise;
}

function signature(word: string): string {
  return [...word.toLowerCase()].sort().join("");
}

function scrabbleScore(word: string): number {
  let total = 0;
  for (const ch of word.toLowerCase()) total += SCRABBLE_VALUES[ch] ?? 0;
  return total;
}

/** Generate every unique non-empty subset signature. Capped to 15 letters. */
function* subsetSignatures(sortedLetters: string): Generator<string> {
  const limit = Math.min(sortedLetters.length, 15);
  const seen = new Set<string>();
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

async function unscramble(input: string): Promise<UnscrambleResult[]> {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .slice(0, 15);
  if (cleaned.length < 2) return [];

  const buckets = await loadBuckets();
  const sortedInput = [...cleaned].sort().join("");
  const found = new Map<string, UnscrambleResult>();

  for (const sig of subsetSignatures(sortedInput)) {
    if (sig.length < 2) continue;
    const bucketStr = buckets[sig];
    if (!bucketStr) continue;
    for (const word of bucketStr.split(" ")) {
      if (found.has(word)) continue;
      found.set(word, {
        word,
        length: word.length,
        score: scrabbleScore(word),
        isAnagramOfInput: sig === sortedInput,
      });
    }
  }

  return [...found.values()].sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length;
    if (b.score !== a.score) return b.score - a.score;
    return a.word.localeCompare(b.word);
  });
}

function escape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderResults(
  container: HTMLElement,
  input: string,
  results: UnscrambleResult[],
  linkable: Set<string>,
) {
  if (!input) {
    container.innerHTML = "";
    return;
  }
  if (results.length === 0) {
    container.innerHTML = `<p class="empty">No words found in "${escape(input.toUpperCase())}". Try different letters.</p>`;
    return;
  }

  const groups = new Map<number, UnscrambleResult[]>();
  for (const r of results) {
    const arr = groups.get(r.length);
    if (arr) arr.push(r);
    else groups.set(r.length, [r]);
  }
  const lengths = [...groups.keys()].sort((a, b) => b - a);
  const anagramCount = results.filter((r) => r.isAnagramOfInput).length;

  let html = `<p class="summary"><strong>${results.length}</strong> words from "${escape(input.toUpperCase())}"`;
  if (anagramCount > 0) {
    html += ` · <span class="anagram-tag">${anagramCount} full anagram${anagramCount === 1 ? "" : "s"}</span>`;
  }
  html += "</p>";

  for (const len of lengths) {
    const group = groups.get(len)!;
    const isOpen = len > 3;
    html += `<details class="length-group"${isOpen ? " open" : ""}>`;
    html += `<summary><span class="len-label">${len} letters</span><span class="count">${group.length}</span></summary>`;
    html += `<ul class="word-grid">`;
    for (const r of group) {
      const cls = r.isAnagramOfInput ? ' class="is-anagram"' : "";
      const upper = escape(r.word.toUpperCase());
      // Only link to words we've pre-rendered. Others render as plain text.
      if (linkable.has(r.word)) {
        html += `<li><a${cls} href="/word/${r.word}">${upper}</a></li>`;
      } else {
        html += `<li><span class="word-tile${cls ? " " + cls.match(/"([^"]+)"/)![1] : ""}">${upper}</span></li>`;
      }
    }
    html += `</ul></details>`;
  }
  container.innerHTML = html;
}

function setStatus(el: HTMLElement | null, text: string, kind: "info" | "error" = "info") {
  if (!el) return;
  el.textContent = text;
  el.dataset.status = kind;
}

function setupForm() {
  const form = document.querySelector<HTMLFormElement>("form.search");
  const input = document.querySelector<HTMLInputElement>("form.search input[name=letters]");
  const results = document.getElementById("results");
  const status = document.getElementById("search-status");
  const exampleArea = document.getElementById("empty-state");
  if (!form || !input || !results) return;

  // Update URL on submit/change so the page is shareable.
  const updateUrl = (letters: string) => {
    const url = new URL(window.location.href);
    if (letters) url.searchParams.set("letters", letters);
    else url.searchParams.delete("letters");
    history.replaceState(null, "", url.toString());
  };

  let inflight = 0;
  const run = async (letters: string) => {
    const cleaned = letters.toLowerCase().replace(/[^a-z]/g, "").slice(0, 15);
    updateUrl(cleaned);
    if (exampleArea) exampleArea.style.display = cleaned ? "none" : "";
    if (!cleaned) {
      renderResults(results, "", [], new Set());
      setStatus(status, "");
      return;
    }
    if (cleaned.length < 2) {
      setStatus(status, "Enter at least 2 letters.");
      renderResults(results, "", [], new Set());
      return;
    }
    const id = ++inflight;
    setStatus(status, "Searching…");
    try {
      const [out, linkable] = await Promise.all([
        unscramble(cleaned),
        loadLinkableWords(),
      ]);
      if (id !== inflight) return;
      setStatus(status, "");
      renderResults(results, cleaned, out, linkable);
    } catch (err) {
      if (id !== inflight) return;
      setStatus(status, "Couldn't load dictionary. Check your connection.", "error");
      console.error(err);
    }
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    void run(input.value);
  });

  // Run on page load if the URL already has letters.
  const initial = new URL(window.location.href).searchParams.get("letters") ?? "";
  if (initial) {
    input.value = initial;
    void run(initial);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", setupForm);
} else {
  setupForm();
}
