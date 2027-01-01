import { BoxGeometry, DynamicDrawUsage, Group, InstancedMesh, Mesh, Object3D } from "three";
import { createBreather, nextFrame } from "../../../../lib/frames";
import { write } from "../kit";
import { clamp, drop, ease, mix, smooth, spring } from "../motion";
import { outlineAt } from "../room/play";
import { createStage } from "../room/stage";
import { createStrips } from "../room/strips";
import { SCREEN, buildFoot, buildKeyboard, buildScreen, createWriting } from "../uiPart";
import { AREAS, DRAW, WHOLE } from "./screens";
import { READS, SIGNALS } from "./workspace";

/**
 * The inside of the cube's "Angular" part. The screen comes apart into its
 * components, and the keys in front of it are the signals they read: from one
 * that changes, a light goes to everything that has to be drawn again.
 *
 * Units: the part in the cube, UNIT times as large.
 */
const { PI } = Math;
const UNIT = 5;
const GROUND = [12.4, 0.58, 12.6];
/** How far forward each component comes, and where the screen goes. */
const DEPTHS = [-4.85, -3.05, -1.05, 1.15];
const FACE_Y = 0.93 * UNIT + WHOLE[1] / 2;
const THICK = 0.16;
/** The signals, in two rows where the keyboard was. */
const KEY = [1.12, 0.34, 2.62];
const KEYS = SIGNALS.map((_, i) => [3.35 + Math.floor(i / 4) * 1.42, 4.35 - (i % 4) * 2.9]);
const KEY_TOP = GROUND[1] + KEY[1];
const MOST_PULSES = 12;
const BEADS = 5;
const PULSE = 0.55;

