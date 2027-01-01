import { Color, CylinderGeometry, Group, Mesh, MeshLambertMaterial, Quaternion, Euler } from "three";
import { createBreather, nextFrame } from "../../../../lib/frames";
import { POLE, TRAY, buildPole, buildTray, buildTrayLegs, drawTray, isDropped, pastOf, queued, FLIGHT } from "../droppedPart";
import { createRandom, ease, mix, smooth, spring, clamp } from "../motion";
import { DROPPED, createPages, createStream } from "../pagesPart";
import { createPlay, outlineAt } from "../room/play";
import { createStage } from "../room/stage";
import { createStrips } from "../room/strips";
import { drawPage } from "../documents/pageText";

/**
 * The inside of the cube's "Held back" part. The words of a quote go to the
 * page it is said to be from, each to its own place. What is not backed up
 * falls back onto the tray.
 *
 * Units: the part in the cube, UNIT times as large.
 */
const { PI } = Math;
const UNIT = 5;
const FLOOR = TRAY[1] * UNIT;
/** The page with the paragraph, and the sheet the quote is printed on before it is cut into words. */
export const BOARD = [11.4, 4.5];
const BOARD_Z = -1.7;
const THICK = 0.16;
const MOST_WORDS = 26;
const PAD = [0.1, 0.03];
/** Where what was held back ends up. */
const HEAP = [5.25, 2.65];
const HEAP_SIZE = 0.62;
const MOST_HELD = 9;

/** When things happen, in seconds. */
const FLY = 0.85;
const DOCK = [1, 1.45];
const CHECKS = [1.65, 2.05, 2.45];
const VERDICT = 2.75;
const FALL = 0.75;
const END = 4.2;

const scatter = createRandom(5);
const LOOSE = Array.from({ length: MOST_WORDS }, () => [scatter() * 2 - 1, scatter() * 2 - 1, scatter() * 2 - 1]);

