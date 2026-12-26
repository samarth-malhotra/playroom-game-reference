// The word lists. Both files are gzipped, one word a line.
async function read(path) {
  const response = await fetch(path);
  if (!response.ok) throw Error(`${path} ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const packed = bytes[0] === 0x1f && bytes[1] === 0x8b; // some hosts unpack it on the way
  const text = packed
    ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text()
    : new TextDecoder().decode(bytes);
  return text.split("\n");
}
let all = new Set();
export let common = [];
export const isWord = (word) => all.has(word);
export async function loadWords() {
  const [words, everyday] = await Promise.all([read("words.bin"), read("common.bin")]);
  all = new Set(words);
  common = everyday;
}
