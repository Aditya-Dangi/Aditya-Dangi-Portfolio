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
import { freeArea } from "./area";
import { addLights, aimCamera, createTip, readColors } from "./pieces";
import { createTiles } from "./tiles";
import { GUESSES, MODES, chance } from "./wordleModes";
import { FIELD_TILES, REVIEW, createReview } from "./wordleReview";
import { createWall } from "./wordleWall";

/**
 * A wall of letters that gives up one board and plays a game on it. Then it
 * comes apart into the pictures of the 14 game modes, on the cards of wordleWall.js. In the end the
 * same tiles spell the words that still fitted, for the review of the game.
 */

const WALL_COLUMNS = 30;
const WALL_ROWS = 19;
const BOARD = 30;
const BLANK = 31;
const FONT = "800 170px Archivo, sans-serif";

const COUNT = WALL_COLUMNS * WALL_ROWS;

/** The first game is over here. The words change at the times in WordleStory.js. */
const SOLVED = 0.43;
/** How far the clock of that game runs while the page is scrolled from start to end. */
const PACE = 1.53;
const SPLIT = [0.445, 0.545];

/** The kind of tile for each letter in a picture. */
const LOOKS = { ".": -1, x: 0, y: 1, g: 2, a: 3, r: 4 };
/** The tiles of all pictures. The five of the first board's last row have none. */
const pictures = MODES.flatMap(({ picture }, mode) =>
  [...picture.replace(/ /g, "")].map((letter, i) => ({
    mode,
    column: i % 5,
    row: Math.floor(i / 5),
    look: LOOKS[letter],
  }))
);
const pictureOf = (i) => {
  if (i >= 25 && i < BOARD) return null;
  return pictures[i < BOARD ? i : i - 5] ?? null;
};
/** Size of a tile in a picture that is 1 wide. */
const PIECE = 0.2;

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

/** Half a turn whose second half shows the front again, changed unseen. */
const flip = (t) => (t < 0.5 ? t : t - 1) * Math.PI;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ stage: HTMLElement }} options stage holds the cards and the label
 */
