import {
  Color,
  CubicBezierCurve3,
  CurvePath,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  Plane,
  Quaternion,
  Raycaster,
  Scene,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, mix, ramp, whenFontReady } from "./motion";
import { addLights, aimCamera, plastic, readColors } from "./pieces";
import { createRandom, shuffle } from "./puzzles";
import { createTiles } from "./tiles";

/**
 * The same 100 tiles play four of the games. Nine boxes of nine tiles make a
 * Tic-Tac-Toe board whose marks are drawn in tiles, and pushed together they
 * are a Sudoku. Four tiles make a memory card, and all 100 the last board.
 */

const COUNT = 100;
/** When the tiles move from one game to the next. */
const CHANGES = [
  [0.108, 0.25],
  [0.385, 0.475],
  [0.6, 0.7],
];
/** When the ladders, snakes and players come up through the board. */
const ARRIVE = [0.685, 0.735];
/** The fastest the player goes, in points of the way per second. */
const TOP_PACE = 420;
/** How the board leans in each game. */
const TILTS = [
  [-0.5, -0.42, 0.06],
  [-0.26, -0.26, 0],
  [-0.36, -0.3, 0],
  [-0.86, 0, 0.42],
].map((tilt) => new Vector3(...tilt));

/* ---- Tic-Tac-Toe: the boxes in the order they are marked, X first ---- */
const MOVES = [4, 1, 0, 8, 3, 5, 6];
const WINNERS = [0, 3, 6];
const moveOf = Array.from({ length: 9 }, (_, box) => MOVES.indexOf(box));
/** When a move is made; the first two are already there. */
const moveAt = (move) => (move - 2) * 0.0175;
/**
 * A mark is drawn tile by tile, as with a pen: an X in two strokes, an O once
 * around. The next move starts before the last one ends, so that something
 * moves however slowly the page is scrolled.
 */
const STROKES = {
  cross: [0, 4, 8, 2, 6],
  ring: [1, 2, 5, 8, 7, 6, 3, 0],
};
const DRAWN_IN = 0.013;
const TILE_IN = 0.013;
/** When the winning line rises, box by box, and how long that takes. */
const WON = 0.09;
const WON_IN = 0.03;

/* ---- Sudoku ---- */
const SOLUTION = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";
const GIVEN = "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79";
const blanks = [...GIVEN].flatMap((digit, i) => (digit === "." ? [i] : []));
/** When each empty square is filled in, in a mixed order. */
const filledAt = new Map(
  shuffle(blanks, createRandom(12)).map((i, k) => [i, 0.238 + (k / blanks.length) * 0.132])
);

/* ---- Memory: 12 pairs ---- */
const CARDS = 24;
const deck = shuffle(
  Array.from({ length: CARDS }, (_, i) => i % (CARDS / 2)),
  createRandom(31)
);
/** The pairs found while scrolling. */
const found = new Map(
  [3, 8, 0, 5].flatMap((symbol, k) =>
    deck.flatMap((s, card) => (s === symbol ? [[card, 0.49 + k * 0.024]] : []))
  )
);

/* ---- Snake & Ladder: the same squares as in the game ---- */
const LADDERS = { 4: 14, 9: 31, 21: 42, 28: 84, 51: 67, 72: 91, 80: 99 };
const SNAKES = { 17: 7, 54: 34, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 79 };
const ROLLS = [3, 6, 1, 6, 3, 5, 6, 3];
/** Where the other player stands. */
const RIVAL = 45;
/** The part of the scrolling in which the game is played. */
const PLAYED = [0.725, 0.975];
/** Middle of a square on a board that is 1 wide, counted from the bottom left. */
const squareAt = (number) => {
  const row = Math.floor((number - 1) / 10);
  const along = (number - 1) % 10;
  const column = row % 2 ? 9 - along : along;
  return [(column + 0.5) / 10 - 0.5, (row + 0.5) / 10 - 0.5];
};

/**
 * One lucky game from 1 to 100, as evenly spaced points for the player to glide
 * along: up over the board for each roll, and down on the square it ends on.
 */
