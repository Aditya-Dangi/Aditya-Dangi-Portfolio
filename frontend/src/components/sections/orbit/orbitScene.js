import { clamp, mix, ramp, token } from "../story/motion";

/**
 * The technologies as a small planetary system: icons that hang on springs in
 * 3D space, the rings they are on and the light between them. All of it is
 * drawn on two canvases, one behind the middle and one in front of it. Lengths
 * are in shares of the stage, measured from its middle: x to the right, y down,
 * z towards the visitor.
 *
 * The icons are drawn, not moved as page elements, on purpose: the browser
 * keeps something for every inline style it is given, and with this many
 * moving at once each frame soon took a tenth of a second.
 */

/** How far away the visitor is. */
const EYE = 1.9;
/** The ring the current category gathers on, seen from slightly above. */
const MAIN = { radius: 0.335, tilt: 1.17, roll: -0.13, speed: 0.1 };
/** The rings everything else is on. */
const SHELLS = [
  { radius: 0.445, tilt: 0.3, roll: 0.5, speed: 0.035, share: 13 },
  { radius: 0.41, tilt: 1.02, roll: 0.72, speed: -0.05, share: 12 },
  { radius: 0.37, tilt: 1.08, roll: -0.86, speed: 0.06, share: 10 },
];
/** On a small stage the same turn covers fewer pixels, so it has to be quicker to be seen. */
const SMALL = 480;
const SMALL_HURRY = 2.8;
const TURN = Math.PI * 2;
/** Seconds between two lights that travel on their own, and how long one takes. */
const SIGNAL_EVERY = 0.62;
const SIGNAL_LASTS = 1.5;
const TICKS = 96;
/** Specks of dust around it, for depth. */
const DUST = Array.from({ length: 80 }, (_, i) => {
  const y = 1 - ((i + 0.5) / 80) * 2;
  const around = Math.sqrt(1 - y * y);
  const angle = i * 2.39996;
  const far = 0.4 + ((i * 37) % 11) / 90;
  return [Math.cos(angle) * around * far, y * far, Math.sin(angle) * around * far];
});
/** How an icon can look; the order of the rows in a sheet. */
const PLAIN = 0;
const MEMBER = 1;
const RELATED = 2;
const CHOSEN = 3;
const COLUMNS = 7;

const ringPoint = ({ radius, tilt, roll }, angle, size = 1) => {
  const x = Math.cos(angle) * radius * size;
  const flat = Math.sin(angle) * radius * size;
  const y = flat * Math.cos(tilt);
  return [
    x * Math.cos(roll) - y * Math.sin(roll),
    x * Math.sin(roll) + y * Math.cos(roll),
    flat * Math.sin(tilt),
  ];
};
const nearer = (z) => EYE / (EYE - z);
/** A point on the curve from a to b that bows outwards around the middle. */
const along = (a, over, b, t) =>
  [0, 1, 2].map((i) => a[i] * (1 - t) ** 2 + 2 * over[i] * t * (1 - t) + b[i] * t * t);
const bow = (a, b, reach) => {
  const middle = a.map((value, i) => (value + b[i]) / 2);
  const length = Math.hypot(...middle) || 1;
  return middle.map((value) => (value / length) * Math.min(Math.max(length, reach) * 1.25, 0.42));
};

/** The icon of a button as a white picture. */
const pictureOf = (button) => {
  const svg = button.querySelector("svg").cloneNode(true);
  svg.setAttribute("width", 96);
  svg.setAttribute("height", 96);
  svg.style.color = "#fff";
  const picture = new Image();
  picture.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  return picture;
};

/**
 * @param {object} parts
 * @param {HTMLElement} parts.stage
 * @param {HTMLCanvasElement} parts.back
 * @param {HTMLCanvasElement} parts.front
 * @param {HTMLElement} parts.hub
 * @param {{ name: string, button: HTMLElement, category: string, level: number, related: string[] }[]} parts.items
 *   the button is where the icon is taken from
 * @param {boolean} parts.isStill no motion: everything is simply where it belongs
 * @param {() => void} parts.onReady the icons have loaded
 */
