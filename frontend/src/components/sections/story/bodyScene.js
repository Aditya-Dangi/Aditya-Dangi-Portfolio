import { createBodyRenderer } from "./body/renderer";
import { STANDING } from "./body/framing";
import { blend, createEase, createPen, hex, isIn } from "./flat";
import { clamp, easeInOut, mix, ramp } from "./motion";

/**
 * FitApp, with the body it is built around. The body turns and its muscles
 * light up, it becomes one of nine exercises, its reps are counted and it ends
 * beside a week's plan. The counts and the plan are what the app itself gives.
 */

/** When each part happens. The words change at the times in FitnessStory.js. */
const TURN = [0, 0.2];
const TO_WALL = [0.2, 0.262];
const WALL = [0.21, 0.47];
const FROM_WALL = [0.45, 0.505];
const SQUATS = [0.505, 0.635];
const SWITCH = [0.635, 0.665];
const CURLS = [0.665, 0.74];
const TO_PLAN = [0.742, 0.795];
const TYPING = [0.775, 0.84];
const PLAN = [0.845, 0.885];
const DAYS = [0.925, 0.96];

const ROUND = Math.PI * 2;

/** Muscles in the order they come round, each with the exercises there are for it. */
const TOUR = [
  { muscle: "pectorals", yaw: 0.3 },
  { muscle: "abs", yaw: 0.5 },
  { muscle: "quads", yaw: 0.85 },
  { muscle: "hamstrings", yaw: 2.4 },
  { muscle: "lats", yaw: 3.5 },
  { muscle: "delts", yaw: 5.1 },
];
const MUSCLES = {
  abductors: ["Abductors", 10],
  abs: ["Abs", 104],
  adductors: ["Adductors", 16],
  biceps: ["Biceps", 52],
  calves: ["Calves", 29],
  delts: ["Shoulders", 130],
  forearms: ["Forearms", 29],
  glutes: ["Glutes", 28],
  hamstrings: ["Hamstrings", 80],
  lats: ["Lats", 40],
  "levator scapulae": ["Neck", 8],
  pectorals: ["Chest", 84],
  quads: ["Quads", 143],
  "serratus anterior": ["Serratus", 1],
  spine: ["Lower back", 27],
  traps: ["Traps", 15],
  triceps: ["Triceps", 71],
  "upper back": ["Upper back", 38],
};

/** Row by row. The one in the middle is the body that was there all along. */
const EXERCISES = [
  { name: "Pull-up", isWide: true, move: "pull-up", yaw: 3.5, working: ["lats"], helping: ["biceps", "upper back"] },
  { name: "Bench press", isWide: true, move: "bench-press", load: "barbell", yaw: 1.05, working: ["pectorals"], helping: ["delts", "triceps"] },
  { name: "Lateral raise", move: "lateral-raise", load: "dumbbell", yaw: 0.35, working: ["delts"], helping: [] },
  { name: "One-arm row", isWide: true, move: "one-arm-row", load: "dumbbell", yaw: -0.95, working: ["lats"], helping: ["biceps", "upper back"] },
  { name: "Back squat", move: "squat", load: "barbell", yaw: 0.7, working: ["quads"], helping: ["glutes", "hamstrings", "calves", "spine"] },
  { name: "Push-up", isWide: true, move: "push-up", yaw: 1.15, working: ["pectorals"], helping: ["delts", "triceps"] },
  { name: "Deadlift", move: "deadlift", load: "barbell", yaw: 1.05, working: ["glutes"], helping: ["hamstrings", "quads", "spine", "lats"] },
  { name: "Biceps curl", move: "curl", load: "dumbbell", yaw: 0.7, working: ["biceps"], helping: ["forearms"] },
  { name: "Reverse lunge", move: "lunge", yaw: 1.15, working: ["quads"], helping: ["glutes", "hamstrings"] },
];
const MIDDLE = 4;
/** Standing exercises leave room around them, so in small they come closer. */
const SMALL_ZOOM = 1.16;
const SQUAT_REPS = 5;
const CURL_REPS = 4;

