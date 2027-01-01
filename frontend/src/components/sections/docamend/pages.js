import { CanvasTexture, SRGBColorSpace } from "three";
import { createBreather, nextFrame } from "../../../lib/frames";

/**
 * The paper in the Docamend scene, drawn on canvases: a sheet of anonymous
 * pages for the crowd, and the two rent agreements that get read closely.
 * The agreement is the example Docamend itself uses on its homepage.
 */

export const PAGE_RATIO = Math.SQRT2;
const PAPER = "#fbfaf6";
const INK = "#1a1a2e";
const FADED = "#c9c8d1";
const SERIF = 'Georgia, "Times New Roman", serif';

const RENT = {
  old: "The Tenant shall pay a monthly rent of [[₹18,000]], payable on or before the [[5th]] day of each month.",
  new: "The Tenant shall pay a monthly rent of [[₹19,800]], payable on or before the [[1st]] day of each month.",
};
const DEPOSIT = {
  old: "The Owner shall refund the security deposit within [[30 days]] of the Tenant vacating the premises.",
  new: "The Owner shall refund the security deposit within [[60 days]] of the Tenant vacating the premises, [[after deducting painting charges]].",
};
const NOTICE = { old: "[[one month's]]", new: "[[two months']]" };
const clauses = (version) => [
  ["Parties", "The Owner and the Tenant are the persons named in the schedule to this agreement."],
  ["Premises", "The Owner lets the flat described in the schedule to the Tenant, with the fittings listed in it."],
  ["Term", "This agreement runs for eleven months from the start date in the schedule."],
  ["Rent", RENT[version]],
  ["Security deposit", DEPOSIT[version]],
  ["Use", "The premises shall be used only as a residence for the Tenant and family."],
  ["Repairs", "Minor day-to-day repairs shall be borne by the Tenant, and structural repairs by the Owner."],
  ["Notice", `Either party may end this agreement by giving ${NOTICE[version]} written notice.`],
  ...(version === "new"
    ? [["Maintenance", "The Tenant shall pay [[₹2,500]] a month for the upkeep of the society."]]
    : []),
];
/** Places of the clauses that the scene talks about. */
export const CLAUSE = { rent: 3, deposit: 4, repairs: 6, notice: 7, maintenance: 8 };

const finish = (canvas) => {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
};

const createCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  // Kept in ordinary memory: WebGL copies it from there several times faster.
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })];
};

/**
 * One rent agreement.
 *
 * @returns {Promise<{ texture: CanvasTexture, rows: number[][], clauses: { lines: number[][], words: number[][] }[] }>}
 *   `rows` cuts the page into strips, [top, bottom] each: the heading, every
 *   clause, and the foot. A clause has the places of its text in `lines`, and
 *   of what is different in the other version in `words`, as [x, y, width,
 *   height]. All are fractions of the page, measured from its top left.
 */