const WAY = (() => {
  const EACH = 24;
  const points = [];
  const goTo = (from, to, count, height) => {
    const [ax, ay] = squareAt(from);
    const [bx, by] = squareAt(to);
    for (let i = 0; i < count; i += 1) {
      points.push([mix(ax, bx, i / count), mix(ay, by, i / count), height(i / count)]);
    }
  };
  /** Up, along and down again. */
  const arc = (t) => Math.min(1, Math.sin(t * Math.PI) * 1.5);
  let square = 1;
  ROLLS.forEach((roll) => {
    const start = square;
    for (let i = 0; i < roll; i += 1) {
      goTo(start + i, start + i + 1, EACH, (t) => arc((i + t) / roll) * 0.05);
    }
    square += roll;
    const top = LADDERS[square];
    if (!top) return;
    const [ax, ay] = squareAt(square);
    const [bx, by] = squareAt(top);
    const length = Math.hypot(bx - ax, by - ay) * 10;
    goTo(square, top, Math.round(length * EACH * 0.8), (t) => arc(t) * 0.045);
    square = top;
  });
  points.push([...squareAt(square), 0]);

  // Averaged with their neighbours twice, which rounds every corner off.
  const soften = (list) =>
    list.map((_, i) => {
      const reach = Math.min(9, i, list.length - 1 - i);
      const near = list.slice(i - reach, i + reach + 1);
      return [0, 1, 2].map((axis) => near.reduce((sum, at) => sum + at[axis], 0) / near.length);
    });
  return soften(soften(points));
})();

/* ---- what is printed on the tiles ---- */
const SHEET = { columns: 16, rows: 12, cell: 144 };
const BLANK = 111;
/** Each symbol fills four prints, one for each tile of its card. */
const symbolPrint = (symbol, right, low) =>
  (8 + Math.floor(symbol / 8) * 2 + low) * 16 + (symbol % 8) * 2 + right;

/** What the back of a card shows. */
const BACK = 12;

/** The 12 memory symbols, in a square of 2 by 2 around the origin. */
const SYMBOLS = [
  (x) => star(x, 5, 0.62, 0.27),
  (x) => heart(x),
  (x) => {
    x.arc(0, 0, 0.52, 0, Math.PI * 2);
    x.moveTo(0.26, 0);
    x.arc(0, 0, 0.26, 0, Math.PI * 2, true);
  },
  (x) => polygon(x, 3, 0.62, -Math.PI / 2, 0.12),
  (x) => {
    x.arc(0, 0, 0.55, 0.55, Math.PI * 2 - 0.55);
    x.arc(0.36, 0, 0.36, -1.75, 1.75, true);
  },
  (x) => polygon(x, 6, 0.58, 0, 0),
  (x) => {
    x.roundRect(-0.17, -0.55, 0.34, 1.1, 0.08);
    x.roundRect(-0.55, -0.17, 1.1, 0.34, 0.08);
  },
  (x) => polygon(x, 4, 0.62, 0, 0),
  (x) => {
    [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27]].forEach(([a, b]) => {
      x.moveTo(a + 0.21, b);
      x.arc(a, b, 0.21, 0, Math.PI * 2);
    });
  },
  (x) => {
    x.moveTo(0.14, -0.62);
    x.lineTo(-0.38, 0.1);
    x.lineTo(-0.04, 0.1);
    x.lineTo(-0.14, 0.62);
    x.lineTo(0.38, -0.12);
    x.lineTo(0.04, -0.12);
    x.closePath();
  },
  (x) => star(x, 8, 0.6, 0.4),
  (x) => {
    x.moveTo(0, -0.62);
    x.bezierCurveTo(0.5, 0, 0.44, 0.56, 0, 0.56);
    x.bezierCurveTo(-0.44, 0.56, -0.5, 0, 0, -0.62);
  },
];

function star(x, points, outer, inner) {
  for (let i = 0; i < points * 2; i += 1) {
    const angle = (i / points) * Math.PI - Math.PI / 2;
    const reach = i % 2 ? inner : outer;
    x.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
  }
  x.closePath();
}

function polygon(x, sides, reach, turn, down) {
  for (let i = 0; i < sides; i += 1) {
    const angle = (i / sides) * Math.PI * 2 + turn;
    x.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach + down);
  }
  x.closePath();
}

