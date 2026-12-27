import {
  Color,
  DynamicDrawUsage,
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
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderer,
} from "three";
import { createFrameLoop } from "../../../lib/frameLoop";
import { easeSharpness, pixelRatioFor, restoreSharpness } from "../../../lib/sharpness";
import { warmUp } from "../../../lib/warmUp";
import { CROWD_VARIANTS, PAGE_RATIO, drawAgreement, drawCrowd } from "./pages";

/**
 * Docamend, told with paper. One value from 0 to 1 (how far the visitor has
 * scrolled) drives it all: loose pages gather into a document, stand up to be
 * read, and the page with the answer comes forward to have its line marked.
 * Then last year's version joins it, and everything loosens again.
 *
 * All pages of the crowd are one instanced mesh, so they cost one draw call.
 */

const MARKS = { proof: "#fde047", old: "#fca5a5", new: "#86efac" };
const WHITE = new Color("#ffffff");
const CAMERA_Z = 10;
const FOV = 30;
/** How close the first page of the row comes, and how far away the last one is. */
const ROW_NEAR = 1.4;
const ROW_FAR = -6.2;
/** Places of the two agreements among the crowd. */
const NEW_PAGE = 0.36;
const OLD_PAGE = 0.62;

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

/**
 * Where things sit, as fractions of the screen: [x, y] of a centre, and the
 * height of a page. See `aboveWords` for screens with the text below the pages.
 */
const LANDSCAPE = {
  ring: [0.5, 0.52],
  pile: [0.7, 0.55, 0.42],
  queue: [0.69, 0.55, 0.36],
  proof: [0.72, 0.53, 0.84],
  old: [0.55, 0.54, 0.63],
  new: [0.825, 0.54, 0.63],
};
/** Below this shape (width over height) landscape pages shrink, or they would overlap. */
const ROOMY = 1.68;
const fitted = (places, amount) =>
  Object.fromEntries(
    Object.entries(places).map(([name, [x, y, height]]) => [name, [x, y, height * Math.min(1, amount)]])
  );

/* The same places where the words are below the pages, as in docamend.css. */
const HEADER = 64;
const PAGE_GAP = 14;
/** The row and the pile were drawn at these sizes; bigger ones spread out more. */
const ROW_SIZE = 0.24;
const PILE_SIZE = 0.3;
const isStacked = (w, h) => w / h <= 1.05 || (w < 1024 && w / h < 1.35);

/**
 * Pages grow and shrink with the width of the screen, for as long as there is
 * room for them between the header and the words of their own step.
 */
const aboveWords = (stage, w, h) => {
  const steps = stage.querySelectorAll(".docamend__step");
  /**
   * @param {number} step whose words are below
   * @param {number} byWidth height of a page, in widths of the screen
   * @param {number} [tall] height of everything there is to see, in pages
   * @param {number} [low] how far the middle of that is below the given point, in pages
   */
  const place = (step, byWidth, tall = 1.04, low = 0) => {
    const top = HEADER + PAGE_GAP;
    const room = (steps[step]?.offsetTop ?? h / 2) - PAGE_GAP - top;
    const height = Math.max(0.16 * h, Math.min(byWidth * w, room / tall));
    return [(top + room / 2 - low * height) / h, height / h];
  };
  const [pairY, pairHeight] = place(4, 0.64);
  // Side by side, and not further apart than they need to be.
  const beside = (pairHeight * h) / PAGE_RATIO / w / 2 + 0.01;
  return {
    ring: [0.5, 0.45],
    pile: [0.5, ...place(1, 0.67, 1.36, 0.08)],
    queue: [0.46, ...place(2, 0.54, 1.95, 0.2)],
    proof: [0.5, ...place(3, 1.1)],
    old: [0.5 - beside, pairY, pairHeight],
    new: [0.5 + beside, pairY, pairHeight],
  };
};

