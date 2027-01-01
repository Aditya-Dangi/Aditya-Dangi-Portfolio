import { createBreather, nextFrame } from "../../../lib/frames";
import { clamp, easeInOut, mix, token } from "./motion";
import {
  COLUMNS,
  COUNT,
  ROWS,
  answer,
  barOf,
  createRandom,
  distance,
  farthest,
  mazeEnds,
  routeFrom,
  shuffle,
  sortFrames,
  sortPlaces,
  treeNodes,
  wall,
} from "./puzzles";

/**
 * Dots that count up to "500+", sort themselves, become a binary tree and then
 * a maze that finds its own shortest path. Flat 2D: no WebGL needed.
 */

/** The first part of the scrolling counts. The times below share the rest. */
const COUNTED = 0.15;
const COUNTING = [0.008, 0.14];
/** Where the rest begins, so that the finished number stays for a moment. */
const RESUME = 0.07;
/** How much of a zero in front of the number shows. */
const FAINT = 0.13;

/** When each change happens: number to columns, columns to tree, tree to maze. */
const CHANGES = [
  [0.12, 0.27],
  [0.46, 0.6],
  [0.7, 0.82],
];
const SORTING = [0.28, 0.435];
const SEARCHING = [0.82, 0.92];
const ANSWERING = [0.915, 0.98];
const MAZE_READY = 0.92;

/** Size of the rings and of the dots on them, as shares of the tree's radius. */
const RINGS = [0, 0.13, 0.26, 0.4, 0.54, 0.67, 0.79, 0.9, 1];
const RING_DOTS = [0.034, 0.027, 0.022, 0.018, 0.014, 0.0115, 0.0095, 0.0078, 0.0062];

const FULL_TURN = Math.PI * 2;
const NUMERAL_FONT = "800 330px Archivo, sans-serif";
/** How long to wait for the font. */
const FONT_MS = 2500;

const [SHEET_W, SHEET_H] = [900, 330];

/**
 * The dots of every number from 0 to "500+". They all lie on one grid, like
 * the lamps of a scoreboard, so counting only switches dots on and off.
 *
 *   spots    every place on the grid that some number needs
 *   digits   digits[slot][digit] are the spots of a digit in one of 3 slots
 *   last     the exactly 500 spots of "500+", in a mixed order
 */
async function createNumbers() {
  const breathe = createBreather();
  const canvas = document.createElement("canvas");
  canvas.width = SHEET_W;
  canvas.height = SHEET_H;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.font = NUMERAL_FONT;
  context.textBaseline = "middle";
  const widthOf = (text) => context.measureText(text).width;
  const squeeze = Math.min(1, 880 / widthOf("500+"));

  /** Paints letters around the given places, and returns what is inside them. */
  const paint = (letters) => {
    context.clearRect(0, 0, SHEET_W, SHEET_H);
    context.save();
    context.translate(SHEET_W / 2, 178);
    context.scale(squeeze, 1);
    letters.forEach(([letter, x]) => context.fillText(letter, x - widthOf(letter) / 2, 0));
    context.restore();
    const { data } = context.getImageData(0, 0, SHEET_W, SHEET_H);
    return ([x, y]) => data[(Math.floor(y) * SHEET_W + Math.floor(x)) * 4 + 3] > 128;
  };
  const grid = (gap) => {
    const points = [];
    for (let y = gap / 2, row = 0; y < SHEET_H; y += gap * 0.866, row += 1) {
      for (let x = row % 2 ? gap : gap / 2; x < SHEET_W; x += gap) points.push([x, y]);
    }
    return points;
  };

  /** Middle of each letter of "500+", from the middle of the word. */
  const slots = [..."500+"].map(
    (letter, i, all) =>
      widthOf(all.slice(0, i).join("")) + widthOf(letter) / 2 - widthOf("500+") / 2
  );
  const isInside = paint([..."500+"].map((letter, i) => [letter, slots[i]]));
  let gap = 30;
  while (grid(gap).filter(isInside).length < COUNT && gap > 4) {
    gap -= 0.05;
    await breathe();
  }

  const points = grid(gap);
  const random = createRandom(77);
  const inside = points.flatMap((point, i) => (isInside(point) ? [i] : []));
  while (inside.length > COUNT) inside.splice(Math.floor(random() * inside.length), 1);

  // Only the places that are ever lit are kept.
  const spots = [];
  const spotOf = new Map();
  const spot = (i) => {
    if (!spotOf.has(i)) spotOf.set(i, spots.push(points[i]) - 1);
    return spotOf.get(i);
  };
  const last = shuffle(inside, random).map(spot);
  const digits = [[], [], []];
  for (let digit = 0; digit < 10; digit += 1) {
    await breathe();
    const isDigit = paint([0, 1, 2].map((slot) => [String(digit), slots[slot]]));
    const edges = [1, 2].map(
      (slot) => SHEET_W / 2 + ((slots[slot - 1] + slots[slot]) / 2) * squeeze
    );
    digits.forEach((list) => list.push([]));
    points.forEach((point, i) => {
      if (isDigit(point)) digits[edges.filter((x) => point[0] > x).length][digit].push(spot(i));
    });
  }
  return { spots, digits, last, gap };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ stage: HTMLElement }} options
 */
