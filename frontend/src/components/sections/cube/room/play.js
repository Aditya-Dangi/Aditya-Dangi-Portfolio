/** What is there fades for this long before the next thing starts. */
const SWAP_SECONDS = 0.2;

/**
 * One performance at a time. What is asked for while another one is on waits
 * until that has faded, and only the last wish counts.
 *
 * @param {object} options
 * @param {{stir: (ms: number) => void, redrawIfIdle: () => void}} options.stage
 * @param {boolean} options.still
 * @param {object} options.first what there is to start with
 * @param {(run: object) => number} options.endOf how long it takes, in seconds
 * @param {(run: object) => number[]} [options.marksOf] when to tell the page, in seconds
 * @param {(passed: number, run: object) => void} [options.onMark]
 */
export function createPlay({ stage, still, first, endOf, marksOf = () => [], onMark }) {
  let run = first;
  let next = null;
  let fade = 1;
  let t = 0;
  let told = 0;
  return {
    get run() {
      return run;
    },
    get t() {
      return t;
    },
    get fade() {
      return fade;
    },
    /** With `isSmooth` the last one is left as it is and goes over into this one. */
    begin(wanted, { isSmooth = false } = {}) {
      if (isSmooth && !next) {
        run = wanted;
        t = 0;
        told = 0;
      } else {
        next = wanted;
      }
      stage.stir(1200);
      stage.redrawIfIdle();
    },
    /** @param {boolean} isOpen nothing happens before that */
    tick(dt, isOpen) {
      if (next) {
        fade = still ? 0 : Math.max(0, fade - dt / SWAP_SECONDS);
        if (fade === 0) {
          run = next;
          next = null;
          t = 0;
          told = 0;
          // Without motion this is the only drawing there will be.
          if (still) fade = 1;
        }
      } else {
        fade = Math.min(1, fade + dt / SWAP_SECONDS);
      }
      const end = endOf(run);
      if (next || t < end) stage.stir(200);
      if (isOpen) t = still ? end : Math.min(end, t + dt);
      if (next) return;
      const marks = marksOf(run);
      while (told < marks.length && t >= marks[told]) {
        told += 1;
        onMark?.(told, run);
      }
    },
  };
}

/**
 * Finds what is under a point of the screen: the first of a few boxes there,
 * seen from where the scene is looked at.
 *
 * @param {{toScreen: (x: number, y: number, z: number) => number[], eye: {x: number, y: number, z: number}}} stage
 * @param {number[][]} boxes each with x, y and z of the middle of its underside, then its width, height and depth
 * @param {number} spare pixels around them that count as well, where there is nothing else
 */
export function boxAt({ toScreen, eye }, boxes, x, y, spare) {
  const outlines = boxes.map(([bx, by, bz, w, h, d]) =>
    around([0, 1, 2, 3, 4, 5, 6, 7].map((i) => toScreen(bx + (i & 1 ? w : -w) / 2, by + (i & 2 ? h : 0), bz + (i & 4 ? d : -d) / 2)))
  );
  const far = boxes.map(([bx, by, bz, , h]) => Math.hypot(bx - eye.x, by + h / 2 - eye.y, bz - eye.z));
  const order = boxes.map((_, i) => i).sort((a, b) => far[b] - far[a]);
  return order[outlineAt(order.map((i) => outlines[i]), x, y, spare)] ?? -1;
}

/** The outline around a few points. */
function around(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const line = [];
    list.forEach((point) => {
      while (line.length > 1) {
        const [[ax, ay], [bx, by]] = line.slice(-2);
        if ((bx - ax) * (point[1] - ay) - (by - ay) * (point[0] - ax) > 0) break;
        line.pop();
      }
      line.push(point);
    });
    return line.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/**
 * The same for flat outlines. Near one counts only where there is no other.
 * The last of them is in front.
 *
 * @param {number[][][]} outlines corners on the screen, in order around it
 */
export function outlineAt(outlines, x, y, spare) {
  for (const more of [0, spare]) {
    for (let i = outlines.length - 1; i >= 0; i -= 1) {
      if (outlines[i] && isIn(outlines[i], x, y, more)) return i;
    }
  }
  return -1;
}
function isIn(corners, x, y, spare) {
  let side = 0;
  let isInside = true;
  for (let i = 0; i < corners.length; i += 1) {
    const [ax, ay] = corners[i];
    const [bx, by] = corners[(i + 1) % corners.length];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const across = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / length;
    const along = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length;
    // Near an edge counts as well.
    if (Math.abs(across) <= spare && along > -spare && along < length + spare) return true;
    if (side && Math.sign(across) !== side) isInside = false;
    if (across) side = side || Math.sign(across);
  }
  return isInside;
}