const vertexShader = /* glsl */ `
  #ifdef CROWD
    attribute vec4 look;
  #else
    uniform vec4 look;
  #endif
  varying vec2 vPage;
  varying vec2 vEdge;
  varying vec3 vFacing;
  varying float vDim;
  varying float vGlow;

  void main() {
    // look: variant, bend, dimness, glow.
    float wave = 3.1416 * (uv.x * 0.9 + uv.y * 0.4);
    vec3 bent = position;
    bent.z += look.y * sin(wave);
    float slope = look.y * cos(wave) * 3.1416;
    vec3 facing = normalize(vec3(-slope * 0.9, -slope * 0.28, 1.0));
    vec4 placed = vec4(bent, 1.0);
    #ifdef CROWD
      placed = instanceMatrix * placed;
      facing = mat3(instanceMatrix) * facing;
      vPage = vec2((uv.x + look.x) / float(CROWD), uv.y);
    #else
      vPage = uv;
    #endif
    vEdge = 0.5 - abs(uv - 0.5);
    vFacing = normalize(mat3(modelMatrix) * facing);
    vDim = look.z;
    vGlow = look.w;
    gl_Position = projectionMatrix * modelViewMatrix * placed;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D page;
  uniform float crispness;
  uniform vec3 backdrop;
  uniform vec3 accent;
  varying vec2 vPage;
  varying vec2 vEdge;
  varying vec3 vFacing;
  varying float vDim;
  varying float vGlow;

  void main() {
    vec3 facing = gl_FrontFacing ? vFacing : -vFacing;
    float light = 0.4 + 0.62 * clamp(dot(facing, normalize(vec3(-0.25, 0.5, 1.0))), 0.0, 1.0);
    vec3 paper = gl_FrontFacing ? texture2D(page, vPage, crispness).rgb : vec3(0.72, 0.72, 0.78);
    #ifdef CROWD
      // The picture on the last kind of page, in a pale accent.
      vec2 inside = step(vec2(0.78, 0.19), vPage) * step(vPage, vec2(0.97, 0.37));
      if (gl_FrontFacing) paper = mix(paper, accent, 0.28 * inside.x * inside.y);
    #endif
    vec3 color = paper * light;
    // A thin shaded edge keeps stacked sheets apart: a fine line up close,
    // never more than EDGE of the page from afar.
    float inward = min(vEdge.x, vEdge.y * 1.414);
    color *= mix(0.42, 1.0, smoothstep(0.0, min(EDGE, fwidth(inward) * 3.0), inward));
    color = mix(color, color * accent * 2.6 + accent * 0.12, vGlow * 0.75);
    gl_FragColor = vec4(mix(color, backdrop, vDim), 1.0);
    #include <colorspace_fragment>
  }
`;

/** The ground and accent in use on `stage`, whatever way the CSS writes them. */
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
  };
}

