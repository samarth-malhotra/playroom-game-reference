import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackWords } from "../games/words.js";

test("finds every word in the list, and nothing else", async () => {
  const packed = readFileSync(new URL("../../data/words.bin", import.meta.url));
  const isWord = await unpackWords(packed);
  const list = gunzipSync(packed).toString().split("\n");
  const known = new Set(list);
  const started = performance.now();
  assert.deepEqual(list.filter((word) => !isWord(word)), []);
  assert.ok((performance.now() - started) / list.length < 0.05, "a look-up takes well under a tenth of a millisecond");
  for (const word of list.filter((_, i) => i % 50 === 0))
    for (const other of [word + "q", word.slice(0, -1), "z" + word, word + "s"])
      assert.equal(isWord(other), known.has(other), other);
  for (const odd of ["", "a", "zzzzzz", "aa\nab", "\n"]) assert.equal(isWord(odd), known.has(odd), JSON.stringify(odd));
});
