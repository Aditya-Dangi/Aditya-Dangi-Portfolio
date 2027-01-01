import { createBreather } from "../../../../lib/frames";

/** Sets the blocks of a document in lines on a page, and draws them. Sizes are in units of the scene. */
export const SHEET = [7, 8.2];
const MARGIN = 0.62;
const STYLES = {
  header: { size: 0.19, weight: 500, tone: "soft", after: 0.3, leading: 1.3 },
  footer: { size: 0.19, weight: 500, tone: "soft", after: 0, leading: 1.3 },
  heading1: { size: 0.52, weight: 700, tone: "onPaper", after: 0.26, leading: 1.15 },
  heading2: { size: 0.34, weight: 700, tone: "onPaper", after: 0.1, leading: 1.2 },
  paragraph: { size: 0.25, weight: 500, tone: "onPaper", after: 0.3, leading: 1.42 },
  list: { size: 0.25, weight: 500, tone: "onPaper", after: 0.1, leading: 1.42, indent: 0.3 },
};
/** Text is measured and drawn at this many pixels for a unit, as fonts have no fractions. */
const FINE = 100;
const fontOf = ({ size, weight }, shrink) => `${weight} ${size * shrink * FINE}px Archivo, sans-serif`;
let ruler;
/** How wide words are for letters of one unit, by weight. */
const widths = new Map();
function widthOf(text, weight) {
  const key = weight + text;
  if (!widths.has(key)) {
    ruler ??= document.createElement("canvas").getContext("2d");
    const font = `${weight} ${FINE}px Archivo, sans-serif`;
    if (ruler.font !== font) ruler.font = font;
    widths.set(key, ruler.measureText(text).width / FINE);
  }
  return widths.get(key);
}
/** Measures all words of a few blocks ahead of time, a bit in every frame. */
export async function measureWords(blocks) {
  const breathe = createBreather();
  for (const block of blocks) {
    for (const word of ` ${block.text}`.split(/\s+/)) {
      widthOf(word || " ", styleOf(block).weight);
      await breathe();
    }
  }
}

const styleOf = ({ type, level }) => STYLES[type === "heading" ? `heading${Math.min(2, level)}` : type];

function setLines(blocks, [w], shrink) {
  const lines = [];
  const spans = [];
  let y = 0.45;
  blocks.forEach((block, i) => {
    const style = styleOf(block);
    const { size, weight, leading, after, indent = 0 } = style;
    const space = widthOf(" ", weight) * size * shrink;
    const left = MARGIN + indent;
    const room = w - MARGIN - left;
    const from = y;
    let line = null;
    const start = () => {
      line = { block: i, style, x: left, y, h: size * shrink * leading, words: [], isFirst: !line };
      lines.push(line);
      y += line.h;
    };
    start();
    let x = 0;
    block.text.split(/\s+/).forEach((text) => {
      const width = widthOf(text, weight) * size * shrink;
      if (x && x + width > room) {
        start();
        x = 0;
      }
      line.words.push({ text, x: left + x, w: width });
      x += width + space;
    });
    spans.push([from, y]);
    y += after * shrink;
  });
  return { lines, spans, bottom: y };
}

/**
 * @param {number} largest how many times the usual size the letters may have
 * @returns the lines with their words, the top and bottom of each block, and the size of the letters
 */
export function layoutPage(blocks, sheet = SHEET, largest = 1) {
  let shrink = largest;
  let set = setLines(blocks, sheet, shrink);
  while (set.bottom > sheet[1] - 0.3 && shrink > 0.3) {
    shrink *= 0.94;
    set = setLines(blocks, sheet, shrink);
  }
  return { ...set, shrink };
}

/** @param {{paper: string, ink: string}} [tones] instead of those of a page */
export function drawPage(c, [w, h], css, { lines, shrink }, tones) {
  c.fillStyle = css[tones?.paper ?? "paper"];
  c.fillRect(0, 0, w, h);
  c.textBaseline = "middle";
  lines.forEach(({ style, x, y, h: tall, words, isFirst }) => {
    c.fillStyle = css[tones?.ink ?? style.tone];
    c.font = fontOf(style, shrink);
    if (style === STYLES.list && isFirst) {
      c.beginPath();
      c.arc(x - 0.16, y + tall / 2, 0.045, 0, Math.PI * 2);
      c.fill();
    }
    c.save();
    c.scale(1 / FINE, 1 / FINE);
    words.forEach((word) => c.fillText(word.text, word.x * FINE, (y + tall / 2) * FINE));
    c.restore();
  });
}

/** The parts of lines between two words, as rectangles on the page. */
export function boxesOf({ lines }, [from, to]) {
  return lines.slice(from.line, to.line + 1).map(({ words, y, h }, i, all) => {
    const first = words[i ? 0 : from.word];
    const last = words[i < all.length - 1 ? words.length - 1 : to.word];
    return { x: first.x, w: last.x + last.w - first.x, y, h };
  });
}
