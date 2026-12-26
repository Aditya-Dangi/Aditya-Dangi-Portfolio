import {
  Color,
  Group,
  NeutralToneMapping,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { clamp, mix, ramp, whenFontReady } from "./motion";
import { addLights, aimCamera, createTip, readColors } from "./pieces";
import { createTiles } from "./tiles";

/**
 * A wall of letters that gives up one board, plays a game on it, and splits
 * into the 13 game modes. The modes that use several boards have as many here,
 * so there are 19 boards of 30 tiles, which is just enough for the wall.
 */

/** The modes of the game, and how many boards each one uses. */
const MODES = [
  ["Classic", "The standard game", 1],
  ["Daily Challenge", "One shared puzzle a day", 1],
  ["Endless", "Keep solving until you lose", 1],
  ["Blitz", "As many words as you can in time", 1],
  ["Time Attack", "One word, your best time", 1],
  ["Survival", "Every win raises the difficulty", 1],
  ["Marathon", "10 words back to back", 1],
  ["Sudden Death", "One wrong guess ends the run", 1],
  ["Double Word", "Two boards at once", 2],
  ["Triple Word", "Three boards at once", 3],
  ["Quad Word", "Four boards at once", 4],
  ["Reverse Mode", "You think of a word, it guesses", 1],
  ["Custom Challenge", "Combine your own rules", 1],
];
/** How many modes stand in each row. */
const WIDE = [4, 5, 4];
const TALL = [3, 2, 3, 2, 3];
/** Where the boards of one mode go, in halves of its place. */
const PARTS = {
  1: [[0, 0]],
  2: [[-1, 0], [1, 0]],
  3: [[-1, 1], [1, 1], [0, -1]],
  4: [[-1, 1], [1, 1], [-1, -1], [1, -1]],
};

/** 2 is the right place, 1 the wrong place, 0 not in the word. */
const GUESSES = [
  ["TRADE", "00002"],
  ["SLOPE", "21102"],
  ["SOLVE", "22222"],
];
const WALL_COLUMNS = 30;
const WALL_ROWS = 19;
const BOARD = 30;
const BLANK = 31;
const FONT = "800 170px Archivo, sans-serif";

const boards = MODES.flatMap(([, , count], mode) =>
  PARTS[count].map((part) => ({ mode, part, isHalf: count > 1 }))
);
const COUNT = boards.length * BOARD;

/** Between 0 and 1, and always the same for the same two numbers. */
const chance = (a, b) => {
  const value = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

/** Where on the wall each tile starts. The first board is cut from its middle. */
const wallPlaces = (() => {
  const middle = [];
  const rest = [];
  for (let row = 0; row < WALL_ROWS; row += 1) {
    for (let column = 0; column < WALL_COLUMNS; column += 1) {
      const isMiddle = column > 11 && column < 17 && row > 5 && row < 12;
      (isMiddle ? middle : rest).push([
        column - (WALL_COLUMNS - 1) / 2,
        (WALL_ROWS - 1) / 2 - row,
      ]);
    }
  }
  return [...middle, ...rest];
})();

/** What each board looks like after its last guess; -1 is an empty tile. */
const results = boards.map((_, b) => {
  const guesses = b ? 3 + Math.floor(chance(b, 3) * 4) : GUESSES.length;
  return Array.from({ length: BOARD }, (__, j) => {
    const row = Math.floor(j / 5);
    if (row >= guesses) return -1;
    if (!b) return Number(GUESSES[row][1][j % 5]);
    if (row === guesses - 1) return 2;
    const luck = chance(b * 40 + j, 9) + (row / guesses) * 0.35;
    if (luck > 0.95) return 2;
    return luck > 0.68 ? 1 : 0;
  });
});

/** Half a turn whose second half shows the front again, changed unseen. */
const flip = (t) => (t < 0.5 ? t : t - 1) * Math.PI;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ stage: HTMLElement }} options stage holds the label
 */
