import { BoxGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Object3D, Quaternion, Vector3 } from "three";
import { createBreather, nextFrame } from "../../../../lib/frames";
import { CHIP, PLATE, TOOLS, createAgents } from "../agentsPart";
import { clamp, ease, mix, smooth, spring } from "../motion";
import { boxAt, createPlay } from "../room/play";
import { say } from "../room/say";
import { createStage } from "../room/stage";
import { createStrips } from "../room/strips";

/**
 * The inside of the cube's "AI agents" part. The chip gets a task, calls one
 * tool after another, and puts what it has found on the board behind it.
 *
 * Units: the part in the cube, UNIT times as large.
 */
const { PI } = Math;
const UNIT = 5;
const FLOOR = PLATE[1] * UNIT;
const CHIP_TOP = 0.47 * UNIT;
const TOOL_Y = 0.2 * UNIT;
/** The board for the answer, and a slip of paper for each result. */
const BOARD = [8.1, 3.7];
const BOARD_AT = [-1.75, -5.35];
const LAMPS = 28;
const BEADS = 9;
const SLIP = [1.5, 1.05];
const MOST_CALLS = 3;

/** One call, in seconds: thinking, going there, working, and coming back. */
const THINK = 0.9;
const GO = 0.6;
const WORK = 0.75;
const BACK = 0.65;
const CALL = THINK + GO + WORK + BACK;
const WRITE = 1.1;
const timesOf = (i) => {
  const from = i * CALL;
  return { from, calls: from + THINK, arrives: from + THINK + GO, returns: from + THINK + GO + WORK, until: from + CALL };
};

