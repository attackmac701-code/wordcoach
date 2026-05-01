// Build script: produce a compact client-side wordlist + frequency index.
// Output goes to public/data/words.json (and a smaller /common.json) so the
// homepage can do unscrambling entirely in the browser.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const SRC_WORDS = join(ROOT, "src", "data", "enable.txt");
const SRC_FREQ = join(ROOT, "src", "data", "freq.txt");
const OUT_DIR = join(ROOT, "public", "data");

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

console.log("Loading word lists…");
const enable = readFileSync(SRC_WORDS, "utf8")
  .split(/\r?\n/)
  .map((w) => w.trim().toLowerCase())
  .filter((w) => w.length >= 2 && /^[a-z]+$/.test(w));

console.log(`  enable.txt: ${enable.length} words`);

const freqRanks = new Map();
const freqLines = readFileSync(SRC_FREQ, "utf8").split(/\r?\n/);
let rank = 0;
for (const line of freqLines) {
  if (!line) continue;
  const [word] = line.split("\t");
  if (!word) continue;
  rank += 1;
  freqRanks.set(word.toLowerCase(), rank);
}
console.log(`  freq.txt: ${freqRanks.size} ranked words`);

// Keep words that are either (a) common (top 50k frequency) or (b) short
// (≤ 5 letters — most useful for unscrambling games). This balances coverage
// against download size. We aim for ~250-400KB JSON, gzipped to ~80-120KB.
const keepSet = new Set();
for (const w of enable) {
  if (w.length <= 5) keepSet.add(w);
  else if ((freqRanks.get(w) ?? Infinity) <= 50000) keepSet.add(w);
}
const kept = [...keepSet].sort();
console.log(`  kept ${kept.length} words for client bundle`);

// Group by signature so the client can do anagram lookup in O(1) per query.
// Output shape:  { sig: [word1, word2, ...], ... }
//
// Optimization: encode each bucket as a single space-separated string instead
// of an array. JSON arrays repeat ", " boilerplate; strings don't. Cuts
// output size by ~25%. Client splits on space when it pulls a bucket.
const sigIndex = {};
for (const w of kept) {
  const sig = [...w].sort().join("");
  if (sigIndex[sig]) sigIndex[sig] += " " + w;
  else sigIndex[sig] = w;
}

writeFileSync(
  join(OUT_DIR, "words.json"),
  JSON.stringify(sigIndex),
  "utf8",
);
console.log(`  wrote public/data/words.json (${Object.keys(sigIndex).length} signatures)`);

// Also emit a "common" list (top 5000 by frequency) — used for the static
// page generator (top word pages get pre-rendered).
const common = [];
for (const [w, r] of freqRanks) {
  if (r > 5000) continue;
  if (!keepSet.has(w)) continue;
  if (w.length < 3) continue;
  common.push({ word: w, rank: r });
}
common.sort((a, b) => a.rank - b.rank);
writeFileSync(
  join(OUT_DIR, "common.json"),
  JSON.stringify(common),
  "utf8",
);
console.log(`  wrote public/data/common.json (${common.length} words)`);

console.log("Done.");
