import { drawExercise, EXERCISES } from "./exercises";
import { clamp, mix, ramp, token, whenFontReady } from "./motion";
import { freeArea } from "./pieces";

/**
 * A wall of exercises that is filtered by body part, until one of them opens
 * and then plays as a video. Drawn flat, on a plain 2D canvas.
 */

const PARTS = ["Shoulders", "Back", "Chest", "Upper arms", "Upper legs", "Waist", "Cardio"];
/** What is picked from when, while scrolling. */
const PICKS = [
  [0.19, "Upper legs"],
  [0.29, "Back"],
  [0.37, "Shoulders"],
];
const FILTER = [0.17, 0.27];
const OPEN = [0.48, 0.58];
const PLAY = [0.73, 0.82];
/** The exercise that opens, and three that are like it. */
const HERO = 0;
const SIMILAR = ["Dumbbell lateral raise", "Barbell military press", "Kettlebell press"].map((name) =>
  EXERCISES.findIndex((exercise) => exercise.name === name)
);
const FACTS = [
  ["Target", EXERCISES[HERO].target],
  ["Equipment", EXERCISES[HERO].tool],
  ["Body part", EXERCISES[HERO].part],
];
const GAP = 14;

const blend = (a, b, t) => ({
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
  w: mix(a.w, b.w, t),
  h: mix(a.h, b.h, t),
});
const inside = (box, [x, y]) => x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h;

/** The largest cards that fit `count` times into an area, row by row. */
function fillArea(area, count) {
  let best = { w: 0 };
  for (let columns = 1; columns <= count; columns += 1) {
    const rows = Math.ceil(count / columns);
    const w = Math.min(
      (area.w - GAP * (columns - 1)) / columns,
      (area.h - GAP * (rows - 1)) / rows / 1.12,
      area.w * 0.46
    );
    if (w > best.w) best = { w, columns, rows };
  }
  const { w, columns, rows } = best;
  const h = w * 1.12;
  const top = area.y + (area.h - rows * h - (rows - 1) * GAP) / 2;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, count - row * columns);
    const left = area.x + (area.w - inRow * w - (inRow - 1) * GAP) / 2;
    return { x: left + (i - row * columns) * (w + GAP), y: top + row * (h + GAP), w, h };
  });
}

