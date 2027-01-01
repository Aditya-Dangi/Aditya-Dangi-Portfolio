import {
  Color,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MultiplyBlending,
  NoToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { createFrameLoop } from "../../../lib/frameLoop";
import { easeSharpness, pixelRatioFor, restoreSharpness } from "../../../lib/sharpness";
import { nextFrame } from "../../../lib/frames";
import { warmUp } from "../../../lib/warmUp";
import { CLAUSE, CROWD_VARIANTS, PAGE_RATIO, drawAgreement, drawCrowd, drawWords } from "./pages";
import { createCrowd, createInk, createPaper, createShade } from "./paper";
import { findPlaces, isStacked } from "./places";
import {
  BEAT,
  BUILD,
  BURST,
  CHANGES,
  CLAIMS,
  FREE,
  GATHER,
  MARK,
  MATCH,
  PAIR,
  PROVE,
  SEND,
  UNPAIR,
  ZOOM_IN,
  ZOOM_OUT,
} from "./timeline";

/**
 * Docamend, told with paper. One value from 0 to 1 (how far the visitor has
 * scrolled) drives it all. Loose pages spiral into a pile, and the words of
 * the question fly into it. The pile comes apart into passages that float
 * around what was asked, and the closest ones find each other and become the
 * page with the answer. Its clause is marked close up. Then last year's
 * version joins it and the changed clauses rise from both, claims are checked
 * against the page, and everything loosens again.
 */

const MARKS = { proof: "#fde047", old: "#fca5a5", new: "#86efac" };
const WHITE = new Color("#ffffff");
const CAMERA_Z = 10;
const FOV = 30;
/** The pile was drawn at this size; a bigger one is also thicker. */
const PILE_SIZE = 0.3;
/** Passages that one page comes apart into. */
const BANDS = 5;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const WORDS = ["How", "much", "is", "my", "rent", "and", "when", "is", "it", "due"];
/** The two words that the search turns on, and their place above the middle. */
const KEYWORDS = { 4: 0.13, 9: -0.13 };

/** In front of the passages that come closest. */
const WORDS_Z = 2.2;

/** Strips of the page: the heading, then one for every clause. */
const rowOf = (clause) => clause + 1;
/** The closest passages, best first, and where they come forward to. */
const MATCHES = [
  { row: rowOf(CLAUSE.rent), spot: [0.04, 0.66] },
  { row: rowOf(CLAUSE.maintenance), spot: [-0.4, -0.52] },
  { row: rowOf(CLAUSE.deposit), spot: [0.34, -0.86] },
];
/** Clauses that rise from both versions, in this order. The last is new. */
const CHANGED = [CLAUSE.rent, CLAUSE.deposit, CLAUSE.notice, CLAUSE.maintenance];
/** What gets checked, and whether the page agrees. */
const CLAIMED = [
  [CLAUSE.deposit, "old"],
  [CLAUSE.repairs, "new"],
  [CLAUSE.notice, "new"],
];

const clamp = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, t) => a + (b - a) * t;
const span = (a, b, x) => clamp((x - a) / (b - a));
const smooth = (a, b, x) => {
  const t = span(a, b, x);
  return t * t * (3 - 2 * t);
};
const ease = (a, b, x) => {
  const t = span(a, b, x);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};
const bell = (x) => Math.exp(-x * x);
const between = (a, b, t) => a.map((value, i) => mix(value, b[i], t));

/** Repeatable scatter from -1 to 1, so the pages fly the same way on every visit. */
const scatter = (i, salt) => {
  const value = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
};

/** The colours in use on `stage`, whatever way the CSS writes them. */
function readTheme(stage) {
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const read = (css) => {
    probe.fillStyle = css;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
    return new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
  };
  const style = getComputedStyle(stage);
  return {
    backdrop: read(style.backgroundColor),
    accent: read(style.getPropertyValue("--accent").trim()),
    ink: read(style.getPropertyValue("--text-primary").trim()),
  };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} options
 * @param {HTMLElement} options.stage the element behind the canvas; its colours are the scene's
 * @param {boolean} [options.light] fewer and coarser pages, for phones
 * @param {() => number[]} options.findSend where the question leaves from, on the stage
 * @param {(layout: object) => void} [options.onLayout] told after every frame
 *   how far the scene is, and where its lines and labels go
 * @returns {Promise<object>} takes several frames, so that the page can go on
 */