export function createOrbitScene({ stage, back, front, hub, items, isStill, onReady }) {
  const behind = back.getContext("2d");
  const before = front.getContext("2d");
  let colors;
  const readColors = () => {
    colors = {
      accent: token("--accent"),
      ink: token("--text-primary"),
      page: token("--bg-canvas"),
      soft: token("--text-tertiary"),
      looks: [
        ["--surface-2", "--border-strong", "--text-secondary"],
        ["--surface-3", "--accent-border", "--text-primary"],
        ["--surface-2", "--accent", "--accent"],
        ["--accent", "--accent", "--text-on-accent"],
      ].map((names) => names.map(token)),
    };
  };
  readColors();

  let S = 1;
  /** An icon at its largest, in pixels. */
  let base = 40;
  let ratio = 1;
  let font = "";
  let sheets = [];

  // Neighbours in the list end up on different rings, so a category that
  // leaves does not tear a hole in one of them.
  const filled = SHELLS.map(() => 0);
  const nodes = items.map((item, i) => {
    let shell = i % SHELLS.length;
    while (filled[shell] >= SHELLS[shell].share) shell = (shell + 1) % SHELLS.length;
    const slot = filled[shell];
    filled[shell] += 1;
    return {
      ...item,
      i,
      shell,
      slot,
      stiff: 46 + ((i * 13) % 7) * 4,
      at: [0, 0, 0],
      speed: [0, 0, 0],
      size: 0.1,
      alpha: 0,
      named: 0,
      free: 1,
      clear: 1,
      nameAt: [0, 0],
      width: 0,
      half: 0,
      look: { from: PLAIN, to: PLAIN, t: 1 },
      picture: pictureOf(item.button),
      role: "shell",
      next: null,
      changeAt: 0,
      place: 0,
      of: 1,
    };
  });
  const byName = new Map(nodes.map((node) => [node.name, node]));

  /** Every icon in every look, drawn once: full size, and half for the far ones. */
  const drawSheets = () => {
    sheets = [1, 0.5].map((part) => {
      const cell = Math.ceil(base * ratio * part);
      const step = cell + 2;
      const rows = Math.ceil(nodes.length / COLUMNS);
      const sheet = document.createElement("canvas");
      sheet.width = step * COLUMNS;
      sheet.height = step * rows * colors.looks.length;
      const c = sheet.getContext("2d");
      const ink = document.createElement("canvas");
      const size = Math.round(cell / 2);
      ink.width = size;
      ink.height = size;
      const tint = ink.getContext("2d");
      const line = Math.max(1, 2 * ratio * part);
      colors.looks.forEach(([fill, border, icon], look) => {
        nodes.forEach((node) => {
          const x = (node.i % COLUMNS) * step;
          const y = (Math.floor(node.i / COLUMNS) + look * rows) * step;
          c.beginPath();
          c.arc(x + cell / 2, y + cell / 2, (cell - line) / 2, 0, TURN);
          c.fillStyle = fill;
          c.fill();
          c.strokeStyle = border;
          c.lineWidth = line;
          c.stroke();
          if (!node.picture.complete || !node.picture.naturalWidth) return;
          tint.globalCompositeOperation = "copy";
          tint.drawImage(node.picture, 0, 0, size, size);
          tint.globalCompositeOperation = "source-in";
          tint.fillStyle = icon;
          tint.fillRect(0, 0, size, size);
          c.drawImage(ink, Math.round(x + (cell - size) / 2), Math.round(y + (cell - size) / 2));
        });
      });
      return { sheet, cell, step, rows };
    });
  };
  Promise.allSettled(nodes.map(({ picture }) => picture.decode())).then(() => {
    drawSheets();
    onReady();
  });

  let time = 0;
  let started = null;
  let category = null;
  let chosen = null;
  let chosenAt = 0;
  /** Where the chosen one is held, or null for the middle of the stage. */
  let held = null;
  let mainShown = 0;
  let hubShown = 1;
  let hubDrawn = "";
  let calm = 0;
  let spin = 0;
  let spinPace = 0;
  const look = { x: 0, y: 0, toX: 0, toY: 0 };
  let signals = [];
  let nextSignal = 1.6;
  let pick = 0;

  /** The whole system leans towards the pointer. */
  const lean = ([x, y, z]) => {
    const cosY = Math.cos(look.x);
    const sinY = Math.sin(look.x);
    const cosX = Math.cos(look.y);
    const sinX = Math.sin(look.y);
    const x1 = x * cosY + z * sinY;
    const z1 = z * cosY - x * sinY;
    return [x1, y * cosX - z1 * sinX, z1 * cosX + y * sinX];
  };
  const project = ([x, y, z]) => {
    const s = nearer(z);
    return [(x * s + 0.5) * S, (y * s + 0.5) * S, s];
  };

  /** Gives everyone their part: on the main ring, around the chosen one, or on a shell. */
  const assign = () => {
    const members = nodes.filter((node) => node.category === category);
    const related = chosen ? chosen.related.map((name) => byName.get(name)).filter(Boolean) : [];
    nodes.forEach((node) => {
      const inRing = members.indexOf(node);
      const role =
        node === chosen
          ? "chosen"
          : related.includes(node)
            ? "related"
            : inRing >= 0
              ? "main"
              : "shell";
      node.next = role;
      // One after the other, so a change ripples through the system.
      node.changeAt = isStill ? time : time + (role === "main" && !chosen ? inRing * 0.045 : (node.i % 6) * 0.012);
      const look =
        role === "chosen" ? CHOSEN : role === "related" ? RELATED : inRing >= 0 ? MEMBER : PLAIN;
      if (look !== node.look.to) node.look = { from: node.look.to, to: look, t: isStill ? 1 : 0 };
      if (inRing >= 0) {
        node.place = inRing;
        node.of = members.length;
      }
    });
    if (!chosen) return;
    // Around the chosen one, on the side that faces the middle.
    const [cx, cy] = held ?? [0, 0];
    const isCentral = Math.hypot(cx, cy) < 0.12;
    const count = related.length;
    const step = isCentral ? TURN / Math.max(count, 1) : Math.min(1.08, 3.3 / Math.max(count - 1, 1));
    const first = isCentral ? -Math.PI / 2 : Math.atan2(-cy, -cx) - (step * (count - 1)) / 2;
    const reach = held ? 0.2 : 0.265;
    const spots = related.map((_, k) => {
      const angle = first + step * k;
      return [
        clamp(cx + Math.cos(angle) * reach * 1.08, -0.41, 0.41),
        clamp(cy + Math.sin(angle) * reach, -0.43, 0.4),
      ];
    });
    // Everyone takes the free spot closest to them.
    related.forEach((node) => {
      const [x, y] = project(node.at);
      const own = [x / S - 0.5, y / S - 0.5];
      spots.sort((a, b) => Math.hypot(a[0] - own[0], a[1] - own[1]) - Math.hypot(b[0] - own[0], b[1] - own[1]));
      node.spot = spots.shift();
    });
  };

  /** Where a node wants to be, how large, how visible, and whether its name shows. */
  const aim = (node) => {
    const onScreen = (x, y, z) => [x / nearer(z), y / nearer(z), z];
    if (node.role === "chosen") {
      return { to: onScreen(...(held ?? [0, -0.01]), 0.34), size: held ? 0.84 : 1, alpha: 1, named: 1 };
    }
    if (node.role === "related") {
      return { to: onScreen(...node.spot, 0.24), size: 0.72, alpha: 1, named: 1 };
    }
    if (node.role === "main") {
      const angle = spin + turned.main + (node.place / node.of) * TURN + 0.35;
      const to = lean(ringPoint(MAIN, angle));
      const depth = clamp(to[2] / MAIN.radius / 2 + 0.5);
      return {
        to,
        size: mix(0.52, 0.72, depth) * (chosen ? 0.75 : 1),
        alpha: chosen ? 0.16 : mix(0.62, 1, depth),
        named: chosen ? 0 : mix(0.5, 1, depth),
      };
    }
    const shell = SHELLS[node.shell];
    const angle = spin * 0.6 + turned.shells[node.shell] + (node.slot / filled[node.shell]) * TURN;
    const to = lean(ringPoint(shell, angle));
    const depth = clamp(to[2] / shell.radius / 2 + 0.5);
    const isQuiet = category !== null;
    return {
      to,
      size: mix(0.8, 1.1, depth) * (isQuiet ? 0.4 : 0.5),
      alpha: chosen ? 0.13 : mix(0.55, 1, depth) * (isQuiet ? 0.8 : 1),
      named: 0,
    };
  };
  const turned = { main: 0, shells: SHELLS.map((_, i) => i * 0.7) };

  const settle = (node, dt) => {
    if (node.next && time >= node.changeAt) {
      node.role = node.next;
      node.next = null;
    }
    const { to, size, alpha, named } = aim(node);
    if (isStill) {
      node.at = to;
      Object.assign(node, { size, alpha, named });
      return;
    }
    const drag = 2 * Math.sqrt(node.stiff) * 0.8;
    for (let i = 0; i < 3; i += 1) {
      node.speed[i] += ((to[i] - node.at[i]) * node.stiff - node.speed[i] * drag) * dt;
      node.at[i] += node.speed[i] * dt;
    }
    const quick = 1 - Math.exp(-dt * 8);
    node.size += (size - node.size) * quick;
    node.alpha += (alpha - node.alpha) * quick;
    // Names come after the movement, and go before it.
    node.named += (named - node.named) * (1 - Math.exp(-dt * (named > node.named ? 5 : 16)));
  };

  const isRaised = (node) => node.role === "chosen" || node.role === "related";
  const isInFront = (node) => isRaised(node) || node.at[2] > 0;
  const ringGap = () => Math.max(5, S * 0.011);

  /** Names give way to the middle, and to names and icons closer to the visitor. */
  const makeRoom = (order, dt) => {
    const height = 14;
    const middle = (Math.max(S * 0.19, 76) / 2) * hubShown;
    const taken = [];
    const isTaken = (box) =>
      taken.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]);
    const ease = isStill ? 1 : 1 - Math.exp(-dt * 9);
    const icon = ({ spotOnStage: [x, y], half }) => [x - half, y - half, x + half, y + half];
    const near = [...order].reverse();
    near.forEach((node) => {
      if (node.role === "shell") return;
      const [x, y] = node.spotOnStage;
      const top = y + node.half + 5 + (node.role === "chosen" ? ringGap() + 2 : 0);
      node.nameAt = [x, top];
      const box = [x - node.width / 2, top, x + node.width / 2, top + height];
      const awayX = Math.max(Math.abs(x - S / 2) - node.width / 2, 0);
      const awayY = Math.max(Math.abs(top + height / 2 - S / 2) - height / 2, 0);
      const isFree =
        isRaised(node) ||
        (Math.hypot(awayX, awayY) > middle + 3 &&
          !isTaken(box));
      if (isFree) taken.push(box);
      taken.push(icon(node));
      node.free += ((isFree ? 1 : 0) - node.free) * ease;
      node.clear += (1 - node.clear) * ease;
    });
    // The others only pass by: they fade before they cover any of these.
    near.forEach((node) => {
      if (node.role !== "shell") return;
      const box = icon(node);
      const isFree = !isTaken(box);
      if (isFree) taken.push(box);
      node.clear += ((isFree ? 1 : 0) - node.clear) * ease;
    });
  };

  const drawNode = (node, dt) => {
    const shown = node.alpha * node.clear;
    if (shown < 0.01 || !sheets.length) return;
    const c = isInFront(node) ? before : behind;
    const [x, y] = node.spotOnStage;
    const { half, look } = node;
    const { sheet, cell, step, rows } = sheets[half * 2 > base * 0.5 ? 0 : 1];
    const stamp = (row, alpha) => {
      c.globalAlpha = alpha;
      const from = [(node.i % COLUMNS) * step, (Math.floor(node.i / COLUMNS) + row * rows) * step];
      c.drawImage(sheet, from[0], from[1], cell, cell, x - half, y - half, half * 2, half * 2);
    };
    look.t = Math.min(1, look.t + dt / 0.3);
    if (look.t < 1) stamp(look.from, shown);
    stamp(look.to, shown * look.t);
    const named = node.named * node.free;
    if (named > 0.02) {
      c.globalAlpha = named;
      // An edge in the colour of the page keeps lines out of the letters.
      c.strokeStyle = colors.page;
      c.lineWidth = 4;
      c.strokeText(node.name, node.nameAt[0], node.nameAt[1]);
      c.fillStyle = colors.ink;
      c.fillText(node.name, node.nameAt[0], node.nameAt[1]);
    }
  };

  const drawDust = (grown) => {
    DUST.forEach((speck, i) => {
      const angle = turned.main * 0.5 + spin * 0.4;
      const at = lean([
        speck[0] * Math.cos(angle) + speck[2] * Math.sin(angle),
        speck[1],
        speck[2] * Math.cos(angle) - speck[0] * Math.sin(angle),
      ]);
      const [x, y, s] = project(at.map((value) => value * grown));
      const c = at[2] > 0 ? before : behind;
      c.globalAlpha = grown * mix(1, 0.5, calm) * mix(0.2, 0.9, clamp(at[2] + 0.5));
      c.fillStyle = i % 5 ? colors.soft : colors.accent;
      const size = (i % 3 ? 1.2 : 2) * s;
      c.fillRect(x - size / 2, y - size / 2, size, size);
    });
  };

  /** A line through space, in short pieces that are brighter the closer they are. */
  const trace = (at, pieces, alphaAt, width, color) => {
    let from = project(at(0));
    let fromZ = at(0)[2];
    for (let i = 1; i <= pieces; i += 1) {
      const spot = at(i / pieces);
      const to = project(spot);
      const alpha = alphaAt(i / pieces, spot[2]);
      if (alpha > 0.01) {
        const c = fromZ + spot[2] > 0 ? before : behind;
        c.globalAlpha = Math.min(1, alpha);
        c.strokeStyle = color;
        c.lineWidth = width * to[2];
        c.beginPath();
        c.moveTo(from[0], from[1]);
        c.lineTo(to[0], to[1]);
        c.stroke();
      }
      from = to;
      fromZ = spot[2];
    }
  };

  const drawRings = (grown) => {
    const quiet = mix(1, 0.4, calm);
    SHELLS.forEach((shell, k) => {
      const size = ramp(grown, k * 0.12, 0.6 + k * 0.12);
      if (!size) return;
      trace(
        (t) => lean(ringPoint(shell, t * TURN, size)),
        64,
        (t, z) => mix(0.16, 0.55, clamp(z / shell.radius / 2 + 0.5)) * size * quiet,
        1,
        colors.soft
      );
    });
    if (mainShown < 0.01) return;
    const bright = mainShown * quiet;
    // A glint that runs around the ring.
    const glint = (time * 0.11) % 1;
    trace(
      (t) => lean(ringPoint(MAIN, t * TURN, mix(0.6, 1, mainShown))),
      90,
      (t, z) => {
        const behindGlint = (((glint - t) % 1) + 1) % 1;
        const tail = Math.max(0, 1 - behindGlint / 0.24) ** 2;
        return bright * (mix(0.25, 0.75, clamp(z / MAIN.radius / 2 + 0.5)) + tail * 0.6);
      },
      1.5,
      colors.accent
    );
    // Fine marks, like on an instrument.
    [behind, before].forEach((c) => {
      c.globalAlpha = bright * (c === before ? 0.8 : 0.3);
      c.strokeStyle = colors.soft;
      c.lineWidth = 1;
      c.beginPath();
    });
    for (let i = 0; i < TICKS; i += 1) {
      const angle = (i / TICKS) * TURN + turned.main + spin;
      const inner = lean(ringPoint(MAIN, angle, 1.035 * mix(0.6, 1, mainShown)));
      const outer = lean(ringPoint(MAIN, angle, (i % 8 ? 1.055 : 1.085) * mix(0.6, 1, mainShown)));
      const c = inner[2] > 0 ? before : behind;
      const [x0, y0] = project(inner);
      const [x1, y1] = project(outer);
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
    }
    behind.stroke();
    before.stroke();
  };

  /** Light on its way from one technology to another it is used with. */
  const drawSignals = () => {
    signals = signals.filter(({ start }) => time - start < SIGNAL_LASTS);
    if (!chosen && !isStill && time > nextSignal) {
      nextSignal = time + SIGNAL_EVERY;
      const from = nodes.filter(
        (node) => node.related.length && (category === null || node.category === category)
      );
      if (from.length) {
        pick += 1;
        const a = from[(pick * 5) % from.length];
        const b = byName.get(a.related[pick % a.related.length]);
        if (b) signals.push({ a, b, start: time });
      }
    }
    signals.forEach(({ a, b, start }) => {
      const t = (time - start) / SIGNAL_LASTS;
      const over = bow(a.at, b.at, 0.3);
      const head = ramp(t, 0, 0.72);
      const visible = Math.min(1, t * 6) * (1 - ramp(t, 0.72, 1)) * (1 - calm);
      const at = (k) => along(a.at, over, b.at, k);
      trace(at, 30, (k) => visible * 0.3, 1, colors.accent);
      trace(
        at,
        40,
        (k) => (k > head ? 0 : visible * Math.max(0, 1 - (head - k) / 0.3) ** 1.5),
        2.2,
        colors.accent
      );
      const landed = clamp((t - 0.62) / 0.38);
      if (landed > 0 && landed < 1 && b.half) ping(b, landed, 1 - calm);
    });
  };
  /** A ring that spreads from a technology the light has reached. */
  const ping = (node, t, strength) => {
    const [x, y] = project(node.at);
    const c = node.at[2] > 0 ? before : behind;
    c.globalAlpha = (1 - t) * 0.8 * strength;
    c.strokeStyle = colors.accent;
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(x, y, node.half * (1 + t * 0.9), 0, TURN);
    c.stroke();
  };

  const drawChosen = () => {
    if (!chosen) return;
    const age = isStill ? 9 : time - chosenAt;
    nodes.forEach((node) => {
      if (node.role !== "related") return;
      const a = chosen.at;
      const b = node.at;
      const middle = a.map((value, i) => (value + b[i]) / 2);
      // Bent a little to the side, all in the same direction.
      const over = [middle[0] - (b[1] - a[1]) * 0.28, middle[1] + (b[0] - a[0]) * 0.28, middle[2] + 0.05];
      const at = (k) => along(a, over, b, k);
      const drawn = ramp(age, 0.05, 0.6);
      trace(at, 28, (k) => (k > drawn ? 0 : 0.5), 1.5, colors.accent);
      if (isStill) return;
      const run = ((age - 0.4) / 1.5 + node.i * 0.17) % 1;
      if (age > 0.5) {
        const head = ramp(run, 0, 0.8) * 1.1;
        trace(at, 34, (k) => (k > head ? 0 : Math.max(0, 1 - (head - k) / 0.28)), 3, colors.accent);
        if (run > 0.72) ping(node, (run - 0.72) / 0.28, 0.8);
      }
    });
    // The rating, as ten marks around it.
    const [x, y] = project(chosen.at);
    const r = chosen.half + ringGap();
    const gap = 0.1;
    for (let i = 0; i < 10; i += 1) {
      const from = -Math.PI / 2 + (i / 10) * TURN + gap / 2;
      const lit = i < chosen.level ? ramp(age, 0.15 + i * 0.045, 0.4 + i * 0.045) : 0;
      before.lineCap = "butt";
      before.lineWidth = Math.max(2, S * 0.005);
      before.globalAlpha = 0.28 * Math.min(1, age * 4);
      before.strokeStyle = colors.soft;
      before.beginPath();
      before.arc(x, y, r, from, from + TURN / 10 - gap);
      before.stroke();
      if (lit) {
        before.globalAlpha = lit;
        before.strokeStyle = colors.accent;
        before.beginPath();
        before.arc(x, y, r, from, from + (TURN / 10 - gap) * lit);
        before.stroke();
      }
      before.lineCap = "round";
    }
  };

  return {
    resize(pixelRatio) {
      ratio = pixelRatio;
      S = stage.clientWidth;
      base = clamp(S * 0.105, 42, 80);
      font = `600 ${clamp(S * 0.019, 10, 14)}px ${getComputedStyle(stage).fontFamily}`;
      [back, front].forEach((canvas) => {
        canvas.width = Math.round(S * ratio);
        canvas.height = Math.round(S * ratio);
        const c = canvas.getContext("2d");
        c.setTransform(ratio, 0, 0, ratio, 0, 0);
        c.lineCap = "round";
        c.font = font;
        c.textAlign = "center";
        c.textBaseline = "top";
        c.lineJoin = "round";
        c.imageSmoothingQuality = "high";
      });
      nodes.forEach((node) => {
        node.width = before.measureText(node.name).width;
      });
      drawSheets();
    },
    refreshTheme() {
      readColors();
      drawSheets();
    },
    /**
     * @param {number} x in pixels from the left of the stage
     * @param {number} y
     * @param {number} spare how far beside an icon still counts
     * @returns {string | null} the technology there, the closest one first
     */
    nodeAt(x, y, spare) {
      let best = null;
      let least = Infinity;
      nodes.forEach((node) => {
        // While one is highlighted the pointer passes over all that are not part of it.
        if (!node.spotOnStage || node.alpha < 0.1 || (chosen && !isRaised(node))) return;
        const away = Math.hypot(node.spotOnStage[0] - x, node.spotOnStage[1] - y) - node.half;
        if (away < spare && away < least) {
          best = node.name;
          least = away;
        }
      });
      return best;
    },
    /** @param {string | null} name the category to bring together */
    setCategory(name) {
      if (name === category) return;
      category = name;
      assign();
    },
    /**
     * @param {string | null} name
     * @param {boolean} [inPlace] leave it where it is, because the pointer is on it
     */
    choose(name, inPlace) {
      const node = name ? byName.get(name) : null;
      if (node === chosen) return;
      if (node && inPlace) {
        const [x, y] = project(node.at);
        held = [clamp(x / S - 0.5, -0.44, 0.44), clamp(y / S - 0.5, -0.44, 0.44)];
      } else held = null;
      chosen = node;
      chosenAt = time;
      assign();
    },
    /** @param {[number, number] | null} at the pointer, from -0.5 to 0.5 */
    lookAt(at) {
      look.toX = at ? at[0] * 0.34 : 0;
      look.toY = at ? at[1] * -0.26 : 0;
    },
    /** Turned by hand; it keeps going for a while. */
    push(by, dt) {
      spin -= by * 2.6;
      if (dt > 0) spinPace = mix(spinPace, clamp((-by * 2.6) / dt, -7, 7), 0.4);
    },
    draw(dt) {
      time += dt;
      if (started === null) started = time;
      const grown = isStill ? 1 : clamp((time - started) / 1.7);
      calm += ((chosen ? 1 : 0) - calm) * (isStill ? 1 : 1 - Math.exp(-dt * 8));
      const pace = dt * (1 - calm * 0.94);
      const hurry = S < SMALL ? SMALL_HURRY : 1;
      turned.main += MAIN.speed * pace * hurry;
      SHELLS.forEach(({ speed }, i) => {
        turned.shells[i] += speed * pace * hurry;
      });
      spin += spinPace * pace;
      spinPace *= Math.exp(-dt * 1.5);
      const follow = (1 - Math.exp(-dt * 3.5)) * (1 - calm);
      look.x += (look.toX - look.x) * follow;
      look.y += (look.toY - look.y) * follow;
      const quick = isStill ? 1 : 1 - Math.exp(-dt * 4);
      mainShown += ((category ? 1 : 0) - mainShown) * quick;
      const wantsHub = chosen ? 0 : 1;
      hubShown += (wantsHub - hubShown) * (isStill ? 1 : 1 - Math.exp(-dt * 10));
      const hubLook = hubShown.toFixed(2);
      if (hubLook !== hubDrawn) {
        hubDrawn = hubLook;
        hub.style.opacity = hubLook;
        hub.style.transform = `translate(-50%, -50%) scale(${mix(0.8, 1, hubShown).toFixed(3)})`;
      }

      behind.clearRect(0, 0, S, S);
      before.clearRect(0, 0, S, S);
      nodes.forEach((node) => {
        // At first they leave the middle one by one.
        if (isStill || time - started > 0.15 + node.i * 0.022) settle(node, dt);
        const [x, y, s] = project(node.at);
        node.spotOnStage = [x, y];
        node.half = (base * Math.min(1, node.size * mix(1, s, 0.6))) / 2;
      });
      const order = [...nodes].sort((a, b) => isRaised(a) - isRaised(b) || a.at[2] - b.at[2]);
      makeRoom(order, dt);
      drawDust(grown);
      drawRings(grown);
      drawSignals();
      drawChosen();
      order.forEach((node) => drawNode(node, dt));
      behind.globalAlpha = 1;
      before.globalAlpha = 1;
    },
    isLively: () => chosen !== null || Math.abs(spinPace) > 0.05 || nodes.some(({ speed }) => Math.abs(speed[0]) + Math.abs(speed[1]) > 0.06),
  };
}