function heart(x) {
  x.moveTo(0, 0.55);
  x.bezierCurveTo(-0.85, -0.02, -0.55, -0.62, -0.24, -0.52);
  x.bezierCurveTo(-0.1, -0.48, 0, -0.34, 0, -0.26);
  x.bezierCurveTo(0, -0.34, 0.1, -0.48, 0.24, -0.52);
  x.bezierCurveTo(0.55, -0.62, 0.85, -0.02, 0, 0.55);
}

const FONT = "700 78px Archivo, sans-serif";
const BACK_FONT = "700 150px Archivo, sans-serif";

function paintSheet(x, cell) {
  x.font = FONT;
  for (let i = 0; i < 100; i += 1) {
    x.fillText(String(i + 1), ((i % 16) + 0.5) * cell, (Math.floor(i / 16) + 0.54) * cell);
  }
  SYMBOLS.forEach((draw, i) => {
    x.save();
    x.translate(((i % 8) * 2 + 1) * cell, (8 + Math.floor(i / 8) * 2 + 1) * cell);
    x.scale(cell, cell);
    x.beginPath();
    draw(x);
    x.fill();
    x.restore();
  });
  x.font = BACK_FONT;
  x.fillText("?", ((BACK % 8) * 2 + 1) * cell, (8 + Math.floor(BACK / 8) * 2 + 1.05) * cell);
}

/* ---- ladders, snakes and players, on a board that is 1 wide ---- */
const up = new Vector3(0, 1, 0);
const rod = (from, to, radius) => {
  const way = to.clone().sub(from);
  const geometry = new CylinderGeometry(radius, radius, way.length(), 14);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(up, way.clone().normalize()));
  return geometry.translate(...from.clone().add(to).multiplyScalar(0.5));
};
const above = (number, z) => new Vector3(...squareAt(number), z);

function createLadders() {
  const parts = Object.entries(LADDERS).flatMap(([low, high]) => {
    const from = above(Number(low), 0.034);
    const to = above(high, 0.034);
    const way = to.clone().sub(from);
    const side = new Vector3(-way.y, way.x, 0).setLength(0.021);
    const rungs = Math.round(way.length() / 0.036);
    return [
      rod(from.clone().add(side), to.clone().add(side), 0.0052),
      rod(from.clone().sub(side), to.clone().sub(side), 0.0052),
      ...Array.from({ length: rungs - 1 }, (_, i) => {
        const at = from.clone().lerp(to, (i + 1) / rungs);
        return rod(at.clone().add(side), at.clone().sub(side), 0.0038);
      }),
    ];
  });
  return mergeGeometries(parts);
}

/** One snake: thick at the head, and thin at the tail it takes you down to. */
function createSnake(head, tail) {
  const from = above(head, 0.036);
  const to = above(tail, 0.03);
  const way = to.clone().sub(from);
  const side = new Vector3(-way.y, way.x, 0).setLength(0.034);
  const bends = Math.max(2, Math.round(way.length() / 0.13));
  const path = new CurvePath();
  for (let i = 0; i < bends; i += 1) {
    const a = from.clone().lerp(to, i / bends);
    const b = from.clone().lerp(to, (i + 1) / bends);
    const swing = side.clone().multiplyScalar(i % 2 ? -1 : 1);
    const third = b.clone().sub(a).divideScalar(3);
    path.add(
      new CubicBezierCurve3(a, a.clone().add(third).add(swing), b.clone().sub(third).add(swing), b)
    );
  }
  const segments = bends * 28;
  const sides = 16;
  const body = new TubeGeometry(path, segments, 0.0125, sides);
  const { position } = body.attributes;
  const centre = new Vector3();
  const point = new Vector3();
  for (let i = 0; i <= segments; i += 1) {
    path.getPointAt(i / segments, centre);
    const thickness = 1 - 0.72 * (i / segments) ** 1.6;
    for (let k = 0; k <= sides; k += 1) {
      const at = i * (sides + 1) + k;
      point.fromBufferAttribute(position, at).sub(centre).multiplyScalar(thickness).add(centre);
      position.setXYZ(at, ...point);
    }
  }
  const forward = from.clone().sub(path.getPointAt(0.03)).setLength(1);
  const turn = new Quaternion().setFromUnitVectors(up, forward);
  const skull = new SphereGeometry(0.018, 28, 20).scale(0.95, 1.35, 0.8).applyQuaternion(turn);
  skull.translate(...from.clone().addScaledVector(forward, 0.008));
  const across = new Vector3(-forward.y, forward.x, 0);
  const eyes = [-1, 1].map((s) =>
    new SphereGeometry(0.0046, 8, 8).translate(
      ...from
        .clone()
        .addScaledVector(forward, 0.016)
        .addScaledVector(across, s * 0.0085)
        .setZ(0.0495)
    )
  );
  return { skin: mergeGeometries([body, skull]), eyes: mergeGeometries(eyes) };
}