export async function createAgentsScene(canvas, { light = false, still = false, onLayout, onStep, onClosed }) {
  const stage = await createStage(canvas, {
    unit: UNIT,
    floor: FLOOR,
    fit: [19, 18],
    middle: 0.61,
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
  const plate = new Part(shell);
  const legs = new Part(shell);
  const chip = new Part(shell);
  const crew = createAgents(kit, { plate, legs, chip });
  plate.done();
  await breathe();
  legs.done();
  await breathe();
  chip.done();
  await nextFrame();

  /* ---- what is new --------------------------------------------------------- */
  const board = new Part(root, BOARD_AT[0], FLOOR, BOARD_AT[1]);
  board.box("base", BOARD[0] + 0.3, BOARD[1] + 0.3, 0.16, 0, 0, -0.08);
  board.box("raised", BOARD[0] + 0.7, 0.16, 0.7, 0, 0, 0);
  board.done();
  await breathe();
  let printed = { answer: "", task: "", isDone: true };
  const map = kit.texture(...BOARD, (c, w, h, css) => drawBoard(c, [w, h], css, printed), light ? 80 : 120);
  const [face] = createStrips(kit, board.group, { count: 1, map, thick: 0.04, tone: "ink" });
  face.show(0, 0, 1, 1);
  face.group.scale.set(BOARD[0], BOARD[1], 1);
  face.group.position.set(0, 0.15, 0.02);
  // Covers the answer until it is written.
  const cover = new Part(board.group, BOARD[0] / 2, 0.15, 0.045);
  cover.box("ink", 1, 1, 0.03, -0.5, 0, 0, { edge: null });
  cover.done();
  await nextFrame();

  /** They run around the chip while it thinks. */
  const lamps = new InstancedMesh(new BoxGeometry(0.34, 0.12, 0.34), kit.dress(new MeshLambertMaterial()), LAMPS);
  const tint = new Color();
  for (let i = 0; i < LAMPS; i += 1) lamps.setColorAt(i, tint);
  lamps.instanceMatrix.setUsage(DynamicDrawUsage);
  lamps.frustumCulled = false;
  root.add(lamps);
  const around = Array.from({ length: LAMPS }, (_, i) => {
    const side = (CHIP * UNIT) / 2 + 0.42;
    const s = (i / LAMPS) * 4;
    const along = ((s % 1) * 2 - 1) * side;
    return [[along, side], [side, -along], [-along, -side], [-side, along]][Math.floor(s)];
  });
  const beads = new InstancedMesh(new BoxGeometry(0.3, 0.3, 0.3), kit.accentMaterial(), BEADS);
  beads.instanceMatrix.setUsage(DynamicDrawUsage);
  beads.frustumCulled = false;
  root.add(beads);
  const slips = Array.from({ length: MOST_CALLS }, () => {
    const part = new Part(root);
    part.box("paper", SLIP[0], 0.08, SLIP[1], 0, 0, 0);
    part.decal("floor", SLIP[0], SLIP[1], 0, 0.08, 0, (c, w, h, css) => {
      c.fillStyle = css.accent;
      c.fillRect(0.16, 0.16, 0.5, 0.16);
      c.fillStyle = css.soft;
      for (let i = 0; i < 3; i += 1) c.fillRect(0.16, 0.44 + i * 0.16, w - (i === 2 ? 0.7 : 0.32), 0.07);
    }, 100);
    return part.done().group;
  });
  const rings = TOOLS.map(([x, z]) => {
    const ring = new Mesh(new BoxGeometry(3.3, 0.08, 3.3), kit.accentMaterial({ transparent: true, opacity: 0 }));
    ring.position.set(x * UNIT, FLOOR + 0.05, z * UNIT);
    root.add(ring);
    return ring;
  });

  await nextFrame();

  /* ---- state --------------------------------------------------------------- */
  const play = createPlay({
    stage,
    still,
    first: { ...printed, isEmpty: true, calls: [] },
    endOf: ({ isEmpty, calls }) => (isEmpty ? 0 : calls.length * CALL + WRITE),
    // Three marks for each call: thought, called, answered. And one at the end.
    marksOf: ({ isEmpty, calls }) =>
      isEmpty ? [] : [...calls.flatMap((_, i) => [timesOf(i).from + 0.15, timesOf(i).calls, timesOf(i).returns]), calls.length * CALL + WRITE * 0.8],
    onMark: (passed) => onStep?.(passed),
  });
  let hovered = -1;
  const lifts = TOOLS.map(() => 0);
  const glows = TOOLS.map(() => 0);
  let head = [0, CHIP_TOP + 1, 0];
  const dummy = new Object3D();
  const cell = new Matrix4();
  const where = new Vector3();
  const size = new Vector3();
  const flat = new Quaternion();

  /** The call that is on at this moment. */
  const callAt = (run, t) => {
    const i = Math.min(run.calls.length - 1, Math.floor(t / CALL));
    return run.isEmpty || i < 0 || t >= run.calls.length * CALL ? null : { ...timesOf(i), tool: run.calls[i].tool };
  };
  const toolSpot = (i) => [TOOLS[i][0] * UNIT, TOOL_Y + 0.12 * UNIT, TOOLS[i][1] * UNIT];
  const arc = (from, to, s, high) => [mix(from[0], to[0], s), mix(from[1], to[1], s) + Math.sin(s * PI) * high, mix(from[2], to[2], s)];

  const placeCrew = (dt, opened, call) => {
    const glide = still ? 1 : 1 - Math.exp(-dt * 10);
    const { t, fade } = play;
    crew.place(now.partClock, now.lift, still);
    const own = ease(0.05, 0.4, opened);
    const left = 1 - smooth(0, 0.16, opened);
    crew.calls.forEach(({ mesh }) => {
      mesh.scale.multiplyScalar(left);
      mesh.visible = mesh.visible && left > 0.02;
    });
    const hang = 1 - smooth(0.02, 0.2, opened);
    legs.group.visible = hang > 0.01;
    legs.group.scale.y = Math.max(0.01, hang);
    crew.tools.forEach((tool, i) => {
      const isOn = call?.tool === i && t >= call.arrives && t < call.returns;
      glows[i] = mix(glows[i], isOn && fade === 1 ? 1 : 0, glide);
      lifts[i] = mix(lifts[i], i === hovered ? 1 : 0, glide);
      const busy = glows[i] * (still ? 0 : Math.sin(now.clock * 22) * 0.008);
      tool.position.y = mix(tool.position.y, TOOL_Y / UNIT + glows[i] * 0.14 + lifts[i] * 0.07 + busy, own);
      tool.rotation.y = glows[i] * (still ? 0 : Math.sin(now.clock * 9) * 0.05);
      rings[i].material.opacity = Math.max(glows[i], lifts[i] * 0.5);
      rings[i].visible = rings[i].material.opacity > 0.01 && opened > 0.5;
    });
    const isThinking = !play.run.isEmpty && fade === 1 && (call ? t < call.calls : t < play.run.calls.length * CALL + WRITE && !still);
    chip.group.position.y = isThinking && !still ? Math.sin(now.clock * 7) * 0.006 : 0;
    const comes = ease(0.3, 0.6, opened);
    lamps.visible = comes > 0.01;
    around.forEach(([x, z], i) => {
      const run = still ? 0 : (now.clock * 20 - i + LAMPS * 1000) % LAMPS;
      const lit = isThinking ? Math.max(0, 1 - run / 9) : 0;
      const shown = smooth(0, 1, clamp(comes * 2 - i / LAMPS));
      where.set(x, FLOOR + 0.06 * shown, z);
      size.set(Math.max(0.001, shown), Math.max(0.001, shown), Math.max(0.001, shown));
      lamps.setMatrixAt(i, cell.compose(where, flat, size));
      lamps.setColorAt(i, tint.copy(kit.palette.tones.mid[0]).lerp(kit.palette.accent, lit));
    });
    lamps.instanceMatrix.needsUpdate = true;
    lamps.instanceColor.needsUpdate = true;
  };

  const placeCall = (opened, call) => {
    const { run, t, fade } = play;
    const middle = [0, CHIP_TOP + 0.25, 0];
    head = [0, CHIP_TOP + 0.9, 0];
    beads.visible = false;
    if (call && t >= call.calls && t < call.arrives + 0.25) {
      const to = toolSpot(call.tool);
      beads.visible = opened > 0.9 && fade === 1;
      for (let i = 0; i < BEADS; i += 1) {
        const s = ease(0, 1, clamp((t - call.calls - i * 0.022) / GO));
        dummy.position.set(...arc(middle, to, s, 1.9));
        dummy.rotation.set(0, s * PI, 0);
        dummy.scale.setScalar(Math.max(0.001, (1 - i * 0.095) * smooth(0, 0.06, s) * (1 - smooth(0.93, 1, s))));
        dummy.updateMatrix();
        beads.setMatrixAt(i, dummy.matrix);
      }
      beads.instanceMatrix.needsUpdate = true;
    }
    if (call && t >= call.calls) {
      const [x, y, z] = toolSpot(call.tool);
      const s = t < call.returns ? ease(call.calls, call.arrives, t) : 1 - ease(call.returns, call.until, t);
      head = arc(middle, [x, y, z], s, 1.9);
      head[1] += 0.95;
    }
    // What a tool gives back goes onto the chip, and waits there for the next thought.
    slips.forEach((slip, i) => {
      const own = run.calls[i] && timesOf(i);
      const s = own ? ease(own.returns - 0.1, own.until, t) : 0;
      slip.visible = Boolean(own) && !run.isEmpty && t > own.returns - 0.1 && fade > 0.01 && opened > 0.9;
      if (!slip.visible) return;
      const end = [0, CHIP_TOP + 0.02 + i * 0.1, 0];
      const gone = ease(run.calls.length * CALL, run.calls.length * CALL + 0.45, t);
      slip.position.set(...arc(toolSpot(run.calls[i].tool), end, s, 1.7));
      slip.rotation.set(0, (1 - s) * PI * 0.5 + i * 0.12, 0);
      slip.scale.setScalar(Math.max(0.001, smooth(0, 0.12, s + 0.02) * fade * (1 - gone)));
    });
  };

  const placeBoard = (opened) => {
    const { run, t, fade } = play;
    const rise = spring(clamp((opened - 0.55) / 0.4));
    board.group.visible = opened > 0.55;
    board.group.scale.set(1, Math.max(0.01, rise), 1);
    const from = run.calls.length * CALL + 0.1;
    const written = run.isEmpty ? 1 : ease(from, from + WRITE * 0.7, t) * fade;
    cover.group.visible = written < 0.999;
    cover.group.scale.set(Math.max(0.001, BOARD[0] * (1 - written)), (BOARD[1] * 2) / 3 - 0.1, 1);
  };

  /** Above these is where their words go. */
  const spots = [...TOOLS.map(([x, z]) => [x * UNIT, TOOL_Y + 1.6, z * UNIT]), [0, CHIP_TOP + 0.6, 0]];
  const boxes = [
    ...TOOLS.map(([x, z]) => [x * UNIT, TOOL_Y, z * UNIT, 0.56 * UNIT, 0.12 * UNIT, 0.56 * UNIT]),
    [0, FLOOR, 0, CHIP * 0.66 * UNIT, CHIP_TOP - FLOOR, CHIP * 0.66 * UNIT],
  ];

  return stage.run(
    {
      update(dt) {
        play.tick(dt, now.opened > 0.9 || still);
        if (play.run !== printed && !play.run.isEmpty) {
          printed = play.run;
          kit.redraw(map);
        }
        const call = callAt(play.run, play.t);
        placeCrew(dt, now.opened, call);
        placeCall(now.opened, call);
        placeBoard(now.opened);
      },
      rehearseAt: 0.95,
      rehearse: () => [beads, cover.group, ...rings, ...slips].forEach((part) => (part.visible = true)),
      onLayout: () =>
        onLayout?.({
          opened: now.opened,
          names: TOOLS.map(([x, z]) => toScreen(x * UNIT, TOOL_Y + 1.5, z * UNIT)),
          tops: spots.map((spot) => toScreen(...spot)),
          head: toScreen(...head),
        }),
    },
    {
      /** @param {{task: string, answer: string, isDone: boolean, calls: {tool: number}[]}} run */
      perform: (run) => play.begin(run),
      setHovered(i) {
        hovered = i;
        stir();
        redrawIfIdle();
      },
      partAt: (x, y, spare) => boxAt(stage, boxes, x, y, spare),
    }
  );
}

/** What was asked above, and the answer below it. */
function drawBoard(c, [w, h], css, { task, answer, isDone }) {
  c.fillStyle = css.ink;
  c.fillRect(0, 0, w, h);
  const room = w - 0.8;
  if (!task) {
    say(c, "Give it a task.", 0.4, 0.4, { size: 0.5, weight: 700, color: css.soft });
    return;
  }
  say(c, task, 0.4, 0.38, { size: 0.36, color: css.soft, room, tall: 0.75 });
  c.fillStyle = isDone ? css.text : css.accent;
  c.fillRect(0.4, h / 3 + 0.18, 0.09, (h * 2) / 3 - 0.55);
  say(c, answer, 0.72, h / 3 + 0.16, { size: 0.5, weight: 700, color: css.text, room: room - 0.35, tall: (h * 2) / 3 - 0.5 });
}
