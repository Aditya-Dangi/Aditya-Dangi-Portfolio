import { BoxGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Quaternion, Vector3 } from "three";
import { nextFrame } from "../../../../lib/frames";
import { GATE, GATE_LEG, LAYER, STACKS, THICK, createMachine, gapAt, scanAt } from "../machinePart";
import { clamp, drop, ease, mix, smooth, spring } from "../motion";
import { boxAt, createPlay } from "../room/play";
import { createStage } from "../room/stage";
import { CHECKS } from "./bank";

/**
 * The inside of the cube's "Java and Spring Boot" part. Its three layers move
 * apart and become those of a server, with the database in the gate below. The
 * puck is the request: it goes down through all of them, and back up.
 *
 * Units: the part in the cube, UNIT times as large.
 */
const { PI } = Math;
const UNIT = 2.5;
const HALF = (LAYER * UNIT) / 2;
/** The room between the layers, in units of the cube. */
const GAPS = [1.16, 1.16];
const TOPS = [
  GATE + THICK[0],
  GATE + THICK[0] + GAPS[0] + THICK[1],
  GATE + THICK[0] + GAPS[0] + THICK[1] + GAPS[1] + THICK[2],
].map((y) => y * UNIT);
const [REPOSITORY, SERVICE, CONTROLLER] = TOPS;
const TOKEN = 0.62;
/** Where it stands on a layer, and where it goes up and down in front of them. */
const ON = 2.35;
const OFF = HALF + 1.15;
const DATABASE = { r: 1.85, h: 0.5, gap: 0.12, count: 3 };
const DB_TOP = DATABASE.count * (DATABASE.h + DATABASE.gap);
const PEG = [0.5, 0.95, 0.5];
/** The pegs, one for each check, around the corner in front. */
const PEGS = CHECKS.map((_, i) => (i < 4 ? [-2.9 + i * 1.25, 3.1] : [3.1, 1.25 - (i - 4) * 1.5]));
const MOST_ROWS = 5;

/** The way down and up again, in seconds: when it is where. */
const POINTS = [
  [0.15, [OFF, CONTROLLER + 0.35, OFF]],
  [0.75, [OFF, CONTROLLER + 0.35, OFF]],
  [1.15, [ON, CONTROLLER, ON]],
  [1.75, [ON, CONTROLLER, ON]],
  [2.1, [OFF, CONTROLLER, OFF]],
  [2.6, [OFF, SERVICE, OFF]],
  [2.95, [ON, SERVICE, ON]],
  [4.75, [ON, SERVICE, ON]],
  [5.1, [OFF, SERVICE, OFF]],
  [5.6, [OFF, REPOSITORY, OFF]],
  [5.95, [ON, REPOSITORY, ON]],
  [6.5, [ON, REPOSITORY, ON]],
  [6.85, [OFF, REPOSITORY, OFF]],
  [7.4, [OFF - 1.2, 0.5, OFF]],
  [7.85, [0.2, 0.5, HALF + 0.1]],
  [8.7, [0.2, 0.5, HALF + 0.1]],
  [9.1, [OFF - 1.2, 0.5, OFF]],
  [10.3, [OFF, CONTROLLER + 0.35, OFF]],
];
const ARRIVED = 1.5;
/** When the service has made up its mind about each of its checks. */
const CHECKED = CHECKS.map((_, i) => 3.1 + i * 0.2);
const DECIDED = 4.6;
const ASKED = 6.35;
const STORED = [7.9, 8.5];
const END = 10.5;
/** Back up at once, when the service says no. */
const RETURN = 1.5;

