/** Text is measured and drawn at this many pixels for a unit, as fonts have no fractions. */
const FINE = 100;
const LEADING = 1.33;

function breakUp(c, text, room) {
  const lines = [];
  text.split(" ").forEach((word) => {
    const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && c.measureText(longer).width <= room) lines[lines.length - 1] = longer;
    else lines.push(word);
  });
  return lines;
}

/**
 * Writes on a canvas that is measured in units of the scene, in as many lines
 * as it takes for a width.
 *
 * @param {object} options
 * @param {number} options.size
 * @param {number} [options.room] how wide it may get
 * @param {number} [options.most] how many lines there may be, the rest is cut off
 * @param {number} [options.tall] how high it may get, the letters become smaller for that
 * @returns {number} where the next thing can go
 */
export function say(c, text, x, y, { size, color, weight = 500, room = Infinity, most = Infinity, tall = Infinity }) {
  c.save();
  c.scale(1 / FINE, 1 / FINE);
  c.textBaseline = "top";
  c.fillStyle = color;
  let used = size;
  const set = () => {
    c.font = `${weight} ${used * FINE}px Archivo, sans-serif`;
    return breakUp(c, text, room * FINE);
  };
  let lines = set();
  while (lines.length * used * LEADING > tall && used > 0.12) {
    used *= 0.94;
    lines = set();
  }
  if (lines.length > most) {
    lines.length = most;
    lines[most - 1] += "…";
  }
  for (let i = 0; i < lines.length; i += 1) c.fillText(lines[i], x * FINE, (y + i * used * LEADING) * FINE);
  c.restore();
  return y + lines.length * used * LEADING;
}
