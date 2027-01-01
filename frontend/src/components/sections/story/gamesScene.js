import { blend, createEase, createPen, css, grown, hex, isIn } from "./flat";
import { GAMES, INK, PAPER, RED, TINT, createGameArt } from "./gameArt";
import { clamp, easeInOut, mix, ramp } from "./motion";

/**
 * Games 4 Fun. Its standing Tic-Tac-Toe board is played, then its nine tiles
 * lie down as posters among the other games. One of them, Water Sort, comes
 * forward to be solved. More games are dealt on top of it like cards, each
 * playing a moment, and the last one is played with a hand on camera.
 */

/** When each part happens. The words change at the times in GamesStory.js. */
const PLAY = [0.01, 0.105];
const TO_WALL = [0.115, 0.18];
const SPOTLIGHT = [0.188, 0.282];
const TO_WATER = [0.285, 0.325];
const POURS = [0.328, 0.43];
/** When the first game is dealt, how long each one has, and how long it slides in. */
const DEAL = 0.43;
const TURN = 0.056;
const SLIDE = 0.026;

/** The moves of the game on the first board, X first. X wins the middle row. */
const MOVES = [4, 1, 0, 8, 3, 6, 5];
const WINNERS = [3, 4, 5];
const BOARD = { tip: (54 * Math.PI) / 180, turn: (-42 * Math.PI) / 180 };

/** Games that come forward by themselves while scrolling. */
const indexOf = (id) => GAMES.findIndex((game) => game.id === id);
const SHOWN = ["ludo", "queens", "hangman"].map(indexOf);
const WATER = indexOf("water-sort");
const HAND = indexOf("stone-paper-scissors");
/** The games that are dealt, one on top of the other. The hand comes last. */
const DEALT = [
  "chess",
  "snake",
  "four-in-a-row",
  "minesweeper",
  "falling-blocks",
  "2048",
  "sky-hop",
  "stone-paper-scissors",
].map(indexOf);
const dealtAt = (i) => DEAL + i * TURN;
const ROUNDS = [dealtAt(DEALT.length - 1) + SLIDE * 0.7, 0.99];

/** A small Water Sort, from the bottom of each tube up, and its shortest solution. */
const TUBES = [[1, 2, 2, 0], [0, 1, 1, 2], [0, 0, 1, 2], []];
const SOLUTION = [[1, 3], [2, 3], [2, 1], [0, 2], [0, 3], [1, 0], [2, 1]];
const LIQUIDS = [INK, PAPER, RED];
const DEPTH = 4;
/** The first pours are already done when it comes forward. */
const FIRST_POUR = 3;

/** Every stage of the solution: the tubes before each pour, and how much moves. */
const STAGES = SOLUTION.reduce(
  (stages, [from, to]) => {
    const { tubes } = stages[stages.length - 1];
    const source = tubes[from];
    const color = source[source.length - 1];
    let run = 0;
    while (run < source.length && source[source.length - 1 - run] === color) run += 1;
    const amount = Math.min(run, DEPTH - tubes[to].length);
    stages[stages.length - 1] = { tubes, from, to, color, amount };
    const next = tubes.map((tube, i) => {
      if (i === from) return tube.slice(0, tube.length - amount);
      return i === to ? [...tube, ...Array(amount).fill(color)] : tube;
    });
    return [...stages, { tubes: next }];
  },
  [{ tubes: TUBES }]
);

const PALM = [[-46, -96], [44, -88], [40, -8], [20, 16], [-22, 16], [-44, -14]];
/** Where each finger starts, how long it is and where it points. */
const FINGERS = [
  { from: [-36, -98], long: 92, turn: -0.12, apart: -0.12 },
  { from: [-11, -106], long: 102, turn: -0.02, apart: 0.08 },
  { from: [14, -103], long: 95, turn: 0.09, apart: 0 },
  { from: [37, -90], long: 74, turn: 0.24, apart: 0 },
];
const THUMB = {
  open: [[-34, -22], [-66, -50], [-90, -78], [-106, -104]],
  closed: [[-34, -22], [-48, -48], [-32, -70], [2, -74]],
};
/** How far the thumb and the four fingers are folded for each throw. */
const THROWS = {
  Stone: [1, 1, 1, 1, 1],
  Paper: [0, 0, 0, 0, 0],
  Scissors: [1, 0, 0, 1, 1],
};
const PLAYED = [
  { you: "Scissors", ai: "Paper", result: "You win", score: [1, 0] },
  { you: "Paper", ai: "Scissors", result: "The AI wins", score: [1, 1] },
];
const CALLS = ["Stone", "Paper", "Scissors"];

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ stage: HTMLElement }} options
 */