/** `stage` is the element behind the canvas; its colours are the scene's. */
export function createDocamendScene(canvas, { stage, light = false, onLayout }) {
  let theme = readTheme(stage);
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NoToneMapping;
  const scene = new Scene();
  const root = new Group();
  scene.add(root);
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.z = CAMERA_Z;

  const sheet = new PlaneGeometry(1, PAGE_RATIO, 14, 14);
  // Finer print only pays off when there are pixels to spare; otherwise it flickers.
  const crispness = { value: 0 };
  const createPaper = (map, options) =>
    new ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: 2,
      uniforms: {
        page: { value: map },
        backdrop: { value: theme.backdrop },
        accent: { value: theme.accent },
        look: { value: new Vector4() },
        crispness,
      },
      ...options,
    });

  /* ---- the crowd --------------------------------------------------------- */
  const COUNT = light ? 30 : 56;
  const crowdWidth = light ? 384 : 640;
  const crowdMap = drawCrowd(crowdWidth);
  const crowdGeometry = sheet.clone();
  const looks = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4).setUsage(DynamicDrawUsage);
  crowdGeometry.setAttribute("look", looks);
  const crowd = new InstancedMesh(
    crowdGeometry,
    createPaper(crowdMap, { defines: { CROWD: CROWD_VARIANTS, EDGE: "0.014" } }),
    COUNT
  );
  crowd.instanceMatrix.setUsage(DynamicDrawUsage);
  crowd.frustumCulled = false;
  root.add(crowd);

  /* ---- the two agreements ------------------------------------------------ */
  const createAgreement = (version, place) => {
    const { texture, lines, words } = drawAgreement(version, light ? 1200 : 1536);
    const mesh = new Mesh(sheet, createPaper(texture, { defines: { EDGE: "0.004" } }));
    mesh.frustumCulled = false;
    root.add(mesh);
    const marks = [];
    const addMark = (kind, [x, y, w, h], order, total) => {
      const material = new MeshBasicMaterial({
        color: MARKS[kind],
        blending: MultiplyBlending,
        transparent: true,
        depthWrite: false,
      });
      const mark = new Mesh(new PlaneGeometry(1, 1).translate(0.5, 0, 0), material);
      mark.position.set(x - 0.5, (0.5 - y - h / 2) * PAGE_RATIO, 0.004 + (kind === "proof" ? 0 : 0.002));
      mark.userData = { kind, width: w, height: h * PAGE_RATIO, order, total };
      mesh.add(mark);
      marks.push(mark);
    };
    if (version === "new") lines.forEach((rect, i) => addMark("proof", rect, i, lines.length));
    words.forEach((rect, i) => addMark(version, rect, i, words.length));
    // Where threads meet the page: its margins, level with the marked clause.
    const level = (0.5 - lines[0][1] - lines[0][3] / 2) * PAGE_RATIO;
    const anchors = { "": new Vector3(-0.42, level, 0), End: new Vector3(0.42, level, 0) };
    return { version, mesh, marks, anchors, texture, place };
  };
  const agreements = [createAgreement("new", NEW_PAGE), createAgreement("old", OLD_PAGE)];

  /* ---- where every page is ----------------------------------------------- */
  const size = { w: 1, h: 1 };
  let places = LANDSCAPE;
  const tan = Math.tan((FOV / 2) * (Math.PI / 180));
  /** World position of a point given in fractions of the screen. */
  const at = (out, [x, y], z = 0) => {
    const half = (CAMERA_Z - z) * tan;
    return out.set((x * 2 - 1) * half * camera.aspect, (1 - y * 2) * half, z);
  };
  const scaleFor = (fraction, z = 0) => (fraction * 2 * (CAMERA_Z - z) * tan) / PAGE_RATIO;

  // Repeatable scatter, so the pages fly the same way on every visit.
  const scatter = (i, salt) => {
    const value = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
    return (value - Math.floor(value)) * 2 - 1;
  };

  /** How wide things spread. */
  let wide = 1;
  /** Where the row of pages begins, so that the first one is all on the screen. */
  let rowStart = 0;
  let rowEnd = 0;
  let rowGrowth = 1;
  let pileGrowth = 1;
  const findRow = (stacked) => {
    wide = Math.min(1.15, Math.max(0.42, camera.aspect / 1.8));
    const [x, , height] = places.queue;
    const edge = (CAMERA_Z - ROW_NEAR) * tan * camera.aspect;
    const middle = (x * 2 - 1) * CAMERA_Z * tan * camera.aspect;
    const page = scaleFor(height);
    rowStart = 0.5 * page - 0.94 * edge - middle;
    rowEnd = 0.8 * (CAMERA_Z - ROW_FAR) * tan * camera.aspect - 0.45 * page - middle;
    if (!stacked) {
      rowStart = Math.max(-2.1 * wide, rowStart);
      rowEnd = 2.5 * wide;
    }
    rowGrowth = stacked ? height / ROW_SIZE : 1;
    pileGrowth = stacked ? places.pile[2] / PILE_SIZE : 1;
  };

  const euler = new Euler();
  const pose = { position: new Vector3(), turn: new Quaternion(), scale: 1, bend: 0, dim: 0, glow: 0 };
  const target = new Vector3();
  const turn = new Quaternion();
  const normal = new Vector3();
  const PILE_TURN = new Quaternion().setFromEuler(new Euler(-0.98, 0.1, 0.52));
  const blend = (amount, { scale, bend = 0, dim = 0 }) => {
    pose.position.lerp(target, amount);
    pose.turn.slerp(turn, amount);
    pose.scale = mix(pose.scale, scale, amount);
    pose.bend = mix(pose.bend, bend, amount);
    pose.dim = mix(pose.dim, dim, amount);
  };

  /** Pose of the page at `k` (0 to 1) through the document. */
  const poseCrowd = (i, k, p, time) => {
    const ring = (spread) => {
      const angle = k * Math.PI * 2 * 5.17 + time * 0.09 + scatter(i, 1) * 0.3;
      const near = Math.sin(angle);
      const reach = 1 + scatter(i, 2) * 0.2;
      at(target, places.ring);
      target.x += Math.cos(angle) * 4.7 * wide * reach * spread;
      target.y += -near * 2.1 + scatter(i, 3) * 0.75;
      target.z = near * 3.2 * reach - 1.6;
      turn.setFromEuler(
        euler.set(
          scatter(i, 4) * 0.8 + Math.sin(time * 0.35 + i) * 0.22,
          scatter(i, 5) * 1.1 + Math.cos(time * 0.3 + i * 2) * 0.28,
          scatter(i, 6) * 0.9 + Math.sin(time * 0.2 + i * 3) * 0.12
        )
      );
      return {
        scale: 0.86,
        bend: 0.1 + scatter(i, 7) * 0.05 + Math.sin(time * 0.9 + i) * 0.035,
        dim: smooth(0.4, -4.4, target.z) * 0.78,
      };
    };

    const first = ring(1);
    pose.position.copy(target);
    pose.turn.copy(turn);
    Object.assign(pose, first, { glow: 0 });

    // Falls into a pile, last page first.
    const late = (1 - k) * 0.07;
    const gathered = ease(0.07 + late * 0.6, 0.14 + late * 0.6, p);
    if (gathered > 0) {
      normal.set(0, 0, 1).applyQuaternion(PILE_TURN);
      at(target, places.pile).addScaledVector(normal, (0.5 - k) * 1.35 * pileGrowth);
      turn.setFromEuler(euler.set(0, 0, scatter(i, 8) * 0.035)).premultiply(PILE_TURN);
      blend(gathered, { scale: scaleFor(places.pile[2]) });
      pose.position.y += Math.sin(gathered * Math.PI) * 0.9;
      pose.bend += Math.sin(gathered * Math.PI) * 0.16;
    }

    // Stands up in a row, and a scan passes from the first page to the last.
    const stood = ease(0.31 + k * 0.05, 0.37 + k * 0.05, p);
    if (stood > 0) {
      const scan = smooth(0.405, 0.51, p) * 1.3 - 0.15;
      const seen = Math.exp(-(((k - scan) / 0.045) ** 2));
      const waiting = ease(0.51, 0.58, p);
      at(target, places.queue);
      target.x += mix(rowStart, rowEnd, k) + waiting * 0.9 * wide;
      target.y += (mix(-0.62, 0.95, k) + seen * 0.46 + waiting * 0.3) * rowGrowth;
      target.z = mix(ROW_NEAR, ROW_FAR, k) - waiting * 3.4;
      turn.setFromEuler(euler.set(0.04, -0.52, 0.02));
      blend(stood, { scale: scaleFor(places.queue[2]), dim: mix(k * 0.62, 0.86, waiting) });
      pose.glow = seen * stood;
      pose.dim *= 1 - seen * 0.9;
    }

    // Lets go again at the end.
    const freed = ease(0.87 + late * 0.5, 0.955 + late * 0.5, p);
    if (freed > 0) blend(freed, ring(1.12));
    return freed;
  };

  /** The agreements leave the crowd to be read. */
  const poseAgreement = ({ version, place }, p, time) => {
    const freed = poseCrowd(version === "new" ? 101 : 202, place, p, time);
    const isNew = version === "new";
    const chosen = isNew ? ease(0.505, 0.585, p) : ease(0.695, 0.775, p);
    if (chosen === 0) return 0;
    const paired = ease(0.69, 0.77, p);
    const held = chosen * (1 - freed);
    const [x, y, height] = isNew
      ? places.proof.map((value, i) => mix(value, places.new[i], paired))
      : places.old;
    at(target, [x, y], 1);
    target.y += Math.sin(time * 0.8 + place * 9) * 0.02;
    turn.setFromEuler(euler.set(0.02, isNew ? mix(-0.13, -0.09, paired) : 0.09, 0));
    blend(held, { scale: scaleFor(height, 1) });
    pose.glow *= 1 - held;
    pose.bend += Math.sin(held * Math.PI) * 0.2;
    pose.position.z += Math.sin(held * Math.PI) * 0.7;
    return held;
  };

  /* ---- frame -------------------------------------------------------------- */
  const matrix = new Matrix4();
  const scaling = new Vector3();
  const lean = { x: 0, y: 0, toX: 0, toY: 0 };
  let wanted = 0;
  let progress = 0;
  let clock = 0;
  let livelyUntil = 0;

  const update = (dt) => {
    clock += dt;
    const glide = 1 - Math.exp(-dt * 8);
    progress += (wanted - progress) * glide;
    if (Math.abs(wanted - progress) < 0.00005) progress = wanted;
    lean.x += (lean.toX - lean.x) * glide * 0.5;
    lean.y += (lean.toY - lean.y) * glide * 0.5;
    root.rotation.set(lean.y * 0.025, lean.x * 0.04, 0);

    for (let i = 0; i < COUNT; i += 1) {
      poseCrowd(i, i / (COUNT - 1), progress, clock);
      matrix.compose(pose.position, pose.turn, scaling.setScalar(pose.scale));
      crowd.setMatrixAt(i, matrix);
      looks.setXYZW(i, i % CROWD_VARIANTS, pose.bend, pose.dim, pose.glow);
    }
    crowd.instanceMatrix.needsUpdate = true;
    looks.needsUpdate = true;

    const paired = smooth(0.7, 0.755, progress);
    const drawn = {
      proof: span(0.585, 0.635, progress),
      old: span(0.775, 0.81, progress),
      new: span(0.79, 0.825, progress),
    };
    const gone = smooth(0.875, 0.9, progress);
    const threads = {};
    agreements.forEach((agreement) => {
      const { mesh, marks, anchors, version } = agreement;
      const held = poseAgreement(agreement, progress, clock);
      mesh.position.copy(pose.position);
      mesh.quaternion.copy(pose.turn);
      mesh.scale.setScalar(pose.scale);
      mesh.material.uniforms.look.value.set(0, pose.bend, pose.dim, pose.glow);
      marks.forEach((mark) => {
        const { kind, width, height, order, total } = mark.userData;
        const fade = kind === "proof" ? Math.max(paired, gone) : gone;
        // Lines are marked one after the other, like a hand would.
        const amount = clamp(drawn[kind] * total - order) * (held > 0.98 || fade < 1 ? 1 : 0);
        mark.visible = amount > 0.001 && fade < 1;
        mark.scale.set(Math.max(0.001, amount * width), height, 1);
        mark.material.color.set(MARKS[kind]).lerp(WHITE, fade);
      });
      mesh.updateWorldMatrix(true, false);
      Object.entries(anchors).forEach(([end, anchor]) => {
        const point = mesh.localToWorld(target.copy(anchor)).project(camera);
        threads[version + end] = [((point.x + 1) / 2) * size.w, ((1 - point.y) / 2) * size.h];
      });
    });

    onLayout?.({
      progress,
      threads,
      drawn: {
        proof: smooth(0.62, 0.665, progress) * (1 - smooth(0.69, 0.7, progress)),
        old: smooth(0.805, 0.835, progress) * (1 - smooth(0.862, 0.872, progress)),
        new: smooth(0.825, 0.85, progress) * (1 - smooth(0.862, 0.872, progress)),
      },
    });
  };

  const draw = (dt) => {
    update(dt);
    renderer.render(scene, camera);
  };
  const fitCanvas = () => {
    const ratio = pixelRatioFor(size.w, size.h, light);
    crispness.value = -0.6 * Math.min(1, Math.max(0, ratio / (window.devicePixelRatio || 1) - 1));
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.w, size.h, false);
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
      warmUp(renderer, scene, camera, [crowdMap, ...agreements.map(({ texture }) => texture)]),
    resize(w, h) {
      Object.assign(size, { w, h });
      const stacked = isStacked(w, h);
      places = stacked ? aboveWords(stage, w, h) : fitted(LANDSCAPE, w / h / ROOMY);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      findRow(stacked);
      fitCanvas();
      if (!loop.running) draw(0);
    },
    setRunning: loop.setRunning,
    refreshTheme() {
      theme = readTheme(stage);
      [crowd, ...agreements.map(({ mesh }) => mesh)].forEach(({ material }) => {
        material.uniforms.backdrop.value = theme.backdrop;
        material.uniforms.accent.value = theme.accent;
      });
      if (!loop.running) draw(0);
    },
    /** How far the visitor has scrolled through the scene, 0 to 1. */
    setProgress(value) {
      wanted = clamp(value);
    },
    setLean(x, y) {
      lean.toX = x;
      lean.toY = y;
      livelyUntil = performance.now() + 900;
    },
    dispose() {
      loop.setRunning(false);
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      crowd.dispose();
      crowdMap.dispose();
      agreements.forEach(({ texture }) => texture.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
