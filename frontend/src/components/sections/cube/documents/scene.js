import { BoxGeometry, Color, DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry, Quaternion, Vector3 } from "three";
import { createBreather, nextFrame } from "../../../../lib/frames";
import { clamp, drop, ease, mix, smooth, spring } from "../motion";
import { ENTRY, HALF, OUTER, PAGE, SIDE, alongOf, buildPosts, buildRollers, buildSide, createBelt, createPages, createStream, layPage } from "../pagesPart";
import { createPlay, outlineAt } from "../room/play";
import { createStage } from "../room/stage";
import { createStrips } from "../room/strips";
import { SHEET, drawPage } from "./pageText";

/**
 * The inside of the cube's "Documents in" part. The loose pages go onto a
 * stack, and one of them is set down on the belt, read, and cut into passages.
 *
 * Units: the part in the cube, UNIT times as large.
 */
const { PI } = Math;
const UNIT = 3.6;
const THICK = 0.14;
const [WIDE, TALL] = SHEET;
/** Where a page is set down, and where it is read. */
const SET_Z = 3.4;
const READ_Z = -0.2;
const FLOOR = 0.05;
const MOST_STRIPS = 14;
const MOST_MARKS = 30;
/** The stacks, in units of the cube from the edge the side hangs on. */
const STACKS = [[1.42, 1.15], [1.42, 1.95]];
const STACK_SIZE = 0.84;

/** When things happen, in seconds. */
const LAND = 0.62;
const RIDE = [0.66, 1.45];
const DOWN = [1.5, 2.5];
const UP = [2.5, 3.4];
const LEAVE = [3.45, 4.2];
const CUT = [4.15, 5];
const END = 5.3;