export function createGamesScene(canvas, { stage }) {
  const pen = createPen(canvas, stage);
  const { c, colors } = pen;
  const drawArt = createGameArt(c);
  const accents = GAMES.map(({ color }) => hex(color));
  const ink = hex(INK);

  let area = null;
  let place = null;
  let isBusy = false;
  const lifts = GAMES.map(() => createEase(13));
  const tiles = MOVES.concat(2, 7).map(() => createEase(13));
  const lean = [createEase(6), createEase(6)];
  /** The game that is pointed at, and for how long. */
  const over = { game: -1, time: 0 };

  const layout = () => {
    area = pen.room();
    const { x, y, w, h } = area;
    const isTall = pen.size.isStacked;
    const cols = isTall ? 4 : 5;
    const rows = GAMES.length / cols;
    const gap = isTall ? 6 : 10;
    const words = isTall ? 58 : 84;
    const cellW = Math.min((w - gap * (cols - 1)) / cols, ((h - words - gap * (rows - 1)) / rows) * 1.31);
    const cellH = cellW / 1.31;
    const wide = cellW * cols + gap * (cols - 1);
    const tall = cellH * rows + gap * (rows - 1);
    const left = x + (w - wide) / 2;
    const top = y + (h - tall - words) / 2;
    const cells = GAMES.map((_, i) => [
      left + (i % cols) * (cellW + gap),
      top + Math.floor(i / cols) * (cellH + gap),
      cellW,
      cellH,
    ]);
    const firstRow = isTall ? 1 : 0;
    const firstCol = isTall ? 0 : 1;
    place = {
      cells,
      left,
      wide,
      caption: top + tall + (isTall ? 20 : 34),
      corner: isTall ? 7 : 12,
      /** Which poster each tile of the board becomes. */
      posters: Array.from({ length: 9 }, (_, i) => (Math.floor(i / 3) + firstRow) * cols + (i % 3) + firstCol),
      side: Math.min(w * 0.235, h * 0.27, 210),
      panel: isTall ? [x, y + 14, w, h - 14] : [x, y + h * 0.07, w, h * 0.88],
    };
  };

  /* ---- the board --------------------------------------------------------- */

  /** Something lying on the board, seen from an angle; `up` is its height above it. */
  const onBoard = ([cx, cy], { tip, turn }, [px, py], up, action) => {
    const [cos, sin, low] = [Math.cos(turn), Math.sin(turn), Math.cos(tip)];
    c.save();
    c.translate(cx, cy);
    c.transform(cos, sin * low, -sin, cos * low, 0, 0);
    c.translate(px, py);
    // Up is straight up on the screen, whichever way the board is turned.
    if (up) {
      const rise = (-up * Math.sin(tip)) / low;
      c.translate(sin * rise, cos * rise);
    }
    action();
    c.restore();
  };

  const drawMark = (isCross, size, color) => {
    c.strokeStyle = color;
    c.lineWidth = size * 0.13;
    c.lineCap = "round";
    c.beginPath();
    const r = size * 0.22;
    if (isCross) {
      c.moveTo(-r, -r);
      c.lineTo(r, r);
      c.moveTo(r, -r);
      c.lineTo(-r, r);
    } else {
      c.arc(0, 0, r * 1.12, 0, Math.PI * 2);
    }
    c.stroke();
  };

  const drawBoard = (p, dt, pointer) => {
    const flat = ramp(p, ...TO_WALL);
    if (flat >= 1) return;
    const { side, posters, cells, corner } = place;
    const centre = [area.x + area.w / 2, area.y + area.h * 0.52];
    lean[0].to(pointer && !flat ? clamp((pointer[0] - centre[0]) / area.w, -0.5, 0.5) : 0, dt);
    lean[1].to(pointer && !flat ? clamp((pointer[1] - centre[1]) / area.h, -0.5, 0.5) : 0, dt);
    const enter = p * 1.6;
    const view = {
      tip: mix(BOARD.tip + lean[1].value * -0.22, 0, flat),
      turn: mix(BOARD.turn + enter + lean[0].value * 0.4, 0, flat),
    };
    const gap = side * 0.07;
    const deep = side * 0.16 * (1 - flat);
    const played = clamp((p - PLAY[0]) / (PLAY[1] - PLAY[0])) * (MOVES.length + 0.6);
    const won = ramp(played, MOVES.length, MOVES.length + 0.6) * (1 - flat);

    // Back to front, so that nearer tiles cover what is behind them.
    const order = Array.from({ length: 9 }, (_, i) => i).sort((a, b) => {
      const far = (i) => (i % 3) * Math.sin(view.turn) + Math.floor(i / 3) * Math.cos(view.turn);
      return far(a) - far(b);
    });
    order.forEach((i) => {
      const spot = [((i % 3) - 1) * (side + gap), (Math.floor(i / 3) - 1) * (side + gap)];
      const [bx, by, bw, bh] = cells[posters[i]];
      const at = blend(centre, [bx + bw / 2, by + bh / 2], flat);
      const from = [spot[0] * (1 - flat), spot[1] * (1 - flat)];
      const [w, h] = [mix(side, bw, flat), mix(side, bh, flat)];
      const isWinner = WINNERS.includes(i);
      if (pointer && !flat) {
        const reach = side * 0.42;
        const [cos, sin, low] = [Math.cos(view.turn), Math.sin(view.turn), Math.cos(view.tip)];
        const x = centre[0] + spot[0] * cos - spot[1] * sin;
        const y = centre[1] + (spot[0] * sin + spot[1] * cos) * low;
        tiles[i].to(Math.hypot(pointer[0] - x, (pointer[1] - y) / low) < reach ? 1 : 0, dt);
      } else tiles[i].to(0, dt);
      const up = tiles[i].value * side * 0.14 + (isWinner ? won * side * 0.24 : 0);
      const color = accents[posters[i]];
      const lit = Math.max(flat, isWinner ? won : 0);
      const top = blend(pen.tone(colors.isLight ? 0.08 : 0.15), isWinner && !flat ? accents[8] : color, lit);
      const box = [-w / 2, -h / 2, w, h];
      const round = mix(side * 0.13, corner, flat);

      if (deep > 0.5) {
        const steps = Math.ceil(deep / 1.6);
        const edge = blend(top, colors.isLight ? ink : [0, 0, 0], colors.isLight ? 0.3 : 0.45);
        for (let s = 0; s < steps; s += 1) {
          onBoard(at, view, from, up - deep + (deep * s) / steps, () => pen.fill(box, round, edge));
        }
      }
      onBoard(at, view, from, up, () => {
        pen.fill(box, round, top);
        if (deep > 0.5) pen.stroke(box, round, blend(top, [255, 255, 255], 0.16), 1.2);
      });
      const move = MOVES.indexOf(i);
      const drop = move < 0 ? 0 : clamp((played - move) / 0.8);
      if (drop > 0 && flat < 0.5) {
        const isCross = move % 2 === 0;
        const isOn = isWinner && won > 0.5;
        const paint = isOn ? ink : isCross ? hex(RED) : accents[8];
        const height = up + (1 - drop) ** 2 * side * 1.1;
        pen.withAlpha(Math.min(drop * 3, 1) * (1 - flat * 2), () => {
          for (let s = 0; s < 4; s += 1) {
            const shade = s < 3 ? blend(paint, [0, 0, 0], 0.35) : paint;
            onBoard(at, view, from, height + s * 1.4, () => drawMark(isCross, side, css(shade)));
          }
        });
      }
      if (flat > 0.45) {
        const game = GAMES[posters[i]];
        pen.withAlpha((flat - 0.45) / 0.4, () =>
          onBoard(at, view, from, up, () => drawArt(game.id, inset(box), 0, game.color))
        );
      }
    });
  };
  const inset = ([x, y, w, h]) => [x + w * 0.05, y + h * 0.05, w * 0.9, h * 0.9];

  /* ---- the posters ------------------------------------------------------- */
  const drawPosters = (p, dt, pointer) => {
    const t = ramp(p, ...TO_WALL);
    const away = ramp(p, TO_WATER[0] + 0.008, TO_WATER[1] - 0.01);
    if (t <= 0 || away >= 1) return;
    const { cells, posters, corner, caption, left, wide } = place;
    const isOpen = t >= 1 && p < TO_WATER[0];
    const pointed = isOpen && pointer ? cells.findIndex((cell) => isIn(cell, pointer)) : -1;
    if (pointed !== over.game) Object.assign(over, { game: pointed, time: 0 });
    if (pointed >= 0) {
      over.time += dt;
      isBusy = true;
    }
    const run = clamp((p - SPOTLIGHT[0]) / (SPOTLIGHT[1] - SPOTLIGHT[0])) * SHOWN.length;
    const turn = Math.min(SHOWN.length - 1, Math.floor(run));
    const front = pointed >= 0 ? pointed : p > SPOTLIGHT[0] && p < SPOTLIGHT[1] ? SHOWN[turn] : -1;
    lifts.forEach((lift, i) => lift.to(i === front && isOpen ? 1 : 0, dt));
    const most = Math.max(...lifts.map((lift) => lift.value));

    const playOf = (i) => {
      if (i === pointed) return (over.time / 2.6) % 1.25;
      const own = SHOWN.indexOf(i);
      if (own >= 0) return clamp((run - own) / 0.8);
      return clamp(((p - TO_WALL[1]) / 0.13) * 1.7 - ((i * 7) % 20) * 0.04);
    };
    const order = GAMES.map((_, i) => i).sort((a, b) => lifts[a].value - lifts[b].value);
    order.forEach((i) => {
      if (i === WATER && p >= TO_WATER[0]) return;
      const isTile = posters.includes(i);
      if (isTile && t < 1) return;
      const come = isTile ? 1 : ramp(t, 0.45 + ((i * 7) % 11) * 0.025, 0.72 + ((i * 7) % 11) * 0.025);
      if (come <= 0) return;
      const lift = lifts[i].value;
      const box = grown(cells[i], mix(0.7, 1, come) + lift * 0.2);
      pen.withAlpha(come * (1 - away) * (1 - (most - lift) * 0.2), () => {
        if (lift > 0) pen.shadow(box, corner, 22 * lift);
        pen.fill(box, corner, accents[i]);
        drawArt(GAMES[i].id, inset(box), playOf(i), GAMES[i].color);
      });
    });

    const isTall = pen.size.isStacked;
    const text = isTall ? 12.5 : 17;
    GAMES.forEach(({ name, ai }, i) => {
      const lift = lifts[i].value;
      if (lift < 0.5) return;
      pen.withAlpha((lift - 0.5) * 2 * (1 - away), () => {
        pen.write(name, left, caption, text * 1.35, colors.ink, { weight: 750, isWide: true });
        pen.wrap(ai, text, 500, wide).forEach((line, row) =>
          pen.write(line, left, caption + text * (1.75 + row * 1.35), text, colors.soft)
        );
      });
    });
  };

  /* ---- Water Sort -------------------------------------------------------- */

  /** How far a tube leans when what is left in it just reaches the edge. */
  const leanFor = (share, w, h) =>
    share > 0.5 ? Math.atan((2 * h * (1 - share)) / w) : Math.atan(h / Math.max(0.02, 2 * share * w));

  /** The height below which `volume` of a leaning tube lies. */
  const levelOf = (corners, volume) => {
    const ys = corners.map(([, y]) => y);
    let [low, high] = [Math.min(...ys), Math.max(...ys)];
    const under = (level) => {
      const kept = [];
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % 4];
        if (a[1] >= level) kept.push(a);
        if ((a[1] >= level) !== (b[1] >= level)) {
          kept.push([a[0] + ((b[0] - a[0]) * (level - a[1])) / (b[1] - a[1]), level]);
        }
      });
      const twice = kept.reduce((sum, [x, y], i) => {
        const [nx, ny] = kept[(i + 1) % kept.length];
        return sum + x * ny - nx * y;
      }, 0);
      return Math.abs(twice) / 2;
    };
    for (let i = 0; i < 14; i += 1) {
      const middle = (low + high) / 2;
      if (under(middle) > volume) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  };

  /** A tube held by the corner that it pours over. `layers` are [liquid, amount]. */
  const drawTube = ([px, py], turn, side, w, h, layers) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const onPage = (x, y) => [px + x * cos - y * sin, py + x * sin + y * cos];
    const x0 = side > 0 ? -w : 0;
    const glass = () => {
      c.beginPath();
      c.roundRect(x0, 0, w, h, [0, 0, w / 2, w / 2]);
    };
    const corners = [onPage(x0, 0), onPage(x0 + w, 0), onPage(x0 + w, h), onPage(x0, h)];
    c.save();
    c.translate(px, py);
    c.rotate(turn);
    glass();
    c.fillStyle = TINT;
    c.fill();
    c.clip();
    c.rotate(-turn);
    c.translate(-px, -py);
    let volume = 0;
    const bands = layers.map(([liquid, amount]) => {
      volume += (amount / DEPTH) * w * h * 0.94;
      return { liquid, top: levelOf(corners, volume) };
    });
    bands.reverse().forEach(({ liquid, top }) => {
      c.fillStyle = LIQUIDS[liquid];
      c.fillRect(px - h * 1.6, top, h * 3.2, h * 3);
    });
    c.restore();
    c.save();
    c.translate(px, py);
    c.rotate(turn);
    c.strokeStyle = INK;
    c.lineWidth = Math.max(3, w * 0.09);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(x0, -w * 0.08);
    c.lineTo(x0, h - w / 2);
    c.arc(x0 + w / 2, h - w / 2, w / 2, Math.PI, 0, true);
    c.lineTo(x0 + w, -w * 0.08);
    c.stroke();
    c.restore();
    return bands.length ? Math.min(...bands.map(({ top }) => top)) : py + h;
  };

  const drawWater = (p, panel) => {
    const t = ramp(p, TO_WATER[1] - 0.02, TO_WATER[1] - 0.004);
    if (t <= 0) return;
    const [x, y, w, h] = panel;
    const isTall = pen.size.isStacked;
    const tubeW = Math.min(w * (isTall ? 0.155 : 0.115), h * 0.15);
    const tubeH = Math.min(tubeW * 3.5, h * 0.52);
    const top = y + h * 0.9 - tubeH;
    const spot = (i) => x + (w * (i + 0.5)) / 4 - tubeW / 2;
    const at = mix(FIRST_POUR, SOLUTION.length, clamp((p - POURS[0]) / (POURS[1] - POURS[0])));
    const index = Math.min(SOLUTION.length, Math.floor(at));
    const now = at - index;
    const { tubes, from, to, color, amount } = STAGES[index];
    const layersOf = (tube) =>
      tube.reduce((list, liquid) => {
        const last = list[list.length - 1];
        if (last?.[0] === liquid) last[1] += 1;
        else list.push([liquid, 1]);
        return list;
      }, []);
    const poured = amount ? clamp((now - 0.34) / 0.32) * amount : 0;

    pen.withAlpha(t, () => {
      const text = isTall ? 13 : 18;
      const pad = isTall ? 18 : 34;
      const isDone = index >= SOLUTION.length;
      pen.write(
        isDone ? "Solved in 7 pours" : `Pour ${index + 1} of ${SOLUTION.length}`,
        x + pad,
        y + pad + text * 0.5,
        text * 1.5,
        ink,
        { weight: 750, isWide: true }
      );
      let targetTop = 0;
      tubes.forEach((tube, i) => {
        if (i === from) return;
        const layers = layersOf(tube);
        if (i === to && poured > 0) layers.push([color, poured]);
        const level = drawTube([spot(i), top], 0, -1, tubeW, tubeH, layers);
        if (i === to) targetTop = level;
      });
      if (from === undefined) return;
      const layers = layersOf(tubes[from]);
      const held = tubes[from].length;
      layers[layers.length - 1][1] -= poured;
      const side = to > from ? 1 : -1;
      const go = easeInOut(clamp(now / 0.32)) * (1 - easeInOut(clamp((now - 0.68) / 0.32)));
      const rest = [spot(from) + (side > 0 ? tubeW : 0), top];
      const edge = [spot(to) + tubeW / 2 - side * tubeW * 0.1, top - tubeW * 0.42];
      // Lifted straight up before it moves over, so it never cuts through a tube.
      const lifted = Math.min(1, go * 1.6);
      const across = clamp((go - 0.2) / 0.8);
      const pivot = [mix(rest[0], edge[0], across), mix(rest[1], edge[1], lifted)];
      const share = ((held - poured) / DEPTH) * 0.94;
      const turn = side * leanFor(share, tubeW, tubeH) * clamp((go - 0.35) / 0.65);
      if (poured > 0 && poured < amount) {
        const thick = tubeW * 0.15;
        pen.fill([edge[0] - (side > 0 ? 0 : thick), edge[1], thick, targetTop - edge[1] + 2], thick / 2, LIQUIDS[color]);
      }
      drawTube(pivot, turn, side, tubeW, tubeH, layers);
    });
  };

  /* ---- Stone Paper Scissors ---------------------------------------------- */

  /** The points of a hand, as the camera finds them. */
  const handOf = (folds) => {
    const [thumbFold, ...rest] = folds;
    const fingers = FINGERS.map(({ from, long, turn, apart }, i) => {
      // Only the scissors part the first two fingers.
      const spread = apart * (1 - rest[0]) * rest[2];
      const point = (reach) => [
        from[0] + Math.sin(turn + spread) * long * reach,
        from[1] - Math.cos(turn + spread) * long * reach,
      ];
      const straight = [0, 0.46, 0.76, 1].map(point);
      const folded = [0, 0.19, 0.04, -0.32].map(point);
      return blend(straight, folded, rest[i]);
    });
    return { fingers, thumb: blend(THUMB.open, THUMB.closed, thumbFold) };
  };

  const drawHand = (at, size, folds, turn) => {
    const { fingers, thumb } = handOf(folds);
    pen.at(at, { turn, scale: size / 230 }, () => {
      const limb = (points, thick) => {
        pen.line(points, INK, thick + 9);
        pen.line(points, PAPER, thick);
      };
      const arm = [[-2, 6], [-2, 420]];
      limb(arm, 58);
      c.lineJoin = "round";
      c.beginPath();
      PALM.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.strokeStyle = INK;
      c.lineWidth = 33;
      c.stroke();
      pen.line(arm, PAPER, 58);
      c.beginPath();
      PALM.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.strokeStyle = PAPER;
      c.lineWidth = 24;
      c.stroke();
      c.fillStyle = PAPER;
      c.fill();
      fingers.forEach((points, i) => limb(points, i === 3 ? 21 : 25));
      // Hides the outline where open fingers grow out of the palm.
      fingers.forEach((points, i) =>
        pen.withAlpha(1 - folds[i + 1], () => pen.line([[points[0][0], points[0][1] + 18], points[1]], PAPER, i === 3 ? 21 : 25))
      );
      limb(thumb, 27);
      pen.withAlpha(1 - folds[0], () => pen.line([[-22, -16], thumb[1]], PAPER, 27));
      const wrist = [-2, 14];
      [thumb, ...fingers].forEach((points) => {
        pen.line([wrist, ...points], RED, 3);
        points.forEach((point) => pen.dot(point, 5.5, RED));
      });
      pen.dot(wrist, 5.5, RED);
    });
  };

  const icons = {
    Stone: (d) => {
      d.fill("M13 66C8 46 20 23 42 18c23-5 42 10 45 32 3 23-12 36-37 37-20 0-33-5-37-21Z", INK);
      d.stroke("M29 45c4-8 10-12 18-13", PAPER);
    },
    Paper: (d) => {
      d.fill("M20 10h42l19 19v61H20Z", PAPER);
      d.fill("M62 10v19h19Z", INK);
      d.stroke("M32 46h36M32 59h36M32 72h22", INK);
    },
    Scissors: (d) => {
      d.fill("M44 62 70 10l7 5-22 52Z", PAPER);
      d.fill("M56 62 30 10l-7 5 22 52Z", PAPER);
      d.stroke("M48 77a12 12 0 1 1-24 0a12 12 0 1 1 24 0ZM76 77a12 12 0 1 1-24 0a12 12 0 1 1 24 0Z", INK);
      d.fill("M54 60a4 4 0 1 1-8 0a4 4 0 1 1 8 0Z", INK);
    },
  };
  const drawIcon = (name, at, size, wide) => {
    c.save();
    c.translate(...at);
    c.scale((size / 100) * Math.max(0.02, wide), size / 100);
    c.translate(-50, -50);
    c.lineCap = "round";
    c.lineWidth = 5;
    icons[name]({
      fill(d, color) {
        c.fillStyle = color;
        c.fill(new Path2D(d));
      },
      stroke(d, color) {
        c.strokeStyle = color;
        c.stroke(new Path2D(d));
      },
    });
    c.restore();
  };

  const drawRounds = (p, panel) => {
    const [x, y, w, h] = panel;
    const isTall = pen.size.isStacked;
    const at = clamp((p - ROUNDS[0]) / (ROUNDS[1] - ROUNDS[0])) * PLAYED.length;
    const index = Math.min(PLAYED.length - 1, Math.floor(at));
    const now = at - index;
    const { you, ai, result, score } = PLAYED[index];
    const before = PLAYED[index - 1];
    const back = before ? ramp(now, 0, 0.12) : 1;
    const shake = clamp((now - 0.14) / 0.4) * 3;
    const shown = ramp(now, 0.55, 0.65);
    const ended = ramp(now, 0.66, 0.74);
    const bob = shake > 0 && shake < 3 ? Math.abs(Math.sin(shake * Math.PI)) : 0;

    const folds = blend(blend(THROWS[before?.you ?? "Stone"], THROWS.Stone, back), THROWS[you], shown);
    const gap = isTall ? 12 : w * 0.035;
    const camW = w * (isTall ? 0.6 : 0.55) - gap * 1.5;
    const text = isTall ? 13 : 18;
    const top = y + gap + (isTall ? 26 : h * 0.13);
    const cam = [x + gap, top, camW, y + h - gap - top];

    const lead = ended > 0 ? result : shake > 0 && shake < 3 ? CALLS[Math.floor(shake)] : before && back < 1 ? "" : shown > 0 ? "" : "Ready?";
    pen.write(lead, x + gap + 2, y + gap + (isTall ? 10 : h * 0.055), text * 1.6, ink, { weight: 750, isWide: true });
    const points = ended > 0.5 ? score : before?.score ?? [0, 0];
    pen.write(`You ${points[0]}, AI ${points[1]}`, x + w - gap - 2, y + gap + (isTall ? 10 : h * 0.055), text * 1.1, ink, {
      weight: 650,
      align: "right",
    });

    pen.fill(cam, 12, blend(ink, accents[HAND], 0.16));
    pen.inside(cam, 12, () => {
      const size = Math.min(cam[2] * (isTall ? 0.86 : 0.72), cam[3] * 0.62);
      drawHand([cam[0] + cam[2] * 0.54, cam[1] + cam[3] * 0.72 - bob * size * 0.16], size, folds, 0.04 + bob * -0.1);
    });
    const small = text * 0.9;
    pen.dot([cam[0] + small * 1.2, cam[1] + small * 1.4], small * 0.3, RED);
    pen.write("Your camera", cam[0] + small * 2, cam[1] + small * 1.4, small, PAPER, { weight: 600 });
    pen.withAlpha(ramp(shown, 0.7, 1) * (index === 1 || !before ? 1 : back), () =>
      pen.write(you, cam[0] + small * 0.9, cam[1] + cam[3] - small * 1.5, small * 1.25, PAPER, { weight: 700 })
    );

    const right = [cam[0] + camW + gap, top, x + w - gap - cam[0] - camW - gap, cam[3]];
    pen.fill(right, 12, TINT);
    const middle = [right[0] + right[2] / 2, right[1] + right[3] * 0.48 - bob * right[2] * 0.12];
    const size = Math.min(right[2] * 0.62, right[3] * 0.5);
    const wasOpen = before && back < 1;
    const flip = wasOpen ? back : shown;
    const [first, second] = wasOpen ? [before.ai, "Stone"] : ["Stone", ai];
    drawIcon(flip < 0.5 ? first : second, middle, size, Math.abs(Math.cos(flip * Math.PI)));
    pen.write("AI", right[0] + small * 0.9, right[1] + small * 1.4, small, ink, { weight: 650 });
    pen.withAlpha(ramp(shown, 0.7, 1), () =>
      pen.write(ai, right[0] + small * 0.9, right[1] + right[3] - small * 1.5, small * 1.25, ink, { weight: 700 })
    );
  };

  /* ---- the games that are dealt ------------------------------------------ */
  const drawGame = (i, t, [x, y, w, h]) => {
    const { id, name, ai, color } = GAMES[i];
    const isTall = pen.size.isStacked;
    const text = isTall ? 13 : 18;
    const pad = isTall ? 18 : 34;
    const lines = pen.wrap(ai, text, 500, w - pad * 2);
    const foot = pad + (lines.length - 1) * text * 1.35;
    const top = pad + text * 2;
    pen.write(name, x + pad, y + pad + text * 0.5, text * 1.5, ink, { weight: 750, isWide: true });
    drawArt(id, [x + pad, y + top, w - pad * 2, h - top - foot - text * 1.6], t, color);
    lines.forEach((line, row) => pen.write(line, x + pad, y + h - foot + row * text * 1.35, text, ink, { weight: 550 }));
  };

  const drawDeck = (p, open) => {
    const { panel, cells, corner } = place;
    const slides = DEALT.map((_, i) => ramp(p, dealtAt(i), dealtAt(i) + SLIDE));
    const step = pen.size.isStacked ? 7 : 15;
    const [, y, , h] = panel;
    /** `above` is how many cards lie on this one. */
    const drawCard = (above, slide, box, round, color, paint) => {
      if (above >= 3 || slide <= 0) return;
      const middle = [box[0] + box[2] / 2, box[1] + box[3] / 2];
      const down = (1 - slide) * (pen.size.h - y + h * 0.1);
      const scale = 1 - above * 0.035;
      // The card stays in line with the top edge of the others, a step higher.
      const up = above * step + (above * 0.035 * h) / 2;
      const spot = [middle[0], middle[1] + down - up];
      pen.withAlpha(Math.min(1, 3 - above), () =>
        pen.at(spot, { turn: (1 - slide) * 0.07, scale }, () => {
          c.translate(-middle[0], -middle[1]);
          pen.shadow(box, 16, 20 * open);
          pen.fill(box, round, blend(color, ink, Math.min(above, 2) * 0.16));
          if (above < 1) paint();
        })
      );
    };
    const aboveOf = (from) => slides.slice(from).reduce((sum, slide) => sum + slide, 0);

    const box = blend(cells[WATER], panel, open);
    drawCard(aboveOf(0), 1, box, mix(corner, 16, open), accents[WATER], () => {
      pen.withAlpha((0.85 - open) * 5, () => drawArt("water-sort", inset(box), 1, GAMES[WATER].color));
      drawWater(p, box);
    });
    DEALT.forEach((game, i) =>
      drawCard(aboveOf(i + 1), slides[i], panel, 16, accents[game], () => {
        if (game === HAND) drawRounds(p, panel);
        else drawGame(game, (p - dealtAt(i) - SLIDE * 0.5) / (TURN - SLIDE * 0.4), panel);
      })
    );
  };

  return {
    resize(...size) {
      pen.resize(...size);
      layout();
    },
    refreshTheme: () => pen.readColors(),
    draw(p, dt, time, pointer) {
      if (!place) return;
      isBusy = false;
      pen.clear();
      drawBoard(p, dt, pointer);
      drawPosters(p, dt, pointer);
      const open = ramp(p, ...TO_WATER);
      if (open > 0) drawDeck(p, open);
    },
    isMoving: () => isBusy || [...lifts, ...tiles, ...lean].some((ease) => ease.isMoving()),
    dispose() {},
  };
}