const GOAL = "Build muscle with dumbbells, three days a week";
/** What the planner makes of that line, one list for each day. */
const DAYS_PLANNED = [
  {
    name: "Day 1",
    yaw: 0.35,
    muscles: ["quads", "pectorals", "upper back", "abs", "delts", "biceps", "calves"],
    list: [
      ["Dumbbell goblet squat", "3 × 8–12"],
      ["Incline dumbbell press", "3 × 8–12"],
      ["Chest-supported row", "3 × 8–12"],
      ["Plank", "3 × 40 seconds"],
      ["Dumbbell lateral raise", "3 × 8–12"],
      ["Incline dumbbell curl", "3 × 8–12"],
      ["Dumbbell calf raise", "3 × 8–12"],
    ],
  },
  {
    name: "Day 2",
    yaw: 3.3,
    muscles: ["hamstrings", "delts", "lats", "quads", "abs", "triceps", "biceps"],
    list: [
      ["Dumbbell Romanian deadlift", "3 × 8–12"],
      ["Seated dumbbell press", "3 × 8–12"],
      ["Pull-up", "3 × 8–12"],
      ["Dumbbell lunge", "3 × 8–12"],
      ["Dead bug", "3 × 10–12"],
      ["Overhead dumbbell extension", "3 × 8–12"],
      ["Hammer curl", "3 × 8–12"],
    ],
  },
  {
    name: "Day 3",
    yaw: ROUND + 0.6,
    muscles: ["quads", "upper back", "pectorals", "hamstrings", "abs", "delts", "calves"],
    list: [
      ["Bulgarian split squat", "3 × 8–12"],
      ["One-arm dumbbell row", "3 × 8–12"],
      ["Dumbbell bench press", "3 × 8–12"],
      ["Dumbbell single-leg deadlift", "3 × 8–12"],
      ["Lying leg raise", "3 × 10–12"],
      ["Seated rear delt raise", "3 × 8–12"],
      ["Calf raise", "3 × 8–12"],
    ],
  },
];

/** The colours of the body in each theme of FitApp, which has the same six. */
const FIGURES = {
  light: ["#f8f9fb", "#8a95a1", "#35404b", "#495765", "#d81e4a", "#5e0519"],
  dark: ["#d6dde6", "#333d4a", "#0d1116", "#627083", "#e62e4e", "#4f0715"],
  beige: ["#fbf6ea", "#a3947a", "#4a3f2c", "#6b5f4a", "#0e8a78", "#063a33"],
  brown: ["#a88a70", "#57422f", "#1a100a", "#7d6654", "#ff8a4c", "#4d1a05"],
  nordic: ["#86a3b5", "#38525f", "#08131c", "#5a7688", "#4be8a8", "#04402c"],
  contrast: ["#b4b4b4", "#5a5a5a", "#000000", "#d0d0d0", "#ffe100", "#4a3f00"],
};

/** The body stands still on small gaps, so it does not need more dots than this. */
const MOST_PIXELS = 1.5;
/** How much of a frame may go to the exercises around the middle one. */
const SHARE_OF_FRAME = 0.3;

const all = (names, level = 1) => Object.fromEntries(names.map((name) => [name, level]));
const rep = (turns) => 0.5 - 0.5 * Math.cos(turns * ROUND);
const minus = (a, b) => a.map((value, i) => value - b[i]);
/** The angle at the middle one of three joints, in degrees. */
const angleAt = (a, b, d) => {
  const [u, v] = [minus(a, b), minus(d, b)];
  const dot = u.reduce((sum, value, i) => sum + value * v[i], 0);
  return (Math.acos(clamp(dot / Math.hypot(...u) / Math.hypot(...v), -1, 1)) * 180) / Math.PI;
};

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ stage: HTMLElement }} options
 */