export async function createJavaScene(canvas, { light = false, still = false, onLayout, onStep, onClosed }) {
  const stage = await createStage(canvas, {
    unit: UNIT,
    floor: 0,
    fit: [14.4, 20.4],
    middle: 0.735,
    turnLimit: 0.6,
    light,
    still,
    onClosed,
  });
  const { kit, root, at: now, stir, redrawIfIdle, toScreen } = stage;
  const { Part } = kit;

  /* ---- the part as it is in the cube ------------------------------------- */
  const shell = new Group();
  shell.scale.setScalar(UNIT);
  root.add(shell);
  const works = createMachine(kit, shell);
  await nextFrame();
  // What the layers are here, instead of what is printed on them in the cube.
  const printed = [
    [works.layers[0], THICK[0]],
    [works.layers[1], THICK[1]],
  ].map(([layer, y]) => {
    const part = new Part(layer);
    const mesh = part.decal("floor", LAYER, LAYER, 0, y, 0, (c, w, h, css) => {
      c.strokeStyle = css.dim;
      c.lineWidth = 0.02;
      c.beginPath();
      c.roundRect(0.14, 0.14, w - 0.28, h - 0.28, 0.12);
      c.stroke();
      c.strokeStyle = css.accent;
      c.lineWidth = 0.022;
      c.setLineDash([0.08, 0.06]);
      c.beginPath();
      c.arc(w / 2 + ON / UNIT, h / 2 + ON / UNIT, 0.33, 0, PI * 2);
      c.stroke();
    }, 200);
    return mesh;
  });

  const ground = new Part(root, 0, -0.3, 0);
  ground.slab("raised", 11.4, 0.3, 11.4, 0.5, 0, 0, 0);
  ground.done();
  await nextFrame();

  /* ---- the database, in the gate ----------------------------------------- */
  const plates = Array.from({ length: DATABASE.count }, (_, i) => {
    const part = new Part(root);
    part.drum(i === DATABASE.count - 1 ? "accent" : "base", DATABASE.r, DATABASE.h, 0, 0, 0);
    return part.done().group;
  });
  const rows = Array.from({ length: MOST_ROWS }, () => {
    const part = new Part(root);
    part.drum("paper", DATABASE.r * 0.93, 0.09, 0, 0, 0);
    return part.done().group;
  });

  /* ---- the checks of the service, which were the columns ------------------ */
  const pegs = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), kit.dress(new MeshLambertMaterial()), CHECKS.length);
  pegs.instanceMatrix.setUsage(DynamicDrawUsage);
  pegs.castShadow = true;
  pegs.frustumCulled = false;
  const tint = new Color();
  CHECKS.forEach((_, i) => pegs.setColorAt(i, tint));
  root.add(pegs);
  /** Questions the service has for the database while it checks. */
  const asks = [0, 1].map(() => {
    const mesh = new Mesh(new BoxGeometry(0.24, 0.24, 0.24), kit.accentMaterial());
    root.add(mesh);
    return mesh;
  });

  await nextFrame();

  /* ---- state -------------------------------------------------------------- */
  const backAt = (run) => (run.stop ? CHECKED[run.stop - 1] + 0.35 : 0);
  const play = createPlay({
    stage,
    still,
    first: { isEmpty: true, stop: 0, flag: 0, stored: 0 },
    endOf: (run) => (run.isEmpty ? 0 : run.stop ? backAt(run) + RETURN + 0.2 : END),
    marksOf(run) {
      if (run.isEmpty) return [];
      return run.stop ? [ARRIVED, CHECKED[run.stop - 1], backAt(run) + RETURN] : [ARRIVED, DECIDED, ASKED, STORED[1], POINTS[POINTS.length - 1][0]];
    },
    onMark: (passed, run) => onStep?.(run.stop && passed === 3 ? 5 : passed),
  });
  let hovered = -1;
  const lifts = [0, 0, 0, 0];
  const glows = CHECKS.map(() => [0, 0]);
  /** What the cube's own movements still have to say, 0 once it is open. */
  const spot = [0, 0, 0];
  const head = [0, 0, 0];

  const along = (t) => {
    let i = 1;
    while (i < POINTS.length - 1 && t > POINTS[i][0]) i += 1;
    const [[from, a], [until, b]] = [POINTS[i - 1], POINTS[i]];
    const s = smooth(from, until, t);
    return a.map((value, k) => mix(value, b[k], s));
  };

  const cell = new Matrix4();
  const where = new Vector3();
  const size = new Vector3();
  const upright = new Quaternion();
  const placeMachine = (dt, opened) => {
    const glide = still ? 1 : 1 - Math.exp(-dt * 11);
    const apart = ease(0.12, 0.72, opened);
    const closed = gapAt(now.partClock, now.lift);
    works.spread(mix(closed.gap, GAPS[0], apart), mix(closed.gap, GAPS[1], apart), closed.float);
    const quiet = 1 - smooth(0.02, 0.3, opened);
    works.scanner.visible = quiet > 0.01;
    works.scanner.material.opacity = scanAt(now.partClock) * quiet;
    works.frame.visible = quiet > 0.5;
    works.faces.forEach((face) => {
      face.visible = quiet > 0.01;
      face.material.opacity = quiet;
    });
    works.setWords(now.words, quiet);
    printed.forEach((mesh) => {
      mesh.visible = opened > 0.3;
      mesh.material.opacity = smooth(0.35, 0.6, opened);
    });
    works.llm.position.y = -ease(0.05, 0.3, opened) * 0.3;
    works.llm.visible = works.llm.position.y > -0.25;
    // The columns go down, and seven of them come up again as the checks.
    const sunk = 1 - ease(0.05, 0.32, opened);
    works.attention.visible = sunk > 0.02;
    works.attention.scale.y = Math.max(0.01, sunk);
    if (works.attention.visible) works.readAlong(now.partClock, 0.8 + now.lift * 0.4);

    // The tables fly out of the layer, and down into the gate.
    const fly = ease(0.16, 0.6, opened);
    works.stacks.forEach((stack, i) => {
      const { x, z } = STACKS[i];
      const out = smooth(0, 0.45, fly);
      const down = smooth(0.25, 1, fly);
      stack.position.set(mix(x, 0, smooth(0.5, 1, fly)), THICK[0] + Math.sin(out * PI) * 0.5 - down * (GATE + THICK[0] - 0.1), mix(z, 2, out) - smooth(0.6, 1, fly) * 2);
      const shrink = 1 - smooth(0.82, 1, fly);
      stack.scale.setScalar(Math.max(0.001, shrink));
      stack.visible = shrink > 0.01;
    });
    const grown = drop(0.5, 0.78, opened);
    ground.group.visible = opened > 0.1;
    const wide = ease(0.1, 0.5, opened);
    ground.group.scale.set(mix(0.55, 1, wide), 1, mix(0.55, 1, wide));

    // The outlines of round things belong to one angle, so these turn along.
    const turn = now.azimuth - PI / 4;
    const { run, t } = play;
    const stored = run.isEmpty ? 0 : Math.min(MOST_ROWS, run.stored);
    const isWriting = !run.isEmpty && !run.stop;
    const open = isWriting ? smooth(STORED[0] - 0.25, STORED[0], t) * (1 - ease(STORED[1] - 0.1, STORED[1] + 0.25, t)) : 0;
    const before = isWriting ? stored - 1 : stored;
    const added = isWriting ? ease(STORED[0], STORED[1], t) : 1;
    const top = (DATABASE.count - 1) * (DATABASE.h + DATABASE.gap);
    const pile = (isWriting ? before + added : stored) * 0.15;
    plates.forEach((plate, i) => {
      const isLid = i === DATABASE.count - 1;
      plate.visible = grown > 0.01;
      plate.scale.set(grown, Math.max(0.01, grown), grown);
      plate.position.set(0, (isLid ? top + pile + open * 0.42 : i * (DATABASE.h + DATABASE.gap)) * grown, 0);
      plate.rotation.y = turn;
    });
    rows.forEach((row, i) => {
      const isNew = isWriting && i === stored - 1;
      const shown = i < stored ? (isNew ? added : 1) : 0;
      row.visible = shown > 0.01 && grown > 0.9;
      row.position.set(0, top + i * 0.15 + 0.01, isNew ? (1 - added) * 2.6 : 0);
      row.scale.setScalar(Math.max(0.001, shown));
      row.rotation.y = turn;
    });

    // A layer that is pointed at comes up a little.
    lifts.forEach((lift, i) => (lifts[i] = mix(lift, i === hovered ? 1 : 0, glide)));
    works.layers.forEach((layer, i) => (layer.position.y += lifts[2 - i] * 0.07));

    CHECKS.forEach((_, i) => {
      const comes = drop(0.66 + i * 0.02, 0.86 + i * 0.02, opened);
      const isPast = !run.isEmpty && t >= CHECKED[i] && (!run.stop || i < run.stop);
      const isBad = isPast && (run.stop === i + 1 || run.flag === i + 1);
      const fade = play.fade;
      const glow = glows[i];
      glow[0] = mix(glow[0], isPast ? fade : 0, glide);
      glow[1] = mix(glow[1], isBad ? fade : 0, glide);
      const [x, z] = PEGS[i];
      where.set(x, SERVICE + lifts[1] * 0.07 * UNIT, z);
      size.set(PEG[0], Math.max(0.001, PEG[1] * comes * (0.45 + glow[0] * 0.55 + glow[1] * 0.4)), PEG[2]);
      pegs.setMatrixAt(i, cell.compose(where, upright, size));
      tint.copy(kit.palette.tones.mid[0]).lerp(kit.palette.tones.paper[0], glow[0]).lerp(kit.palette.accent, glow[1]);
      pegs.setColorAt(i, tint);
    });
    pegs.visible = opened > 0.66;
    pegs.instanceMatrix.needsUpdate = true;
    pegs.instanceColor.needsUpdate = true;
  };

  const placePuck = (opened) => {
    const { run, t, fade } = play;
    const { puck } = works;
    const turn = now.azimuth - PI / 4;
    puck.rotation.y = opened > 0.5 ? turn : 0;
    // Out of its hole and to the front, where it waits.
    const go = ease(0.3, 0.86, opened);
    const hole = [puck.position.x * UNIT, puck.position.y * UNIT, puck.position.z * UNIT];
    let [x, y, z] = POINTS[0][1];
    if (!run.isEmpty) {
      const back = backAt(run);
      if (run.stop && t > back) {
        const s = clamp((t - back) / RETURN);
        const out = smooth(0, 0.35, s);
        [x, y, z] = [mix(ON, OFF, out), mix(SERVICE, CONTROLLER + 0.35, ease(0.3, 1, s)), mix(ON, OFF, out)];
      } else {
        [x, y, z] = along(t);
      }
    }
    const bump = run.stop ? Math.sin(clamp((t - CHECKED[run.stop - 1]) / 0.3) * PI) * 0.22 : 0;
    const bob = Math.sin(now.clock * 1.7) * 0.05;
    spot.splice(0, 3, x + bump, y + 0.06 + bob + (1 - spring(clamp(t / 0.6))) * (run.isEmpty || fade < 1 ? 0 : 1.2), z + bump);
    puck.position.set(
      mix(hole[0], spot[0], go) / UNIT,
      (mix(hole[1], spot[1], go) + Math.sin(go * PI) * 1.4) / UNIT,
      mix(hole[2], spot[2], go) / UNIT
    );
    puck.scale.setScalar(mix(1, TOKEN, go) * (opened > 0.9 ? Math.max(0.001, fade) : 1));
    head.splice(0, 3, spot[0], spot[1] + 0.75, spot[2]);

    // Two of the checks need the database: whose card it is, and how many payments there were.
    asks.forEach((mesh, i) => {
      const from = i ? CHECKED[6] - 0.55 : CHECKED[0] - 0.55;
      const s = clamp((t - from) / 0.5);
      const isAsking = !run.isEmpty && s > 0 && s < 1 && (!i || !run.stop || run.stop > 6) && (!i || !run.flag || run.flag > 6);
      mesh.visible = isAsking && fade === 1;
      if (!isAsking) return;
      const far = 1 - Math.abs(s * 2 - 1);
      const e = smooth(0, 1, far);
      mesh.position.set(mix(ON, 1.6, e) + Math.sin(far * PI) * 2.6, mix(SERVICE + 0.5, DB_TOP + 0.4, e), mix(ON, 1.6, e) + Math.sin(far * PI) * 2.6);
      mesh.rotation.set(s * PI, s * PI * 2, 0);
    });
  };

  const sides = [CONTROLLER, SERVICE, REPOSITORY].map((y) => [-HALF, y + 0.25, HALF]);
  const names = [...sides, [-GATE * UNIT - 0.4, 1.4, HALF - 0.6]];
  /** Above these is where their words go. */
  const spots = [...[CONTROLLER, SERVICE, REPOSITORY].map((y) => [HALF * 0.5, y + 0.9, HALF * 0.5]), [0, 2.6, 1.6]];
  const boxes = [
    ...[CONTROLLER, SERVICE, REPOSITORY].map((y, i) => [0, y - THICK[2 - i] * UNIT, 0, HALF * 2, THICK[2 - i] * UNIT, HALF * 2]),
    [0, 0, 0, (GATE_LEG.x * 2 + GATE_LEG.w) * UNIT, GATE * UNIT, GATE_LEG.d * UNIT],
  ];

  return stage.run(
    {
      update(dt) {
        play.tick(dt, now.opened > 0.9 || still);
        placeMachine(dt, now.opened);
        placePuck(now.opened);
      },
      rehearseAt: 0.9,
      rehearse: () => [...rows, ...asks].forEach((part) => (part.visible = true)),
      onLayout: () =>
        onLayout?.({
          opened: now.opened,
          names: names.map((name) => toScreen(...name)),
          tops: spots.map((spot) => toScreen(...spot)),
          head: toScreen(...head),
        }),
    },
    {
      /**
       * @param {object} run
       * @param {number} run.stop the check that turns it down, from 1, or 0
       * @param {number} run.flag the check that raises an alert, from 1, or 0
       * @param {number} run.stored how many payments there are after it
       */
      send: (run) => play.begin(run),
      setHovered(i) {
        hovered = i;
        stir();
        redrawIfIdle();
      },
      layerAt: (x, y, spare) => boxAt(stage, boxes, x, y, spare),
    }
  );
}
