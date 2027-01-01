/**
 * How Docamend finds a quote in a document, after its QuoteLocator. A
 * statement is only shown when its quote is found.
 */
const MIN_LETTERS = 15;
const MIN_LETTERS_WITH_NUMBER = 8;
const MIN_WORDS = 4;
const MIN_WORDS_ANY_PAGE = 10;
const MIN_MATCH = 0.85;
const WINDOW = 1.35;
/** Words that turn the meaning of a sentence around. */
const MEANING = new Set(
  `not no never neither nor cannot without none shall must may might can could should will would unless except only`.split(" ")
);
const NUMBERS = new Set(
  `zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen
  nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand lakh lakhs crore crores million billion
  half first second third fourth fifth sixth seventh eighth ninth tenth twice thrice`.split(/\s+/)
);

export const keysOf = (text) => text.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
const isNumber = (key) => /\p{N}/u.test(key) || NUMBERS.has(key);
const only = (keys, test) => [...new Set(keys.filter(test))].sort();
const isSame = (a, b) => a.length === b.length && a.every((key, i) => key === b[i]);

/** The words of a page in order, each with where it is on it: line, and word in the line. */
const wordsOn = (lines) =>
  lines.flatMap(({ words }, line) => words.flatMap(({ text }, word) => keysOf(text).map((key) => ({ key, line, word }))));

/** Where the whole quote stands letter by letter, as the first and last word. */
function findLetters(words, letters) {
  const at = words.map(({ key }) => key).join("").indexOf(letters);
  if (at < 0) return null;
  let passed = 0;
  let from = -1;
  for (let i = 0; i < words.length; i += 1) {
    const end = passed + words[i].key.length;
    if (from < 0 && at < end) from = i;
    if (at + letters.length <= end) return [from, i];
    passed = end;
  }
  return null;
}

/** The place where most words of the quote come in the same order. */
function align(words, quote) {
  const reach = Math.ceil(quote.length * WINDOW);
  let best = { score: 0, from: -1, to: -1, hits: [] };
  words.forEach(({ key }, start) => {
    if (!quote.includes(key)) return;
    const hits = [];
    let q = 0;
    for (let k = start; k < Math.min(words.length, start + reach) && q < quote.length; k += 1) {
      const found = quote.slice(q, q + 3).indexOf(words[k].key);
      if (found >= 0) {
        hits.push([q + found, k]);
        q += found + 1;
      }
    }
    const score = hits.length / quote.length;
    if (score > best.score) best = { score, from: hits[0][1], to: hits[hits.length - 1][1], hits };
  });
  return best;
}

/**
 * @param {string} text the quote
 * @param {number} cited the page it is said to be from
 * @param {{words: {text: string}[]}[][]} pages the lines of each page
 * @returns whether it is found, where, and how it fared with each rule: `exact`, `score`, `meaning`, `numbers`
 */
export function checkQuote(text, cited, pages) {
  const quote = keysOf(text);
  const letters = quote.join("");
  const nothing = { found: false, page: cited, exact: false, score: 0, meaning: null, numbers: null, hits: [] };
  const hasNumber = /\p{N}/u.test(letters);
  const isShort = letters.length < MIN_LETTERS;
  if (isShort && !(letters.length >= MIN_LETTERS_WITH_NUMBER && hasNumber)) return { ...nothing, isShort: true };
  const order = [cited, ...pages.keys()].filter((page, i) => !i || page !== cited);
  const on = pages.map(wordsOn);

  for (const page of isShort ? [cited] : order) {
    const at = findLetters(on[page], letters);
    if (at) {
      const hits = quote.map((_, i) => [i, Math.min(at[1], at[0] + i)]);
      return { found: true, page, exact: true, score: 1, meaning: true, numbers: true, hits, at: [on[page][at[0]], on[page][at[1]]] };
    }
  }
  if (isShort || quote.length < MIN_WORDS) return { ...nothing, isShort: true };

  let closest = nothing;
  for (const page of order) {
    if (Math.abs(page - cited) > 1 && quote.length < MIN_WORDS_ANY_PAGE) continue;
    const { score, from, to, hits } = align(on[page], quote);
    if (from < 0) continue;
    const there = on[page].slice(from, to + 1).map(({ key }) => key);
    const meaning = isSame(only(quote, (key) => MEANING.has(key)), only(there, (key) => MEANING.has(key)));
    const numbers = isSame(only(quote, isNumber), only(there, isNumber));
    const found = score >= MIN_MATCH && meaning && numbers;
    const result = { found, page, exact: false, score, meaning, numbers, hits, at: [on[page][from], on[page][to]] };
    if (found) return result;
    if (score > closest.score) closest = result;
  }
  return closest;
}