export async function createDocamendScene(canvas, { stage, light = false, findSend, onLayout }) {
  const theme = readTheme(stage);
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NoToneMapping;
  const scene = new Scene();
  const root = new Group();
  scene.add(root);
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.z = CAMERA_Z;

  const shared = {
    backdrop: { value: theme.backdrop },
    accent: { value: theme.accent },
    // Finer print only pays off when there are pixels to spare; otherwise it flickers.
    crispness: { value: 0 },
    /** Where the picture ends at the bottom, and over what distance. */
    ground: { value: new Vector2(-10, 1) },
  };

  /* ---- the crowd, as whole pages and as passages -------------------------- */
  await nextFrame();
  const COUNT = light ? 30 : 56;
  const PASSAGES = COUNT * BANDS;
  const crowdMap = drawCrowd(light ? 384 : 640);
  const pages = createCrowd(
    new PlaneGeometry(1, PAGE_RATIO, 14, 14),
    createPaper({
      map: crowdMap,
      shared,
      shape: PAGE_RATIO,
      defines: { CROWD: CROWD_VARIANTS, EDGE: "0.014" },
    }),
    COUNT
  );
  const bandGeometry = new PlaneGeometry(1, PAGE_RATIO / BANDS, 8, 2);
  bandGeometry.setAttribute(
    "band",
    new InstancedBufferAttribute(Float32Array.from({ length: PASSAGES }, (_, i) => i % BANDS), 1)
  );
  const passages = createCrowd(
    bandGeometry,
    createPaper({
      map: crowdMap,
      shared,
      shape: PAGE_RATIO / BANDS,
      defines: { CROWD: CROWD_VARIANTS, BANDS, EDGE: "0.012" },
    }),
    PASSAGES
  );
  root.add(pages.mesh, passages.mesh);

  /* ---- the two agreements ------------------------------------------------ */
  const pageGeometry = new PlaneGeometry(1, PAGE_RATIO, 14, 14);

  /** A line of highlighter on a strip of a page. */
  const createMark = (strip, kind, [x, y, w, h], from, to, until) => {
    const material = new MeshBasicMaterial({
      color: MARKS[kind],
      blending: MultiplyBlending,
      transparent: true,
      depthWrite: false,
    });
    const mark = new Mesh(new PlaneGeometry(1, 1).translate(0.5, 0, 0), material);
    mark.position.set(x - 0.5, (0.5 - y - h / 2) * PAGE_RATIO - strip.userData.middle, 0.003);
    mark.userData = { kind, width: w, height: h * PAGE_RATIO, from, to, until };
    strip.add(mark);
    return mark;
  };
  /** Marks pieces of text one after the other, like a hand would. */
  const markAll = (strip, kind, rects, [from, to], until) => {
    const whole = rects.reduce((sum, rect) => sum + rect[2], 0);
    let done = 0;
    return rects.map((rect) => {
      const start = mix(from, to, done / whole);
      done += rect[2];
      return createMark(strip, kind, rect, start, mix(from, to, done / whole), until);
    });
  };

  const createAgreement = async (version) => {
    await nextFrame();
    const { texture, rows, clauses } = await drawAgreement(version, light ? 1200 : 2048);
    const paper = (shape, row, edge) =>
      createPaper({ map: texture, shared, shape, row, defines: { EDGE: edge } });
    const mesh = new Mesh(pageGeometry, paper(PAGE_RATIO, [0, 1], "0.004"));
    mesh.frustumCulled = false;
    const strips = rows.map(([top, bottom]) => {
      const tall = (bottom - top) * PAGE_RATIO;
      const strip = new Mesh(
        new PlaneGeometry(1, tall, 8, 2),
        paper(tall, [1 - bottom, 1 - top], "0.004")
      );
      strip.frustumCulled = false;
      const middle = (0.5 - (top + bottom) / 2) * PAGE_RATIO;
      const shade = new Mesh(new PlaneGeometry(1, tall + 0.16), createShade(tall + 0.16));
      shade.position.set(0, middle, 0.002);
      mesh.add(shade);
      strip.userData = { middle, tall, shade };
      root.add(strip);
      return strip;
    });
    root.add(mesh);

    const isNew = version === "new";
    const marks = [];
    const add = (clause, kind, rects, times, until) =>
      marks.push(...markAll(strips[rowOf(clause)], kind, rects, times, until));
    if (isNew) add(CLAUSE.rent, "proof", clauses[CLAUSE.rent].lines, MARK, PAIR[0]);
    CHANGED.forEach((clause, i) => {
      if (!clauses[clause]) return;
      const { lines, words } = clauses[clause];
      const from = CHANGES[i] + BEAT * 0.5;
      const isAdded = clause === CLAUSE.maintenance;
      add(clause, version, isAdded ? lines : words, [from, from + BEAT * 0.6], UNPAIR[0]);
    });
    if (isNew) {
      CLAIMED.forEach(([clause, kind], i) => {
        const from = CLAIMS[i] + BEAT * 0.4;
        add(clause, kind, clauses[clause].lines, [from, from + BEAT * 0.7], FREE[0] - 0.02);
      });
    }
    return { version, isNew, mesh, strips, marks, texture };
  };
  const latest = await createAgreement("new");
  const former = await createAgreement("old");
  const agreements = [latest, former];
  /** The middle of the rent clause, above the middle of the page. */
  const rentLevel = latest.strips[rowOf(CLAUSE.rent)].userData.middle;

  /* ---- the words of the question ----------------------------------------- */
  await nextFrame();
  const wordMap = drawWords(WORDS, light ? 96 : 128);
  const wordGeometry = new PlaneGeometry(1, 1);
  const wordLooks = new InstancedBufferAttribute(new Float32Array(WORDS.length * 4), 4);
  wordGeometry.setAttribute("word", wordLooks);
  const words = new InstancedMesh(wordGeometry, createInk(wordMap.texture, WORDS.length), WORDS.length);
  words.frustumCulled = false;
  words.renderOrder = 5;
  words.material.uniforms.ink.value = theme.ink;
  words.material.uniforms.accent.value = theme.accent;
  root.add(words);

  /* ---- where every page is ----------------------------------------------- */
  const size = { w: 1, h: 1 };
  let places = findPlaces(stage, 16, 9);
  const tan = Math.tan((FOV / 2) * (Math.PI / 180));
  /** World position of a point given in fractions of the screen. */
  const at = (out, [x, y], z = 0) => {
    const half = (CAMERA_Z - z) * tan;
    return out.set((x * 2 - 1) * half * camera.aspect, (1 - y * 2) * half, z);
  };
  const scaleFor = (fraction, z = 0) => (fraction * 2 * (CAMERA_Z - z) * tan) / PAGE_RATIO;

  /** How wide the loose pages spread. */
  let wide = 1;
  let pileGrowth = 1;
  /** Half the width and height of the cloud of passages, and the smaller of the two. */
  const cloud = { x: 1, y: 1, least: 1 };
  const findSizes = (stacked) => {
    wide = Math.min(1.15, Math.max(0.42, camera.aspect / 1.8));
    pileGrowth = stacked ? places.pile[2] / PILE_SIZE : 1;
    const half = CAMERA_Z * tan;
    cloud.x = places.map[2] * 2 * half * camera.aspect;
    cloud.y = places.map[3] * 2 * half;
    cloud.least = Math.min(cloud.x, cloud.y);
  };

  const euler = new Euler();
  const pose = { position: new Vector3(), turn: new Quaternion(), scale: 1, bend: 0, dim: 0, glow: 0 };
  const target = new Vector3();
  const turn = new Quaternion();
  const normal = new Vector3();
  const hand = new Vector3();
  const PILE_TURN = new Quaternion().setFromEuler(new Euler(-0.98, 0.1, 0.52));
  const lean = { x: 0, y: 0, toX: 0, toY: 0, wind: 0, isNear: false };

  const blend = (amount, { scale, bend = 0, dim = 0 }) => {
    pose.position.lerp(target, amount);
    pose.turn.slerp(turn, amount);
    pose.scale = mix(pose.scale, scale, amount);
    pose.bend = mix(pose.bend, bend, amount);
    pose.dim = mix(pose.dim, dim, amount);
  };
  /** How near the pointer something is, from 0 to 1. Leaves the way to it in `hand`. */
  const nearness = (position, reach) => {
    if (lean.wind < 0.01) return 0;
    at(hand, [(lean.x + 1) / 2, (lean.y + 1) / 2], position.z).sub(position).setZ(0);
    return bell(hand.length() / reach) * lean.wind;
  };

  /**
   * A page that drifts around the words.
   * @param {number} spread how far from the middle, 1 being its usual place
   * @param {number} spin how much further around
   * @param {number} behind how far back, from 0 to 1
   */
  const ring = (i, k, time, { spread = 1, spin = 0, behind = 0 } = {}) => {
    const angle = k * Math.PI * 2 * 5.17 + time * 0.09 + scatter(i, 1) * 0.3 + spin;
    const near = Math.sin(angle);
    const reach = (1 + scatter(i, 2) * 0.2) * spread;
    at(target, places.ring);
    target.x += Math.cos(angle) * 4.7 * wide * reach;
    target.y += (-near * 2.1 + scatter(i, 3) * 0.75) * spread;
    target.z = near * 3.2 * reach - 1.6 - behind * 13;
    turn.setFromEuler(
      euler.set(
        scatter(i, 4) * 0.8 + Math.sin(time * 0.35 + i) * 0.22 + behind * 2,
        scatter(i, 5) * 1.1 + Math.cos(time * 0.3 + i * 2) * 0.28 + spin * 0.6,
        scatter(i, 6) * 0.9 + Math.sin(time * 0.2 + i * 3) * 0.12
      )
    );
    return {
      scale: 0.86,
      bend: 0.1 + scatter(i, 7) * 0.05 + Math.sin(time * 0.9 + i) * 0.035,
      dim: Math.min(1, smooth(0.4, -4.4, target.z) * 0.78 + behind * 0.4),
    };
  };
  const release = (k, p) => ease(FREE[0] + (1 - k) * 0.02, FREE[1] - 0.02 + (1 - k) * 0.02, p);
  const burstAt = (i) => BURST + (scatter(i, 21) + 1) * 0.008;

  /** Pose of the page at `k` (0 to 1) through the document. */
  const posePage = (i, k, p, time) => {
    if (p > BUILD[0]) {
      const freed = release(k, p);
      const drift = ring(i, k, time, { behind: 1 - freed, spin: (freed - 1) * 1.6 });
      pose.position.copy(target);
      pose.turn.copy(turn);
      Object.assign(pose, drift, { glow: 0, scale: drift.scale * Math.min(1, freed * 5) });
      return;
    }
    const late = (1 - k) * 0.024;
    const gathered = ease(GATHER[0] + late, GATHER[1] - 0.024 + late, p);
    const drift = ring(i, k, time, { spin: gathered * 4.4, spread: 1 - gathered * 0.45 });
    pose.position.copy(target);
    pose.turn.copy(turn);
    Object.assign(pose, drift, { glow: 0 });

    // The air that the pointer moves takes the loose pages with it.
    const wind = nearness(pose.position, 1.25) * (1 - gathered);
    if (wind > 0.004) {
      pose.position.addScaledVector(hand.normalize(), -wind * 0.55);
      pose.position.z += wind * 0.5;
      pose.bend += wind * 0.16;
      turn.setFromEuler(euler.set(-hand.y * wind * 0.7, hand.x * wind * 0.7, 0));
      pose.turn.premultiply(turn);
    }
    if (gathered > 0) {
      normal.set(0, 0, 1).applyQuaternion(PILE_TURN);
      at(target, places.pile).addScaledVector(normal, (0.5 - k) * 1.35 * pileGrowth);
      turn.setFromEuler(euler.set(0, 0, scatter(i, 8) * 0.035)).premultiply(PILE_TURN);
      blend(gathered, { scale: scaleFor(places.pile[2]) });
      pose.position.y += Math.sin(gathered * Math.PI) * 0.55;
      pose.bend += Math.sin(gathered * Math.PI) * 0.18;
    }
    // The question sinks through the pile, from the first page to the last.
    const sunk = span(SEND + 0.036, BURST + 0.006, p) * 1.4 - 0.2;
    pose.glow = bell((k - sunk) / 0.11) * 0.9;
    pose.position.addScaledVector(normal, pose.glow * 0.07 * gathered);
  };

  /** A place in the cloud for the passage with this number, into `target`. */
  const inCloud = (n, p, time, away) => {
    const height = 1 - (2 * (((n * 37) % PASSAGES) + 0.5)) / PASSAGES;
    const around = Math.sqrt(1 - height * height);
    const angle = n * GOLDEN + time * 0.05 + p * 7;
    const depth = 0.62 + (scatter(n, 12) + 1) * 0.23;
    const far = depth * (1 + away * 0.45);
    at(target, places.map);
    target.x += Math.cos(angle) * around * cloud.x * far;
    target.y += height * cloud.y * far;
    target.z = Math.sin(angle) * around * 2.1 * far - 0.9 - away * 5;
    turn.setFromEuler(
      euler.set(
        scatter(n, 14) * 0.3 + Math.sin(time * 0.3 + n) * 0.05,
        scatter(n, 15) * 0.45 - Math.cos(angle) * 0.35,
        scatter(n, 16) * 0.12
      )
    );
    return depth;
  };

  const origin = { position: new Vector3(), turn: new Quaternion(), scale: 1, bend: 0, glow: 0 };
  /** Pose of one passage, from its page in the pile out into the cloud. */
  const posePassage = (i, band, p, time) => {
    const n = i * BANDS + band;
    const begin = burstAt(i) + ((scatter(n, 11) + 1) / 2) * 0.014;
    const out = ease(begin, begin + 0.052, p);
    const middle = ((band + 0.5) / BANDS - 0.5) * PAGE_RATIO * origin.scale;
    pose.position.copy(origin.position).add(normal.set(0, middle, 0).applyQuaternion(origin.turn));
    pose.turn.copy(origin.turn);
    Object.assign(pose, { scale: origin.scale, bend: origin.bend, dim: 0, glow: origin.glow });
    if (out === 0) return;

    const away = ease(BUILD[0] - 0.005, BUILD[1], p);
    const depth = inCloud(n, p, time, away);
    const matched = smooth(MATCH[0], MATCH[1], p);
    const dim = mix(smooth(1.4, -3, target.z) * 0.86, 0.94, Math.max(matched * 0.8, away));
    // Not all of them: there has to be air between those that are left.
    const isKept = scatter(n, 18) < 0.1;
    blend(out, { scale: isKept ? cloud.least * (0.2 + depth * 0.08) : 0, dim, bend: 0.05 });
    pose.position.z += Math.sin(out * Math.PI) * 1.1;
    turn.setFromEuler(euler.set(0, 0, Math.sin(out * Math.PI) * scatter(n, 17) * 1.4));
    pose.turn.multiply(turn);
    // The search goes out from the question like a wave.
    const wave = span(BURST + 0.05, MATCH[0] + 0.012, p) * 1.5;
    const seen = wave > 0 && wave < 1.5 ? bell((depth - wave + 0.1) / 0.13) : 0;
    const pointed = nearness(pose.position, 0.5) * (1 - away);
    pose.glow = mix(pose.glow, Math.max(seen * 0.85, pointed * 0.7), out);
    pose.dim *= 1 - Math.max(seen, pointed) * 0.8;
    pose.position.z += pointed * 0.3;
    pose.scale *= 1 - ease(BUILD[1], ZOOM_IN[1], p);
  };

  /** The page with the answer, from the moment it is put together. */
  const poseLatest = (p, time) => {
    const paired = ease(PAIR[0], PAIR[1], p);
    const alone = ease(UNPAIR[0], UNPAIR[1], p);
    const closer = ease(ZOOM_IN[0], ZOOM_IN[1], p) * (1 - ease(ZOOM_OUT[0], ZOOM_OUT[1], p));
    const [x, y, height] = between(
      between(between(places.proof, places.close, closer), places.new, paired),
      places.claims,
      alone
    );
    const scale = scaleFor(height, 1);
    at(pose.position, [x, y], 1);
    pose.position.y += Math.sin(time * 0.8) * 0.02 - rentLevel * scale * closer;
    // Close up, the camera goes slowly past the page.
    const past = mix(-0.34, 0.06, span(ZOOM_IN[0], ZOOM_OUT[0], p));
    const swing = Math.sin(alone * Math.PI) * 0.4;
    pose.turn.setFromEuler(
      euler.set(
        mix(0.02, -0.12, closer),
        mix(mix(mix(-0.13, past, closer), -0.1, paired), -0.12, alone) + swing,
        mix(0, 0.035, closer)
      )
    );
    Object.assign(pose, { scale, bend: Math.sin(paired * Math.PI) * 0.06, dim: 0, glow: 0 });
    const freed = release(0.5, p);
    if (freed > 0) blend(freed, ring(101, 0.36, time, { spin: (freed - 1) * 1.2 }));
  };

  /** Last year's version swings in from behind the new one, and out again. */
  const poseFormer = (p, time) => {
    const came = ease(PAIR[0], PAIR[1], p);
    const left = ease(UNPAIR[0], UNPAIR[1], p);
    const [x, y, height] = places.old;
    const [fromX] = places.proof;
    at(pose.position, [mix(fromX, x, came), y], mix(-3, 1, came) - left * 7);
    pose.position.x -= Math.sin(came * Math.PI) * 0.9 * wide + left * 2.2 * wide;
    pose.position.y += Math.sin(time * 0.8 + 5) * 0.02;
    pose.turn.setFromEuler(euler.set(0.02, mix(-2.9, 0.1, came) - left * 1.5, (1 - came) * 0.2));
    Object.assign(pose, {
      scale: scaleFor(height, 1),
      bend: Math.sin(came * Math.PI) * 0.16 + left * 0.12,
      dim: Math.max((1 - came) * 0.85, left),
      glow: 0,
    });
  };

  /* ---- frame -------------------------------------------------------------- */
  const matrix = new Matrix4();
  const scaling = new Vector3();
  let wanted = 0;
  let progress = 0;
  let clock = 0;
  let livelyUntil = 0;
  const compose = () => matrix.compose(pose.position, pose.turn, scaling.setScalar(pose.scale));

  const drawCrowds = (p) => {
    const isWhole = p < BURST + 0.02 || p > FREE[0];
    const isApart = p > BURST && p < ZOOM_IN[1];
    pages.mesh.visible = isWhole;
    passages.mesh.visible = isApart;
    if (!isWhole && !isApart) return;
    for (let i = 0; i < COUNT; i += 1) {
      const isCut = p >= burstAt(i) && p < FREE[0];
      posePage(i, i / (COUNT - 1), p, clock);
      origin.position.copy(pose.position);
      origin.turn.copy(pose.turn);
      Object.assign(origin, { scale: pose.scale, bend: pose.bend, glow: pose.glow });
      if (isWhole) {
        if (isCut) pose.scale = 0;
        pages.set(i, compose(), i % CROWD_VARIANTS, pose);
      }
      if (!isApart) continue;
      for (let band = 0; band < BANDS; band += 1) {
        posePassage(i, band, p, clock);
        // Its page is still whole.
        if (!isCut && p < BUILD[0]) pose.scale = 0;
        passages.set(i * BANDS + band, compose(), i % CROWD_VARIANTS, pose);
      }
    }
    pages.commit();
    passages.commit();
  };

  /** How far a strip stands out from its page, from 0 to 1. */
  const liftOf = (row, p, count) => {
    // The foot of the page is not a clause.
    if (row === count - 1) return 0;
    const clause = row - 1;
    const change = CHANGED.indexOf(clause);
    const claim = CLAIMED.findIndex(([claimed]) => claimed === clause);
    let lift = 0;
    if (clause === CLAUSE.rent) {
      lift = 0.4 * ease(ZOOM_IN[1] - 0.014, ZOOM_IN[1], p) * (1 - ease(PROVE[1] + 0.01, PAIR[0], p));
    }
    if (change >= 0) {
      const from = CHANGES[change];
      const next = CHANGES[change + 1];
      // The one before steps back a little when the next one rises.
      const share = next ? 1 - 0.55 * ease(next, next + BEAT, p) : 1;
      const back = ease(UNPAIR[0] - 0.008, UNPAIR[0] + 0.01, p);
      lift = Math.max(lift, ease(from, from + BEAT, p) * share * (1 - back));
    }
    if (claim >= 0) {
      const from = CLAIMS[claim];
      const back = ease(FREE[0] - 0.02, FREE[0], p);
      lift = Math.max(lift, 0.7 * ease(from, from + BEAT, p) * (1 - back));
    }
    return lift;
  };

  /** Puts `target` and `turn` where a strip belongs on its page. */
  const ontoPage = ({ mesh }, middle, lift) => {
    target
      .set(0, middle, 0.003 + lift * 0.17)
      .multiplyScalar(mesh.scale.x)
      .applyQuaternion(mesh.quaternion)
      .add(mesh.position);
    turn.copy(mesh.quaternion);
    return { scale: mesh.scale.x * (1 + lift * 0.05) };
  };

  /** The strips of the new page find their way from the cloud to their places. */
  const poseStrip = (agreement, row, p, lift) => {
    const { middle } = agreement.strips[row].userData;
    if (!agreement.isNew || p >= BUILD[1]) {
      const placed = ontoPage(agreement, middle, lift);
      pose.position.copy(target);
      pose.turn.copy(turn);
      Object.assign(pose, placed, { bend: 0, dim: 0, glow: 0 });
      return 1;
    }
    const out = ease(BURST + 0.012, BURST + 0.062, p);
    at(pose.position, places.pile);
    pose.turn.copy(PILE_TURN);
    Object.assign(pose, { scale: 0, bend: 0.05, dim: 0, glow: 0 });
    inCloud(900 + row * 7, p, clock, 0);
    blend(out, { scale: cloud.least * 0.42, dim: smooth(1.6, -3.4, target.z) * 0.6 });

    const match = MATCHES.findIndex((entry) => entry.row === row);
    const near = match < 0 ? 0 : ease(MATCH[0] + match * 0.005, MATCH[0] + 0.018 + match * 0.005, p);
    if (near > 0) {
      const { spot } = MATCHES[match];
      at(target, places.map, 1.3);
      target.x += spot[0] * cloud.x;
      target.y += spot[1] * cloud.y + Math.sin(clock * 0.9 + match * 2) * 0.03;
      turn.setFromEuler(euler.set(0.03, spot[0] * -0.35, 0));
      blend(near, { scale: cloud.least * (match === 0 ? 1.3 : 1.02) });
      pose.glow = Math.sin(near * Math.PI) * 0.6;
    }
    const order = Math.abs(row - rowOf(CLAUSE.rent)) * 2 - (row < rowOf(CLAUSE.rent) ? 1 : 0);
    const begin = BUILD[0] + Math.max(0, order) * 0.0032;
    const landed = ease(begin, begin + 0.028, p);
    if (landed > 0) {
      blend(landed, ontoPage(agreement, middle, 0));
      pose.position.z += Math.sin(landed * Math.PI) * (0.9 + (row % 3) * 0.25);
    }
    return landed;
  };

  const setLook = ({ material }) => {
    material.uniforms.look.value.set(0, pose.bend, pose.dim, pose.glow);
  };
  const drawAgreements = (p) => {
    const quiet =
      0.68 *
      Math.max(
        smooth(ZOOM_IN[1] - 0.01, ZOOM_IN[1] + 0.006, p) * (1 - smooth(PROVE[1] + 0.01, PAIR[0], p)),
        smooth(CHANGES[0], CHANGES[0] + BEAT, p) * (1 - smooth(UNPAIR[0] - 0.006, UNPAIR[0] + 0.01, p)),
        smooth(CLAIMS[0], CLAIMS[0] + BEAT, p) * (1 - smooth(FREE[0] - 0.02, FREE[0], p))
      );
    agreements.forEach((agreement) => {
      const { isNew, mesh, strips, marks } = agreement;
      const isHere = isNew ? p > BURST : p > PAIR[0] && p < UNPAIR[1];
      if (isHere) (isNew ? poseLatest : poseFormer)(p, clock);
      mesh.visible = isNew ? p >= BUILD[1] : isHere;
      mesh.position.copy(pose.position);
      mesh.quaternion.copy(pose.turn);
      mesh.scale.setScalar(pose.scale);
      setLook(mesh);
      mesh.material.uniforms.quiet.value = quiet;

      marks.forEach((mark) => {
        const { kind, width, height, from, to, until } = mark.userData;
        const amount = span(from, to, p);
        const fade = smooth(until, until + 0.012, p);
        mark.visible = amount > 0.001 && fade < 1;
        mark.scale.set(Math.max(0.001, amount * width), height, 1);
        mark.material.color.set(MARKS[kind]).lerp(WHITE, fade);
      });
      strips.forEach((strip, row) => {
        const lift = isHere ? liftOf(row, p, strips.length) : 0;
        const isLoose = isNew && isHere && p < BUILD[1];
        strip.visible = isHere && (isLoose || lift > 0.001 || strip.children.some((mark) => mark.visible));
        const { shade } = strip.userData;
        shade.visible = lift > 0.01;
        if (!strip.visible) return;
        const landed = poseStrip(agreement, row, p, lift);
        strip.position.copy(pose.position);
        strip.quaternion.copy(pose.turn);
        strip.scale.setScalar(pose.scale);
        setLook(strip);
        strip.material.uniforms.seam.value = smooth(0.85, 1, landed) * (1 - smooth(0, 0.2, lift));
        shade.material.uniforms.strength.value = Math.min(0.42, lift * 0.55);
        shade.position.y = strip.userData.middle - lift * 0.022;
      });
    });
  };

  /** The words leave the box, circle the pile, and sink into it. Two stay to be searched for. */
  const drawWordsAt = (p) => {
    const isHere = p > SEND && p < BUILD[0] + 0.02;
    words.visible = isHere;
    if (!isHere) return;
    const [fromX, fromY] = findSend();
    const line = 0.3 * Math.min(1, wide * 1.1);
    WORDS.forEach((_, i) => {
      const begin = SEND + i * 0.0018;
      const flown = ease(begin, begin + 0.026, p);
      const sunk = ease(0.218 + i * 0.0012, 0.236 + i * 0.0012, p);
      const isKey = i in KEYWORDS;
      at(pose.position, [fromX / size.w, fromY / size.h], 3);
      const angle = (i / WORDS.length) * Math.PI * 2 + p * 34;
      at(target, places.pile);
      target.x += Math.cos(angle) * 1.75 * wide;
      target.y += 0.35 + Math.sin(i * 2.4) * 0.5 * wide;
      target.z += Math.sin(angle) * 1.5 * wide + 0.4;
      pose.position.lerp(target, flown);
      pose.position.y += Math.sin(flown * Math.PI) * 0.7;
      let tall = line * mix(0.35, 1, flown);
      let solid = clamp(flown * 9);
      // In the accent, because they pass in front of white paper.
      const accent = smooth(0.1, 0.5, flown);
      if (isKey) {
        at(target, places.map, WORDS_Z);
        target.y += KEYWORDS[i] * cloud.least * 1.05;
        const gone = ease(BUILD[0] - 0.004, BUILD[0] + 0.014, p);
        tall = mix(tall, cloud.least * 0.33, sunk) * (1 - gone * 0.6);
        solid *= 1 - gone;
      } else {
        at(target, places.pile);
        tall *= 1 - sunk * 0.7;
        solid *= 1 - smooth(0.6, 1, sunk);
      }
      pose.position.lerp(target, sunk);
      const across = wordMap.shares[i] * wordMap.long * tall;
      matrix.compose(pose.position, turn.identity(), scaling.set(across, tall, 1));
      words.setMatrixAt(i, matrix);
      wordLooks.setXYZW(i, i, wordMap.shares[i], solid, accent);
    });
    words.instanceMatrix.needsUpdate = true;
    wordLooks.needsUpdate = true;
  };

  /** A point of a strip on the stage, in pixels. */
  const onStage = (vector) => {
    vector.project(camera);
    return [((vector.x + 1) / 2) * size.w, ((1 - vector.y) / 2) * size.h];
  };
  const edgeOf = ({ strips }, clause, x, y = 0) => {
    const strip = strips[rowOf(clause)];
    return onStage(strip.localToWorld(target.set(x, y * strip.userData.tall, 0)));
  };
  /** Above or below the two words that are searched for, in sizes of the cloud. */
  const aroundWords = (y) => {
    at(target, places.map, WORDS_Z);
    target.y += y * cloud.least;
    return target;
  };
  /** Lines and labels that the page draws on top. Only those that show are worked out. */
  const report = (p) => {
    const threads = {};
    const tags = [];
    const tie = (id, amount, ends) => {
      threads[id] = amount > 0.001 ? { amount, ...ends() } : null;
    };
    const parted = 1 - smooth(BUILD[0] - 0.004, BUILD[0] + 0.004, p);
    MATCHES.forEach(({ row }, i) => {
      const from = MATCH[0] + 0.008 + i * 0.005;
      const amount = smooth(from, from + 0.014, p) * parted;
      tie(`match${i}`, amount, () => ({
        from: onStage(root.localToWorld(aroundWords(i === 0 ? 0.31 : -0.31))),
        to: edgeOf(latest, row - 1, 0, i === 0 ? -0.5 : 0.5),
      }));
      tags[i] = amount > 0.001 ? [...edgeOf(latest, row - 1, -0.44, 0.5), amount] : null;
    });
    const proven = smooth(PROVE[0], PROVE[1], p) * (1 - smooth(PROVE[1] + 0.012, PAIR[0], p));
    tie("proof", proven, () => ({ to: edgeOf(latest, CLAUSE.rent, -0.43) }));
    const still = 1 - smooth(UNPAIR[0] - 0.012, UNPAIR[0], p);
    CHANGED.slice(0, 3).forEach((clause, i) => {
      const from = CHANGES[i] + BEAT * 0.4;
      tie(`change${i}`, smooth(from, from + BEAT * 0.6, p) * still, () => ({
        from: edgeOf(former, clause, 0.44),
        to: edgeOf(latest, clause, -0.44),
      }));
    });
    const open = 1 - smooth(FREE[0] - 0.02, FREE[0] - 0.01, p);
    CLAIMED.forEach(([clause], i) => {
      const from = CLAIMS[i] + 0.002;
      tie(`claim${i}`, smooth(from, from + BEAT * 0.7, p) * open, () => ({
        to: edgeOf(latest, clause, -0.43),
      }));
    });
    onLayout?.({ progress: p, threads, tags });
  };

  /** Close up, the page would run into words below it. It ends softly above them. */
  const setGround = (p) => {
    const closer = smooth(ZOOM_IN[0] - 0.01, ZOOM_IN[0] + 0.01, p) * (1 - smooth(ZOOM_OUT[1] - 0.01, ZOOM_OUT[1] + 0.01, p));
    const ratio = renderer.getPixelRatio();
    // Counted from the bottom, in pixels of the canvas.
    if (closer === 0 || !Number.isFinite(places.floor)) shared.ground.value.set(-10, 1);
    else shared.ground.value.set(mix(-30, size.h - places.floor, closer) * ratio, 26 * ratio);
  };

  const update = (dt) => {
    clock += dt;
    const glide = 1 - Math.exp(-dt * 8);
    progress += (wanted - progress) * glide;
    if (Math.abs(wanted - progress) < 0.00005) progress = wanted;
    lean.x += (lean.toX - lean.x) * glide * 0.6;
    lean.y += (lean.toY - lean.y) * glide * 0.6;
    lean.wind += (Number(lean.isNear) - lean.wind) * glide * 0.5;
    root.rotation.set(lean.y * 0.03, lean.x * 0.05, 0);
    drawCrowds(progress);
    drawAgreements(progress);
    drawWordsAt(progress);
    setGround(progress);
    root.updateMatrixWorld();
    report(progress);
  };

  const draw = (dt) => {
    update(dt);
    renderer.render(scene, camera);
  };
  const fitCanvas = () => {
    const ratio = pixelRatioFor(size.w, size.h, light);
    shared.crispness.value = -0.6 * Math.min(1, Math.max(0, ratio / (window.devicePixelRatio || 1) - 1));
    renderer.setDrawingBufferSize(size.w, size.h, ratio);
  };
  /** Sharpness is shared, so the other scene may have changed it too. */
  const refit = () => {
    if (pixelRatioFor(size.w, size.h, light) !== renderer.getPixelRatio()) fitCanvas();
  };
  const loop = createFrameLoop({
    draw,
    isLively: (now) => progress !== wanted || now < livelyUntil,
    onStrain: () => {
      easeSharpness();
      refit();
    },
    onFine: (ms) => {
      restoreSharpness(ms);
      refit();
    },
  });

  return {
    /** Resolves once the scene can be drawn without a pause. */
    warmUp: () =>
      warmUp(renderer, scene, camera, [
        crowdMap,
        wordMap.texture,
        ...agreements.map(({ texture }) => texture),
      ]),
    /** Draws the scene as it is at one moment, without moving on. */
    rehearse(value) {
      progress = clamp(value);
      wanted = progress;
      draw(0);
    },
    resize(w, h, isSilent = false) {
      if (size.w === w && size.h === h && renderer.getPixelRatio() === pixelRatioFor(w, h, light)) return;
      Object.assign(size, { w, h });
      places = findPlaces(stage, w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      findSizes(isStacked(w, h));
      fitCanvas();
      if (!loop.running && !isSilent) draw(0);
    },
    setRunning: loop.setRunning,
    refreshTheme() {
      // Everything that is drawn holds on to these same colours.
      Object.entries(readTheme(stage)).forEach(([name, color]) => theme[name].copy(color));
      if (!loop.running) draw(0);
    },
    /** How far the visitor has scrolled through the scene, 0 to 1. */
    setProgress(value) {
      wanted = clamp(value);
    },
    /** Where the pointer is, from -1 to 1 across the stage, or nowhere. */
    setLean(x, y, isNear = true) {
      Object.assign(lean, { toX: x, toY: y, isNear });
      livelyUntil = performance.now() + 900;
    },
    dispose() {
      loop.setRunning(false);
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      [pages.mesh, passages.mesh, words].forEach((mesh) => mesh.dispose());
      crowdMap.dispose();
      wordMap.texture.dispose();
      agreements.forEach(({ texture }) => texture.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