/** @param {HTMLCanvasElement} canvas */
export function createExerciseScene(canvas) {
  const c = canvas.getContext("2d");
  if (!c) throw new Error("No canvas");
  const family = getComputedStyle(document.body).fontFamily;
  const font = (size, weight = 600) => `${weight} ${size}px ${family}`;

  let colors;
  const refreshTheme = () => {
    colors = {
      ink: token("--text-primary"),
      soft: token("--text-secondary"),
      far: token("--text-tertiary"),
      tool: token("--text-tertiary"),
      line: token("--border-strong"),
      border: token("--border"),
      ground: token("--surface-1"),
      raised: token("--surface-3"),
      accent: token("--accent"),
      onAccent: token("--text-on-accent"),
    };
  };
  refreshTheme();

  let W = 1;
  let H = 1;
  let ratio = 1;
  let isStacked = false;
  let area;
  let wall;
  let chips = [];
  let panel;
  let video;
  let slots;
  let facts;
  let grids = {};
  let names = new Map();
  let pointed = null;
  let pointedFor = null;

  const cards = EXERCISES.map((exercise, i) => ({
    exercise,
    /** Everyone keeps their own time. */
    late: (i * 0.37) % 1,
    pace: 0.34 + ((i * 7) % 5) * 0.03,
    seen: 1,
    lift: 0,
    spot: null,
  }));

  /** Splits a name over two lines if it does not fit on one. */
  const split = (name, room) => {
    if (c.measureText(name).width <= room) return [name];
    const words = name.split(" ");
    const last = words.pop();
    return [words.join(" "), last];
  };

  const layOut = () => {
    area = freeArea(W, H, isStacked);
    // The wall runs off the stage; its columns have to be longer than the stage.
    const left = isStacked ? GAP : area.x - 10;
    const top = isStacked ? area.y - 30 : 0;
    const right = isStacked ? W - GAP : W + area.w * 0.06;
    for (let columns = isStacked ? 3 : 4; columns > 0; columns -= 1) {
      const w = (right - left - GAP * (columns - 1)) / columns;
      const h = w * 1.12;
      const shortest = Math.floor(cards.length / columns) * (h + GAP);
      wall = { columns, w, h, left, top };
      if (shortest > H - top + h) break;
    }

    const size = isStacked ? 13 : 15;
    const high = isStacked ? 32 : 40;
    c.font = font(size);
    chips = [];
    let x = area.x;
    let y = area.y;
    PARTS.forEach((name) => {
      const w = c.measureText(name).width + (isStacked ? 24 : 34);
      if (x + w > area.x + area.w && x > area.x) {
        x = area.x;
        y += high + 8;
      }
      chips.push({ name, x, y, w, h: high, size });
      x += w + 8;
    });
    const below = y + high + 26 - area.y;
    const rest = { ...area, y: area.y + below, h: area.h - below };
    grids = Object.fromEntries(
      PARTS.map((name) => {
        const members = cards.flatMap(({ exercise }, i) => (exercise.part === name ? [i] : []));
        const boxes = fillArea(rest, members.length);
        return [name, new Map(members.map((i, k) => [i, boxes[k]]))];
      })
    );

    const middle = (w, h) => ({
      x: area.x + (area.w - w) / 2,
      y: area.y + (area.h - h) / 2,
      w,
      h,
    });
    const wide = isStacked ? Math.min(area.w, area.h / 1.44) : Math.min(area.w, area.h / 0.6);
    panel = middle(wide, wide * (isStacked ? 1.44 : 0.6));
    const shape = isStacked ? 0.86 : 0.6;
    const across = Math.min(area.w, area.h / shape);
    video = middle(across, across * shape);

    const pad = wide * (isStacked ? 0.06 : 0.04);
    if (isStacked) {
      const w = (wide - pad * 2 - GAP * 2) / 3;
      const h = w * 0.92;
      slots = SIMILAR.map((_, k) => ({
        x: panel.x + pad + k * (w + GAP),
        y: panel.y + panel.h - pad - h,
        w,
        h,
      }));
      facts = { x: panel.x + pad, y: panel.y + panel.h * 0.46, w: wide - pad * 2, title: wide * 0.062 };
    } else {
      const x0 = panel.x + panel.w * 0.5;
      const room = panel.w * 0.5 - pad;
      const w = (room - GAP * 2) / 3;
      const h = Math.min(w * 1.05, panel.h * 0.32);
      slots = SIMILAR.map((_, k) => ({
        x: x0 + k * (w + GAP),
        y: panel.y + panel.h - pad - h,
        w,
        h,
      }));
      facts = { x: x0, y: panel.y + pad, w: room, title: clamp(wide * 0.036, 20, 38) };
    }

    names = new Map();
    cards.forEach((card) => {
      card.spot = null;
    });
  };

  /** Where a card is on the wall; the columns run in turns up and down. */
  const onWall = (i, travel) => {
    const { columns, w, h, left, top } = wall;
    const column = i % columns;
    const row = Math.floor(i / columns);
    const count = Math.ceil((cards.length - column) / columns);
    const round = count * (h + GAP);
    const way = column % 2 ? -1 : 1;
    const y = row * (h + GAP) + way * travel + column * h * 0.37;
    return { x: left + column * (w + GAP), y: top - h + ((y % round) + round) % round, w, h };
  };

  const write = (text, x, y, size, color, weight) => {
    c.font = font(size, weight);
    c.fillStyle = color;
    c.fillText(text, x, y);
  };

  const drawCard = (card, box, { alpha, label = 1, body, showWay, radius = 12 }) => {
    if (alpha < 0.01 || box.y > H || box.y + box.h < 0 || box.x > W) return;
    const { exercise } = card;
    c.globalAlpha = alpha;
    c.beginPath();
    c.roundRect(box.x, box.y, box.w, box.h, radius);
    c.fillStyle = colors.ground;
    c.fill();
    c.lineWidth = card.lift > 0.02 ? 1 + card.lift : 1;
    c.strokeStyle = card.lift > 0.5 ? colors.accent : colors.border;
    c.stroke();

    const small = box.w < 170;
    const pad = small ? 9 : box.w * 0.055;
    const size = small ? 11.5 : clamp(box.w * 0.056, 13, 19);
    const foot = small ? 38 : size * 3.8;
    drawExercise(
      c,
      exercise,
      card.phase,
      body ?? { x: box.x + pad, y: box.y + pad, w: box.w - pad * 2, h: box.h - pad - foot },
      colors,
      showWay
    );
    if (label < 0.01) return;
    c.globalAlpha = alpha * label;
    const key = `${exercise.name}${Math.round(box.w)}`;
    let lines = names.get(key);
    if (!lines) {
      c.font = font(size);
      lines = split(exercise.name, box.w - pad * 2);
      // Sizes in between only last for a moment, so forget them again.
      if (names.size > 200) names.clear();
      names.set(key, lines);
    }
    const base = box.y + box.h - pad;
    if (small) {
      lines.forEach((line, k) =>
        write(line, box.x + pad, base - (lines.length - 1 - k) * 14, size, colors.ink)
      );
    } else {
      write(exercise.name, box.x + pad, base - size * 1.4, size, colors.ink);
      write(exercise.part, box.x + pad, base, size * 0.88, colors.soft, 400);
    }
  };

  const drawChips = (picked, alpha) => {
    if (alpha < 0.01) return;
    c.globalAlpha = alpha;
    c.textAlign = "center";
    chips.forEach(({ name, x, y, w, h, size }) => {
      const isOn = name === picked;
      c.beginPath();
      c.roundRect(x, y, w, h, h / 2);
      c.fillStyle = isOn ? colors.accent : colors.ground;
      c.fill();
      if (!isOn) {
        c.lineWidth = 1;
        c.strokeStyle = colors.line;
        c.stroke();
      }
      write(name, x + w / 2, y + h / 2 + size * 0.35, size, isOn ? colors.onAccent : colors.soft);
    });
    c.textAlign = "left";
  };

  /** What the page says about the exercise. */
  const drawFacts = (alpha) => {
    if (alpha < 0.01) return;
    const { x, w, title } = facts;
    let { y } = facts;
    c.globalAlpha = alpha;
    y += title;
    c.font = font(title, 700);
    (isStacked ? [EXERCISES[HERO].name] : split(EXERCISES[HERO].name, w)).forEach((line, k) => {
      if (k) y += title * 1.12;
      write(line, x, y, title, colors.ink, 700);
    });
    const size = isStacked ? 13 : clamp(title * 0.5, 13, 18);
    const step = isStacked ? 25 : size * 2.35;
    y += isStacked ? 10 : size * 0.9;
    FACTS.forEach(([name, value]) => {
      y += step;
      write(name, x, y - step * 0.32, size, colors.soft, 400);
      c.textAlign = "right";
      write(value, x + w, y - step * 0.32, size, name === "Target" ? colors.accent : colors.ink);
      c.textAlign = "left";
      c.fillStyle = colors.border;
      c.fillRect(x, y, w, 1);
    });
    write("Similar exercises", x, slots[0].y - (isStacked ? 9 : 14), size, colors.ink);
  };

  /** The controls of the video: a play button that is pressed, then the bar along the bottom. */
  const drawControls = (p, alpha) => {
    if (alpha < 0.01) return;
    const press = ramp(p, 0.815, 0.855);
    const pad = video.w * 0.035;
    const y = video.y + video.h - pad - 8;
    const triangle = (x, middle, r) => {
      c.beginPath();
      c.moveTo(x - r * 0.75, middle - r);
      c.lineTo(x + r, middle);
      c.lineTo(x - r * 0.75, middle + r);
      c.closePath();
      c.fill();
    };
    c.globalAlpha = alpha;
    write(EXERCISES[HERO].name, video.x + pad, video.y + pad + 14, isStacked ? 13 : 18, colors.ink);
    c.fillStyle = colors.ink;
    if (press < 0.5) triangle(video.x + pad + 6, y, 7);
    else {
      c.fillRect(video.x + pad, y - 7, 4, 14);
      c.fillRect(video.x + pad + 8, y - 7, 4, 14);
    }
    const from = video.x + pad + 30;
    const wide = video.x + video.w - pad - from;
    const done = clamp((p - 0.84) / 0.16) * 0.92;
    const bar = (share, color) => {
      c.beginPath();
      c.roundRect(from, y - 2.5, Math.max(5, wide * share), 5, 2.5);
      c.fillStyle = color;
      c.fill();
    };
    bar(1, colors.raised);
    bar(done, colors.accent);
    c.beginPath();
    c.arc(from + Math.max(2, wide * done), y, 7, 0, Math.PI * 2);
    c.fill();

    if (press === 1) return;
    const r = clamp(video.w * 0.06, 26, 46) * (1 + press * 0.5);
    c.globalAlpha = alpha * (1 - press);
    c.beginPath();
    c.arc(video.x + video.w / 2, video.y + video.h / 2, r, 0, Math.PI * 2);
    c.fillStyle = colors.accent;
    c.fill();
    c.fillStyle = colors.onAccent;
    triangle(video.x + video.w / 2, video.y + video.h / 2, r * 0.36);
  };

  return {
    resize(w, h, pixelRatio, stacked) {
      W = w;
      H = h;
      ratio = pixelRatio;
      isStacked = stacked;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      layOut();
      whenFontReady(font(15), layOut);
    },
    refreshTheme,
    draw(p, dt, time, pointer) {
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.clearRect(0, 0, W, H);

      // A body part that is pointed at wins, until scrolling picks the next one.
      const scrolled = PICKS.filter(([at]) => p >= at).at(-1)?.[1] ?? null;
      if (scrolled !== pointedFor || p > OPEN[0] - 0.02) {
        pointedFor = scrolled;
        pointed = null;
      }
      const canPick = pointer && scrolled && p < OPEN[0] - 0.02;
      if (canPick) {
        pointed = chips.find((chip) => inside(chip, pointer))?.name ?? pointed;
      }
      const picked = pointed ?? scrolled;

      const filter = clamp((p - FILTER[0]) / (FILTER[1] - FILTER[0]));
      const open = ramp(p, ...OPEN);
      const play = ramp(p, ...PLAY);
      const travel = time * 0.02 + p * H * 1.6;
      const quick = 1 - Math.exp(-dt * 7);

      let under = -1;
      const boxes = cards.map((card, i) => {
        const { exercise } = card;
        const goal = picked && grids[picked].get(i);
        const start = onWall(i, travel);
        const wanted = !picked || goal ? 1 : 0;
        if (goal) {
          // Back from being hidden: it appears in its place.
          if (!card.spot || card.seen < 0.05) card.spot = { ...goal };
          else card.spot = blend(card.spot, goal, quick);
        }
        card.seen = dt ? card.seen + (wanted - card.seen) * quick : wanted;
        const own = ramp(filter, card.late * 0.35, card.late * 0.35 + 0.65);
        let box = card.spot ? blend(start, card.spot, own) : start;
        const small = 1 - (1 - card.seen) * 0.14;
        box = {
          x: box.x + (box.w * (1 - small)) / 2,
          y: box.y + (box.h * (1 - small)) / 2,
          w: box.w * small,
          h: box.h * small,
        };
        if (pointer && card.seen > 0.6 && p < OPEN[0] && inside(box, pointer)) under = i;
        // The figures hold still before the video is started.
        const pace = i === HERO ? mix(card.pace, 0.5, play) * (1 - ramp(p, 0.75, 0.8) * (1 - ramp(p, 0.83, 0.86))) : card.pace;
        card.phase = (card.phase ?? card.late) + dt * pace;
        return { box, exercise };
      });
      cards.forEach((card, i) => {
        card.lift += ((i === under ? 1 : 0) - card.lift) * Math.min(1, dt * 12);
        boxes[i].box.y -= card.lift * 6;
      });

      const others = 1 - ramp(p, OPEN[0] - 0.02, OPEN[0] + 0.03);
      cards.forEach((card, i) => {
        if (i === HERO || SIMILAR.includes(i)) return;
        drawCard(card, boxes[i].box, { alpha: card.seen * others });
      });
      if (!open) {
        [...SIMILAR, HERO].forEach((i) =>
          drawCard(cards[i], boxes[i].box, { alpha: cards[i].seen })
        );
      }

      // The wall fades out towards the words.
      if (filter < 1) {
        const [x0, y0, x1, y1] = isStacked
          ? [0, area.y - 34, 0, area.y + 30]
          : [area.x - 14, 0, area.x + area.w * 0.12, 0];
        const fade = c.createLinearGradient(x0, y0, x1, y1);
        fade.addColorStop(0, `rgba(0,0,0,${1 - filter})`);
        fade.addColorStop(1, "rgba(0,0,0,0)");
        c.globalAlpha = 1;
        c.globalCompositeOperation = "destination-out";
        c.fillStyle = fade;
        c.fillRect(0, 0, isStacked ? W : x1, isStacked ? y1 : H);
        c.globalCompositeOperation = "source-over";
      }

      drawChips(picked, ramp(p, 0.18, 0.23) * (1 - ramp(p, OPEN[0] - 0.03, OPEN[0] + 0.01)));

      if (!open) return;

      // The one that opens.
      const hero = cards[HERO];
      const box = blend(blend(boxes[HERO].box, panel, open), video, play);
      const pad = Math.min(box.w, box.h) * 0.06;
      const closed = {
        x: box.x + box.w * 0.055,
        y: box.y + box.w * 0.055,
        w: box.w * 0.89,
        h: box.h - box.w * 0.055 - clamp(box.w * 0.056, 13, 19) * 3.8,
      };
      const beside = isStacked
        ? { x: box.x + pad, y: box.y + pad, w: box.w - pad * 2, h: box.h * 0.4 }
        : { x: box.x + pad, y: box.y + pad, w: box.w * 0.46 - pad, h: box.h - pad * 2 };
      // Clear of the title on phones, and of the bar below.
      const top = pad + (isStacked ? 14 : 0);
      const full = { x: box.x + pad, y: box.y + top, w: box.w - pad * 2, h: box.h - top - pad * 1.6 - 16 };
      const body = blend(blend(closed, beside, open), full, play);
      drawCard(hero, box, {
        alpha: hero.seen,
        label: 1 - ramp(open, 0, 0.4),
        body,
        showWay: open > 0.6,
        radius: mix(12, 18, open),
      });
      const details = 1 - ramp(p, PLAY[0] - 0.01, PLAY[0] + 0.035);
      drawFacts(ramp(p, 0.54, 0.6) * details);
      SIMILAR.forEach((i) =>
        drawCard(cards[i], blend(boxes[i].box, slots[SIMILAR.indexOf(i)], open), {
          alpha: cards[i].seen * details,
          label: isStacked ? 1 - ramp(open, 0, 0.4) : 1,
          body: isStacked
            ? (() => {
                const at = blend(boxes[i].box, slots[SIMILAR.indexOf(i)], open);
                return { x: at.x + 6, y: at.y + 6, w: at.w - 12, h: at.h - mix(44, 12, open) };
              })()
            : undefined,
        })
      );
      drawControls(p, ramp(p, 0.78, 0.82));
    },
    dispose() {
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