export function createWordleScene(canvas, { stage }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 1, 0.1, 80);
  camera.position.z = 20;
  const setLights = addLights(scene);
  const root = new Group();
  scene.add(root);

  const tiles = createTiles(COUNT, {
    columns: 8,
    rows: 4,
    cell: 256,
    paint(x, cell) {
      x.font = FONT;
      for (let i = 0; i < 26; i += 1) {
        const letter = String.fromCharCode(65 + i);
        x.fillText(letter, ((i % 8) + 0.5) * cell, (Math.floor(i / 8) + 0.54) * cell);
      }
    },
  });
  root.add(...tiles.meshes);
  let isGone = false;
  whenFontReady(FONT, () => {
    if (!isGone) tiles.repaint();
  });

  let looks;
  let ground;
  const refreshTheme = () => {
    const theme = readColors();
    const { isLight, tint, ink, accent, onAccent } = theme;
    const white = new Color("#ffffff");
    ground = theme.ground;
    setLights(isLight);
    // By result, from -1 (nothing yet) to 2 (the right place).
    looks = [
      { color: isLight ? tint(0.86, 0.5) : tint(0.024), ink },
      { color: isLight ? tint(0.36, 0.35) : tint(0.075, 0.6), ink: isLight ? white : ink },
      { color: accent.clone().lerp(isLight ? white : tint(0.02), isLight ? 0.46 : 0.68), ink },
      { color: accent, ink: onAccent },
    ];
  };
  refreshTheme();

  const size = { w: 1, h: 1 };
  const label = createTip(stage.querySelector("[data-tip]"), size);
  let isStacked = false;
  let space = { width: 1, height: 1, full: 1 };
  let modePlaces = [];
  let modeSize = [1, 1];
  let small = 1;

  const ray = new Raycaster();
  const aim = new Vector2();
  const sheet = new Plane();
  const facing = new Vector3();
  const spot = new Vector3();
  /** The point of the wall that is under the pointer. */
  const under = (pointer) => {
    if (!pointer) return null;
    aim.set((pointer[0] / size.w) * 2 - 1, 1 - (pointer[1] / size.h) * 2);
    ray.setFromCamera(aim, camera);
    facing.set(0, 0, 1).applyQuaternion(root.quaternion);
    sheet.setFromNormalAndCoplanarPoint(facing, root.position);
    return ray.ray.intersectPlane(sheet, spot) && root.worldToLocal(spot);
  };

  const color = new Color();
  const inkColor = new Color();
  const lean = { x: 0, y: 0 };
  const rise = new Float32Array(MODES.length);

  return {
    warmUp: () => tiles.warmUp(renderer, scene, camera),
    resize(w, h, ratio, stacked) {
      Object.assign(size, { w, h });
      isStacked = stacked;
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      space = aimCamera(camera, w, h, stacked);
      const layout = stacked ? TALL : WIDE;
      modeSize = [space.width / Math.max(...layout), space.height / layout.length];
      small = Math.min((modeSize[0] * 0.8) / 5, (modeSize[1] * 0.8) / 6);
      modePlaces = layout.flatMap((count, row) =>
        Array.from({ length: count }, (_, i) => [
          (i - (count - 1) / 2) * modeSize[0],
          ((layout.length - 1) / 2 - row) * modeSize[1],
        ])
      );
    },
    refreshTheme,
    draw(p, dt, time, pointer) {
      const follow = Math.min(1, dt * 4);
      lean.x += ((pointer ? pointer[0] / size.w - 0.5 : 0) - lean.x) * follow;
      lean.y += ((pointer ? pointer[1] / size.h - 0.5 : 0) - lean.y) * follow;
      const flat = ramp(p, 0.14, 0.27);
      const front = ramp(p, 0.53, 0.63) * (1 - ramp(p, 0.72, 0.8));
      const split = ramp(p, 0.76, 0.9);
      root.rotation.set(
        mix(-0.34, mix(-0.13, -0.04, split), flat) + lean.y * 0.12,
        mix(-0.42, mix(-0.24, -0.05, split), flat) + lean.x * 0.2,
        mix(0.07, 0, flat)
      );
      root.updateMatrixWorld();

      const wall = (space.full * 1.2) / WALL_ROWS;
      const pitch = Math.min((space.height * 0.9) / 6, (space.width * (isStacked ? 0.7 : 0.86)) / 5);
      const wide = Math.min((space.width * (isStacked ? 0.84 : 0.96)) / 5, pitch * 1.4);
      const at = under(pointer);

      // Which mode is being pointed at. Without a pointer they take turns.
      let active = -1;
      if (p > 0.9 && at) {
        active = modePlaces.findIndex(
          ([x, y]) => Math.abs(at.x - x) < modeSize[0] / 2 && Math.abs(at.y - y) < modeSize[1] / 2
        );
      } else if (p > 0.9) active = Math.floor(time / 1700) % MODES.length;
      rise.forEach((value, mode) => {
        rise[mode] += ((mode === active ? 1 : 0) - value) * Math.min(1, dt * 9);
      });

      const { tile } = tiles;
      for (let i = 0; i < COUNT; i += 1) {
        const b = Math.floor(i / BOARD);
        const j = i % BOARD;
        const row = Math.floor(j / 5);
        const column = j % 5;
        const isMain = b === 0;
        const [wallX, wallY] = wallPlaces[i];
        const distance = Math.min(1, Math.hypot(wallX, wallY) / 14);
        const toBoard = ramp(p, 0.12 + distance * 0.05, 0.24 + distance * 0.05);

        let x = wallX * wall;
        let y = wallY * wall;
        let z = 0;
        let turn = 0;
        let look = -1;
        let glyph = BLANK;
        let tinted = 0;
        let dim = 0;
        let scale = 0;

        if (toBoard < 1) {
          // Turned over in waves, each time to another letter and result.
          const beat = time / 6500 + p * 7 + 40 - (wallX * 0.055 - wallY * 0.035);
          const round = Math.floor(beat);
          const t = Math.min(1, (beat - round) * 6);
          const shown = t < 0.5 ? round - 1 : round;
          turn = flip(t);
          z += Math.sin(t * Math.PI) * wall * 0.5;
          glyph = Math.floor(chance(i, shown) * 26);
          const luck = chance(i, shown + 0.5);
          if (luck > 0.93) look = 2;
          else if (luck > 0.85) look = 1;
          else if (luck > 0.7) look = 0;
          // The wall thins out towards the words.
          const edge = isStacked
            ? (space.height / 2 - y) / (wall * 4)
            : (x + space.width / 2) / (wall * 4.5);
          scale = wall * 0.92 * ramp(edge, 0, 1);
          if (at && flat < 0.5) {
            const near = Math.exp(-((x - at.x) ** 2 + (y - at.y) ** 2) / (wall * wall * 2.6));
            z += near * wall * 1.1;
            tinted = near * 0.8;
          }
        }

        const boardX = (column - 2) * pitch;
        const boardY = (2.5 - row) * pitch;
        if (!isMain) {
          scale *= 1 - toBoard;
          z -= toBoard * wall * 5;
        } else if (toBoard > 0) {
          x = mix(x, boardX, toBoard);
          y = mix(y, boardY, toBoard);
          z += Math.sin(toBoard * Math.PI) * 2.4;
          scale = mix(scale, pitch * 0.92, toBoard);
          turn += flip(toBoard === 1 ? 0 : toBoard);
          if (toBoard > 0.5) {
            look = -1;
            glyph = BLANK;
            tinted = 0;
          }
          const guess = GUESSES[row];
          const start = 0.29 + row * 0.082 + column * 0.005;
          if (guess && p > start) {
            const typed = clamp((p - start) / 0.012);
            const t = clamp((p - start - 0.032 - column * 0.002) / 0.018);
            glyph = guess[0].charCodeAt(column) - 65;
            scale *= 1 + Math.sin(typed * Math.PI) * 0.1;
            turn = flip(t === 1 ? 0 : t);
            if (t >= 0.5) look = Number(guess[1][column]);
          }
          if (front > 0 && row === 2) {
            // It comes straight at the visitor, although the board is at an angle.
            x = mix(x, (column - 2) * wide + 0.4, front);
            y = mix(y, 0, front);
            z += (1.6 + Math.sin(time / 700 - column * 0.7) * 0.07) * front;
            scale = mix(scale, wide * 0.92, front);
          } else if (front > 0) {
            z -= front * 3.4;
            dim = front * 0.72;
          }
        }

        // Every board starts out where the first one stands.
        const { mode, part, isHalf } = boards[b];
        const go = ramp(p, 0.76 + mode * 0.004, 0.88 + mode * 0.004);
        if (go > 0) {
          const step = isHalf ? small * 0.47 : small;
          const [modeX, modeY] = modePlaces[mode];
          if (!isMain) {
            x = boardX;
            y = boardY;
            z = -0.04 * b;
            scale = pitch * 0.92 * ramp(go, 0, 0.12);
            turn = 0;
            look = results[b][j];
            glyph = BLANK;
          }
          x = mix(x, modeX + (isHalf ? part[0] * step * 2.8 : 0) + (column - 2) * step, go);
          y = mix(y, modeY + (isHalf ? part[1] * step * 3.3 : 0) + (2.5 - row) * step, go);
          z = mix(z, rise[mode] * 0.9, go) + Math.sin(go * Math.PI) * (1 + mode * 0.16);
          scale = mix(scale, step * 0.9, go);
        }

        tile.position.set(x, y, z);
        tile.rotation.set(turn, 0, 0);
        tile.scale.setScalar(Math.max(scale, 1e-4));
        const { color: base, ink } = looks[look + 1];
        color.copy(base);
        if (tinted) color.lerp(looks[3].color, tinted);
        if (dim) color.lerp(ground, dim);
        inkColor.copy(ink).lerp(color, dim);
        tiles.set(i, color, inkColor, glyph);
      }
      tiles.commit();

      if (active >= 0) {
        const [x, y] = modePlaces[active];
        spot.set(x, y + small * 3.1, 0.9);
        root.localToWorld(spot).project(camera);
        const top = ((1 - spot.y) / 2) * size.h - 6;
        label.show(active, MODES[active], ((spot.x + 1) / 2) * size.w, top);
      } else label.hide();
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