export async function createQuotesScene(canvas, { light = false, still = false, onLayout, onStep, onClosed }) {
  const stage = await createStage(canvas, {
    unit: UNIT,
    floor: FLOOR,
    fit: [15.4, 13.6],
    middle: 0.56,
    turnLimit: 0.6,
    light,
    still,
    onClosed,
  });
  const { kit, root, at: now, stir, redrawIfIdle, toScreen } = stage;
  const { Part } = kit;
  const breathe = createBreather();

  /* ---- the part as it is in the cube ------------------------------------- */
  const shell = new Group();
  shell.scale.setScalar(UNIT);
  root.add(shell);
  const tray = new Part(shell);
  buildTray(tray);
  buildPole(tray);
  const frame = tray.decal("floor", TRAY[0], TRAY[2], 0, TRAY[1], 0, drawTray);
  // Where the words fall, and the heap of what was held back.
  const places = tray.decal("floor", TRAY[0], TRAY[2], 0, TRAY[1], 0, (c, w, h, css) => {
    c.strokeStyle = css.dim;
    c.lineWidth = 0.012;
    c.beginPath();
    c.roundRect(0.07, 0.07, w - 0.14, h - 0.14, 0.12);
    c.stroke();
    c.strokeStyle = css.accent;
    c.lineWidth = 0.016;
    c.setLineDash([0.05, 0.04]);
    c.strokeRect(w / 2 + HEAP[0] / UNIT - 0.19, h / 2 + HEAP[1] / UNIT - 0.22, 0.38, 0.44);
  }, 380);
  tray.done();
  await breathe();
  const legs = new Part(shell);
  buildTrayLegs(legs);
  legs.done();
  await breathe();
  // The lamp on the pole says how it went.
  const lamp = new Mesh(new CylinderGeometry(0.1, 0.1, 0.14, 40), kit.dress(new MeshLambertMaterial()));
  lamp.position.set(POLE[0], 0.83, POLE[1]);
  lamp.castShadow = true;
  shell.add(lamp);
  const stream = createStream(light).filter(isDropped);
  const held = createPages(kit, shell, MOST_HELD + stream.length, [DROPPED]);

  await nextFrame();

  /* ---- the page, and the quote in words ---------------------------------- */
  const empty = { lines: [], shrink: 1 };
  let printed = { page: empty, quote: empty, words: [] };
  const resolution = light ? 80 : 120;
  const pageMap = kit.texture(...BOARD, (c, w, h, css) => drawPage(c, [w, h], css, printed.page, { paper: "ink", ink: "soft" }), resolution);
  const board = new Part(root, 0, FLOOR, BOARD_Z);
  board.box("base", BOARD[0] + 0.3, BOARD[1] + 0.3, THICK, 0, 0, -THICK / 2);
  board.box("raised", BOARD[0] + 0.7, 0.16, 0.7, 0, 0, 0);
  board.done();
  await breathe();
  const face = createStrips(kit, board.group, { count: 1, map: pageMap, thick: 0.04, tone: "ink" })[0];
  face.show(0, 0, 1, 1);
  face.group.scale.set(BOARD[0], BOARD[1], 1);
  face.group.position.set(0, 0.15, 0.02);

  await nextFrame();

  const quoteMap = kit.texture(...BOARD, (c, w, h, css) => drawPage(c, [w, h], css, printed.quote), resolution);
  const wrongMap = kit.texture(...BOARD, (c, w, h, css) => drawPage(c, [w, h], css, printed.quote, { paper: "accent", ink: "onAccent" }), resolution);
  const words = new Group();
  root.add(words);
  const right = createStrips(kit, words, { count: MOST_WORDS, map: quoteMap, thick: 0.13 });
  await nextFrame();
  const wrong = createStrips(kit, words, { count: MOST_WORDS, map: wrongMap, thick: 0.13, tone: "accent" });

  await nextFrame();

  /* ---- state ------------------------------------------------------------- */
  const play = createPlay({
    stage,
    still,
    first: { ...printed, isEmpty: true, found: true },
    endOf: (run) => (run.isEmpty ? 0 : END),
    marksOf: (run) => (run.isEmpty ? [] : [...CHECKS.slice(0, run.stop || 3), VERDICT]),
    onMark: (passed, run) => onStep?.(passed > (run.stop || 3) ? 4 : passed),
  });
  let hovered = -1;
  let count = 3;
  let settled = null;
  const lifts = right.map(() => 0);
  const lampColor = new Color();
  const lampTo = new Color();
  let outlines = [];
  let tops = [];

  const print = (run) => {
    printed = run;
    kit.redraw(pageMap);
    kit.redraw(quoteMap);
    kit.redraw(wrongMap);
    run.words.forEach(({ x, y, w, h }, i) => {
      const area = [(x - PAD[0]) / BOARD[0], (y - PAD[1]) / BOARD[1], (x + w + PAD[0]) / BOARD[0], (y + h + PAD[1]) / BOARD[1]];
      right[i].show(...area);
      wrong[i].show(...area);
    });
  };

  const flat = new Quaternion().setFromEuler(new Euler(-PI / 2, 0, 0));
  const upright = new Quaternion().setFromEuler(new Euler(0, PI / 2, 0));
  const placeTray = (dt, opened) => {
    const left = 1 - smooth(0.05, 0.3, opened);
    frame.visible = left > 0.01;
    frame.material.opacity = left;
    places.visible = opened > 0.5;
    places.material.opacity = smooth(0.5, 0.8, opened);
    const hang = 1 - smooth(0.02, 0.18, opened);
    legs.group.visible = hang > 0.01;
    legs.group.scale.y = Math.max(0.01, hang);

    // The pages on the tray go onto the heap, and one is added for each quote held back.
    held.begin();
    const go = ease(0.1, 0.5, opened);
    const spot = (level) => [HEAP[0] / UNIT, TRAY[1] + (level + 0.5) * 0.04 * HEAP_SIZE, HEAP[1] / UNIT];
    let level = 0;
    stream.forEach((page) => {
      const past = pastOf(page, now.travelled);
      if (past < FLIGHT) return;
      const [x, y, z, size] = queued(past);
      const [hx, hy, hz] = spot(level);
      held.pose.copy(upright).slerp(flat, go);
      held.place(DROPPED, mix(x, hx, go), mix(y, hy, go) + Math.sin(go * PI) * 0.3, mix(z, hz, go), mix(size, HEAP_SIZE, go));
      level += 1;
    });
    const extra = smooth(0.9, 1, opened);
    for (; level < count && extra > 0.01; level += 1) {
      const isNew = level === count - 1 && play.run === settled;
      const comes = isNew && !play.run.isEmpty ? ease(VERDICT + FALL, END - 0.1, play.t) : 1;
      const [hx, hy, hz] = spot(level);
      held.pose.copy(flat);
      if (comes > 0) held.place(DROPPED, hx, hy + (1 - comes) * 0.5, hz, HEAP_SIZE * extra * smooth(0, 0.3, comes));
    }
    held.end();

    const { run, t } = play;
    const isSaid = !run.isEmpty && t > VERDICT - 0.1;
    lampTo.copy(kit.palette.accent);
    if (opened > 0.3) lampTo.copy(kit.palette.tones.mid[0]);
    if (isSaid) lampTo.copy(run.found ? kit.palette.tones.paper[0] : kit.palette.accent);
    if (now.opened === 0 || !now.wanted) lampTo.copy(kit.palette.accent);
    lampColor.lerp(lampTo, still || now.opened === 0 ? 1 : 1 - Math.exp(-dt * 10));
    lamp.material.color.copy(lampColor);
    lamp.scale.setScalar(1 + (isSaid ? Math.sin(clamp((t - VERDICT + 0.1) / 0.5) * PI) * 0.35 : 0));
  };

  const placeWords = (dt, opened) => {
    const { run, t, fade } = play;
    const rise = spring(clamp((opened - 0.5) / 0.4));
    board.group.visible = opened > 0.5;
    board.group.scale.set(1, Math.max(0.01, rise), 1);
    const there = smooth(0.86, 0.96, opened) * fade;
    const glide = still ? 1 : 1 - Math.exp(-dt * 12);
    words.visible = there > 0.01;
    outlines = [];
    tops = [];
    const onBoard = (x, y) => [x - BOARD[0] / 2, FLOOR + 0.15 + BOARD[1] - y];
    for (let i = 0; i < MOST_WORDS; i += 1) {
      const word = run.words[i];
      const strip = word?.isHit ? right[i] : wrong[i];
      const other = word?.isHit ? wrong[i] : right[i];
      other.group.visible = false;
      strip.group.visible = Boolean(word);
      if (!word) continue;
      const [wide, tall] = [word.w + PAD[0] * 2, word.h + PAD[1] * 2];
      const [toX, toY] = onBoard(word.to[0], word.to[1]);
      const [dx, dy, turn] = LOOSE[i];
      const fly = ease(i * 0.018, FLY + i * 0.018, t);
      const dock = ease(DOCK[0] + i * 0.008, DOCK[1] + i * 0.008, t) * (word.isHit ? 1 : 0);
      const drops = run.found ? 0 : clamp((t - VERDICT - i * 0.02) / FALL);
      const fallen = drops * drops;
      const landed = drops >= 1 ? 0 : Math.sin(drops * PI);
      lifts[i] = mix(lifts[i], i === hovered ? 1 : 0, glide);
      const lift = lifts[i];
      const x = mix(mix(toX + dx * 2.4, toX, fly), toX * 1.07 + dx * 0.1, fallen);
      const waiting = word.isHit ? 0.75 : 0.62 + Math.sin(now.clock * 2 + i) * (still ? 0 : 0.04);
      const z = mix(mix(4.4, BOARD_Z + waiting, fly) - dock * 0.63, -0.15 + word.line * 0.92 + dy * 0.12, fallen);
      const y = mix(mix(toY + 3.4 + dy, toY, fly) - tall, FLOOR + 0.08 + i * 0.006, fallen) + landed * 0.3;
      const { group } = strip;
      group.position.set(x, y + lift * 0.16 * (run.found ? 0 : 1), z + lift * 0.45);
      group.scale.set(wide * there, tall * there, 1);
      group.rotation.set((-PI / 2) * fallen + (1 - fly) * 0.6, 0, turn * (0.5 * (1 - fly) + 0.1 * fallen) + (word.isHit ? 0 : 0.05));
      // Where it comes to rest is where it can be pointed at.
      const isResting = t >= END - 0.4 || (run.found && t > DOCK[1] + 0.2);
      outlines.push(isResting && there === 1 ? outlineOf(toX, toY, dx, dy, tall, wide, word, run.found, i) : null);
      tops.push(toScreen(group.position.x, group.position.y + (run.found ? tall : 0.3), group.position.z));
    }
  };
  const outlineOf = (toX, toY, dx, dy, tall, wide, word, isUp, i) => {
    const half = wide / 2;
    if (isUp) {
      const z = BOARD_Z + (word.isHit ? 0.19 : 0.69);
      return [toScreen(toX - half, toY - tall, z), toScreen(toX + half, toY - tall, z), toScreen(toX + half, toY, z), toScreen(toX - half, toY, z)];
    }
    const [x, y, z] = [toX * 1.07 + dx * 0.1, FLOOR + 0.15 + i * 0.006, -0.15 + word.line * 0.92 + dy * 0.12];
    return [toScreen(x - half, y, z), toScreen(x + half, y, z), toScreen(x + half, y, z - tall), toScreen(x - half, y, z - tall)];
  };

  return stage.run(
    {
      update(dt) {
        play.tick(dt, now.opened > 0.9 || still);
        if (play.run !== printed && !play.run.isEmpty) {
          print(play.run);
          settled = null;
          if (!play.run.found) {
            count = Math.min(MOST_HELD, count + 1);
            settled = play.run;
          }
        }
        placeTray(dt, now.opened);
        placeWords(dt, now.opened);
      },
      rehearseAt: 0.9,
      rehearse() {
        words.visible = true;
        [...right, ...wrong].forEach(({ group }) => (group.visible = true));
      },
      onLayout: () =>
        onLayout?.({
          opened: now.opened,
          names: [toScreen(0, FLOOR + BOARD[1] + 0.5, BOARD_Z), toScreen(HEAP[0], FLOOR + 1.1, HEAP[1])],
          tops,
        }),
    },
    {
      /**
       * @param {object} run
       * @param {object} run.page the paragraph in lines
       * @param {object} run.quote the quote in lines, of which `words` are the parts
       * @param {object[]} run.words where each is on that sheet, where it goes `to`, and whether it `isHit`
       * @param {boolean} run.found
       * @param {number} run.stop the check that turns it down, 0 for none
       */
      compare: (run) => play.begin(run),
      setHovered(i) {
        hovered = i;
        stir();
        redrawIfIdle();
      },
      wordAt: (x, y, spare) => outlineAt(outlines, x, y, spare),
    }
  );
}