export async function drawAgreement(version, width) {
  const breathe = createBreather();
  const height = Math.round(width * PAGE_RATIO);
  const [canvas, c] = createCanvas(width, height);
  const u = width / 1000;
  const left = 92 * u;
  const right = width - left;
  const places = [];
  const tops = [];

  c.fillStyle = PAPER;
  // The first thing drawn makes the room for all of it, which takes a while.
  c.fillRect(0, 0, width, height);
  await nextFrame();
  c.fillStyle = INK;
  c.textAlign = "center";
  c.font = `700 ${38 * u}px ${SERIF}`;
  c.fillText("RENT AGREEMENT", width / 2, 118 * u);
  c.font = `${24 * u}px ${SERIF}`;
  c.fillStyle = "#6b7280";
  c.fillText(version === "old" ? "2025 version" : "2026 version", width / 2, 160 * u);
  c.fillRect(left, 192 * u, right - left, 1.5 * u);

  const size = 31 * u;
  const leading = 45 * u;
  let y = 256 * u;
  c.textAlign = "left";
  c.fillStyle = INK;
  await breathe();

  const writeClause = async ([title, text], index) => {
    let x = left;
    let from = left;
    const lines = [];
    const words = [];
    const above = size * 0.86;
    const space = size * 0.27;
    tops.push(y - above - 17 * u);
    const closeLine = () => {
      lines.push([from, y - above, x - space - from, size * 1.2]);
    };
    const put = (word, bold, marked) => {
      c.font = `${bold ? "700 " : ""}${size}px ${SERIF}`;
      const wordWidth = c.measureText(word).width;
      if (x + wordWidth > right) {
        closeLine();
        x = left;
        from = left;
        y += leading;
      }
      c.fillText(word, x, y);
      const last = words[words.length - 1];
      // Marked words next to each other get one mark.
      if (marked && last && last[1] === y - above && Math.abs(last[0] + last[2] + space - x) < 1) {
        last[2] = x + wordWidth - last[0];
      } else if (marked) words.push([x, y - above, wordWidth, size * 1.2]);
      x += wordWidth + space;
    };

    `${index + 1}. ${title}.`.split(" ").forEach((word) => put(word, true));
    from = x;
    for (const part of text.split(/(\[\[.*?\]\][,.]?)/)) {
      const marked = part.startsWith("[[");
      for (const word of part.replace(/\[\[|\]\]/g, "").split(" ").filter(Boolean)) {
        await breathe();
        put(word, false, marked);
      }
    }
    closeLine();
    places.push({ lines, words });
    y += leading + 24 * u;
  };
  for (const [index, clause] of clauses(version).entries()) {
    await breathe();
    await writeClause(clause, index);
  }

  c.fillStyle = "#6b7280";
  c.textAlign = "center";
  c.font = `${22 * u}px ${SERIF}`;
  c.fillText("1", width / 2, height - 58 * u);

  const toFractions = (rect) => rect.map((value, i) => value / (i % 2 ? height : width));
  const cuts = [0, ...tops, y - size * 0.86 - 17 * u, height].map((cut) => cut / height);
  return {
    texture: finish(canvas),
    rows: cuts.slice(1).map((cut, i) => [cuts[i], cut]),
    clauses: places.map(({ lines, words }) => ({
      lines: lines.map(toFractions),
      words: words.map(toFractions),
    })),
  };
}

/** How many different pages `drawCrowd` puts side by side. */
export const CROWD_VARIANTS = 4;

/** Pages only ever seen from a distance: text as strokes. The space for a picture is tinted by the shader. */
export function drawCrowd(width) {
  const height = Math.round(width * PAGE_RATIO);
  const [canvas, c] = createCanvas(width * CROWD_VARIANTS, height);
  for (let variant = 0; variant < CROWD_VARIANTS; variant += 1) {
    const x = variant * width;
    const inset = width * 0.12;
    const full = width - inset * 2;
    c.fillStyle = PAPER;
    c.fillRect(x, 0, width, height);
    c.fillStyle = INK;
    c.fillRect(x + inset, height * 0.08, full * [0.62, 0.45, 0.7, 0.38][variant], width * 0.035);
    c.fillStyle = FADED;
    for (let line = 0; line < 19; line += 1) {
      const y = height * (0.17 + line * 0.041);
      // Leave room for a table or a picture, and shorten the last line of a paragraph.
      if (variant === 1 && line > 5 && line < 12) continue;
      if (variant === 3 && line > 10 && line < 16) continue;
      const isLast = (line + variant) % 5 === 4;
      c.fillRect(x + inset, y, full * (isLast ? 0.55 : 0.94 + ((line * 7) % 3) * 0.03), width * 0.014);
    }
    if (variant === 1) {
      c.strokeStyle = FADED;
      c.lineWidth = width * 0.005;
      for (let row = 0; row < 4; row += 1) c.strokeRect(x + inset, height * (0.43 + row * 0.05), full, height * 0.05);
    }
  }
  return finish(canvas);
}

/** The words of the question, one below the other, so that each can fly by itself. */
export function drawWords(words, line) {
  const [canvas, c] = createCanvas(1, line * words.length);
  const font = `600 ${line * 0.68}px Archivo, sans-serif`;
  c.font = font;
  const widths = words.map((word) => c.measureText(word).width + line * 0.2);
  canvas.width = Math.ceil(Math.max(...widths));
  // A canvas forgets its settings when its size changes.
  c.font = font;
  c.fillStyle = "#fff";
  c.textBaseline = "middle";
  words.forEach((word, i) => c.fillText(word, line * 0.1, (i + 0.53) * line));
  return {
    texture: finish(canvas),
    /** Share of the sheet that each word is wide, and the width of the sheet in lines. */
    shares: widths.map((width) => width / canvas.width),
    long: canvas.width / line,
  };
}
