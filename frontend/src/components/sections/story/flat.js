import { clamp, mix, token, writeSized } from "./motion";
import { endOfWords, freeArea } from "./area";

/** What the scroll stories that are drawn flat have in common. */

/** Blends two things of the same form: numbers, lists and objects of numbers. */
export function blend(a, b, t) {
  if (t <= 0 || a === b) return a;
  if (t >= 1) return b;
  if (typeof a === "number") return mix(a, b, t);
  if (Array.isArray(a)) return a.map((value, i) => blend(value, b[i], t));
  if (typeof a === "object") {
    return Object.fromEntries(Object.keys(a).map((key) => [key, blend(a[key], b[key], t)]));
  }
  return a;
}

export const css = (color, alpha = 1) =>
  `rgba(${color.map(Math.round).join(",")},${alpha})`;

export const hex = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));

export const isIn = ([x, y, w, h], point) =>
  Boolean(point) && point[0] >= x && point[0] <= x + w && point[1] >= y && point[1] <= y + h;

export const middle = ([x, y, w, h]) => [x + w / 2, y + h / 2];

/** The box around its own middle, `by` times as large. */
export const grown = ([x, y, w, h], by) => [
  x - (w * (by - 1)) / 2,
  y - (h * (by - 1)) / 2,
  w * by,
  h * by,
];

const FACE = "Archivo, sans-serif";
/** Words are measured once, at this height: their width grows with it. */
const MEASURED = 100;
const MOST_WIDTHS = 1500;
const fontOf = (height, weight, isWide) =>
  `${weight} ${isWide ? "semi-expanded " : ""}${height}px ${FACE}`;

/**
 * Draws on a canvas in the pixels of the page and the colours of the theme.
 * Boxes are [x, y, width, height]; colours are [r, g, b] or any CSS colour.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {HTMLElement} stage
 */
