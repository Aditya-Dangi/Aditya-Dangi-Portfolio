import { BoxGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry } from "three";
import { nextFrame } from "../../../../lib/frames";
import { clamp, drop, ease, mix, overshoot, smooth, spring } from "../motion";
import { boxAt } from "../room/play";
import { createStage } from "../room/stage";
import { KEY, KEYS, LOCK, PLATE, buildKeypad, buildLeg, buildLock, buildPlate, drawDots, keyGeometry } from "../securityPart";

/**
 * The inside of the cube's "Security" part. The keys leave their pad and become
 * the barriers of three gates, and the lock goes to the door of a vault. A
 * request with its token has to get past all three to reach what is in there.
 *
 * Units: the part in the cube, UNIT times as large.
 */
const { PI } = Math;
const UNIT = 8;
const [WIDTH, FLOOR, DEPTH] = PLATE.map((side) => side * UNIT);

/** The way runs along x, through the gates. */
const WAY_Z = 0.45;
const START_X = -4.75;
const GATES = [-2.7, 0, 2.7];
const END_X = 4.7;
const GATE_H = 2.65;
/** The arm over the way, from its post at the back. */
const ARM = { back: -1.35, front: 0.98 };
const BAR = { side: 0.4, h: 1.3, gap: 0.74 };
const DATABASE = { x: GATES[1], z: 2.6, r: 0.62, h: 0.32, gap: 0.09 };
const VAULT = { x: 4.65, z: -2.1, w: 2.3, h: 2.15, d: 1.5 };
const DOOR = { w: 1.8, h: 1.72, d: 0.14 };
const TOKEN = { h: 1, d: 0.13, widths: [0.38, 0.74, 0.44], gap: 0.04 };
const PAGE = [1, 1.25, 0.05];
const DISC = { r: 0.25, h: 0.09 };

/** When things happen on the way, in seconds at a pace of 1. */
const DROP = 0.6;
const LEGS = [
  { to: GATES[0] - 1.3, from: 0.6, until: 1.25 },
  { to: GATES[1] - 1.3, from: 2.15, until: 3.05 },
  { to: GATES[2] - 1.3, from: 4.6, until: 5.5 },
  { to: END_X, from: 6.35, until: 7.3 },
];
const SCAN = [1.2, 1.95];
const LOOKUP = [3.05, 3.5, 3.95];
const MATCH = [5.45, 6.05];
/** When each gate has made up its mind. The last is the vault. */
const VERDICTS = [1.95, 4.35, 6.1];
const UNLOCK = 7.25;
const REPLY = [7.75, 8.5, 9.9];
const END = 10.4;
const SWAP_SECONDS = 0.2;
const PACE = 1.15;

/**
 * Made in pieces, a frame apart, so the page keeps moving meanwhile.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {object} options
 * @param {(layout: object) => void} options.onLayout where things are on the screen
 * @param {(passed: number) => void} options.onStep a gate has made up its mind
 * @param {() => void} options.onClosed
 */
