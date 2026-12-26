// Builds the two word files in data/ from the npm packages in devDependencies.
// words.bin: every word a player may use. common.bin: everyday words for the computer rival.
// Both are gzipped text, one word a line. Run with: npm run words
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import wordListPath from "word-list";

const require = createRequire(import.meta.url);
const out = (name) => new URL("../data/" + name, import.meta.url);
const words = readFileSync(wordListPath, "utf8")
  .split("\n")
  .filter((word) => /^[a-z]{2,25}$/.test(word))
  .sort(); // the match server searches the list in place
const known = new Set(words);

// WordNet counts how often each sense was seen in real text.
const dict = join(dirname(require.resolve("wordnet-db/package.json")), "dict");
const everyday = new Set();
for (const line of readFileSync(join(dict, "index.sense"), "utf8").split("\n")) {
  const [key, , , count] = line.split(" ");
  const lemma = key?.split("%")[0];
  if (Number(count) > 0 && known.has(lemma)) everyday.add(lemma);
}
for (const word of [...everyday])
  for (const form of [word + "s", word + "ed", word + "ing", word.replace(/e$/, "") + "ing", word + "d"])
    if (known.has(form)) everyday.add(form);

// The rival never plays these. Players still may.
const avoid = new Set(readFileSync(out("avoid.txt"), "utf8").split(/\s+/));
const common = [...everyday].filter((w) => w.length > 2 && w.length < 13 && !avoid.has(w)).sort();

for (const [name, list] of [["words.bin", words], ["common.bin", common]]) {
  const packed = gzipSync(list.join("\n"), { level: 9 });
  writeFileSync(out(name), packed);
  console.log(name, list.length, "words,", packed.length, "bytes");
}