const pawnShape = () =>
  new LatheGeometry(
    [
      [0, 0],
      [0.03, 0],
      [0.03, 0.008],
      [0.024, 0.014],
      [0.013, 0.026],
      [0.0105, 0.045],
      [0.017, 0.05],
      [0.0165, 0.054],
      [0.0095, 0.056],
      [0.016, 0.064],
      [0.0175, 0.073],
      [0.014, 0.083],
      [0.007, 0.0885],
      [0, 0.0895],
    ].map((point) => new Vector2(...point)),
    48
  ).rotateX(Math.PI / 2);

/** Half a turn whose second half shows the front again, changed unseen. */
const flip = (t) => (t < 0.5 ? t : t - 1) * Math.PI;

/** @param {HTMLCanvasElement} canvas */
export function createGamesScene(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 1, 0.1, 80);
  camera.position.z = 20;
  const setLights = addLights(scene);
  const root = new Group();
  scene.add(root);

  const tiles = createTiles(COUNT, { ...SHEET, paint: paintSheet });
  root.add(...tiles.meshes);
  let isGone = false;
  whenFontReady(FONT, () => {
    if (!isGone) tiles.repaint();
  });

  const table = new Group();
  const ladders = new Mesh(createLadders(), plastic());
  const nest = Object.entries(SNAKES).map(([head, tail]) => createSnake(Number(head), tail));
  const snakes = new Mesh(mergeGeometries(nest.map(({ skin }) => skin)), plastic());
  const eyes = new Mesh(mergeGeometries(nest.map((snake) => snake.eyes)), new MeshBasicMaterial());
  const pawn = new Mesh(pawnShape(), plastic());
  const rival = new Mesh(pawn.geometry, plastic());
  rival.position.set(...squareAt(RIVAL), 0.01);
  table.add(ladders, snakes, eyes, pawn, rival);
  root.add(table);

  let colors;
  const refreshTheme = () => {
    const theme = readColors();
    const { isLight, tint, ink, accent, onAccent, ground } = theme;
    setLights(isLight);
    const plain = isLight ? tint(0.9, 0.5) : tint(0.028);
    colors = {
      plain,
      soft: isLight ? tint(0.68, 0.5) : tint(0.055, 0.8),
      strong: isLight ? tint(0.03, 0.6) : tint(0.78, 0.4),
      accent,
      ink,
      onAccent,
      faint: ink.clone().lerp(plain, 0.45),
      hint: accent.clone().lerp(plain, isLight ? 0.72 : 0.78),
    };
    ladders.material.color.copy(accent);
    pawn.material.color.copy(accent);
    snakes.material.color.copy(colors.strong);
    rival.material.color.copy(colors.strong);
    eyes.material.color.copy(isLight ? accent : ground);
  };
  refreshTheme();

  const size = { w: 1, h: 1 };
  let board = 1;
  /** The last board lies at an angle, so on narrow screens it has to be smaller. */
  let lastFit = 1;
  let cards = { columns: 6, size: 1, pitch: 1 };

  const ray = new Raycaster();
  const aim = new Vector2();
  const sheet = new Plane();
  const facing = new Vector3();
  const spot = new Vector3();
  const under = (pointer) => {
    if (!pointer) return null;
    aim.set((pointer[0] / size.w) * 2 - 1, 1 - (pointer[1] / size.h) * 2);
    ray.setFromCamera(aim, camera);
    facing.set(0, 0, 1).applyQuaternion(root.quaternion);
    sheet.setFromNormalAndCoplanarPoint(facing, root.position);
    return ray.ray.intersectPlane(sheet, spot) && root.worldToLocal(spot);
  };

  const opened = new Float32Array(CARDS);
  const lift = new Float32Array(COUNT);
  let hovered = -1;
  /** How far the player is along the way, and how fast. */
  let walked = null;
  let pace = 0;
  /** How much each square is lit by the player. */
  const glow = new Float32Array(COUNT);

  /* Each fills `out` with where a tile is in that game and what it shows. */
  const place = [
    (i, p, out) => {
      if (i > 80) {
        out.z = -board * 0.04;
        return;
      }
      const row = Math.floor(i / 9);
      const column = i % 9;
      const boxRow = Math.floor(row / 3);
      const boxColumn = Math.floor(column / 3);
      const box = boxRow * 3 + boxColumn;
      const right = (column % 3) - 1;
      const down = (row % 3) - 1;
      const pitch = board / 3;
      const inner = (pitch * 0.88) / 3;
      out.x = (boxColumn - 1) * pitch + right * inner;
      out.y = (1 - boxRow) * pitch - down * inner;
      out.scale = inner * 0.94;
      const move = moveOf[box];
      if (move < 0) return;
      const isCross = move % 2 === 0;
      const stroke = isCross ? STROKES.cross : STROKES.ring;
      const order = stroke.indexOf((down + 1) * 3 + right + 1);
      if (order < 0) return;
      const from = moveAt(move) + (order / (stroke.length - 1)) * DRAWN_IN;
      const t = move < 2 ? 1 : ramp(p, from, from + TILE_IN);
      const line = WINNERS.indexOf(box);
      const isWinner = line >= 0;
      const start = WON + (isWinner ? line * 0.006 : 0);
      const won = ramp(p, start, start + WON_IN);
      out.z = inner * (0.28 * t + Math.sin(t * Math.PI) * 0.5 + (isWinner ? 0.5 * won : 0));
      // Each tile turns over to its colour.
      out.turnX = flip(t === 1 ? 0 : t);
      if (t < 0.5) return;
      out.color.lerp(isCross ? colors.accent : colors.strong, isWinner ? 1 : 1 - won * 0.7);
    },
    (i, p, out) => {
      if (i > 80) {
        out.z = -board * 0.04;
        return;
      }
      const row = Math.floor(i / 9);
      const column = i % 9;
      const pitch = (board * 0.97) / 9;
      const gap = board * 0.013;
      out.x = (column - 4) * pitch + (Math.floor(column / 3) - 1) * gap;
      out.y = (4 - row) * pitch + (1 - Math.floor(row / 3)) * gap;
      out.scale = pitch * 0.94;
      const at = filledAt.get(i);
      const t = at === undefined ? 1 : ramp(p, at, at + 0.014);
      if (t > 0.4) out.glyph = Number(SOLUTION[i]) - 1;
      if (at !== undefined) {
        out.ink.copy(colors.accent);
        // It lands with a little weight.
        out.z += Math.sin(t * Math.PI) * pitch * 0.5;
      }
      if (hovered < 0 || hovered > 80) return;
      const hotRow = Math.floor(hovered / 9);
      const hotColumn = hovered % 9;
      const isSeen =
        row === hotRow ||
        column === hotColumn ||
        (Math.floor(row / 3) === Math.floor(hotRow / 3) &&
          Math.floor(column / 3) === Math.floor(hotColumn / 3));
      if (i === hovered) {
        out.color.copy(colors.accent);
        out.ink.copy(colors.onAccent);
      } else if (isSeen) out.color.copy(colors.hint);
    },
    (i, p, out) => {
      if (i >= CARDS * 4) {
        out.z = -board * 0.04;
        return;
      }
      const card = Math.floor(i / 4);
      const { columns, pitch, size: side } = cards;
      const rows = CARDS / columns;
      const turned = opened[card] * Math.PI;
      const isOpen = opened[card] >= 0.5;
      const turn = isOpen ? turned - Math.PI : turned;
      const right = i % 2;
      const low = Math.floor((i % 4) / 2);
      const dx = ((right - 0.5) * side) / 2;
      const raised = Math.sin(turned) * side * 0.55;
      out.x = ((card % columns) - (columns - 1) / 2) * pitch[0] + dx * Math.cos(turn);
      out.y = ((rows - 1) / 2 - Math.floor(card / columns)) * pitch[1] + ((0.5 - low) * side) / 2;
      out.z = raised - dx * Math.sin(turn);
      out.turnY = turn;
      out.scale = side / 2;
      if (!isOpen) {
        out.color.copy(colors.soft);
        out.ink.copy(colors.faint);
        out.glyph = symbolPrint(BACK, right, low);
        return;
      }
      out.glyph = symbolPrint(deck[card], right, low);
      if (found.has(card)) {
        out.color.copy(colors.accent);
        out.ink.copy(colors.onAccent);
      }
    },
    (i, p, out) => {
      const [x, y] = squareAt(i + 1);
      out.x = x * board;
      out.y = y * board;
      out.scale = board * 0.096;
      out.glyph = i;
      const isDark = (Math.floor(i / 10) + (i % 10)) % 2 === 1;
      if (isDark) out.color.copy(colors.soft);
      out.ink.copy(colors.faint);
      const isOut = ramp(p, ...ARRIVE);
      if (!isOut) return;
      out.color.lerp(colors.accent, glow[i] * isOut);
      out.ink.lerp(colors.onAccent, glow[i] * isOut);
      // A number would stick out from under a player.
      const covered = (i + 1 === RIVAL ? 1 : nearness(x, y)) * isOut;
      out.ink.lerp(out.color, clamp(covered * 2.2));
      if (covered > 0.6) out.glyph = BLANK;
    },
  ];

  const blank = () => ({ color: new Color(), ink: new Color() });
  const before = blank();
  const after = blank();
  const reset = (out) => {
    Object.assign(out, { x: 0, y: 0, z: 0, scale: 0, turnX: 0, turnY: 0, glyph: BLANK });
    out.color.copy(colors.plain);
    out.ink.copy(colors.ink);
    return out;
  };

  const random = createRandom(8);
  const delay = Array.from({ length: COUNT }, random);
  /** The winning line is the last to leave the first board. */
  const leaving = delay.map((value, i) => {
    const box = Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);
    return WINNERS.includes(box) ? 0.6 + value * 0.4 : value * 0.6;
  });
  const tilt = new Vector3();
  const lean = { x: 0, y: 0 };

  /** The square, card or box under the pointer, as the number of a tile. */
  const pick = (game, at) => {
    if (!at) return -1;
    if (game === 1) {
      const column = Math.floor(at.x / ((board * 0.996) / 9) + 4.5);
      const row = Math.floor(4.5 - at.y / ((board * 0.996) / 9));
      return column >= 0 && column < 9 && row >= 0 && row < 9 ? row * 9 + column : -1;
    }
    if (game === 2) {
      const rows = CARDS / cards.columns;
      const column = Math.floor(at.x / cards.pitch[0] + cards.columns / 2);
      const row = Math.floor(rows / 2 - at.y / cards.pitch[1]);
      const isOn = column >= 0 && column < cards.columns && row >= 0 && row < rows;
      return isOn ? (row * cards.columns + column) * 4 : -1;
    }
    return -1;
  };

  /** 1 where the player is, 0 a square away. */
  const nearness = (x, y) =>
    ramp(1 - Math.hypot(pawn.position.x - x, pawn.position.y - y) / 0.095, 0, 0.85);

  /**
   * Moves the player towards where the scrolling has got to. They speed up and
   * slow down like something with weight, so uneven scrolling does not show.
   */
  const travel = (p, dt) => {
    const last = WAY.length - 1;
    const goal = clamp((p - PLAYED[0]) / (PLAYED[1] - PLAYED[0])) * last;
    if (walked === null) walked = goal;
    pace = clamp(pace + ((goal - walked) * 16 - pace * 8) * dt, -TOP_PACE, TOP_PACE);
    walked = clamp(walked + pace * dt, 0, last);
    if (Math.abs(goal - walked) < 0.05 && Math.abs(pace) < 0.5) {
      walked = goal;
      pace = 0;
    }
    const at = Math.min(Math.floor(walked), last - 1);
    const [a, b] = [WAY[at], WAY[at + 1]];
    const t = walked - at;
    pawn.position.set(mix(a[0], b[0], t), mix(a[1], b[1], t), 0.01 + mix(a[2], b[2], t));
    for (let i = 0; i < COUNT; i += 1) {
      const near = nearness(...squareAt(i + 1));
      // Quick to light up, slow to go out: a soft trail.
      glow[i] += (near - glow[i]) * (dt ? 1 - Math.exp(-dt * (near > glow[i] ? 22 : 5)) : 1);
    }
  };

  return {
    warmUp: () => tiles.warmUp(renderer, scene, camera),
    resize(w, h, ratio, stacked) {
      Object.assign(size, { w, h });
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      const { width, height } = aimCamera(camera, w, h, stacked);
      board = Math.min(width, height) * 0.92;
      lastFit = Math.min(1, width / (board * 1.26));
      const columns = width > height ? 6 : 4;
      const rows = CARDS / columns;
      const each = Math.min((width * 0.94) / columns, (height * 0.94) / rows);
      cards = { columns, size: each * 0.86, pitch: [each, each] };
    },
    isMoving: () => pace !== 0 && table.visible,
    refreshTheme,
    draw(p, dt, time, pointer) {
      const follow = Math.min(1, dt * 4);
      lean.x += ((pointer ? pointer[0] / size.w - 0.5 : 0) - lean.x) * follow;
      lean.y += ((pointer ? pointer[1] / size.h - 0.5 : 0) - lean.y) * follow;

      let game = 0;
      let t = 0;
      CHANGES.forEach(([from, to], i) => {
        if (p >= to) game = i + 1;
        else if (p > from) t = (p - from) / (to - from);
      });
      const next = Math.min(game + 1, 3);
      tilt.lerpVectors(TILTS[game], TILTS[next], ramp(t, 0, 1));
      root.rotation.set(tilt.x + lean.y * 0.12, tilt.y + lean.x * 0.18, tilt.z);
      root.scale.setScalar(mix(1, lastFit, ramp(p, ...CHANGES[2])));
      root.updateMatrixWorld();
      hovered = t ? -1 : pick(game, under(pointer));

      opened.forEach((value, card) => {
        const isOpen = (found.has(card) && p > found.get(card)) || (game === 2 && hovered === card * 4);
        const change = Math.min(Math.abs((isOpen ? 1 : 0) - value), dt * 3.4);
        opened[card] += isOpen ? change : -change;
      });
      travel(p, dt);

      const { tile } = tiles;
      for (let i = 0; i < COUNT; i += 1) {
        place[game](i, p, reset(before));
        const isHot = game === 1 && hovered === i;
        lift[i] += ((isHot ? 1 : 0) - lift[i]) * Math.min(1, dt * 12);
        before.z += lift[i] * board * 0.035;
        let { turnX } = before;
        if (t) {
          const wait = (game ? delay : leaving)[i] * 0.35;
          const k = ramp(t, wait, 0.65 + wait);
          place[next](i, p, reset(after));
          before.x = mix(before.x, after.x, k);
          before.y = mix(before.y, after.y, k);
          before.z = mix(before.z, after.z, k) + Math.sin(k * Math.PI) * board * (0.12 + delay[i] * 0.2);
          before.scale = mix(before.scale, after.scale, k);
          before.turnY = mix(before.turnY, after.turnY, k);
          turnX += flip(k === 1 ? 0 : k);
          if (k >= 0.5) {
            before.glyph = after.glyph;
            before.color.copy(after.color);
            before.ink.copy(after.ink);
          }
        }
        tile.position.set(before.x, before.y, before.z);
        tile.rotation.set(turnX, before.turnY, 0);
        tile.scale.setScalar(Math.max(before.scale, 1e-4));
        tiles.set(i, before.color, before.ink, before.glyph);
      }
      tiles.commit();

      const ready = ramp(p, ...ARRIVE);
      table.visible = ready > 0;
      table.scale.setScalar(board);
      // The ladders and snakes come up through the board.
      table.position.z = (ready - 1) * board * 0.11;
      renderer.render(scene, camera);
    },
    dispose() {
      isGone = true;
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      tiles.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