export async function createSecurityScene(canvas, { light = false, still = false, onLayout, onStep, onClosed }) {
  const stage = await createStage(canvas, {
    unit: UNIT,
    floor: FLOOR,
    fit: [14.9, 13],
    middle: 0.57,
    turnLimit: 0.6,
    light,
    still,
    onClosed,
  });
  const { kit, root, at: now, stir, redrawIfIdle, toScreen } = stage;
  const { Part } = kit;

  /* ---- the part as it is in the cube ------------------------------------- */
  const plate = new Part(root);
  buildPlate(plate, UNIT);
  const dots = plate.decal("floor", WIDTH, DEPTH, 0, FLOOR, 0, (c, w, h, css) => drawDots(c, w, h, css, UNIT), 60);
  // Where the request goes.
  const route = plate.decal("floor", WIDTH, DEPTH, 0, FLOOR, 0, (c, w, h, css) => {
    const [cx, cz] = [w / 2, h / 2];
    c.strokeStyle = css.dim;
    c.lineWidth = 0.05;
    c.beginPath();
    c.roundRect(0.35, 0.35, w - 0.7, h - 0.7, 0.6);
    c.stroke();
    c.beginPath();
    c.roundRect(cx + START_X - 0.95, cz + WAY_Z - 0.6, 1.9, 1.2, 0.3);
    c.stroke();
    c.beginPath();
    c.arc(cx + DATABASE.x, cz + DATABASE.z, DATABASE.r + 0.26, 0, PI * 2);
    c.stroke();
    c.strokeStyle = css.accent;
    c.lineWidth = 0.07;
    c.setLineDash([0.24, 0.18]);
    c.beginPath();
    c.moveTo(cx + START_X + 1.1, cz + WAY_Z);
    c.lineTo(cx + END_X, cz + WAY_Z);
    c.lineTo(cx + END_X, cz + VAULT.z + VAULT.d / 2);
    c.moveTo(cx + GATES[1] - 1.3, cz + WAY_Z);
    c.lineTo(cx + GATES[1] - 1.3, cz + DATABASE.z);
    c.lineTo(cx + GATES[1] - DATABASE.r - 0.3, cz + DATABASE.z);
    c.stroke();
  }, 75);
  plate.done();
  const pad = new Part(root);
  buildKeypad(pad, UNIT, 0);
  pad.done();
  const leg = new Part(root);
  buildLeg(leg, UNIT);
  leg.done();

  await nextFrame();

  /* ---- the keys, which become the barriers ------------------------------- */
  const bars = new InstancedMesh(keyGeometry(UNIT), kit.dress(new MeshLambertMaterial()), KEYS.length);
  bars.instanceMatrix.setUsage(DynamicDrawUsage);
  bars.castShadow = true;
  bars.receiveShadow = true;
  bars.frustumCulled = false;
  root.add(bars);
  const barColor = new Color();
  KEYS.forEach((_, i) => bars.setColorAt(i, barColor));

  /* ---- the gates --------------------------------------------------------- */
  const gates = GATES.map((x, k) => {
    const group = new Group();
    group.position.set(x, FLOOR, WAY_Z);
    root.add(group);
    const posts = new Part(group);
    // Only at the back, so the token stays in view.
    posts.box("base", 0.5, GATE_H, 0.5, 0, 0, ARM.back);
    posts.box("raised", 0.74, 0.16, 0.74, 0, 0, ARM.back);
    posts.done();
    const beam = new Part(group);
    const [length, middle] = [ARM.front - ARM.back + 0.25, (ARM.front + ARM.back - 0.25) / 2];
    beam.box("raised", 0.46, 0.34, length, 0, 0, middle);
    beam.decal("right", length, 0.34, 0.23, 0.17, middle, (c, w, h, css) => {
      for (let i = 0; i < 8; i += 1) {
        c.fillStyle = i % 4 === k ? css.accent : css.dim;
        c.fillRect(0.45 + i * 0.25, 0.13, 0.14, 0.08);
      }
    }, 150);
    beam.done();
    const lamp = new Mesh(new BoxGeometry(0.47, 0.16, 0.3), kit.dress(new MeshBasicMaterial()));
    lamp.position.set(0, 0.17, ARM.front - 0.14);
    beam.group.add(lamp);
    return { posts: posts.group, beam: beam.group, lamp, glow: 0, refusal: 0 };
  });
  /** How much of a role the last gate asks for, on its beam. */
  const needs = [0, 1, 2].map((i) => {
    const mesh = new Mesh(new BoxGeometry(0.36, 0.05, 0.36), kit.accentMaterial());
    mesh.position.set(0, 0.35, (i - 1) * 0.6 - 0.25);
    gates[2].beam.add(mesh);
    return mesh;
  });
  /** What reads the token: a sheet of light from the first gate. */
  const sheet = new Mesh(
    new PlaneGeometry(2.3, GATE_H),
    kit.accentMaterial({ transparent: true, opacity: 0, depthWrite: false, side: 2 })
  );
  sheet.rotation.y = PI / 2;
  root.add(sheet);

  await nextFrame();

  /* ---- the database, and the roles it knows ------------------------------ */
  const database = new Part(root, DATABASE.x, FLOOR, DATABASE.z);
  database.stack(["base", "raised"], DATABASE.r, DATABASE.h, 0, 0, 0, DATABASE.gap);
  database.done();
  const lidded = new Part(root, DATABASE.x, FLOOR, DATABASE.z);
  lidded.drum("accent", DATABASE.r, DATABASE.h, 0, 0, 0);
  lidded.done();
  const question = new Mesh(new BoxGeometry(0.22, 0.22, 0.22), kit.accentMaterial());
  root.add(question);
  const discs = [0, 1, 2].map(() => {
    const disc = new Part(root);
    disc.drum("paper", DISC.r, DISC.h, 0, 0, 0);
    return disc.done().group;
  });

  /* ---- the vault --------------------------------------------------------- */
  const vault = new Part(root, VAULT.x, FLOOR, VAULT.z);
  const front = VAULT.d / 2;
  vault.box("base", VAULT.w, VAULT.h, VAULT.d, 0, 0, 0);
  vault.box("raised", VAULT.w + 0.14, 0.14, VAULT.d + 0.14, 0, VAULT.h, 0);
  vault.decal("left", DOOR.w, DOOR.h, 0, 0.12 + DOOR.h / 2, front, (c, w, h, css) => {
    c.fillStyle = css.ink;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = css.accent;
    c.lineWidth = 0.05;
    c.strokeRect(0.1, 0.1, w - 0.2, h - 0.2);
  }, 150);
  vault.decal("right", VAULT.d, VAULT.h, VAULT.w / 2, VAULT.h / 2, 0, (c, w, h, css) => {
    for (let i = 0; i < 5; i += 1) {
      c.fillStyle = i === 1 ? css.accent : css.dim;
      c.fillRect(0.3, 0.4 + i * 0.3, w - 0.6 - (i % 2) * 0.3, 0.07);
    }
  }, 150);
  vault.done();
  /** It turns on its right edge. */
  const hinge = { x: VAULT.x + DOOR.w / 2, z: VAULT.z + front };
  const door = new Part(root, hinge.x, FLOOR, hinge.z);
  door.box("mid", DOOR.w, DOOR.h, DOOR.d, -DOOR.w / 2, 0.12, DOOR.d / 2);
  door.ink([-DOOR.w + 0.16, 0.28, DOOR.d + 0.01, -0.16, 0.28, DOOR.d + 0.01, -0.16, 0.28, DOOR.d + 0.01, -0.16, DOOR.h - 0.04, DOOR.d + 0.01, -0.16, DOOR.h - 0.04, DOOR.d + 0.01, -DOOR.w + 0.16, DOOR.h - 0.04, DOOR.d + 0.01, -DOOR.w + 0.16, DOOR.h - 0.04, DOOR.d + 0.01, -DOOR.w + 0.16, 0.28, DOOR.d + 0.01], "mid");
  door.done();
  const lock = new Group();
  root.add(lock);
  const body = new Part(lock);
  const shackle = new Part(lock);
  buildLock(body, shackle, UNIT);
  body.done();
  shackle.done();

  await nextFrame();

  /* ---- the token, in its three parts, and what comes back ---------------- */
  const token = new Group();
  root.add(token);
  const wide = TOKEN.widths.reduce((sum, width) => sum + width, TOKEN.gap * 2);
  let edge = -wide / 2;
  const faces = [
    (c, w, h, css) => {
      c.fillStyle = css.text;
      [0.18, 0.14, 0.18].forEach((length, i) => c.fillRect(0.09, 0.3 + i * 0.16, length, 0.06));
    },
    (c, w, h, css) => {
      c.fillStyle = css.onPaper;
      c.beginPath();
      c.arc(w / 2, 0.27, 0.11, 0, PI * 2);
      c.fill();
      c.beginPath();
      c.arc(w / 2, 0.6, 0.19, PI, 0);
      c.fill();
      c.fillStyle = css.soft;
      c.fillRect(0.14, 0.7, w - 0.28, 0.055);
      c.fillRect(0.14, 0.82, w - 0.4, 0.055);
    },
    (c, w, h, css) => {
      c.strokeStyle = css.onAccent;
      c.lineWidth = 0.05;
      c.beginPath();
      c.arc(w / 2, 0.36, 0.12, 0, PI * 2);
      c.moveTo(w / 2 - 0.06, 0.46);
      c.lineTo(w / 2 - 0.1, 0.72);
      c.lineTo(w / 2, 0.64);
      c.lineTo(w / 2 + 0.1, 0.72);
      c.lineTo(w / 2 + 0.06, 0.46);
      c.stroke();
    },
  ];
  const pieces = ["mid", "paper", "accent"].map((tone, i) => {
    const width = TOKEN.widths[i];
    const piece = new Part(token, edge + width / 2, 0, 0);
    edge += width + TOKEN.gap;
    piece.box(tone, width, TOKEN.h, TOKEN.d, 0, 0, 0);
    piece.decal("left", width, TOKEN.h, 0, TOKEN.h / 2, TOKEN.d / 2, faces[i], 200);
    return piece.done().group;
  });

  const row = (c, css, y, length, mark) => {
    c.fillStyle = css[mark];
    c.fillRect(0.14, y, 0.1, 0.1);
    c.fillStyle = css.soft;
    c.fillRect(0.3, y + 0.025, length, 0.05);
    c.fillRect(0.74, y + 0.025, 0.13, 0.05);
  };
  const replies = [
    (c, w, h, css) => {
      c.fillStyle = css.onPaper;
      c.fillRect(0.14, 0.14, 0.42, 0.08);
      [0.3, 0.24, 0.34, 0.2, 0.28].forEach((length, i) => row(c, css, 0.34 + i * 0.16, length, i === 2 ? "accent" : "dim"));
    },
    (c, w, h, css) => {
      c.strokeStyle = css.accent;
      c.lineWidth = 0.1;
      c.beginPath();
      c.moveTo(0.28, 0.5);
      c.lineTo(0.44, 0.67);
      c.lineTo(0.74, 0.3);
      c.stroke();
      c.fillStyle = css.soft;
      c.fillRect(0.2, 0.88, 0.6, 0.05);
      c.fillRect(0.3, 1, 0.4, 0.05);
    },
    (c, w, h, css) => {
      c.strokeStyle = css.onPaper;
      c.lineWidth = 0.045;
      c.strokeRect(0.17, 0.3, 0.66, 0.46);
      c.beginPath();
      c.moveTo(0.17, 0.3);
      c.lineTo(0.5, 0.57);
      c.lineTo(0.83, 0.3);
      c.stroke();
      c.fillStyle = css.accent;
      c.fillRect(0.3, 0.92, 0.4, 0.09);
    },
  ].map((draw) =>
    kit.texture(PAGE[0], PAGE[1], (c, w, h, css) => {
      c.fillStyle = css.paper;
      c.fillRect(0, 0, w, h);
      draw(c, w, h, css);
    }, 200)
  );
  const page = new Part(root);
  page.box("paper", ...PAGE, 0, 0, 0);
  page.done();
  // One for each reply, all there from the start, so none has to be sent to the graphics card later.
  const printed = replies.map((map) => {
    const mesh = new Mesh(new PlaneGeometry(PAGE[0], PAGE[1]), kit.dress(new MeshBasicMaterial({ map })));
    mesh.position.set(0, PAGE[1] / 2, PAGE[2] / 2 + 0.006);
    page.group.add(mesh);
    return mesh;
  });

  await nextFrame();

  /* ---- state ------------------------------------------------------------- */
  const waiting = { stop: 0, has: 1, needs: 1, reply: 0, isForged: false, isGoing: false };
  /** What is under way, and how long already. */
  let run = { ...waiting, t: 0 };
  /** What comes next, once the last one has gone. */
  let next = null;
  let fade = 1;
  let told = 0;
  let hovered = -1;
  let shift = 0;
  let asked = 1;

  const FAR = LEGS[3].to;
  const alongWay = (t) => {
    let x = START_X;
    LEGS.forEach(({ to, from, until }, leg) => {
      if (run.stop && leg >= run.stop) return;
      x += (to - (leg ? LEGS[leg - 1].to : START_X)) * ease(from, until, t);
    });
    return x;
  };
  /** When it is over, for good or bad. */
  const endOf = () => (run.stop ? VERDICTS[run.stop - 1] + 1.1 : END);

  const dummy = new Object3D();
  const placeBars = (opened) => {
    KEYS.forEach(({ at, tone, column, row }, i) => {
      const delay = column * 0.03 + row * 0.012;
      const go = ease(0.14 + delay, 0.5 + delay, opened);
      const grown = smooth(0.52 + delay, 0.6 + delay, opened) * ease(0.56 + delay, 0.78 + delay, opened);
      const gate = gates[column];
      // Closed, except for who has been let through.
      const isLet = run.isGoing && (!run.stop || column + 1 < run.stop);
      const verdict = VERDICTS[column];
      const past = LEGS[column + 1].until - 0.05;
      const sunk = isLet ? ease(verdict, verdict + 0.34, run.t) * (1 - ease(past, past + 0.4, run.t)) : 0;
      const height = mix(KEY.h * UNIT, mix(BAR.h, 0.04, sunk), grown) + gate.refusal * 0.22;
      const side = mix(1, BAR.side / (KEY.side * UNIT), ease(0.3 + delay, 0.55 + delay, opened));
      dummy.position.set(
        mix(at[0] * UNIT, GATES[column], go),
        mix(at[1] * UNIT, FLOOR, go) + Math.sin(go * PI) * 0.6,
        mix(at[2] * UNIT, WAY_Z + (row - 1) * BAR.gap, go)
      );
      dummy.rotation.set(0, go * PI, 0);
      dummy.scale.set(side, height / (KEY.h * UNIT), side);
      dummy.updateMatrix();
      bars.setMatrixAt(i, dummy.matrix);
      barColor.copy(kit.fills[tone].color).lerp(kit.fills.mid.color, go).lerp(kit.palette.accent, gate.refusal);
      bars.setColorAt(i, barColor);
    });
    bars.instanceMatrix.needsUpdate = true;
    bars.instanceColor.needsUpdate = true;
  };

  const lampColor = new Color();
  const placeGates = (dt, opened) => {
    const glide = still ? 1 : 1 - Math.exp(-dt * 11);
    gates.forEach((gate, k) => {
      const risen = drop(0.44 + k * 0.05, 0.72 + k * 0.05, opened);
      const { posts, beam, lamp } = gate;
      posts.visible = risen > 0.01;
      beam.visible = posts.visible;
      posts.scale.y = Math.max(0.01, risen);
      beam.position.y = GATE_H * risen;
      const isRefused = run.isGoing && run.stop === k + 1 && run.t >= VERDICTS[k];
      const isPassed = run.isGoing && (!run.stop || k + 1 < run.stop) && run.t >= VERDICTS[k];
      gate.refusal = mix(gate.refusal, isRefused ? 1 : 0, glide);
      gate.glow = mix(gate.glow, isPassed || hovered === k ? 1 : 0, glide);
      lampColor.copy(kit.palette.tones.mid[0]).lerp(kit.palette.tones.paper[0], gate.glow).lerp(kit.palette.accent, gate.refusal);
      lamp.material.color.copy(lampColor);
    });
    asked = mix(asked, run.needs, glide);
    needs.forEach((mesh, i) => {
      const shown = clamp(asked - i);
      // What is still missing keeps blinking.
      const isMissing = run.stop === 3 && run.t > VERDICTS[2] && i >= run.has && i < run.needs;
      const blink = isMissing && !still ? 1 + Math.sin(run.t * 9) * 0.18 : 1;
      mesh.visible = shown > 0.02;
      mesh.scale.set(shown * blink, isMissing ? 2.2 : 1, shown * blink);
    });
  };

  const placeRest = (opened) => {
    const sink = ease(0.3, 0.5, opened);
    pad.group.position.y = FLOOR - sink * 0.6;
    pad.group.visible = sink < 0.99;
    const left = 1 - smooth(0.02, 0.18, opened);
    leg.group.visible = left > 0.01;
    leg.group.scale.y = Math.max(0.01, left);
    dots.visible = left > 0.01;
    dots.material.opacity = left;
    const drawn = smooth(0.5, 0.8, opened);
    route.visible = drawn > 0.01;
    route.material.opacity = drawn;

    // The outlines of round things belong to one angle, so these turn along.
    const along = now.azimuth - PI / 4;
    const t = run.isGoing ? run.t : 0;
    const grown = drop(0.5, 0.78, opened);
    const isAsked = run.isGoing && run.stop !== 1;
    const lift = isAsked ? smooth(LOOKUP[1] - 0.15, LOOKUP[1] + 0.1, t) * (1 - smooth(LOOKUP[2], LOOKUP[2] + 0.3, t)) : 0;
    const stackTop = 2 * (DATABASE.h + DATABASE.gap);
    database.group.visible = grown > 0.01;
    lidded.group.visible = grown > 0.01;
    database.group.scale.y = Math.max(0.01, grown);
    lidded.group.scale.y = Math.max(0.01, grown);
    lidded.group.position.y = FLOOR + stackTop * grown + lift * 0.34;
    database.group.rotation.y = along;
    lidded.group.rotation.y = along;

    // The vault comes up, and the lock flies to its door.
    const rise = drop(0.4, 0.68, opened);
    vault.group.visible = rise > 0.01;
    vault.group.scale.y = Math.max(0.01, rise);
    const settled = smooth(0.85, 0.97, opened);
    const unlocked = run.isGoing && !run.stop ? settled : 0;
    const swing = unlocked * ease(UNLOCK + 0.25, UNLOCK + 0.85, t) * (1 - ease(REPLY[2] - 0.5, REPLY[2] + 0.2, t));
    const angle = swing * 1.75;
    door.group.visible = rise > 0.01;
    door.group.scale.y = Math.max(0.01, rise);
    door.group.rotation.y = angle;
    // Up first, so the keys pass under it.
    const lifted = ease(0.05, 0.26, opened) * (1 - ease(0.44, 0.68, opened));
    const fly = ease(0.14, 0.66, opened);
    const size = mix(1, 0.34, fly);
    const thick = DOOR.d + (LOCK.thick * UNIT * size) / 2;
    const [offX, offZ] = [-DOOR.w / 2, thick];
    lock.position.set(
      mix(LOCK.at[0] * UNIT, hinge.x + Math.cos(angle) * offX + Math.sin(angle) * offZ, fly),
      mix(LOCK.at[1] * UNIT, FLOOR + 0.12 + DOOR.h * 0.44, fly) + lifted * 2.9,
      mix(LOCK.at[2] * UNIT, hinge.z - Math.sin(angle) * offX + Math.cos(angle) * offZ, fly)
    );
    lock.rotation.set((-PI / 2) * (1 - fly), angle + Math.sin(fly * PI) * 0.5, 0);
    lock.scale.setScalar(size);
    const pop = unlocked * overshoot((t - UNLOCK) / 0.3) * (1 - ease(REPLY[2] + 0.1, REPLY[2] + 0.35, t)) * (t > UNLOCK ? 1 : 0);
    shackle.group.position.y = pop * 0.5;
    shackle.group.rotation.y = pop * 0.45;
  };

  /** Where the token is, and where the page that comes back. Their heads carry the answer. */
  const head = [0, 0, 0];
  const placeToken = (dt, opened) => {
    const { t, stop } = run;
    const there = smooth(0.84, 0.97, opened) * fade;
    const bob = Math.sin(now.clock * 1.6) * 0.045;
    // Stopped short: it bumps into the bars and comes to rest a little before them.
    const since = stop ? t - VERDICTS[stop - 1] : -1;
    const hit = since > 0 ? Math.sin(clamp(since / 0.24) * PI) * 0.34 - spring(clamp((since - 0.18) / 0.8)) * 0.3 : 0;
    const x = alongWay(t) + hit;
    const landed = drop(0, DROP, t);
    const gone = stop ? 0 : smooth(REPLY[1] - 0.25, REPLY[1] + 0.15, t);
    const y = FLOOR + 0.16 + (1 - landed) * 3.2 + bob;
    token.visible = there * (1 - gone) > 0.01;
    token.position.set(x, y, WAY_Z);
    token.scale.setScalar(Math.max(0.001, there * (1 - gone) * smooth(0, 0.16, t)));
    token.rotation.z = since > 0 ? -Math.sin(clamp(since / 0.5) * PI) * 0.14 : 0;

    // A changed payload stands out from the two parts that were signed with it.
    shift = mix(shift, run.isForged ? 1 : 0, still ? 1 : 1 - Math.exp(-dt * 9));
    const caught = run.isForged && stop === 1 && since > 0 ? spring(clamp(since / 0.7)) : 0;
    pieces[1].position.y = shift * 0.13 + caught * 0.42;
    pieces[1].rotation.z = shift * 0.07 + caught * 0.16;

    // The sheet of light goes over it and back.
    const scan = clamp((t - SCAN[0]) / (SCAN[1] - SCAN[0]));
    const isScanning = run.isGoing && scan > 0 && scan < 1;
    sheet.visible = isScanning && there > 0.5;
    sheet.material.opacity = Math.sin(scan * PI) * 0.34;
    sheet.position.set(GATES[0] - 0.3 - Math.sin(scan * PI) * 2, FLOOR + GATE_H / 2, WAY_Z);

    // The question to the database, and what it says.
    const ask = clamp((t - LOOKUP[0]) / (LOOKUP[1] - LOOKUP[0]));
    const from = LEGS[1].to;
    const top = FLOOR + 3 * (DATABASE.h + DATABASE.gap);
    question.visible = run.isGoing && stop !== 1 && ask > 0 && ask < 1 && there > 0.5;
    const s = smooth(0, 1, ask);
    question.position.set(mix(from, DATABASE.x, s), mix(y + TOKEN.h, top, s) + Math.sin(s * PI) * 1.1, mix(WAY_Z, DATABASE.z, s));
    question.rotation.set(s * PI, s * PI, 0);
    discs.forEach((disc, i) => {
      const comes = i < run.has && run.isGoing && stop !== 1 && stop !== 2;
      const start = LOOKUP[1] + i * 0.12;
      const up = comes ? ease(start, start + 0.55, t) : 0;
      // At the last gate each one takes its place on the beam.
      const sits = comes && i < run.needs ? ease(MATCH[0] + i * 0.1 - 0.1, MATCH[0] + i * 0.1 + 0.32, t) : 0;
      const leaves = sits ? 0 : gone;
      const over = y + TOKEN.h + 0.24 + i * (DISC.h + 0.07);
      disc.visible = up > 0.02 && there > 0.02 && leaves < 0.98;
      disc.position.set(
        mix(mix(DATABASE.x, x, up), GATES[2], sits),
        mix(mix(top, over, up) + Math.sin(up * PI) * 0.9, FLOOR + GATE_H + 0.4, sits) + Math.sin(sits * PI) * 0.6,
        mix(mix(DATABASE.z, WAY_Z, up), WAY_Z + (i - 1) * 0.6 - 0.25, sits)
      );
      disc.scale.setScalar(Math.max(0.001, smooth(0, 0.3, up) * there * (1 - leaves)));
      disc.rotation.y = now.azimuth - PI / 4;
    });

    // What was asked for comes out of the vault, and over the gates back to the start.
    const out = stop || !run.isGoing ? 0 : ease(REPLY[0], REPLY[1], t);
    const back = stop || !run.isGoing ? 0 : ease(REPLY[1], REPLY[2], t);
    page.group.visible = out > 0.01 && there > 0.02;
    page.group.position.set(
      mix(FAR, START_X, back),
      FLOOR + 0.2 + Math.sin(back * PI) * 3.4 + out * 0.1 + bob * back,
      mix(mix(VAULT.z + front + 0.2, WAY_Z + 0.16, out), WAY_Z, back)
    );
    page.group.rotation.z = -Math.sin(back * PI) * 0.16;
    page.group.scale.setScalar(Math.max(0.001, smooth(0, 0.4, out) * there));
    printed.forEach((mesh, i) => {
      mesh.visible = i === run.reply;
    });
    if (back > 0) head.splice(0, 3, page.group.position.x, page.group.position.y + PAGE[1] + 0.2, page.group.position.z);
    else head.splice(0, 3, x, y + TOKEN.h + (stop === 3 ? 0.9 : 0.3) + caught * 0.5, WAY_Z);
  };

  const update = (dt) => {
    if (next) {
      fade = still ? 0 : Math.max(0, fade - dt / SWAP_SECONDS);
      if (fade === 0) {
        run = { ...next, t: 0 };
        next = null;
        shift = run.isForged ? 1 : 0;
        told = 0;
      }
    } else {
      fade = still ? 1 : Math.min(1, fade + dt / SWAP_SECONDS);
    }
    // It waits on its place until it is sent.
    const until = run.isGoing ? endOf() : DROP;
    const isMoving = run.t < until || next;
    if (now.opened > 0.9 || still) run.t = still ? until : Math.min(until, run.t + dt * PACE);
    if (isMoving) stir(200);
    if (run.isGoing && !next) {
      const last = run.stop || 3;
      while (told < last && run.t >= VERDICTS[told]) {
        told += 1;
        onStep?.(told);
      }
      // The reply itself is only there once it has come back.
      if (told === 3 && !run.stop && run.t >= REPLY[2] - 0.1) {
        told = 4;
        onStep?.(told);
      }
    }
    const { opened } = now;
    placeGates(dt, opened);
    placeBars(opened);
    placeRest(opened);
    placeToken(dt, opened);
  };

  /** Starts again from the beginning, or goes on from there when it is waiting already. */
  const begin = (wanted) => {
    const isWaiting = !run.isGoing && !next;
    if (isWaiting) Object.assign(run, wanted);
    else next = { ...wanted };
    told = 0;
    stir(1200);
    redrawIfIdle();
  };

  const names = [
    ...GATES.map((x) => [x, FLOOR + GATE_H + 0.5, WAY_Z + ARM.back]),
    [DATABASE.x, FLOOR + 1.6, DATABASE.z],
    [VAULT.x, FLOOR + VAULT.h + 0.4, VAULT.z],
  ];
  /** What can be pointed at. */
  const boxes = [
    ...GATES.map((x) => [x, FLOOR, WAY_Z + (ARM.back + ARM.front) / 2, 0.6, GATE_H + 0.3, ARM.front - ARM.back + 0.5]),
    [DATABASE.x, FLOOR, DATABASE.z, DATABASE.r * 1.7, (DATABASE.h + DATABASE.gap) * 3, DATABASE.r * 1.7],
    [VAULT.x, FLOOR, VAULT.z, VAULT.w, VAULT.h + 0.25, VAULT.d + 0.1],
  ];

  return stage.run(
    {
      update,
      rehearseAt: 0.9,
      rehearse: () => [token, page.group, question, sheet, ...printed, ...discs, ...needs].forEach((part) => (part.visible = true)),
      onLayout: () =>
        onLayout?.({
          opened: now.opened,
          names: names.map((name) => toScreen(...name)),
          head: toScreen(...head),
        }),
    },
    {
      /** Puts a token on its place, without sending it. */
      wait: (wanted) => begin({ ...waiting, ...wanted, isGoing: false }),
      /**
       * @param {object} wanted
       * @param {number} wanted.stop the gate that refuses it, 0 for none
       * @param {number} wanted.has how high the role of the account is
       * @param {number} wanted.needs how high it has to be
       * @param {number} wanted.reply which page comes back
       * @param {boolean} wanted.isForged
       */
      send: (wanted) => begin({ ...waiting, ...wanted, isGoing: true }),
      setHovered(i) {
        hovered = i;
        stir();
        redrawIfIdle();
      },
      spotAt: (x, y, spare) => boxAt(stage, boxes, x, y, spare),
    }
  );
}