export function createPen(canvas, stage) {
  const c = canvas.getContext("2d");
  const size = { w: 1, h: 1, isStacked: false, pixels: 1 };
  const colors = {};
  const widths = new Map();
  document.fonts?.ready.then(() => widths.clear());

  const parse = (color) => {
    c.fillStyle = color;
    return hex(c.fillStyle);
  };
  const paint = (color) => (typeof color === "string" ? color : css(color));

  const pen = {
    c,
    size,
    colors,
    /** The page, some way towards the colour of its text. */
    tone: (t) => blend(colors.ground, colors.ink, t),

    readColors() {
      Object.assign(colors, {
        ink: parse(token("--text-primary")),
        soft: parse(token("--text-secondary")),
        dim: parse(token("--text-tertiary")),
        ground: parse(token("--bg-canvas")),
        accent: parse(token("--accent")),
        onAccent: parse(token("--text-on-accent")),
      });
      const [r, g, b] = colors.ground;
      colors.isLight = r + g + b > 384;
    },

    resize(w, h, pixels, isStacked) {
      Object.assign(size, { w, h, pixels, isStacked });
      canvas.width = Math.round(w * pixels);
      canvas.height = Math.round(h * pixels);
      c.setTransform(pixels, 0, 0, pixels, 0, 0);
    },

    clear() {
      c.globalAlpha = 1;
      c.clearRect(0, 0, size.w, size.h);
    },

    /** The room next to the words, or below the longest of them. */
    room() {
      const area = freeArea(size.w, size.h, size.isStacked, stage);
      if (!size.isStacked) return area;
      const top = Math.min(endOfWords(stage) + 16, size.h * 0.5);
      const links = stage.querySelector(".story__step--lead .project__actions");
      const bottom = links
        ? links.parentElement.offsetTop + links.offsetTop - 14
        : area.y + area.h;
      return { x: area.x, w: area.w, y: top, h: Math.max(220, bottom - top) };
    },

    fill([x, y, w, h], corner, color) {
      if (w <= 0 || h <= 0) return;
      c.fillStyle = paint(color);
      c.beginPath();
      c.roundRect(x, y, w, h, corner);
      c.fill();
    },
    stroke([x, y, w, h], corner, color, thick = 1) {
      if (w <= 0 || h <= 0) return;
      c.strokeStyle = paint(color);
      c.lineWidth = thick;
      c.beginPath();
      c.roundRect(x, y, w, h, corner);
      c.stroke();
    },
    /** A soft edge, without the blur that makes real shadows slow. */
    shadow([x, y, w, h], corner, reach) {
      c.fillStyle = "rgba(10, 12, 16, 0.022)";
      for (let i = 6; i > 0; i -= 1) {
        const grow = (reach * i) / 6;
        c.beginPath();
        c.roundRect(x - grow, y - grow * 0.6, w + grow * 2, h + grow * 1.8, corner + grow);
        c.fill();
      }
    },
    line(points, color, thick) {
      c.strokeStyle = paint(color);
      c.lineWidth = thick;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    },
    /** The first part of a line, for one that is being drawn. */
    trace(points, share, color, thick) {
      if (share <= 0) return;
      const long = points.slice(1).map((to, i) => Math.hypot(to[0] - points[i][0], to[1] - points[i][1]));
      let left = share * long.reduce((sum, length) => sum + length, 0);
      const shown = [points[0]];
      long.some((length, i) => {
        shown.push(blend(points[i], points[i + 1], clamp(left / length)));
        left -= length;
        return left <= 0;
      });
      pen.line(shown, color, thick);
    },
    dot([x, y], radius, color) {
      if (radius <= 0) return;
      c.fillStyle = paint(color);
      c.beginPath();
      c.arc(x, y, radius, 0, Math.PI * 2);
      c.fill();
    },

    /** Large words are set a little wider, like the headings of the page. */
    font(height, weight = 500, isWide = false) {
      c.font = fontOf(height, weight, isWide);
    },
    widthOf(text, height, weight = 500, isWide = false) {
      const key = `${weight}${isWide ? "w" : ""}${text}`;
      if (!widths.has(key)) {
        if (widths.size > MOST_WIDTHS) widths.clear();
        pen.font(MEASURED, weight, isWide);
        widths.set(key, c.measureText(text).width / MEASURED);
      }
      return widths.get(key) * height;
    },
    /** Words with their middle at `y`. `most` is the widest they may be. */
    write(text, x, y, height, color, { weight = 500, align = "left", most, isWide } = {}) {
      c.textAlign = align;
      c.textBaseline = "alphabetic";
      c.fillStyle = paint(color);
      writeSized(c, text, x, y + height * 0.35, height, (size) => fontOf(size, weight, isWide), most);
    },
    /** The lines a text takes in a column. */
    wrap(text, height, weight, most) {
      return text.split(" ").reduce(
        (lines, word) => {
          const longer = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
          if (pen.widthOf(longer, height, weight) <= most) lines[lines.length - 1] = longer;
          else lines.push(word);
          return lines;
        },
        [""]
      );
    },

    withAlpha(alpha, action) {
      if (alpha <= 0.004) return;
      const before = c.globalAlpha;
      c.globalAlpha = before * clamp(alpha);
      action();
      c.globalAlpha = before;
    },
    /** Draws around a point that has been moved, turned and scaled. */
    at([x, y], { turn = 0, scale = 1 }, action) {
      c.save();
      c.translate(x, y);
      if (turn) c.rotate(turn);
      if (scale !== 1) c.scale(scale, scale);
      action();
      c.restore();
    },
    inside(box, corner, action) {
      c.save();
      c.beginPath();
      c.roundRect(...box, corner);
      c.clip();
      action();
      c.restore();
    },
  };
  pen.readColors();
  return pen;
}

/**
 * Follows a value in its own time, for what the pointer changes.
 * @returns {{ value: number, to: (goal: number, dt: number) => number, isMoving: () => boolean }}
 */
export function createEase(speed = 12, start = 0) {
  let moving = false;
  const ease = {
    value: start,
    to(goal, dt) {
      ease.value += (goal - ease.value) * (1 - Math.exp(-dt * speed));
      moving = Math.abs(goal - ease.value) > 0.002;
      if (!moving) ease.value = goal;
      return ease.value;
    },
    isMoving: () => moving,
  };
  return ease;
}
