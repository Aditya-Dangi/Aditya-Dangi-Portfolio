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
import { addLights, aimCamera, createTip, freeArea, readColors } from "./pieces";
import { createTiles } from "./tiles";
import { GUESSES, MODES, WALLS, chance } from "./wordleModes";

/**
 * A wall of letters that gives up one board, plays a game on it, and splits
 * into the 13 game modes. Each mode is a card on the page behind the canvas;
 * the tiles fly out to it and make its picture.
 */

const WALL_COLUMNS = 30;
const WALL_ROWS = 19;
const BOARD = 30;
const BLANK = 31;
const QUESTION = 26;
const FONT = "800 170px Archivo, sans-serif";

const COUNT = WALL_COLUMNS * WALL_ROWS;
/** How long one of the pictures plays. */
const PLAY_MS = 1700;
/** The share of that in which a single tile turns over. */
const TURN = 0.13;

/** The picture that each tile belongs to in the end. The rest are not needed. */
const pictures = MODES.flatMap(({ tiles }, mode) => tiles.map((tile) => ({ ...tile, mode })));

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
      x.fillText("?", ((QUESTION % 8) + 0.5) * cell, (Math.floor(QUESTION / 8) + 0.54) * cell);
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

  const wallOfModes = stage.querySelector("[data-modes]");
  const clock = wallOfModes.querySelector("[data-clock]");
  const cards = [...wallOfModes.children].map((element) => ({
    element,
    /** On the stage, in pixels. */
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    /** The picture: its middle and size where z is 0. */
    x: 0,
    y: 0,
    size: 1,
    shown: -1,
    play: -1,
    rise: 0,
    /** Since when it is being pointed at. */
    since: 0,
  }));
  let hasRules = true;
  let isPlaying = false;

  const placeCards = (w, h) => {
    const area = freeArea(w, h, isStacked);
    const { columns, rows, places } = isStacked ? WALLS.below : WALLS.beside;
    const gap = isStacked ? 8 : Math.round(clamp(w / 140, 8, 14));
    const width = (area.w - gap * (columns - 1)) / columns;
    const height = (area.h - gap * (rows - 1)) / rows;
    const unit = space.full / h;
    hasRules = !isStacked && height > 205 && width > 160;
    wallOfModes.classList.toggle("has-rules", hasRules);
    const words = hasRules ? 84 : clamp(height * 0.26, 26, 40);
    const pad = clamp(height * 0.075, 6, 18);
    cards.forEach((card, mode) => {
      const [column, row] = places[mode];
      const left = area.x + column * (width + gap);
      const top = area.y + row * (height + gap);
      const wide = MODES[mode].isWide ? width * 2 + gap : width;
      const size = Math.min(width - pad * 2, height - words - pad);
      const middle = top + pad + (height - words - pad) / 2;
      Object.assign(card, { left, top, width: wide, height });
      card.x = (left + wide / 2 - area.x - area.w / 2) * unit;
      card.y = (area.y + area.h / 2 - middle) * unit;
      card.size = size * unit;
      const { style } = card.element;
      style.left = `${left}px`;
      style.top = `${top}px`;
      style.width = `${wide}px`;
      style.height = `${height}px`;
      style.setProperty("--picture", `${size}px`);
      style.setProperty("--middle", `${middle - top}px`);
    });
  };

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
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      space = aimCamera(camera, w, h, stacked);
      placeCards(w, h);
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
        // Straight on in the end, so that the pictures stay on their cards.
        mix(mix(-0.34, -0.13, flat) + lean.y * 0.12, 0, split),
        mix(mix(-0.42, -0.24, flat) + lean.x * 0.2, 0, split),
        mix(0.07, 0, flat)
      );
      root.updateMatrixWorld();

      const wall = (space.full * 1.2) / WALL_ROWS;
      const pitch = Math.min((space.height * 0.9) / 6, (space.width * (isStacked ? 0.7 : 0.86)) / 5);
      const wide = Math.min((space.width * (isStacked ? 0.84 : 0.96)) / 5, pitch * 1.4);
      const at = under(pointer);

      // The card under the pointer plays its picture again.
      let active = -1;
      if (p > 0.95 && pointer) {
        const [x, y] = pointer;
        active = cards.findIndex(
          ({ left, top, width, height }) =>
            x > left && x < left + width && y > top && y < top + height
        );
      }
      isPlaying = false;
      cards.forEach((card, mode) => {
        const isActive = mode === active;
        if (!isActive) card.since = 0;
        else if (!card.since) card.since = time;
        const age = isActive ? (time - card.since) / PLAY_MS : 1;
        if (age < 1) isPlaying = true;
        const play = Math.min(clamp((p - 0.885 - mode * 0.003) / 0.075), age);
        card.rise += ((isActive ? 1 : 0) - card.rise) * Math.min(1, dt * 9);
        const shown = ramp(p, 0.8 + mode * 0.004, 0.9 + mode * 0.004);
        const { style, classList } = card.element;
        if (shown !== card.shown) {
          card.shown = shown;
          style.opacity = shown;
          style.transform = `translateY(${(1 - shown) * 40}px)`;
        }
        if (play !== card.play) {
          card.play = play;
          style.setProperty("--play", play.toFixed(3));
          if (MODES[mode].art === "clock") {
            clock.textContent = `0:${String(Math.round(8 + play * 34)).padStart(2, "0")}`;
          }
        }
        classList.toggle("is-on", isActive);
      });

      const { tile } = tiles;
      for (let i = 0; i < COUNT; i += 1) {
        const j = i % BOARD;
        const row = Math.floor(j / 5);
        const column = j % 5;
        const isMain = i < BOARD;
        const [wallX, wallY] = wallPlaces[i];
        const distance = Math.min(1, Math.hypot(wallX, wallY) / 14);
        const toBoard = ramp(p, 0.12 + distance * 0.05, 0.24 + distance * 0.05);

        let x = wallX * wall;
        let y = wallY * wall;
        let z = 0;
        let turn = 0;
        let tilt = 0;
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

        // Every picture starts out where the board stands.
        const picture = pictures[i];
        const mode = picture ? picture.mode : 0;
        const go = picture ? ramp(p, 0.76 + mode * 0.005, 0.87 + mode * 0.005) : 0;
        if (go > 0) {
          const card = cards[mode];
          const { play } = card;
          const turned = clamp((play - picture.at) / TURN);
          let toX = picture.x;
          let toY = picture.y;
          let toScale = picture.size;
          if (MODES[mode].isRolling) {
            const place = (picture.row + 6 - play * 6) % 6;
            // Gone at the top just as it comes back in at the bottom.
            const edge = clamp(Math.min(place + 0.5, 5.5 - place) / 1.6);
            toY = (place - 2.5) * picture.size * 1.1;
            toScale *= Math.min(1, edge * 3);
            dim = Math.max(dim, (1 - edge) * 0.85 * go);
          }
          if (picture.falls) {
            const fall = ramp(play, 0.72, 1);
            toY += fall * 0.17;
            tilt = fall * -0.32 * go;
          }
          if (picture.slides) toX += picture.slides * ramp(play, picture.at, picture.at + TURN);

          if (!isMain) {
            x = boardX;
            y = boardY;
            z = -0.04 * (i / BOARD);
            scale = pitch * 0.92 * ramp(go, 0, 0.12);
          }
          // The first board keeps its letters, and plays only when pointed at.
          if (!isMain || card.since) {
            turn = flip(turned === 1 || picture.look === picture.before ? 0 : turned);
            look = turned >= 0.5 ? picture.look : picture.before;
            if (!isMain) glyph = picture.isSecret ? QUESTION : BLANK;
            else if (look < 0) glyph = BLANK;
          }
          x = mix(x, card.x + toX * card.size, go);
          y = mix(y, card.y - toY * card.size, go);
          z = mix(z, card.rise * 0.25, go) + Math.sin(go * Math.PI) * (1 + mode * 0.16);
          scale = mix(scale, toScale * card.size, go);
        }

        tile.position.set(x, y, z);
        tile.rotation.set(turn, 0, tilt);
        tile.scale.setScalar(Math.max(scale, 1e-4));
        const { color: base, ink } = looks[look + 1];
        color.copy(base);
        if (tinted) color.lerp(looks[3].color, tinted);
        if (dim) color.lerp(ground, dim);
        inkColor.copy(ink).lerp(color, dim);
        tiles.set(i, color, inkColor, glyph);
      }
      tiles.commit();

      if (active >= 0 && !hasRules) {
        const { left, top, width, height } = cards[active];
        // Below the first row, because above it is the menu bar.
        const y = top < 160 ? top + height + 68 : top - 6;
        const { name, rule } = MODES[active];
        label.show(active, [name, rule], left + width / 2, y);
      } else label.hide();
      renderer.render(scene, camera);
    },
    isMoving: () => isPlaying,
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