export async function createAngularScene(canvas, { workspace, light = false, still = false, onLayout, onDrawn, onClosed }) {
  const stage = await createStage(canvas, {
    unit: UNIT,
    floor: GROUND[1],
    fit: [19, 18.8],
    middle: 0.655,
    turnLimit: 0.55,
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
  const foot = new Part(shell);
  buildFoot(foot);
  foot.done();
  await breathe();
  const screen = new Part(shell);
  const before = buildScreen(screen);
  screen.done();
  await breathe();
  const writing = createWriting(kit, screen.group);
  const keyboard = new Part(shell);
  buildKeyboard(keyboard);
  keyboard.done();
  await breathe();

  const ground = new Part(root);
  ground.slab("raised", ...GROUND, 0.6, 0, 0, 0);
  ground.done();
  await nextFrame();

  /* ---- the components ----------------------------------------------------- */
  const panels = [];
  for (const [i, [left, top, w, h]] of AREAS.entries()) {
    const map = kit.texture(w, h, (c, wide, tall, css) => DRAW[i](c, [wide, tall], css, workspace.shown[i]), light ? 75 : i ? 120 : 90);
    const holder = new Group();
    // A strip looks along z, and the screen along x.
    holder.rotation.y = PI / 2;
    root.add(holder);
    const [sheet] = createStrips(kit, holder, { count: 1, map, thick: i ? THICK : 0.04 });
    sheet.show(0, 0, 1, 1);
    sheet.group.scale.set(w, h, 1);
    const frame = new Mesh(
      new BoxGeometry(w + 0.28, h + 0.28, 0.05).translate(0, h / 2, i ? -0.06 : 0),
      kit.accentMaterial({ transparent: true, opacity: 0 })
    );
    holder.add(frame);
    panels.push({ holder, map, frame, w, h, y: FACE_Y - top - h, z: WHOLE[0] / 2 - left - w / 2, glow: 0, lift: 0, there: 1, due: 0 });
    await nextFrame();
  }

  /* ---- the signals --------------------------------------------------------- */
  const keys = [];
  for (const [i, [x, z]] of KEYS.entries()) {
    const part = new Part(root, x, GROUND[1], z);
    part.slab("mid", KEY[0], KEY[1], KEY[2], 0.12, 0, 0, 0);
    const size = Math.min(0.34, 4.3 / SIGNALS[i].length);
    // `top` is as wide as the key is deep.
    part.decal("top", KEY[2], KEY[0], 0, KEY[1], 0, (c, w, h, css) => write(c, SIGNALS[i], w / 2, h / 2, size, css.text), 90);
    const lit = part.decal("top", KEY[2], KEY[0], 0, KEY[1] + 0.01, 0, (c, w, h, css) => {
      c.fillStyle = css.accent;
      c.beginPath();
      c.roundRect(0, 0, w, h, 0.12);
      c.fill();
      write(c, SIGNALS[i], w / 2, h / 2, size, css.onAccent);
    }, 90);
    part.done();
    keys.push({ group: part.group, lit, glow: 0, lift: 0 });
    await breathe();
  }
  const beads = new InstancedMesh(new BoxGeometry(0.17, 0.17, 0.17), kit.accentMaterial(), MOST_PULSES * BEADS);
  beads.instanceMatrix.setUsage(DynamicDrawUsage);
  beads.frustumCulled = false;
  root.add(beads);

  await nextFrame();

  /* ---- state --------------------------------------------------------------- */
  let queue = [];
  let pulses = [];
  let wasOpen = true;
  let hovered = -1;
  let outlines = [];
  let tops = [];
  const dummy = new Object3D();

  const take = ({ act }) => {
    const { changed, drawn } = act();
    changed.forEach((i) => (keys[i].glow = 1));
    drawn.forEach((panel) => {
      panels[panel].due = still ? 0 : PULSE;
      READS[panel]
        .filter((i) => changed.includes(i))
        .forEach((i) => pulses.length < MOST_PULSES && pulses.push({ from: i, to: panel, t: 0 }));
      if (still) arrive(panel);
    });
    onDrawn?.({ changed, drawn });
  };
  const arrive = (i) => {
    kit.redraw(panels[i].map);
    panels[i].glow = 1;
  };
  const tick = (dt) => {
    if (queue.length) {
      queue[0].wait -= dt;
      while (queue.length && (still || queue[0].wait <= 0)) take(queue.shift());
    }
    pulses = pulses.filter((pulse) => (pulse.t += dt / PULSE) < 1 && !still);
    panels.forEach((panel, i) => {
      if (panel.due > 0) {
        panel.due -= dt;
        if (panel.due <= 0) arrive(i);
      }
      panel.glow = still ? 0 : Math.max(0, panel.glow - dt / 0.9);
    });
    keys.forEach((key) => (key.glow = still ? 0 : Math.max(0, key.glow - dt / 1.3)));
    if (queue.length || pulses.length || [...panels, ...keys].some(({ glow, due }) => glow > 0 || due > 0)) stir(200);
  };

  const placeShell = (opened) => {
    const back = ease(0.1, 0.55, opened);
    screen.group.position.x = (back * (DEPTHS[0] - (SCREEN.x + SCREEN.thick / 2) * UNIT - 0.06)) / UNIT;
    const left = 1 - smooth(0.02, 0.2, opened);
    writing.place(now.partClock, still, left);
    before.visible = opened < 0.42;
    before.material.opacity = 1 - smooth(0.25, 0.4, opened);
    const sunk = 1 - ease(0.06, 0.3, opened);
    keyboard.group.visible = sunk > 0.02;
    keyboard.group.scale.y = Math.max(0.02, sunk);
    keyboard.group.position.y = (1 - sunk) * 0.1;
    const wide = ease(0.12, 0.55, opened);
    ground.group.visible = opened > 0.12;
    ground.group.scale.set(mix(0.5, 1, wide), 1, mix(0.9, 1, wide));
  };

  const placePanels = (dt, opened) => {
    const glide = still ? 1 : 1 - Math.exp(-dt * 11);
    outlines = [];
    tops = [];
    const screenX = (SCREEN.x + SCREEN.thick / 2) * UNIT + screen.group.position.x * UNIT;
    panels.forEach((panel, i) => {
      const { holder, frame, w, h, y, z } = panel;
      const out = i ? spring(clamp((opened - 0.46 - i * 0.05) / 0.38)) : 0;
      const isShown = i !== 1 || workspace.isOpen;
      panel.there = mix(panel.there, isShown || !now.wanted ? 1 : 0, still ? 1 : 1 - Math.exp(-dt * 8));
      if (Math.abs(panel.there - Number(isShown)) > 0.004) stir(200);
      panel.lift = mix(panel.lift, hovered === i ? 1 : 0, glide);
      holder.visible = opened > 0.22 && panel.there > 0.02;
      const shown = smooth(0.22, 0.42, opened);
      // They are on the screen first, and come out of it one after the other.
      const x = mix(screenX + 0.05 + i * 0.01, DEPTHS[i], out) + panel.lift * 0.35 * (i ? 1 : 0);
      holder.position.set(x - (1 - panel.there) * 1.6, y, z + ((1 - panel.there) * w) / 2);
      holder.scale.set(Math.max(0.001, panel.there), Math.max(0.001, i ? Math.min(1, shown * 1.02) : 1), Math.max(0.01, i ? Math.min(1, out * 3) : 1));
      const glow = Math.min(1, panel.glow * 1.6);
      frame.visible = glow > 0.01;
      frame.material.opacity = glow;
      const isThere = opened === 1 && isShown;
      const corner = (side, up) => toScreen(DEPTHS[i] + THICK / 2, y + up * h, z - (side * w) / 2);
      outlines.push(isThere ? [corner(-1, 0), corner(1, 0), corner(1, 1), corner(-1, 1)] : null);
      tops.push(toScreen(DEPTHS[i], y + h + 0.1, z + (i ? 0 : w / 2 - 1.4)));
    });
  };

  const placeKeys = (dt, opened) => {
    const glide = still ? 1 : 1 - Math.exp(-dt * 11);
    keys.forEach((key, i) => {
      const [x, z] = KEYS[i];
      const comes = drop(0.6 + (i % 4) * 0.03 + Math.floor(i / 4) * 0.04, 0.84 + (i % 4) * 0.03 + Math.floor(i / 4) * 0.04, opened);
      const isOn = hovered === panels.length + i || (hovered >= 0 && hovered < panels.length && READS[hovered].includes(i));
      key.lift = mix(key.lift, isOn ? 1 : 0, glide);
      key.group.visible = comes > 0.01;
      key.group.scale.set(comes, Math.max(0.01, comes), comes);
      key.group.position.y = GROUND[1] + key.lift * 0.22 + Math.sin(clamp(key.glow) * PI) * 0.3;
      const lit = Math.max(smooth(0, 0.35, key.glow), key.lift * 0.85);
      key.lit.visible = lit > 0.01;
      key.lit.material.opacity = lit;
      const corner = (dx, dz) => toScreen(x + (dx * KEY[0]) / 2, KEY_TOP, z + (dz * KEY[2]) / 2);
      outlines.push(opened === 1 ? [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)] : null);
      tops.push(toScreen(x, KEY_TOP + 0.5, z));
    });
  };

  const placePulses = () => {
    let count = 0;
    pulses.forEach(({ from, to, t }) => {
      const [x, z] = KEYS[from];
      const panel = panels[to];
      const end = [DEPTHS[to] + 0.2, panel.y + panel.h * (to ? 0.3 : 0.85), panel.z];
      for (let i = 0; i < BEADS; i += 1) {
        const s = ease(0, 1, clamp(t * 1.25 - i * 0.05));
        dummy.position.set(mix(x, end[0], s), mix(KEY_TOP, end[1], s) + Math.sin(s * PI) * 2.2, mix(z, end[2], s));
        dummy.rotation.set(0, s * PI, 0);
        dummy.scale.setScalar(Math.max(0.001, (1 - i * 0.15) * smooth(0, 0.08, s) * (1 - smooth(0.94, 1, s))));
        dummy.updateMatrix();
        beads.setMatrixAt(count, dummy.matrix);
        count += 1;
      }
    });
    beads.count = count;
    beads.visible = count > 0;
    beads.instanceMatrix.needsUpdate = true;
  };

  return stage.run(
    {
      update(dt) {
        const isOpen = now.opened > 0.9 || still;
        if (isOpen && now.wanted) tick(dt);
        if (workspace.isOpen !== wasOpen) {
          wasOpen = workspace.isOpen;
          stir();
        }
        placeShell(now.opened);
        placePanels(dt, now.opened);
        placeKeys(dt, now.opened);
        placePulses();
      },
      paint: writing.paint,
      onClose() {
        queue = [];
        pulses = [];
      },
      rehearseAt: 0.95,
      rehearse() {
        panels.forEach(({ frame }) => (frame.visible = true));
        keys.forEach(({ lit }) => (lit.visible = true));
        beads.visible = true;
        beads.count = 1;
      },
      onLayout: () => onLayout?.({ opened: now.opened, tops }),
    },
    {
      /** @param {{wait: number, act: () => {changed: number[], drawn: number[]}}[]} steps one after the other */
      perform(steps) {
        // What is clicked meanwhile does not wait for an answer that is on its way.
        if (queue.length && steps.length === 1) take(steps[0]);
        else queue.push(...steps.map((step) => ({ ...step })));
        stir(1200);
        redrawIfIdle();
      },
      setHovered(i) {
        hovered = i;
        stir();
        redrawIfIdle();
      },
      partAt: (x, y, spare) => outlineAt(outlines, x, y, spare),
    }
  );
}