export async function createBodyScene(canvas, { stage }) {
  const pen = createPen(canvas, stage);
  const { c, colors } = pen;
  /** One canvas for all bodies: the large one above, the small ones below it. */
  const bodies = await createBodyRenderer();

  let muscleColor = [230, 46, 78];
  let area = null;
  let sharp = 1;
  let place = null;
  let hovered = null;
  let isBusy = false;
  /** What each small body was last drawn with, and since when it has waited. */
  let drawn = [];
  const extra = EXERCISES.map(() => 0);
  const lifts = EXERCISES.map(() => createEase(12));
  const glow = Object.fromEntries(Object.keys(MUSCLES).map((name) => [name, createEase(11)]));
  const label = createEase(12);
  let dayTurn = null;

  const readColors = () => {
    pen.readColors();
    const theme = document.documentElement.dataset.theme;
    const figure = (FIGURES[theme] ?? FIGURES.dark).map(hex);
    const names = ["body", "shade", "line", "gear", "muscle", "muscleLine"];
    bodies.setColors(
      Object.fromEntries(names.map((name, i) => [name, figure[i].map((value) => value / 255)]))
    );
    [, , , , muscleColor] = figure;
    drawn = [];
  };
  readColors();

  const layout = () => {
    area = pen.room();
    const { x, y, w, h } = area;
    const isTall = pen.size.isStacked;
    const gap = isTall ? 6 : 10;
    const cellW = Math.min((w - gap * 2) / 3, ((h - gap * 2) / 3) * 1.35);
    const cellH = (h - gap * 2) / 3;
    const left = x + (w - cellW * 3 - gap * 2) / 2;
    const cells = EXERCISES.map((_, i) => [
      left + (i % 3) * (cellW + gap),
      y + Math.floor(i / 3) * (cellH + gap),
      cellW,
      cellH,
    ]);
    const name = clamp(cellH * 0.085, 10, 14);
    const bodyOf = ([cx, cy, cw, ch]) => [cx + 3, cy + 3, cw - 6, ch - name * 2.2 - 3];
    const wide = isTall ? w * 0.68 : w * 0.6;
    place = {
      cells,
      name,
      full: [x, y, w, h],
      small: cells.map(bodyOf),
      list: [x, y + (isTall ? 0 : h * 0.06), wide, isTall ? h : h * 0.88],
      side: isTall ? [x + w * 0.6, y + h * 0.2, w * 0.46, h * 0.78] : [x + w * 0.61, y, w * 0.39, h],
    };
    // Closer where the place is narrow; in a low one the feet would be cut off.
    place.sideZoom = clamp((0.676 * place.side[3]) / place.side[2] - 1, 0, 0.3);
    drawn = [];
  };

  /* ---- the large body ---------------------------------------------------- */

  /** Turns from muscle to muscle, staying a little at each. */
  const tourAt = (p) => {
    const at = clamp((p - TURN[0]) / (TURN[1] - TURN[0])) * TOUR.length;
    const i = Math.min(TOUR.length - 1, Math.floor(at));
    const within = at - i;
    const next = TOUR[i + 1];
    const t = easeInOut(clamp((within - 0.4) / 0.6));
    // The next muscle lights up while the body is still turning towards it.
    const isNext = within > 0.72 && next;
    return {
      yaw: mix(TOUR[i].yaw, next?.yaw ?? ROUND + EXERCISES[MIDDLE].yaw, t),
      muscle: isNext ? next.muscle : TOUR[i].muscle,
      level: isNext ? ramp(within, 0.72, 0.95) : 1 - ramp(within, 0.5, 0.7),
    };
  };

  /** Everything about the large body at one moment of scrolling. */
  const bodyAt = (p) => {
    const toWall = ramp(p, ...TO_WALL);
    const fromWall = ramp(p, ...FROM_WALL);
    const toPlan = ramp(p, ...TO_PLAN);
    const squat = EXERCISES[MIDDLE];
    const wallTurns = wallAt(p) + extra[MIDDLE] * (1 - fromWall);

    if (p < TO_WALL[1]) {
      const { yaw } = tourAt(p);
      return {
        box: blend(place.full, place.small[MIDDLE], toWall),
        move: "squat",
        from: "idle",
        blend: toWall,
        zoom: mix(1.06, SMALL_ZOOM, toWall),
        held: ramp(p, TO_WALL[0] + 0.02, TO_WALL[1]),
        load: "barbell",
        phase: rep(wallTurns) * toWall,
        yaw,
        working: all(squat.working, toWall),
        helping: all(squat.helping, toWall),
      };
    }
    if (p < SQUATS[0]) {
      return {
        box: blend(place.small[MIDDLE], place.full, fromWall),
        move: "squat",
        load: "barbell",
        phase: rep(wallTurns) * (1 - fromWall),
        zoom: mix(SMALL_ZOOM, 1, fromWall),
        yaw: ROUND + mix(squat.yaw, 1, fromWall),
        working: all(squat.working),
        helping: all(squat.helping),
      };
    }
    const change = ramp(p, ...SWITCH);
    if (change <= 0) {
      return {
        box: place.full,
        move: "squat",
        load: "barbell",
        phase: rep(countAt(p).turns),
        yaw: ROUND + 1,
        working: all(squat.working),
        helping: all(squat.helping),
      };
    }
    const isCurl = change > 0.5;
    const day = dayTurn ?? DAYS_PLANNED[0].yaw;
    const planned = ramp(p, PLAN[0], PLAN[1]);
    const lit = { biceps: isCurl ? change * (1 - toPlan) : 0, quads: 1 - change };
    DAYS_PLANNED.forEach(({ muscles }, i) => {
      const t = dayLevels[i] * planned;
      muscles.forEach((muscle) => {
        lit[muscle] = Math.max(lit[muscle] ?? 0, t);
      });
    });
    return {
      box: blend(place.full, place.side, toPlan),
      move: toPlan > 0 ? "idle" : "curl",
      from: toPlan > 0 ? "curl" : "squat",
      blend: toPlan > 0 ? toPlan : change,
      zoom: 1 + toPlan * place.sideZoom,
      held: toPlan > 0 ? 1 - ramp(toPlan, 0, 0.5) : Math.abs(change - 0.5) * 2,
      load: isCurl ? "dumbbell" : "barbell",
      phase: toPlan > 0 ? 0 : rep(countAt(p).turns),
      yaw: ROUND + mix(mix(1, 0.75, change), day, toPlan),
      working: lit,
      helping: { forearms: isCurl ? 1 - toPlan : 0 },
    };
  };

  const wallAt = (p) => clamp((p - WALL[0]) / (WALL[1] - WALL[0])) * 3.5;
  const countAt = (p) => {
    const isCurl = p > (SWITCH[0] + SWITCH[1]) / 2;
    const [from, to] = isCurl ? CURLS : SQUATS;
    const turns = clamp((p - from) / (to - from)) * (isCurl ? CURL_REPS : SQUAT_REPS);
    return { isCurl, turns, count: Math.floor(turns + 0.5) };
  };

  const drawLarge = (p) => {
    const body = bodyAt(p);
    const { box } = body;
    const inside = [0, 0, box[2], box[3]];
    if (p < TO_WALL[1]) {
      Object.entries(glow).forEach(([name, ease]) => {
        body.working[name] = Math.max(body.working[name] ?? 0, ease.value);
      });
    }
    bodies.draw(inside, { ...body, view: STANDING });
    c.drawImage(
      bodies.canvas,
      0,
      0,
      box[2] * sharp,
      box[3] * sharp,
      box[0],
      box[1],
      box[2],
      box[3]
    );
    /** From the canvas of the bodies to this one. */
    const toPage = ([x, y]) => [x + box[0], y + box[1]];
    return { box, toPage, phase: body.phase };
  };

  /* ---- the muscles ------------------------------------------------------- */
  const drawTour = (p, dt, pointer, { box, toPage }) => {
    const away = ramp(p, TO_WALL[0] - 0.005, TO_WALL[0] + 0.02);
    const tour = tourAt(p);
    const picked = pointer && away <= 0 ? bodies.pick([pointer[0] - box[0], pointer[1] - box[1]]) : null;
    hovered = picked;
    const shown = picked ?? tour.muscle;
    Object.entries(glow).forEach(([name, ease]) => {
      if (picked) ease.to(name === picked ? 1 : 0, dt);
      else ease.to(name === tour.muscle ? tour.level * (1 - away) : 0, dt * 2);
    });
    label.to(picked ? 1 : 0, dt);
    const level = (picked ? 1 : Math.max(tour.level, 0)) * (1 - away);
    if (level <= 0) return;
    const found = bodies.find(shown);
    if (!found) return;
    const at = toPage(found);
    const isTall = pen.size.isStacked;
    const [name, count] = MUSCLES[shown];
    const big = isTall ? 21 : clamp(area.w * 0.045, 26, 40);
    const small = isTall ? 13 : 16;
    const x = Math.min(
      area.x + area.w * (isTall ? 0.7 : 0.71),
      area.x + area.w - pen.widthOf(name, big, 750, true)
    );
    const y = clamp(at[1], area.y + big * 1.5, area.y + area.h - big * 2);
    pen.withAlpha(level, () => {
      pen.trace([at, [x - 14, y]], level, colors.ink, 1.4);
      pen.dot(at, 4.5, colors.ink);
      pen.write(name, x, y - big * 0.1, big, colors.ink, { weight: 750, isWide: true });
      pen.write(`${count} ${count === 1 ? "exercise" : "exercises"}`, x, y + big * 0.85, small, colors.soft);
    });
  };

  /* ---- the exercises ----------------------------------------------------- */
  const wallTop = () => area.h + 4;
  const drawWall = (p, dt, pointer) => {
    const t = ramp(p, TO_WALL[0] + 0.012, TO_WALL[1] + 0.01) * (1 - ramp(p, FROM_WALL[0], FROM_WALL[0] + 0.035));
    if (t <= 0) return;
    const { cells, small, name } = place;
    const isOpen = p > TO_WALL[1] && p < FROM_WALL[0];
    const over = isOpen && pointer ? cells.findIndex((cell) => isIn(cell, pointer)) : -1;
    const turns = wallAt(p);
    const offset = [cells[0][0], cells[0][1]];

    const waiting = [];
    EXERCISES.forEach(({ load, working, helping, ...exercise }, i) => {
      lifts[i].to(i === over ? 1 : 0, dt);
      if (i === over) {
        extra[i] += dt / 2.8;
        isBusy = true;
      }
      if (i === MIDDLE) return;
      const phase = rep(turns + extra[i] + (i % 3) * 0.16 + Math.floor(i / 3) * 0.11);
      const last = drawn[i];
      if (last && Math.abs(last.phase - phase) < 0.0015) return;
      waiting.push({ i, phase, load, working, helping, exercise, since: last?.at ?? 0 });
    });
    const now = performance.now();
    waiting
      .sort((a, b) => a.since - b.since)
      .every(({ i, phase, load, working, helping, exercise, since }) => {
        const [x, y, w, h] = small[i];
        bodies.draw([x - offset[0], wallTop() + y - offset[1], w, h], {
          move: exercise.move,
          load,
          phase,
          yaw: exercise.yaw,
          working: all(working),
          helping: all(helping),
          isSmall: true,
          zoom: exercise.isWide ? 1 : SMALL_ZOOM,
        });
        drawn[i] = { phase, at: now };
        // The rest wait for the next frame, but none is ever left out once it can be seen.
        return (!since && dt > 0) || performance.now() - now < Math.max(dt * 1000, 6) * SHARE_OF_FRAME;
      });
    if (waiting.length > 1) isBusy = true;

    pen.withAlpha(t, () => {
      EXERCISES.forEach(({ name: title, working, helping }, i) => {
        const [x, y, w, h] = cells[i];
        const lift = lifts[i].value;
        pen.fill(cells[i], 10, pen.tone(0.045 + lift * 0.055));
        if (i !== MIDDLE) {
          const [sx, sy, sw, sh] = small[i];
          c.drawImage(
            bodies.canvas,
            (sx - offset[0]) * sharp,
            (wallTop() + sy - offset[1]) * sharp,
            sw * sharp,
            sh * sharp,
            sx,
            sy,
            sw,
            sh
          );
        }
        const base = y + h - name * 1.35;
        const most = w - name * 1.6;
        pen.withAlpha(1 - lift, () => pen.write(title, x + name * 0.8, base, name, colors.ink, { weight: 600, most }));
        const muscles = [...working, ...helping].slice(0, 2).map((muscle) => MUSCLES[muscle][0]);
        pen.withAlpha(lift, () =>
          pen.write(muscles.join(", "), x + name * 0.8, base, name, muscleText(), { weight: 650, most })
        );
      });
    });
  };
  /** The colour of the muscles, dark or light enough to be read. */
  const muscleText = () => blend(muscleColor, colors.ink, 0.28);

  /* ---- the count --------------------------------------------------------- */
  const countLevel = (p) => ramp(p, FROM_WALL[0] + 0.03, FROM_WALL[1]) * (1 - ramp(p, TO_PLAN[0], TO_PLAN[0] + 0.025));
  const drawCount = (p) => {
    const t = countLevel(p);
    if (t <= 0) return;
    const { x, y, w, h } = area;
    const { isCurl, turns, count } = countAt(p);
    const since = turns + 0.5 - count;
    const fresh = count ? 1 - clamp(since / 0.16) : 0;
    const tall = Math.min(h * 0.78, w * 0.74);
    const settle = Math.abs(ramp(p, ...SWITCH) - 0.5) * 2;
    pen.withAlpha(t * settle, () => {
      pen.at([x + w / 2, y + h * 0.47], { scale: 1 + fresh * 0.035 }, () =>
        pen.write(String(count), 0, 0, tall, blend(pen.tone(0.13), muscleColor, 0.18 + fresh * 0.6), {
          weight: 800,
          isWide: true,
          align: "center",
        })
      );
    });
    pen.withAlpha(t, () => {
      const corner = Math.min(w, h) * 0.07;
      const inset = 3;
      [
        [x + inset, y + inset, 1, 1],
        [x + w - inset, y + inset, -1, 1],
        [x + inset, y + h - inset, 1, -1],
        [x + w - inset, y + h - inset, -1, -1],
      ].forEach(([cx, cy, dx, dy]) =>
        pen.line([[cx + dx * corner, cy], [cx, cy], [cx, cy + dy * corner]], colors.soft, 2)
      );
      const text = pen.size.isStacked ? 13 : 16;
      pen.withAlpha(settle, () =>
        pen.write(isCurl ? "Biceps curl" : "Squat", x + text * 1.5, y + text * 1.9, text * 1.15, colors.ink, { weight: 700 })
      );
      const note = "Video stays on this device";
      if (pen.size.isStacked) pen.write(note, x + w - text * 1.5, y + text * 1.9, text * 0.95, colors.soft, { align: "right" });
      else pen.write(note, x + text * 1.5, y + h - text * 1.8, text * 0.95, colors.soft);
    });
  };

  /** The joints the camera follows, and the angle that decides if a rep counts. */
  const drawTracking = (p, { toPage, phase }) => {
    const t = countLevel(p);
    if (t <= 0) return;
    const joints = bodies.joints();
    const at = (joint) => toPage(bodies.project(joint));
    const { isCurl } = countAt(p);
    const { arms, legs } = joints;
    const dots = isCurl ? arms : [...legs, ...arms];
    const settle = Math.abs(ramp(p, ...SWITCH) - 0.5) * 2;
    const white = colors.isLight ? "#14181c" : "#ffffff";
    pen.withAlpha(t * settle, () => {
      dots.forEach((limb) => {
        const parts = (limb.hip ? [limb.hip, limb.knee, limb.ankle] : [limb.shoulder, limb.elbow, limb.wrist]).map(at);
        pen.line(parts, white, 1.6);
        parts.forEach((point) => pen.dot(point, 3.6, white));
      });
      const limb = isCurl ? arms[0] : legs[0];
      const three = isCurl ? [limb.shoulder, limb.elbow, limb.wrist] : [limb.hip, limb.knee, limb.ankle];
      const [a, b, d] = three.map(at);
      const angle = Math.round(angleAt(...three));
      const reach = area.h * 0.062;
      const from = Math.atan2(a[1] - b[1], a[0] - b[0]);
      const to = Math.atan2(d[1] - b[1], d[0] - b[0]);
      const turn = ((to - from + Math.PI * 3) % ROUND) - Math.PI;
      const mark = muscleText();
      c.strokeStyle = `rgb(${mark.map(Math.round).join(",")})`;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(b[0], b[1], reach, from, from + turn, turn < 0);
      c.stroke();
      const big = pen.size.isStacked ? 22 : 32;
      const x = Math.min(area.x + area.w * 0.8, area.x + area.w - big * 2.6);
      const y = clamp(b[1], area.y + big * 2, area.y + area.h - big * 2.6);
      pen.line([[b[0] + reach * 1.2, b[1]], [x - 10, y]], colors.soft, 1.2);
      pen.write(`${angle}°`, x, y, big, colors.ink, { weight: 750, isWide: true });
      const isDeep = phase > 0.86;
      if (!isCurl) {
        pen.withAlpha(ramp(phase, 0.8, 0.9), () =>
          pen.write(isDeep ? "Thighs level" : "", x, y + big * 0.9, big * 0.47, colors.soft, { weight: 600 })
        );
      }
    });
  };

  /* ---- the plan ---------------------------------------------------------- */
  const dayLevels = [1, 0, 0];
  let pointedDay = null;
  const days = DAYS_PLANNED.map((_, i) => createEase(11, i ? 0 : 1));
  const drawPlan = (p, dt, pointer) => {
    const t = ramp(p, TO_PLAN[0] + 0.02, TO_PLAN[1]);
    const day = p >= DAYS[1] ? 2 : p >= DAYS[0] ? 1 : 0;
    if (t <= 0) {
      pointedDay = null;
      days.forEach((ease, i) => {
        ease.value = i ? 0 : 1;
        dayLevels[i] = ease.value;
      });
      dayTurn = null;
      return;
    }
    const [x, y, w, h] = place.list;
    const isTall = pen.size.isStacked;
    const text = isTall ? 12.5 : clamp(h * 0.024, 13, 16.5);
    const field = [x, y, isTall ? area.w : w, text * 3.1];
    const open = ramp(p, ...PLAN);
    const tabTop = field[1] + field[3] + text * (isTall ? 3.5 : 4.6);
    const tabW = Math.min(w * 0.27, text * 6.2);
    const tabs = DAYS_PLANNED.map((_, i) => [x + i * (tabW + 8), tabTop, tabW, text * 2.3]);
    const over = pointer && open >= 1 ? tabs.findIndex((tab) => isIn(tab, pointer)) : -1;
    if (over >= 0) pointedDay = { day: over, at: p };
    if (pointedDay && Math.abs(pointedDay.at - p) > 0.004) pointedDay = null;
    const shown = pointedDay?.day ?? day;
    days.forEach((ease, i) => {
      dayLevels[i] = ease.to(i === shown ? 1 : 0, dt);
    });
    const total = dayLevels.reduce((sum, value) => sum + value, 0) || 1;
    dayTurn = DAYS_PLANNED.reduce((sum, { yaw }, i) => sum + (yaw * dayLevels[i]) / total, 0);

    pen.withAlpha(t, () => {
      pen.fill(field, 8, pen.tone(0.05));
      pen.stroke(field, 8, pen.tone(0.3), 1.2);
      const typed = GOAL.slice(0, Math.round(clamp((p - TYPING[0]) / (TYPING[1] - TYPING[0])) * GOAL.length));
      const size = Math.min(text * 1.06, (field[2] - text * 2.2) / (pen.widthOf(GOAL, 100, 500) / 100));
      const mid = field[1] + field[3] / 2;
      pen.write(typed, x + text, mid, size, colors.ink);
      if (open < 0.5) {
        const end = x + text + pen.widthOf(typed, size, 500) + 2;
        pen.line([[end, mid - size * 0.65], [end, mid + size * 0.65]], muscleColor, 2);
      }
    });
    pen.withAlpha(open, () => {
      pen.write("Muscle, 3 days a week", x, field[1] + field[3] + text * (isTall ? 1.9 : 2.4), text * (isTall ? 1.5 : 1.85), colors.ink, {
        weight: 750,
        isWide: true,
      });
      tabs.forEach((tab, i) => {
        const on = dayLevels[i];
        pen.fill(tab, 6, blend(pen.tone(0.05), muscleColor, on));
        pen.stroke(tab, 6, blend(pen.tone(0.25), muscleColor, on));
        const [r, g, b] = muscleColor;
        const dark = r * 0.3 + g * 0.59 + b * 0.11 > 120 ? "#111111" : "#ffffff";
        pen.write(DAYS_PLANNED[i].name, tab[0] + tab[2] / 2, tab[1] + tab[3] / 2, text * 0.95, on > 0.5 ? dark : colors.ink, {
          weight: 650,
          align: "center",
        });
      });
      const top = tabTop + text * 3.2;
      const each = Math.min((y + h - top) / 7, text * 3.4);
      DAYS_PLANNED.forEach(({ list }, i) => {
        list.forEach(([name, sets], row) => {
          const come = clamp(open * 1.9 - row * 0.13);
          const at = top + (row + 0.5) * each;
          pen.withAlpha(clamp(dayLevels[i] * 2 - 1) * come, () => {
            const dx = (1 - come) * -16;
            pen.write(name, x + dx, at, text, colors.ink, { weight: 600, most: w * 0.68 });
            pen.write(sets, x + w + dx, at, text * 0.95, colors.soft, { align: "right" });
          });
          if (!i && row) pen.line([[x, at - each / 2], [x + w * come, at - each / 2]], pen.tone(0.16), 1);
        });
      });
    });
  };

  return {
    resize(w, h, pixels, isStacked) {
      pen.resize(w, h, pixels, isStacked);
      layout();
      sharp = Math.min(pixels, MOST_PIXELS);
      bodies.resize(area.w + 8, area.h * 2 + 8, sharp);
      drawn = [];
    },
    refreshTheme: readColors,
    draw(p, dt, time, pointer) {
      if (!place) return;
      isBusy = false;
      pen.clear();
      drawWall(p, dt, pointer);
      drawCount(p);
      drawPlan(p, dt, pointer);
      const large = drawLarge(p);
      if (p < TO_WALL[1]) drawTour(p, dt, pointer, large);
      drawTracking(p, large);
    },
    isMoving: () =>
      isBusy ||
      Boolean(hovered) ||
      [label, ...lifts, ...days, ...Object.values(glow)].some((ease) => ease.isMoving()),
    dispose() {
      bodies.dispose();
    },
  };
}
