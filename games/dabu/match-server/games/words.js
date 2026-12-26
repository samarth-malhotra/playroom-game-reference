// The word list as one block of sorted text, searched in place. Making 274,000 separate
// words would cost memory and time whenever the server wakes up.
const NEWLINE = 10;

export async function unpackWords(packed) {
  const stream = new Response(packed).body.pipeThrough(new DecompressionStream("gzip"));
  const text = new Uint8Array(await new Response(stream).arrayBuffer());
  const compare = (from, word) => {
    for (let i = 0; i < word.length; i++) {
      const difference = (text[from + i] ?? NEWLINE) - word.charCodeAt(i);
      if (difference) return difference; // a new line comes before every letter
    }
    return (text[from + word.length] ?? NEWLINE) === NEWLINE ? 0 : 1;
  };
  return (word) => {
    let low = 0;
    let high = text.length;
    while (low < high) {
      let start = (low + high) >> 1;
      while (start > low && text[start - 1] !== NEWLINE) start--;
      const order = compare(start, word);
      if (order === 0) return true;
      if (order > 0) high = start;
      else {
        low = start;
        while (low < text.length && text[low] !== NEWLINE) low++;
        low++;
      }
    }
    return false;
  };
}
