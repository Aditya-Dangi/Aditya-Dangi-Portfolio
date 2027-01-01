import meaning from "../../../../data/meaning.json";

/**
 * Search by meaning, for real, in the browser.
 *
 * Every line of the site and some 4,400 common words were given to a small
 * language model once (all-MiniLM-L6-v2). It turns text into numbers that stand
 * for its meaning; the 64 that say the most were kept. A question becomes the
 * sum of its words, and is then compared with every line: the cosine of the
 * angle between the two, as pgvector's `<=>` does it.
 */
const SIZE = 64;
const TABLE = `${process.env.PUBLIC_URL}/meaning.bin`;
/** Timed over this many rounds, as one is over before the clock moves. */
const ROUNDS = 20;

const FILLERS = new Set(
  `a an the of to in on at is are was were be been do does did can could would should will i you he she it
  they them we me my your his her their our this that these those and or but for with by as from up so if
  not no there here what which who whom how when where why some something any anything thing things have
  has had am than then too very just about into over out get getting got make makes making made`.split(/\s+/)
);
/** Endings that are taken off a word the table does not have. */
const ENDINGS = [["ies", "y"], ["es", ""], ["s", ""], ["ing", ""], ["ing", "e"], ["ed", ""], ["ed", "e"], ["er", ""], ["ly", ""]];

const fromBase64 = (text) => Int8Array.from(atob(text), (letter) => letter.charCodeAt(0));
const toLength = (vector, wanted = 1) => {
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => (value / length) * wanted);
};
const wordsOf = (text) => text.toLowerCase().match(/[a-z]+/g) ?? [];
const stem = (word) => (word.length > 4 ? word.replace(/(ies|es|s|ing|ed|er|ly|e|y)$/, "") : word);

/** The lines that can be found, each with its place on the map, from -1 to 1. */
export const LINES = meaning.lines.map(([topic, place, text, x, y, vector]) => ({
  topic,
  place,
  text,
  at: [x, y],
  vector: toLength(Float32Array.from(fromBase64(vector))),
}));

const compare = (vector) =>
  LINES.map((line) => {
    let sum = 0;
    for (let i = 0; i < SIZE; i += 1) sum += vector[i] * line.vector[i];
    return sum;
  });

/** @param {Float32Array} vector of length 1 */
function rank(vector) {
  const start = performance.now();
  let scores;
  for (let i = 0; i < ROUNDS; i += 1) scores = compare(vector);
  const took = (performance.now() - start) / ROUNDS;
  const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
  return { scores, order, took };
}

export async function createSearch() {
  const response = await fetch(TABLE);
  if (!response.ok) throw new Error("The words did not arrive");
  const table = new Int8Array(await response.arrayBuffer());
  const rows = new Map(meaning.words.split(" ").map((word, i) => [word, i]));

  const rowOf = (word) => {
    if (rows.has(word)) return rows.get(word);
    for (const [ending, instead] of ENDINGS) {
      const root = word.slice(0, -ending.length) + instead;
      if (word.endsWith(ending) && root.length > 2 && rows.has(root)) return rows.get(root);
    }
    return undefined;
  };
  /** Names of projects are not words, so they stand for all of their lines. */
  const byName = (word) =>
    word.length > 4 ? LINES.filter(({ place }) => wordsOf(place).includes(word)) : [];

  return {
    /** @returns the scores and order of all lines, or null for text without a known word */
    ask(text) {
      const all = wordsOf(text);
      const telling = all.filter((word) => !FILLERS.has(word));
      const vector = new Float32Array(SIZE);
      const unknown = [];
      let known = 0;
      (telling.length ? telling : all).forEach((word) => {
        const row = rowOf(word);
        const named = byName(word);
        if (row === undefined && !named.length) {
          unknown.push(word);
          return;
        }
        known += 1;
        if (named.length) named.forEach((line) => line.vector.forEach((value, i) => (vector[i] += value * 60)));
        else for (let i = 0; i < SIZE; i += 1) vector[i] += table[row * SIZE + i];
      });
      if (!known) return null;
      const asked = new Set(telling.map(stem));
      return {
        ...rank(toLength(vector)),
        unknown,
        /** Whether a line has one of the words itself. */
        shares: (i) => wordsOf(LINES[i].text).some((word) => asked.has(stem(word))),
      };
    },
    /** The lines closest to one of them. */
    like: (i) => ({ ...rank(LINES[i].vector), unknown: [], shares: () => false }),
  };
}