/** @param {(passed: number) => void} options.onStep */
export async function createDocumentsScene(canvas, { light = false, still = false, onLayout, onStep, onClosed }) {
  const stage = await createStage(canvas, {
    unit: UNIT,
    floor: 0,
    fit: [18.2, 16.6],
    middle: 0.63,
    turnLimit: 0.7,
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
  const side = new Part(shell);
  buildSide(side, "paper", OUTER, SIDE, 0, HALF);
  const belt = createBelt(kit);
  belt.lay(side, HALF);
  buildPosts(side);
  side.done();
  await breathe();
  const rollers = new Part(shell);
  buildRollers(rollers, HALF);
  rollers.done();
  await breathe();
  const stream = createStream(light);
  const pile = createPages(kit, shell, stream.length, [0, 1, 2]);

  await nextFrame();

  /* ---- the page that is read, in pieces from the start ------------------- */
  const blank = { layout: { lines: [], shrink: 1 }, strips: [], marks: [], noise: 0 };
  let printed = blank;
  const map = kit.texture(WIDE, TALL, (c, w, h, css) => drawPage(c, [w, h], css, printed.layout), light ? 90 : 130);
  const holder = new Group();
  root.add(holder);
  const strips = createStrips(kit, holder, { count: MOST_STRIPS, map, thick: THICK });
  /** What kind of thing each block is, on the edge of the page. */
  const marks = new InstancedMesh(new BoxGeometry(1, 1, 1), kit.dress(new MeshLambertMaterial()), MOST_MARKS);
  marks.instanceMatrix.setUsage(DynamicDrawUsage);
  marks.castShadow = true;
  marks.frustumCulled = false;
  const tint = new Color();
  for (let i = 0; i < MOST_MARKS; i += 1) marks.setColorAt(i, tint);
  holder.add(marks);
  const sheet = new Mesh(
    new PlaneGeometry(WIDE + 0.9, 2.6).rotateX(-PI / 2),
    kit.accentMaterial({ transparent: true, opacity: 0, depthWrite: false, side: 2 })
  );
  root.add(sheet);
  const edge = new Mesh(new BoxGeometry(WIDE + 0.9, 0.05, 0.05), kit.accentMaterial());
  root.add(edge);

  await nextFrame();

  /* ---- state ------------------------------------------------------------- */
  const play = createPlay({
    stage,
    still,
    first: { ...blank, isEmpty: true },
    endOf: (run) => (run.isEmpty ? 0 : END),
    marksOf: (run) => (run.isEmpty ? [] : [DOWN[1], UP[1], LEAVE[1], CUT[1]]),
    onMark: (passed) => onStep?.(passed),
  });
  let hovered = -1;
  /** How far each one comes forward. */
  const lifts = strips.map(() => 0);
  let moved = 0;

  const print = (run) => {
    printed = run;
    kit.redraw(map);
    run.strips.forEach(({ top, bottom }, i) => strips[i].show(0, top / TALL, 1, bottom / TALL));
  };

  const pose = new Quaternion();
  const turned = new Euler();
  const placePile = (opened) => {
    // The belt stops while they leave it, and runs again for the cube.
    if (now.opened === 0 || !now.wanted) moved = now.travelled;
    pile.begin();
    stream.forEach((page) => {
      const along = alongOf(page, moved);
      const z = ENTRY - along;
      if (z < HALF) return;
      const [x, y, atZ, size] = layPage(pile, page, along, 1);
      const order = (page.slot % 8) * (light ? 2 : 4) + page.lane * (light ? 1 : 2) + page.level;
      const go = ease(0.08 + order * 0.006, 0.46 + order * 0.011, opened);
      const stack = order % 2;
      const level = Math.floor(order / 2);
      pose.setFromEuler(turned.set(-PI / 2, 0, page.jitter[1] * 0.07));
      pile.pose.slerp(pose, go);
      pile.place(
        page.tone,
        mix(x, STACKS[stack][0] + page.jitter[0] * 0.012, go),
        mix(y, (level + 0.5) * PAGE[2] * STACK_SIZE + 0.01, go) + Math.sin(go * PI) * 0.9,
        mix(atZ - HALF, STACKS[stack][1] + page.jitter[2] * 0.012, go),
        mix(size * smooth(HALF, HALF + 0.3, z), STACK_SIZE, go)
      );
    });
    pile.end();
    rollers.group.position.y = -ease(0.1, 0.35, opened) * 0.1;
    rollers.group.visible = rollers.group.position.y > -0.095;
  };

  const spot = new Vector3();
  const turn = new Quaternion();
  const size = new Vector3();
  const cell = new Matrix4();
  /** Corners of what can be pointed at, and the top of each. */
  let outlines = [];
  let tops = [];
  const placePage = (dt, opened) => {
    const { run, t, fade } = play;
    const there = smooth(0.84, 0.95, opened) * fade * smooth(0, 0.14, t);
    const landed = drop(0, LAND, t);
    const ride = ease(RIDE[0], RIDE[1], t);
    const z = mix(SET_Z, READ_Z, ride);
    holder.visible = there > 0.01 && run.strips.length > 0;
    holder.position.set(0, FLOOR + (1 - landed) * 6, z);
    holder.scale.setScalar(Math.max(0.001, mix(0.7, 1, there)));
    belt.move(moved + ((ride * (SET_Z - READ_Z)) / UNIT));

    // Down to take the words, and up again to tell the pieces apart.
    const scan = t < DOWN[1] ? smooth(DOWN[0], DOWN[1], t) : 1 - smooth(UP[0], UP[1], t);
    const isReading = t > DOWN[0] && t < UP[1] && there > 0.5;
    sheet.visible = isReading;
    edge.visible = isReading;
    const glow = smooth(DOWN[0], DOWN[0] + 0.15, t) * (1 - smooth(UP[1] - 0.15, UP[1], t));
    sheet.material.opacity = glow * 0.3;
    sheet.position.set(0, FLOOR + TALL * (1 - scan), z + 0.3);
    edge.position.set(0, FLOOR + TALL * (1 - scan), z + THICK / 2 + 0.05);
    edge.scale.set(1, glow, glow);

    const glide = still ? 1 : 1 - Math.exp(-dt * 12);
    const cut = (i) => spring(clamp((t - CUT[0] - i * 0.07) / 0.9)) * smooth(CUT[0] + i * 0.07, CUT[0] + i * 0.07 + 0.1, t);
    const kept = run.strips.filter(({ isNoise }) => !isNoise);
    const gap = Math.min(0.8, 3 / Math.max(1, kept.length));
    const rest = kept.reduce((sum, { top, bottom }) => sum + bottom - top, 0) + gap * (kept.length - 1);
    let below = FLOOR + 0.4 + rest;
    let order = 0;
    let fallen = 0;
    outlines = [];
    tops = [];
    strips.forEach(({ group }, i) => {
      const strip = run.strips[i];
      group.visible = Boolean(strip);
      if (!strip) return;
      const tall = strip.bottom - strip.top;
      group.scale.set(WIDE, tall, 1);
      const y = TALL - strip.bottom;
      if (strip.isNoise) {
        // What says nothing falls off and stays on the floor.
        const off = ease(LEAVE[0] + fallen * 0.08, LEAVE[1] - 0.08 + fallen * 0.08, t);
        group.position.set(0, mix(y, 0.06, off) + Math.sin(off * PI) * 0.5, off * (2.3 + fallen * 0.9));
        group.rotation.set((-PI / 2) * off, 0, 0);
        fallen += 1;
        return;
      }
      const apart = cut(order);
      below -= tall;
      const isOn = hovered === order;
      lifts[order] = mix(lifts[order], isOn && apart > 0.5 ? 1 : 0, glide);
      const lift = lifts[order];
      const x = apart * (order % 2 ? 0.32 : -0.32);
      const [restY, restZ] = [mix(y, below, apart), 0];
      group.position.set(x, restY, restZ + lift * 1.1);
      group.rotation.set(0, 0, 0);
      if (apart > 0.5) {
        // Where it rests, so it cannot move away from under the pointer.
        const corner = (cx, cy) => toScreen(x + (cx * WIDE) / 2, holder.position.y + restY + cy * tall, z + restZ + THICK / 2);
        outlines.push([corner(-1, 0), corner(1, 0), corner(1, 1), corner(-1, 1)]);
        tops.push([x - WIDE / 2 - 0.55, holder.position.y + restY + tall / 2, z]);
      }
      below -= gap;
      order += 1;
    });

    let count = 0;
    run.marks.forEach(({ strip, top, bottom, tone }) => {
      if (count === MOST_MARKS) return;
      const { group } = strips[strip];
      const reached = smooth(UP[1] - (UP[1] - UP[0]) * (top / TALL) - 0.12, UP[1] - (UP[1] - UP[0]) * (top / TALL) + 0.1, t);
      const gone = run.strips[strip].isNoise ? smooth(LEAVE[0], LEAVE[0] + 0.3, t) : 0;
      const shown = reached * (1 - gone);
      const tall = bottom - top;
      spot.set(
        group.position.x - WIDE / 2 - 0.16,
        group.position.y + (run.strips[strip].bottom - bottom) + tall / 2,
        group.position.z
      );
      size.set(Math.max(0.001, 0.16 * shown), Math.max(0.001, (tall - 0.06) * shown), 0.26);
      marks.setMatrixAt(count, cell.compose(spot, turn, size));
      marks.setColorAt(count, tint.copy(kit.fills[tone].color));
      count += 1;
    });
    marks.count = count;
    marks.instanceMatrix.needsUpdate = true;
    marks.instanceColor.needsUpdate = true;
  };

  const update = (dt) => {
    play.tick(dt, now.opened > 0.9 || still);
    if (play.run !== printed && !play.run.isEmpty) print(play.run);
    const { opened } = now;
    if (now.wanted) moved += dt * 1.55 * (1 - smooth(0, 0.22, opened));
    // The side hangs on its edge in the cube, and has its middle here.
    shell.position.z = -HALF * UNIT * ease(0.04, 0.6, opened);
    placePile(opened);
    placePage(dt, opened);
  };

  return stage.run(
    {
      update,
      rehearseAt: 0.9,
      rehearse() {
        [holder, sheet, edge, ...strips.map(({ group }) => group)].forEach((part) => (part.visible = true));
        marks.count = 1;
      },
      onLayout: () => onLayout?.({ opened: now.opened, tags: tops.map((top) => toScreen(...top)), tops: outlines.map(([, , right, left]) => [(right[0] + left[0]) / 2, (right[1] + left[1]) / 2]) }),
    },
    {
      /**
       * @param {object} run
       * @param {object} run.layout the page in lines
       * @param {{top: number, bottom: number, isNoise: boolean}[]} run.strips
       * @param {{strip: number, top: number, bottom: number, tone: string}[]} run.marks
       */
      read: (run) => play.begin(run),
      setHovered(i) {
        hovered = i;
        stir();
        redrawIfIdle();
      },
      stripAt: (x, y, spare) => outlineAt(outlines, x, y, spare),
    }
  );
}