export function createWordleScene(canvas, { stage }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  // Nothing comes closer than this. A nearer plane would leave too little depth
  // to keep the letters in front of the smallest tiles.
  const camera = new PerspectiveCamera(28, 1, 6, 80);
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
      // The AI, and the guess that ends a run.
      { color: isLight ? tint(0.03, 0.6) : tint(0.72, 0.5), ink },
      { color: new Color(isLight ? "#c22f3a" : "#ff6b6f"), ink },
    ];
  };
  refreshTheme();

  const size = { w: 1, h: 1 };
  const label = createTip(stage.querySelector("[data-tip]"), size);
  let isStacked = false;
  let space = { width: 1, height: 1, full: 1 };

  const wall = createWall(stage);
  const review = createReview(stage);
  /** How large a pixel of the stage is where z is 0. */
  let unit = 1;
  /** Where the middle of the scene is on the stage, in pixels. */
  const centre = { x: 0, y: 0 };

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

  return {
    warmUp: () => tiles.warmUp(renderer, scene, camera),
    resize(w, h, ratio, stacked) {
      Object.assign(size, { w, h });
      isStacked = stacked;
      renderer.setDrawingBufferSize(w, h, ratio);
      const area = freeArea(w, h, stacked, stage);
      space = aimCamera(camera, w, h, area);
      unit = space.full / h;
      Object.assign(centre, { x: area.x + area.w / 2, y: area.y + area.h / 2 });
      wall.resize(area, stacked);
      review.resize(area, stacked);
    },
    refreshTheme,
    draw(p, dt, time, pointer) {
      const follow = Math.min(1, dt * 4);
      lean.x += ((pointer ? pointer[0] / size.w - 0.5 : 0) - lean.x) * follow;
      lean.y += ((pointer ? pointer[1] / size.h - 0.5 : 0) - lean.y) * follow;
      // The first game has its own clock, which stops when it is won.
      const q = Math.min(p, SOLVED) * PACE;
      const flat = ramp(q, 0.14, 0.27);
      const front = ramp(q, 0.53, 0.63) * (1 - ramp(p, SOLVED, SOLVED + 0.04));
      const split = ramp(p, ...SPLIT);
      root.rotation.set(
        // Straight on in the end, so that the pictures stay on their cards.
        mix(mix(-0.34, -0.13, flat) + lean.y * 0.12, 0, split),
        mix(mix(-0.42, -0.24, flat) + lean.x * 0.2, 0, split),
        mix(0.07, 0, flat)
      );
      root.updateMatrixWorld();

      const cell = (space.full * 1.2) / WALL_ROWS;
      const pitch = Math.min((space.height * 0.9) / 6, (space.width * (isStacked ? 0.7 : 0.86)) / 5);
      const wide = Math.min((space.width * (isStacked ? 0.84 : 0.96)) / 5, pitch * 1.4);
      const at = under(pointer);

      wall.update({
        entered: (mode) =>
          ramp(p, SPLIT[0] + 0.025 + mode * 0.002, SPLIT[1] + mode * 0.002) *
          (1 - ramp(p, REVIEW[0], REVIEW[0] + 0.022)),
        isOpen: p > SPLIT[1] + 0.02 && p < REVIEW[0],
        pointer,
        dt,
        time,
      });
      review.update({ p, pointer, dt });

      const { tile } = tiles;
      for (let i = 0; i < COUNT; i += 1) {
        const j = i % BOARD;
        const row = Math.floor(j / 5);
        const column = j % 5;
        const isMain = i < BOARD;
        const [wallX, wallY] = wallPlaces[i];
        const distance = Math.min(1, Math.hypot(wallX, wallY) / 14);
        const toBoard = ramp(q, 0.12 + distance * 0.05, 0.24 + distance * 0.05);

        let x = wallX * cell;
        let y = wallY * cell;
        let z = 0;
        let turn = 0;
        let look = -1;
        let glyph = BLANK;
        let tinted = 0;
        let dim = 0;
        let scale = 0;

        if (toBoard < 1) {
          // Turned over in waves, each time to another letter and result.
          const beat = time / 6500 + q * 7 + 40 - (wallX * 0.055 - wallY * 0.035);
          const round = Math.floor(beat);
          const t = Math.min(1, (beat - round) * 6);
          const shown = t < 0.5 ? round - 1 : round;
          turn = flip(t);
          z += Math.sin(t * Math.PI) * cell * 0.5;
          glyph = Math.floor(chance(i, shown) * 26);
          const luck = chance(i, shown + 0.5);
          if (luck > 0.93) look = 2;
          else if (luck > 0.85) look = 1;
          else if (luck > 0.7) look = 0;
          // The wall thins out towards the words.
          const edge = isStacked
            ? (space.height / 2 - y) / (cell * 4)
            : (x + space.width / 2) / (cell * 4.5);
          scale = cell * 0.92 * ramp(edge, 0, 1);
          if (at && flat < 0.5) {
            const near = Math.exp(-((x - at.x) ** 2 + (y - at.y) ** 2) / (cell * cell * 2.6));
            z += near * cell * 1.1;
            tinted = near * 0.8;
          }
        }

        const boardX = (column - 2) * pitch;
        const boardY = (2.5 - row) * pitch;
        if (!isMain) {
          scale *= 1 - toBoard;
          z -= toBoard * cell * 5;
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
          if (guess && q > start) {
            const typed = clamp((q - start) / 0.012);
            const t = clamp((q - start - 0.032 - column * 0.002) / 0.018);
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

        // Every picture starts out where the board stands.
        const picture = pictureOf(i);
        const mode = picture ? picture.mode : 0;
        const go = ramp(p, SPLIT[0] + mode * 0.0025, SPLIT[0] + 0.055 + mode * 0.0025);
        if (go > 0 && !picture) scale *= 1 - ramp(go, 0, 0.4);
        else if (go > 0) {
          const card = wall.cards[mode];
          const piece = card.picture.size * PIECE * unit;
          if (!isMain) {
            x = boardX;
            y = boardY;
            z = -0.04 * (i / BOARD);
            // They come out from behind it no larger than they will be.
            scale = piece * 0.88 * ramp(go, 0, 0.2);
          }
          const turned = wall.turnOf(card, picture.row + picture.column, time);
          const arrived = clamp((go - 0.04 - (picture.row + picture.column) * 0.02) / 0.26);
          if (go < 1) turn = flip(arrived === 1 ? 0 : arrived);
          else turn = flip(turned === 1 ? 0 : turned);
          if (go === 1 || arrived >= 0.5) {
            look = turned > 0 && turned < 0.5 ? 0 : picture.look;
            glyph = BLANK;
          } else if (!isMain) look = -1;
          const { left, top } = card.picture;
          x = mix(x, (left - centre.x) * unit + (picture.column + 0.5) * piece, go);
          y = mix(y, (centre.y - top) * unit - (picture.row + 0.5) * piece, go);
          z = mix(z, card.rise * 0.22, go) + Math.sin(go * Math.PI) * (0.4 + mode * 0.05);
          scale = mix(scale, piece * 0.88, go);
        }

        // The review: the first tiles are the three guesses, the rest are words.
        let known = -1;
        let learnt = 0;
        const inField = i - (COUNT - FIELD_TILES);
        const late = chance(i, 3) * 0.015;
        const back = ramp(p, REVIEW[0] + late, REVIEW[1] - 0.015 + late);
        if (back > 0) {
          const to = inField < 0 ? review.rowTile(row, column, p) : review.fieldTile(inField);
          const isNew = !picture;
          const [toX, toY] = [(to.x - centre.x) * unit, (centre.y - to.y) * unit];
          x = isNew ? toX : mix(x, toX, back);
          y = isNew ? toY : mix(y, toY, back);
          z = mix(z, 0, back) + Math.sin(back * Math.PI) * (0.5 + chance(i, 4));
          scale = mix(isNew ? 0 : scale, to.size * unit, back);
          turn = flip(back === 1 ? 0 : back);
          if (back >= 0.5) {
            glyph = BLANK;
            look = -1;
            if (inField < 0) {
              if (to.written > 0) glyph = to.letter.charCodeAt(0) - 65;
              if (to.written < 1) turn += flip(to.written);
              if (to.written >= 0.5) look = to.look;
            } else {
              glyph = to.letter.charCodeAt(0) - 97;
              turn += to.turn;
              look = to.from;
              known = to.to;
              learnt = to.blend;
              dim = to.fall * 0.7;
            }
          }
        }

        tile.position.set(x, y, z);
        tile.rotation.set(turn, 0, 0);
        tile.scale.setScalar(Math.max(scale, 1e-4));
        const { color: base, ink } = looks[look + 1];
        color.copy(base);
        if (learnt) color.lerp(looks[known + 1].color, learnt);
        if (tinted) color.lerp(looks[3].color, tinted);
        if (dim) color.lerp(ground, dim);
        inkColor.copy(ink);
        if (learnt) inkColor.lerp(looks[known + 1].ink, learnt);
        inkColor.lerp(color, dim);
        tiles.set(i, color, inkColor, glyph);
      }
      tiles.commit();

      const active = wall.active();
      const card = wall.cards[active];
      if (card && !card.element.classList.contains("has-rule")) {
        const { left, top, width, height } = card.now;
        // Below the first row, because above it is the menu bar.
        const y = top < 190 ? top + height + 68 : top - 6;
        const { name, rule } = MODES[active];
        label.show(active, [name, rule], left + width / 2, y);
      } else label.hide();
      renderer.render(scene, camera);
    },
    isMoving: () => wall.isMoving() || review.isMoving(),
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
