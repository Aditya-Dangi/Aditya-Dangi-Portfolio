import {
  AmbientLight,
  DirectionalLight,
  Group,
  NoToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PointLight,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { createFrameLoop } from "../../../../lib/frameLoop";
import { nextFrame } from "../../../../lib/frames";
import { easeSharpness, pixelRatioFor, restoreSharpness } from "../../../../lib/sharpness";
import { warmUp } from "../../../../lib/warmUp";
import { createKit } from "../kit";
import { ease, mix, smooth } from "../motion";
import { BELT_PACE } from "../pagesPart";

const { PI } = Math;
export const OPEN_SECONDS = 2.7;
export const CLOSE_SECONDS = 1.35;

/** The view: like the cube's to start with, then a little from above, and closer. */
const FLAT = { fov: 1.2, up: Math.atan(8.165 / Math.hypot(10, 10)) };
const NEAR = { fov: 24, up: 0.6 };

/**
 * What every room behind a part of the cube stands on. It starts with the part
 * where the cube shows it, at the same place, size and speed on the screen, and
 * brings it to the middle while it opens. What opens is up to the room, which
 * hands that over with `run`.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {object} options
 * @param {number} options.unit how many times the part is built larger than in the cube
 * @param {number} options.floor the height to look at once it is open
 * @param {number[]} options.fit units that have to fit in the width and height
 * @param {number} [options.middle] where the floor's middle goes, from the top of the height
 * @param {number} [options.turnLimit] how far it can be turned to either side
 * @param {() => void} options.onClosed
 */
export async function createStage(
  canvas,
  { unit, floor, fit, middle = 0.61, turnLimit = Infinity, light = false, still = false, onClosed }
) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  await nextFrame();

  const kit = createKit();
  const scene = new Scene();
  const root = new Group();
  scene.add(root);
  const camera = new PerspectiveCamera(FLAT.fov, 1, 1, 4000);

  scene.add(new AmbientLight("#ffffff", 1));
  const sun = new DirectionalLight("#ffffff", 2.75);
  sun.position.set(7, 26, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(light ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  // Always off. The cube has one, and with as many lights as there its programs
  // fit here too, and need not be built again.
  scene.add(new PointLight("#ffffff", 0, 4.5, 1.6));

  /**
   * Where things are: how far it has `opened` and whether that is `wanted`, the
   * seconds so far, those of the closed part, and the angle it is seen from.
   * And how far the cube had its part lifted, and its belt moved.
   */
  const at = { opened: 0, wanted: 0, clock: 0, partClock: 0, azimuth: PI / 4, lift: 0, travelled: 0, words: 0 };
  let beltPace = BELT_PACE;
  const size = { w: 1, h: 1, area: [0, 0, 1, 1] };
  /** The part as the cube shows it, see `locate` there. */
  let start = { x: 0, y: 0, rest: [0, 0], pace: 1, unit: 60, tilt: 0, turn: 0, line: 1, look: [0, 0] };
  let sinceStart = 0;
  let turn = 0;
  let turnTo = 0;
  let livelyUntil = 0;
  let isShut = true;
  let hasOwnLines = false;
  /** What the room does, see `run`. */
  let room = null;

  const target = new Vector3();
  const spot = new Vector3();
  const look = () => {
    const { w, h, area } = size;
    const { opened } = at;
    // Off at once: it comes here in the middle of a movement.
    const t = smooth(0, 0.58, opened);
    const [ax, ay, aw, ah] = area;
    const perUnit = Math.exp(mix(Math.log(start.unit / unit), Math.log(Math.min(aw / fit[0], ah / fit[1])), t));
    // It was still moving when the cube let go of it.
    const gone = 1 - Math.exp(-sinceStart * start.pace);
    const x = mix(start.x + start.rest[0] * gone, ax + aw / 2, t);
    const y = mix(start.y + start.rest[1] * gone, ay + ah * middle, t);
    const fov = mix(FLAT.fov, NEAR.fov, ease(0.2, 0.85, opened));
    const up = mix(FLAT.up, NEAR.up, ease(0.15, 0.8, opened));
    at.azimuth = PI / 4 + turn * smooth(0.3, 0.9, opened);
    // It may have been grey or faded where it came from.
    kit.look.value.fromArray(start.look).multiplyScalar(1 - smooth(0, 0.3, opened));
    root.rotation.set(start.tilt * (1 - t), start.turn * (1 - t), 0);
    if (t < 1 || !hasOwnLines) kit.setLineScale(mix(start.line, 1, t), w, h);
    hasOwnLines = t === 1;
    const away = h / 2 / Math.tan((fov * PI) / 360) / perUnit;
    camera.fov = fov;
    camera.aspect = w / h;
    camera.near = Math.max(1, away - 40);
    camera.far = away + 60;
    camera.position.set(
      target.x + away * Math.cos(up) * Math.sin(at.azimuth),
      target.y + away * Math.sin(up),
      target.z + away * Math.cos(up) * Math.cos(at.azimuth)
    );
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    // The picture is moved so that the target is at x and y.
    camera.projectionMatrix.elements[8] = 1 - (2 * x) / w;
    camera.projectionMatrix.elements[9] = (2 * y) / h - 1;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
  };

  const update = (dt) => {
    at.clock += dt;
    at.partClock += dt;
    beltPace = mix(beltPace, BELT_PACE, 1 - Math.exp(-dt * 7));
    at.travelled += dt * beltPace;
    sinceStart += dt;
    if (still) at.opened = at.wanted;
    else if (at.wanted > at.opened) at.opened = Math.min(1, at.opened + dt / OPEN_SECONDS);
    else if (at.wanted < at.opened) at.opened = Math.max(0, at.opened - dt / CLOSE_SECONDS);
    turn = mix(turn, turnTo, still ? 1 : 1 - Math.exp(-dt * 9));
    target.set(0, mix(0, floor, ease(0.05, 0.6, at.opened)), 0);
    look();
    room.update(dt);
    room.onLayout?.();
    if (!at.wanted && at.opened === 0 && !isShut) {
      isShut = true;
      onClosed?.();
    }
  };

  const draw = (dt) => {
    update(dt);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  };
  const fitCanvas = () => {
    renderer.setDrawingBufferSize(size.w, size.h, pixelRatioFor(size.w, size.h, light));
  };
  const refit = () => {
    if (pixelRatioFor(size.w, size.h, light) !== renderer.getPixelRatio()) fitCanvas();
  };
  const loop = createFrameLoop({
    draw,
    isLively: (now) => at.opened !== at.wanted || now < livelyUntil,
    onStrain: () => {
      easeSharpness();
      refit();
    },
    onFine: (ms) => {
      restoreSharpness(ms);
      refit();
    },
  });
  /** Drawing before the shaders are there would make the page wait for them. */
  let isReady = false;
  const redrawIfIdle = () => {
    if (isReady && !loop.running) draw(0);
  };
  /** For a while, every frame counts. */
  const stir = (ms = 900) => {
    livelyUntil = Math.max(livelyUntil, performance.now() + ms);
  };

  const api = {
    /** Resolves once the scene can be drawn without a pause. */
    async warmUp() {
      await warmUp(renderer, scene, camera, kit.textures);
      // Shadows have shaders of their own, which only a drawing prepares: one
      // object in each frame, before any of it is to be seen.
      at.opened = room.rehearseAt ?? 0.7;
      room.update(0);
      room.rehearse?.();
      const shown = root.children.filter((part) => part.visible);
      for (const part of shown) {
        await nextFrame();
        shown.forEach((other) => (other.visible = other === part));
        renderer.shadowMap.needsUpdate = true;
        renderer.render(scene, camera);
      }
      shown.forEach((part) => (part.visible = true));
      at.opened = 0;
      await nextFrame();
      isReady = true;
    },
    /** @param {number[]} area where the room's scene goes: x, y, width and height */
    resize(w, h, area) {
      Object.assign(size, { w, h, area });
      fitCanvas();
      hasOwnLines = false;
      redrawIfIdle();
    },
    setRunning: loop.setRunning,
    open(place) {
      start = place;
      sinceStart = 0;
      at.partClock = place.clock;
      at.travelled = place.travelled;
      beltPace = place.beltPace;
      at.lift = place.lift;
      at.words = place.words;
      at.wanted = 1;
      isShut = false;
      redrawIfIdle();
    },
    close(place) {
      start = { ...place, rest: [0, 0] };
      // So that it is back just as the cube has kept it.
      at.partClock = place.clock - at.opened * CLOSE_SECONDS;
      at.travelled = place.travelled - at.opened * CLOSE_SECONDS * BELT_PACE;
      at.lift = place.lift;
      at.words = place.words;
      at.wanted = 0;
      turnTo = Math.round(turnTo / (PI * 2)) * PI * 2;
      room.onClose?.();
      redrawIfIdle();
    },
    turnBy(angle) {
      turnTo = Math.min(turnLimit, Math.max(-turnLimit, turnTo + angle));
      stir();
      redrawIfIdle();
    },
    refreshTheme() {
      kit.refresh();
      room.paint?.();
      redrawIfIdle();
    },
    dispose() {
      loop.setRunning(false);
      scene.traverse((object) => {
        object.geometry?.dispose();
        if (object.isInstancedMesh) object.dispose();
      });
      kit.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };

  return {
    kit,
    root,
    at,
    /** Where it is seen from. */
    eye: camera.position,
    stir,
    redrawIfIdle,
    toScreen(x, y, z) {
      spot.set(x, y, z).project(camera);
      return [((spot.x + 1) / 2) * size.w, ((1 - spot.y) / 2) * size.h];
    },
    /**
     * @param {object} parts
     * @param {(dt: number) => void} parts.update puts everything where it is now
     * @param {() => void} [parts.onLayout] tells the page where things are on the screen
     * @param {() => void} [parts.paint] for colours the kit does not look after
     * @param {() => void} [parts.onClose]
     * @param {number} [parts.rehearseAt] how far open most can be seen
     * @param {() => void} [parts.rehearse] shows the rest, for a moment nobody sees
     * @param {object} more what the page can ask of this room
     */
    run(parts, more) {
      room = parts;
      room.paint?.();
      return { ...api, ...more };
    },
  };
}