export async function createDotsScene(canvas, { stage }) {
  const c = canvas.getContext("2d");
  const note = stage.querySelector("[data-note]");
  const random = createRandom(5);
  const delay = Array.from({ length: COUNT }, random);
  const arc = Array.from({ length: COUNT }, () => random() - 0.5);
  // Someone who prefers less motion sees the picture at rest: the final number.
  const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const glow = new Float32Array(COUNT);
  let w = 1;
  let h = 1;
  let isStacked = false;
  let shapes = null;
  let colors = {};

  const readColors = () => {
    colors = {
      dot: token("--text-primary"),
      branch: token("--text-tertiary"),
      accent: token("--accent"),
      ground: token("--bg-canvas"),
    };
  };
  readColors();

  // The dots are read off the letters of the site's font, but it may not come.
  await Promise.race([
    document.fonts?.load(NUMERAL_FONT).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, FONT_MS)),
  ]);
  await nextFrame();
  const numbers = await createNumbers();
  /** For every spot of the numbers: how lit it is, and how far it is pushed away. */
  const shown = new Float32Array(numbers.spots.length);
  const push = new Float32Array(numbers.spots.length * 2);

  const layout = () => {
    if (w < 2 || h < 2) return;
    const cx = isStacked ? w / 2 : w * 0.67;
    const cy = isStacked ? h * 0.66 : h * 0.53;
    const width = isStacked ? w - 40 : Math.min(w * 0.56, 1050);
    const height = isStacked ? h * 0.5 : h * 0.72;

    const stepX = width / COLUMNS;
    const stepY = Math.min(height / 33, stepX);
    const left = cx - width / 2 + stepX / 2;
    const floor = cy + height / 2;

    const radius = Math.min(width, height * 1.06) / 2;
    const cell = Math.min(width / COLUMNS, height / ROWS);
    const scale = Math.min(width / SHEET_W, height / SHEET_H);
    shapes = {
      spots: numbers.spots.map(([x, y]) => [
        cx + (x - SHEET_W / 2) * scale,
        cy + (y - SHEET_H / 2) * scale,
      ]),
      spotRadius: numbers.gap * scale * 0.4,
      bar(i, a, b, t) {
        const [column, dot] = barOf[i];
        const from = sortPlaces[a][column];
        const to = sortPlaces[b][column];
        const hop = from === to ? 0 : Math.sin(t * Math.PI) * 10;
        return [left + mix(from, to, t) * stepX, floor - dot * stepY - hop];
      },
      barRadius: Math.min(stepX, stepY) * 0.36,
      tree: treeNodes.map(({ level, turn }) => {
        const angle = turn * FULL_TURN - Math.PI / 2;
        const reach = radius * RINGS[level];
        return [cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach];
      }),
      treeRadius: treeNodes.map(({ level }) =>
        Math.max(isStacked ? 1.1 : 2, radius * RING_DOTS[level])
      ),
      cell,
      grid: Array.from({ length: COUNT }, (_, i) => [
        cx + ((i % COLUMNS) - (COLUMNS - 1) / 2) * cell,
        cy + (Math.floor(i / COLUMNS) - (ROWS - 1) / 2) * cell,
      ]),
    };
  };

  const disc = ([x, y], radius) => {
    c.beginPath();
    c.arc(x, y, radius, 0, FULL_TURN);
    c.fill();
  };
  const trace = (list, points) => {
    c.beginPath();
    list.forEach((i, k) => (k ? c.lineTo(...points[i]) : c.moveTo(...points[i])));
    c.stroke();
  };

  /** Lights the dots of the number that has been counted to. */
  const count = (p, dt, time, pointer) => {
    const { spots } = shapes;
    const value = isStill
      ? COUNT
      : Math.round(clamp((p - COUNTING[0]) / (COUNTING[1] - COUNTING[0])) * COUNT);
    const goals = new Float32Array(spots.length);
    if (value === COUNT) numbers.last.forEach((spot) => (goals[spot] = 1));
    else {
      const text = String(value).padStart(3, "0");
      const zeros = 3 - String(value).length;
      numbers.digits.forEach((slot, k) =>
        slot[Number(text[k])].forEach((spot) => (goals[spot] = k < zeros ? FAINT : 1))
      );
    }
    const quick = dt ? 1 - Math.exp(-dt * 26) : 1;
    const follow = Math.min(1, dt * 9);
    return spots.map(([left, top], i) => {
      shown[i] += (goals[i] - shown[i]) * quick;
      const x = left;
      const y = top + Math.sin(time / 900 + left / 70) * 2.2;
      let awayX = 0;
      let awayY = 0;
      if (pointer) {
        const ex = x - pointer[0];
        const ey = y - pointer[1];
        const d = Math.hypot(ex, ey) || 1;
        if (d < 110) {
          const force = (1 - d / 110) ** 2 * 46;
          awayX = (ex / d) * force;
          awayY = (ey / d) * force;
        }
      }
      push[i * 2] += (awayX - push[i * 2]) * follow;
      push[i * 2 + 1] += (awayY - push[i * 2 + 1]) * follow;
      return [x + push[i * 2], y + push[i * 2 + 1]];
    });
  };

  /** What belongs to the dot under the pointer, and what to say about it. */
  const pick = (hot, kind) => {
    if (kind === "tree") {
      const way = [];
      for (let i = hot; i >= 0; i = treeNodes[i].parent) way.push(i);
      const steps = way.length - 1;
      return [way, steps ? `${steps} ${steps === 1 ? "step" : "steps"} from the root` : "The root"];
    }
    if (kind === "maze") return [routeFrom(hot), `${distance[hot]} steps from the start`];
    const column = [];
    barOf.forEach(([k], i) => k === barOf[hot][0] && column.push(i));
    return [column, `${column.length} dots`];
  };

  return {
    resize(width, height, ratio, stacked) {
      w = width;
      h = height;
      isStacked = stacked;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      layout();
    },
    refreshTheme: readColors,
    draw(scrolled, dt, time, pointer) {
      if (!shapes) return;
      c.clearRect(0, 0, w, h);
      const p = RESUME + clamp((scrolled - COUNTED) / (1 - COUNTED)) * (1 - RESUME);
      const changes = CHANGES.map(([from, to]) => clamp((p - from) / (to - from)));
      const stage3 = changes[2] > 0 ? 2 : changes[1] > 0 ? 1 : 0;
      const t = changes[stage3];
      const spots = stage3 === 0 && t < 1 ? count(scrolled, dt, time, pointer) : null;
      if (spots && t === 0) {
        note?.classList.remove("is-on");
        c.fillStyle = colors.dot;
        spots.forEach((spot, i) => {
          if (shown[i] < 0.02) return;
          c.globalAlpha = shown[i];
          disc(spot, shapes.spotRadius * mix(0.6, 1, shown[i]));
        });
        c.globalAlpha = 1;
        return;
      }

      const last = sortFrames.length - 1;
      const sorted = clamp((p - SORTING[0]) / (SORTING[1] - SORTING[0])) * last;
      const from = Math.min(last, Math.floor(sorted));
      const to = Math.min(last, from + 1);
      const swapping = easeInOut(sorted - from);

      const spread = clamp((p - SEARCHING[0]) / (SEARCHING[1] - SEARCHING[0])) * (farthest + 2);
      const trail = clamp((p - ANSWERING[0]) / (ANSWERING[1] - ANSWERING[0]));

      const placeIn = (shape, i) => {
        if (shape === 0) return spots ? spots[numbers.last[i]] : shapes.spots[numbers.last[i]];
        if (shape === 1) return shapes.bar(i, from, to, swapping);
        return shape === 2 ? shapes.tree[i] : shapes.grid[i];
      };
      const radiusIn = (shape, i) => {
        if (shape === 0) return shapes.spotRadius;
        if (shape === 1) return shapes.barRadius;
        return shape === 2 ? shapes.treeRadius[i] : shapes.cell * (wall[i] ? 0.2 : 0.3);
      };

      const points = [];
      const radii = [];
      for (let i = 0; i < COUNT; i += 1) {
        const k = easeInOut(clamp((t - delay[i] * 0.45) / 0.55));
        const a = placeIn(stage3, i);
        const b = placeIn(stage3 + 1, i);
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        // Every dot takes its own curved way over.
        const bow = Math.sin(k * Math.PI) * arc[i] * 0.45;
        points.push([a[0] + dx * k - dy * bow, a[1] + dy * k + dx * bow]);
        radii.push(mix(radiusIn(stage3, i), radiusIn(stage3 + 1, i), k));
      }

      // What stands still can be pointed at.
      let kind = null;
      if (p > MAZE_READY) kind = "maze";
      else if ((stage3 === 1 && t === 1) || (stage3 === 2 && t === 0)) kind = "tree";
      else if ((stage3 === 0 && t === 1) || (stage3 === 1 && t === 0)) kind = "bars";
      let hot = -1;
      if (pointer && kind) {
        let best = kind === "maze" ? shapes.cell * 0.8 : 26;
        points.forEach(([x, y], i) => {
          if (kind === "maze" && distance[i] < 0) return;
          const d = Math.hypot(x - pointer[0], y - pointer[1]);
          if (d < best) {
            best = d;
            hot = i;
          }
        });
      }
      let lit = null;
      note?.classList.toggle("is-on", hot >= 0);
      if (hot >= 0) {
        const [group, text] = pick(hot, kind);
        lit = group;
        if (note.textContent !== text) note.textContent = text;
        const [x, y] = points[hot];
        note.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 16)}px) translate(-50%, -100%)`;
      }

      // Branches of the tree.
      let branches = 0;
      if (stage3 === 1) branches = clamp((t - 0.72) / 0.28);
      if (stage3 === 2) branches = 1 - clamp(t / 0.2);
      if (branches > 0) {
        c.lineWidth = 1;
        c.strokeStyle = colors.branch;
        c.globalAlpha = branches * (lit ? 0.16 : 0.38);
        c.beginPath();
        for (let i = 1; i < COUNT; i += 1) {
          c.moveTo(...points[treeNodes[i].parent]);
          c.lineTo(...points[i]);
        }
        c.stroke();
        c.globalAlpha = 1;
        if (lit) {
          c.lineWidth = 2.5;
          c.strokeStyle = colors.accent;
          trace(lit, points);
        }
      }

      // The way through the maze.
      let way = null;
      if (kind === "maze" && lit) way = lit;
      else if (stage3 === 2 && trail > 0) way = answer.slice(0, Math.ceil(answer.length * trail));
      if (way) {
        c.strokeStyle = colors.accent;
        c.lineWidth = shapes.cell * 0.34;
        c.lineCap = "round";
        c.lineJoin = "round";
        trace(way, points);
      }

      const isSwapping = stage3 === 0 && t === 1 && swapping > 0 && swapping < 1;
      const swapped = isSwapping ? sortFrames[from].filter((k, i) => sortFrames[to][i] !== k) : [];
      const picked = new Set([...(lit ?? []), ...(way ?? [])]);
      const maze = stage3 === 2 ? clamp((t - 0.5) * 2) : 0;
      const isSearching = stage3 === 2 && spread < farthest + 1;
      for (let i = 0; i < COUNT; i += 1) {
        const isWall = maze > 0 && wall[i] === 1;
        const [x, y] = points[i];
        const radius = radii[i];
        const behind = spread - distance[i];
        const isFront = isSearching && distance[i] >= 0 && behind > 0 && behind < 3;
        const goal = picked.has(i) || swapped.includes(barOf[i][0]) || isFront ? 1 : 0;
        glow[i] += (goal - glow[i]) * Math.min(1, dt * 14);

        let alpha = lit && kind !== "maze" ? 0.28 : 1;
        if (isWall) alpha = mix(1, 0.2, maze);
        else if (maze) alpha = distance[i] >= 0 && behind > 0 ? 0.62 : mix(1, 0.36, maze);

        c.globalAlpha = mix(alpha, 1, glow[i]);
        c.fillStyle = colors.dot;
        if (isWall) {
          const half = radius * 2;
          c.beginPath();
          c.roundRect(x - half, y - half, half * 2, half * 2, mix(half, half * 0.35, maze));
          c.fill();
        } else {
          disc(points[i], radius);
        }
        if (glow[i] > 0.02) {
          c.globalAlpha = glow[i];
          c.fillStyle = colors.accent;
          disc(points[i], radius * (1 + 0.22 * glow[i]));
        }
      }
      c.globalAlpha = 1;
      if (stage3 === 2 && t > 0.9) {
        mazeEnds.forEach((i) => {
          c.fillStyle = colors.accent;
          disc(points[i], shapes.cell * 0.44);
          c.fillStyle = colors.ground;
          disc(points[i], shapes.cell * 0.18);
        });
      }
    },
    dispose() {},
  };
}
