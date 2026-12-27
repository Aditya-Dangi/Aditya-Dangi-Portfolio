import {
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  Curve,
  DoubleSide,
  ExtrudeGeometry,
  Fog,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshMatcapMaterial,
  NeutralToneMapping,
  Object3D,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  SRGBColorSpace,
  Scene,
  ShapeGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { warmUp } from "../../../lib/warmUp";
import { clamp, ramp, whenFontReady } from "./motion";
import { addLights, plastic, readColors, rounded } from "./pieces";

/**
 * Credit cards streaming through a scanner. One gets pulled out, its risk is
 * rated, and it is locked while the rest carry on. Every card in the stream is
 * an instance of one of three designs, so the whole stream is six draw calls.
 *
 * The payments are made up, and the cards say "sample card".
 */

const WIDTH = 1.586;
const HEIGHT = 1;
const CARDS = 72;
const DESIGNS = 3;
/** Where on the path the scanner stands. */
const GATE = 0.5;
/** How far a card slides up when it is pointed at. */
const PULL = 0.46;
/** The cards beside it move over by this many places, and those further on by less. */
const SPREAD = 0.9;
const SPREAD_OVER = 6;
/**
 * Where the row turns away from the visitor the cards lie in one line and would
 * cut through each other. This much more space opens up there, this far around.
 */
const GAP = 2.1;
const GAP_WIDTH = 0.026;
const WHITE = new Color("#ffffff");
const CARD_FONT = "600 58px Archivo, sans-serif";

const PAYMENTS = [
  ["₹1,240", "Groceries", "Low"],
  ["₹200", "Metro card", "Low"],
  ["₹2,100", "Petrol", "Low"],
  ["₹860", "Bookshop", "Low"],
  ["₹3,460", "Electricity bill", "Low"],
  ["₹7,999", "Online order", "Medium"],
  ["₹1,875", "Restaurant", "Low"],
  ["₹349", "Phone recharge", "Low"],
];

/** Places of the reason labels: a point on the card, then an offset in pixels. */
const REASONS_BESIDE = [
  [0.55, 0.36, 128, -84],
  [0.8, 0.02, 84, 6],
  [0.55, -0.4, 128, 84],
];
const REASONS_AROUND = [
  [-0.45, 0.3, -6, -84],
  [0.5, 0.2, 14, -84],
  [0.1, -0.5, 0, 34],
];

/** The bow of the padlock: up, around, and down again. */
class Shackle extends Curve {
  getPoint(t) {
    const leg = 0.16;
    const radius = 0.155;
    const total = 2 * leg + Math.PI * radius;
    const along = t * total;
    if (along < leg) return new Vector3(-radius, along, 0);
    if (along > total - leg) return new Vector3(radius, total - along, 0);
    const angle = Math.PI - (along - leg) / radius;
    return new Vector3(Math.cos(angle) * radius, leg + Math.sin(angle) * radius, 0);
  }
}

/* What the channels of a card's picture stand for. */
const DETAIL = "rgb(255, 0, 0)";
const INK = "rgb(0, 255, 0)";
const CHIP = "rgb(0, 0, 255)";
const CHIP_LINES = "rgb(255, 0, 255)";

/**
 * The picture of a card, without its colours: each channel marks where one of
 * them goes. The graphics card fills them in, so a new theme needs no redraw.
 * Painted in main memory, which spares the graphics card a slow first time.
 */
function createArt(pattern, number) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 646;
  const x = canvas.getContext("2d", { willReadFrequently: true });
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;

  const paint = () => {
    x.globalAlpha = 1;
    x.fillStyle = "#000000";
    x.fillRect(0, 0, 1024, 646);
    x.strokeStyle = DETAIL;
    x.lineWidth = 2.5;
    if (pattern === "rings") {
      for (let i = 0; i < 15; i += 1) {
        x.beginPath();
        x.arc(1010, 660, 90 + i * 44, 0, Math.PI * 2);
        x.stroke();
      }
    }
    if (pattern === "lines") {
      for (let i = -8; i < 26; i += 1) {
        x.beginPath();
        x.moveTo(i * 46, 646);
        x.lineTo(i * 46 + 330, 0);
        x.stroke();
      }
    }
    if (pattern === "split") {
      x.fillStyle = DETAIL;
      x.beginPath();
      x.moveTo(560, 0);
      x.lineTo(1024, 0);
      x.lineTo(1024, 646);
      x.lineTo(270, 646);
      x.fill();
    }
    // Chip and contactless sign.
    x.fillStyle = CHIP;
    x.beginPath();
    x.roundRect(76, 214, 138, 104, 18);
    x.fill();
    x.strokeStyle = CHIP_LINES;
    x.lineWidth = 3;
    x.beginPath();
    [
      [76, 250, 122, 250],
      [76, 284, 122, 284],
      [168, 250, 214, 250],
      [168, 284, 214, 284],
      [145, 214, 145, 236],
      [145, 296, 145, 318],
    ].forEach(([ax, ay, bx, by]) => {
      x.moveTo(ax, ay);
      x.lineTo(bx, by);
    });
    x.roundRect(122, 236, 46, 60, 10);
    x.stroke();
    x.strokeStyle = INK;
    x.lineWidth = 7;
    x.lineCap = "round";
    [22, 40, 58].forEach((radius) => {
      x.beginPath();
      x.arc(244, 266, radius, -0.7, 0.7);
      x.stroke();
    });
    x.fillStyle = INK;
    x.font = CARD_FONT;
    x.fillText(`••••  ••••  ••••  ${number}`, 76, 444);
    x.font = "700 44px Archivo, sans-serif";
    x.fillText("credit", 76, 112);
    x.font = "500 30px Archivo, sans-serif";
    x.globalAlpha = 0.75;
    x.fillText("SAMPLE CARD", 76, 560);
    x.fillText("08/29", 860, 560);
    texture.needsUpdate = true;
  };
  return { texture, paint };
}

const CARD_SHADER = /* glsl */ `
  vec3 cardMask = texture2D(map, vMapUv).rgb;
  vec3 cardColor = mix(cardGround, cardDetail, cardMask.r);
  cardColor = mix(cardColor, cardInk, cardMask.g);
  vec3 chipColor = mix(vec3(0.62, 0.56, 0.44), vec3(0.16, 0.14, 0.08), cardMask.r);
  diffuseColor.rgb *= mix(cardColor, chipColor, cardMask.b);
`;

/** Printed plastic: colours in a card's picture. */
function createPrint(art) {
  const material = plastic({ map: art.texture });
  const palette = { ground: new Color(), ink: new Color(), detail: new Color() };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.cardGround = { value: palette.ground };
    shader.uniforms.cardInk = { value: palette.ink };
    shader.uniforms.cardDetail = { value: palette.detail };
    shader.fragmentShader = `uniform vec3 cardGround, cardInk, cardDetail;
      ${shader.fragmentShader.replace("#include <map_fragment>", CARD_SHADER)}`;
  };
  material.customProgramCacheKey = () => "card-print";
  return { material, palette };
}

/** Everything the scene takes from the current theme. */
function readTheme() {
  const { color, ground, accent, ink, isLight, tint } = readColors();

  return {
    isLight,
    ground,
    accent,
    designs: isLight
      ? [
          { ground: ink, ink: tint(0.95), detail: tint(0.16, 0.5) },
          { ground: color("--surface-1"), ink, detail: tint(0.62, 0.7) },
          { ground: tint(0.5, 0.45), ink, detail: tint(0.43, 0.45) },
        ]
      : [
          { ground: tint(0.15), ink: tint(0.88, 0.5), detail: tint(0.28) },
          { ground: tint(0.86, 0.4), ink: tint(0.01, 0.5), detail: tint(0.68, 0.3) },
          { ground: tint(0.4, 0.3), ink: tint(0.94, 0.5), detail: tint(0.47, 0.3) },
        ],
    flagged: {
      ground: accent,
      ink: color("--text-on-accent"),
      detail: accent.clone().lerp(WHITE, 0.22),
    },
    blocked: isLight
      ? { ground: tint(0.32, 0.35), ink: tint(0.85, 0.5), detail: tint(0.38, 0.35) }
      : { ground: tint(0.3, 0.3), ink: tint(0.62, 0.3), detail: tint(0.36, 0.3) },
  };
}

const copyPalette = (palette, colors) =>
  Object.keys(palette).forEach((part) => palette[part].copy(colors[part]));

/** Polished steel, painted: what a chrome ball in a bright room looks like. */
function createChrome() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const x = canvas.getContext("2d");
  const bands = x.createLinearGradient(40, 0, 90, 256);
  [
    [0, "#ffffff"],
    [0.24, "#e8ecf1"],
    [0.42, "#98a1ad"],
    [0.5, "#4a525d"],
    [0.58, "#7c8590"],
    [0.8, "#c9d0d8"],
    [1, "#6d757f"],
  ].forEach(([at, color]) => bands.addColorStop(at, color));
  x.fillStyle = bands;
  x.fillRect(0, 0, 256, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshMatcapMaterial({ matcap: texture });
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ stage: HTMLElement }} options stage holds the labels, by data attribute
 */
export function createCardsScene(canvas, { stage }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 60);
  camera.position.z = 9;
  const setLights = addLights(scene);
  scene.fog = new Fog("#000000", 9, 23);
  const root = new Group();
  scene.add(root);

  /* ---- cards ------------------------------------------------------------- */
  const face = new ShapeGeometry(rounded(WIDTH, HEIGHT, 0.075), 10);
  const { position, uv } = face.attributes;
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(i, position.getX(i) / WIDTH + 0.5, position.getY(i) / HEIGHT + 0.5);
  }
  face.translate(0, 0, 0.0135);
  const body = new ExtrudeGeometry(rounded(WIDTH - 0.008, HEIGHT - 0.008, 0.072), {
    depth: 0.016,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    bevelSegments: 2,
    curveSegments: 10,
  });
  body.translate(0, 0, -0.008);

  const stream = [
    ["rings", "4821"],
    ["lines", "0937"],
    ["split", "6150"],
  ].map(([pattern, number], design) => {
    const art = createArt(pattern, number);
    const { material, palette } = createPrint(art);
    const fronts = new InstancedMesh(face, material, CARDS / DESIGNS);
    const bodies = new InstancedMesh(body, plastic(), CARDS / DESIGNS);
    [fronts, bodies].forEach((mesh) => {
      mesh.frustumCulled = false;
      mesh.userData.design = design;
      root.add(mesh);
    });
    for (let i = 0; i < CARDS / DESIGNS; i += 1) fronts.setColorAt(i, WHITE);
    return { art, palette, fronts, bodies };
  });
  const fronts = stream.map((set) => set.fronts);

  /* ---- the odd one out, and its lock -------------------------------------- */
  const flaggedArt = createArt("rings", "7302");
  const flaggedPrint = createPrint(flaggedArt);
  const flagged = new Group();
  const flaggedBody = new Mesh(body, plastic());
  flagged.add(new Mesh(face, flaggedPrint.material), flaggedBody);
  root.add(flagged);

  const lock = new Group();
  const lockMaterial = plastic({ specular: "#8a8a8a", shininess: 60 });
  const lockBody = new Mesh(
    new ExtrudeGeometry(rounded(0.52, 0.42, 0.07), {
      depth: 0.13,
      bevelSize: 0.018,
      bevelThickness: 0.018,
      bevelSegments: 5,
    }),
    lockMaterial
  );
  lockBody.position.z = -0.065;
  const keyhole = new Mesh(
    new ShapeGeometry(rounded(0.045, 0.13, 0.022)),
    new MeshBasicMaterial({ color: "#0b0f14" })
  );
  keyhole.position.set(0, -0.02, 0.086);
  const chrome = createChrome();
  const shackle = new Mesh(new TubeGeometry(new Shackle(), 60, 0.035, 16), chrome);
  lock.add(lockBody, keyhole, shackle);
  root.add(lock);

  /* ---- path and scanner --------------------------------------------------- */
  const path = new CatmullRomCurve3(
    [
      [-15, 6.2, -15],
      [-6, 3.9, -9],
      [0.6, 1.9, -4.6],
      [4.4, 0.1, -2.6],
      [5.4, -2.6, -4.4],
      [0.5, -4.6, -8.5],
      [-9, -6.4, -14],
    ].map((point) => new Vector3(...point))
  );
  const gate = new Group();
  const gateMaterial = new MeshBasicMaterial({ fog: false });
  const opening = rounded(2.27, 1.67, 0.13);
  const frame = rounded(2.35, 1.75, 0.16);
  frame.holes.push(new Path(opening.getPoints(12)));
  const beam = new Mesh(new PlaneGeometry(2.27, 0.022), gateMaterial);
  const veil = new Mesh(
    new ShapeGeometry(opening),
    new MeshBasicMaterial({
      transparent: true,
      opacity: 0.1,
      side: DoubleSide,
      depthWrite: false,
      fog: false,
    })
  );
  gate.add(new Mesh(new ExtrudeGeometry(frame, { depth: 0.05, bevelEnabled: false }), gateMaterial), beam, veil);
  root.add(gate);

  const spot = new Vector3();
  const heading = new Vector3();
  const toCamera = new Vector3();
  const lookAt = new Vector3();
  /** How much the row comes towards the visitor at `u`, or goes away below 0. */
  const survey = (u) => {
    path.getPointAt(u, spot);
    path.getTangentAt(u, heading);
    toCamera.copy(camera.position).sub(spot).normalize();
    return heading.dot(toCamera);
  };
  /** Puts something on the path, turned part of the way towards the visitor. */
  const ride = (object, u, turn = 0.62) => {
    // Changes sides little by little where the row turns away.
    heading.multiplyScalar(clamp(survey(u) / 0.35, -1, 1) * (1 - turn)).addScaledVector(toCamera, turn);
    object.position.copy(spot);
    object.up.set(0.12, 1, 0);
    object.lookAt(lookAt.copy(spot).add(heading.normalize()));
  };
  /** Where the row turns away; it depends on how far away the visitor is. */
  let bend = GATE;
  const findBend = () => {
    let [near, far] = [0.4, 0.6];
    for (let i = 0; i < 16; i += 1) {
      bend = (near + far) / 2;
      if (survey(bend) > 0) near = bend;
      else far = bend;
    }
  };
  /** Opens the row up around the bend, and leaves its far ends where they are. */
  const openUp = (u) =>
    u + GAP * GAP_WIDTH * Math.tanh((u - bend) / GAP_WIDTH) * (1 - (2 * u - 1) ** 4);

  /* ---- theme -------------------------------------------------------------- */
  let theme;
  const refreshTheme = () => {
    theme = readTheme();
    const { isLight, accent, ground } = theme;
    scene.fog.color.copy(ground);
    gateMaterial.color.copy(accent);
    veil.material.color.copy(accent);
    lockMaterial.color.copy(accent);
    stream.forEach(({ palette, bodies }, i) => {
      copyPalette(palette, theme.designs[i]);
      bodies.material.color.copy(theme.designs[i].ground).multiplyScalar(isLight ? 0.6 : 0.9);
    });
    setLights(isLight);
  };
  refreshTheme();
  const arts = [flaggedArt, ...stream.map(({ art }) => art)];
  let isGone = false;
  whenFontReady(CARD_FONT, () => {
    if (!isGone) arts.forEach((art) => art.paint());
  });

  /* ---- labels ------------------------------------------------------------- */
  const tip = stage.querySelector("[data-tip]");
  const [tipAmount, tipName, tipRisk] = tip.querySelectorAll("b, span, i");
  const reasons = [...stage.querySelectorAll("[data-reason]")];
  const lines = [...stage.querySelectorAll("line")];
  const scale = stage.querySelector("[data-scale]");
  const levels = [...scale.children];

  const size = { w: 1, h: 1 };
  let isStacked = false;
  const point = new Vector3();
  const toStage = () => {
    point.project(camera);
    return [((point.x + 1) / 2) * size.w, ((1 - point.y) / 2) * size.h];
  };
  const onCard = (x, y) => toStage(flagged.localToWorld(point.set(x, y, 0.02)));

  const card = new Object3D();
  const from = new Object3D();
  const to = new Object3D();
  const matrix = new Matrix4();
  const ray = new Raycaster();
  const aim = new Vector2();
  const color = new Color();
  const lift = new Float32Array(CARDS);
  const shift = new Float32Array(CARDS);
  // The cards where they would be if nobody pointed at them. What the pointer is
  // on is found here: a card that moves out from under it must not lose it.
  const resting = stream.map((_, design) => {
    const mesh = new InstancedMesh(new PlaneGeometry(WIDTH, HEIGHT), undefined, CARDS / DESIGNS);
    mesh.userData.design = design;
    mesh.matrixAutoUpdate = false;
    return mesh;
  });
  const cardAt = (meshes) => {
    const [hit] = ray.intersectObjects(meshes);
    // Cards further back have faded into the fog.
    return hit && hit.distance < 17 ? hit.instanceId * DESIGNS + hit.object.userData.design : -1;
  };
  /** Makes room on both sides of a card that is pulled out. */
  const spread = () => {
    shift.fill(0);
    lift.forEach((amount, i) => {
      if (amount < 0.002) return;
      for (let k = 1; k < SPREAD_OVER * 4; k += 1) {
        const by = (amount * SPREAD * Math.exp(-(k - 1) / SPREAD_OVER)) / CARDS;
        shift[(i + k) % CARDS] += by;
        shift[(i - k + CARDS) % CARDS] -= by;
      }
    });
  };
  const lean = { x: 0, y: 0 };
  let flow = 0;
  let hovered = -1;

  const showPayment = () => {
    tip.classList.toggle("is-on", hovered >= 0);
    if (hovered < 0) return;
    const [amount, name, risk] = PAYMENTS[hovered % PAYMENTS.length];
    if (tipName.textContent !== name) {
      tipAmount.textContent = amount;
      tipName.textContent = name;
      tipRisk.textContent = `${risk} risk`;
    }
    fronts[hovered % DESIGNS].getMatrixAt(Math.floor(hovered / DESIGNS), matrix);
    root.localToWorld(point.set(0, 0.5, 0).applyMatrix4(matrix));
    const [x, y] = toStage();
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 12)}px) translate(-50%, -100%)`;
  };

  return {
    /** One thing at a time: all at once would freeze the page for a moment. */
    async warmUp() {
      const meshes = [];
      scene.traverse((object) => object.isMesh && meshes.push(object));
      for (const mesh of meshes) await renderer.compileAsync(mesh, camera, scene);
      for (const { texture, paint } of arts) {
        paint();
        await warmUp(renderer, scene, camera, [texture]);
      }
      await warmUp(renderer, scene, camera, [chrome.matcap]);
    },
    resize(w, h, ratio, stacked) {
      Object.assign(size, { w, h });
      isStacked = stacked;
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.z = stacked ? 12.5 : 9;
      camera.updateProjectionMatrix();
      findBend();
    },
    refreshTheme,
    draw(p, dt, time, pointer) {
      const out = ramp(p, 0.2, 0.4);
      const shut = ramp(p, 0.74, 0.86);
      // The stream slows down while the visitor reads about the one card.
      const pace = (1 - 0.75 * out * (1 - ramp(p, 0.86, 0.96))) * (hovered >= 0 ? 0.12 : 1);
      flow = (flow + dt * 0.022 * pace) % 1;
      const follow = Math.min(1, dt * 4);
      lean.x += ((pointer ? pointer[0] / size.w - 0.5 : 0) - lean.x) * follow;
      lean.y += ((pointer ? pointer[1] / size.h - 0.5 : 0) - lean.y) * follow;
      root.rotation.set(lean.y * 0.05, lean.x * 0.09, 0);
      root.position.set(isStacked ? -1.9 : 0, isStacked ? -0.9 : 0, 0);
      ride(gate, GATE, 0.3);
      beam.position.set(0, Math.sin(time / 520) * 0.76, 0.03);
      scene.fog.near = (isStacked ? 13 : 9) - out * 1.5;
      scene.fog.far = (isStacked ? 27 : 23) - out * 4;

      const canPoint = Boolean(pointer) && p < 0.24;
      for (let i = 0; i < CARDS; i += 1) {
        lift[i] += ((hovered === i ? 1 : 0) - lift[i]) * Math.min(1, dt * 9);
      }
      spread();
      for (let i = 0; i < CARDS; i += 1) {
        const place = (i / CARDS + flow + p * 0.12) % 1;
        // Both ends of the path are far away in the fog.
        const u = clamp(openUp(clamp(place + shift[i])));
        const set = stream[i % DESIGNS];
        const slot = Math.floor(i / DESIGNS);
        if (canPoint) {
          ride(card, clamp(openUp(place)));
          card.updateMatrix();
          resting[i % DESIGNS].setMatrixAt(slot, card.matrix);
        }
        ride(card, u);
        // Only along its own plane, or it would cut through the cards around it,
        // and not inside the scanner, which has no room above it.
        if (lift[i] > 0.002) {
          card.translateY(lift[i] * PULL * ramp(Math.abs(u - GATE), 0.012, 0.045));
        }
        card.updateMatrix();
        set.fronts.setMatrixAt(slot, card.matrix);
        set.bodies.setMatrixAt(slot, card.matrix);
        // Lit up while the scanner reads it.
        const read = Math.max(0, 1 - Math.abs(u - GATE) / 0.022);
        set.fronts.setColorAt(slot, color.copy(WHITE).lerp(theme.accent, read * 0.8));
      }
      stream.forEach((set) => {
        set.fronts.instanceMatrix.needsUpdate = true;
        set.bodies.instanceMatrix.needsUpdate = true;
        set.fronts.instanceColor.needsUpdate = true;
        // Out of date now; hovering works it out again.
        set.fronts.boundingSphere = null;
      });

      ride(from, clamp(GATE - (0.2 - p) * 0.9, 0.02, GATE + 0.02));
      from.translateY(0.12);
      to.position.set(isStacked ? 1.9 : 1.72, (isStacked ? 0.1 : 0.22) + Math.sin(time / 1100) * 0.03, 2.7);
      to.rotation.set(-0.08, -0.36 + 0.3 * ramp(p, 0.42, 0.7), 0.05);
      flagged.position.lerpVectors(from.position, to.position, out);
      flagged.position.y += Math.sin(out * Math.PI) * 0.7;
      flagged.quaternion.slerpQuaternions(from.quaternion, to.quaternion, out);
      flagged.rotateY(Math.PI * 2 * ramp(p, 0.22, 0.42));
      flagged.scale.setScalar(1 + out * (isStacked ? 0.25 : 0.42));
      // Its colour drains away as it is blocked.
      Object.entries(flaggedPrint.palette).forEach(([part, value]) =>
        value.copy(theme.flagged[part]).lerp(theme.blocked[part], shut)
      );
      flaggedBody.material.color.copy(flaggedPrint.palette.ground);

      const drop = ramp(p, 0.72, 0.82);
      lock.visible = p > 0.72;
      lock.position.copy(flagged.position);
      lock.quaternion.copy(flagged.quaternion);
      lock.translateZ(0.16 + (1 - drop) * 1.6);
      lock.translateY(-0.08 + (1 - drop) * 1.9);
      lock.scale.setScalar(isStacked ? 1.15 : 1.35);
      shackle.position.y = 0.19 + 0.13 * (1 - ramp(p, 0.83, 0.87));
      scene.updateMatrixWorld();

      const before = hovered;
      hovered = -1;
      if (canPoint) {
        aim.set((pointer[0] / size.w) * 2 - 1, 1 - (pointer[1] / size.h) * 2);
        ray.setFromCamera(aim, camera);
        resting.forEach((mesh) => {
          mesh.matrixWorld.copy(root.matrixWorld);
          mesh.boundingSphere = null;
        });
        // It keeps the pointer for as long as it is seen under it.
        hovered = before >= 0 && cardAt(fronts) === before ? before : cardAt(resting);
      }
      showPayment();

      const places = isStacked ? REASONS_AROUND : REASONS_BESIDE;
      reasons.forEach((label, i) => {
        const isOn = p > 0.42 + i * 0.045 && p < 0.73;
        const [atX, atY, dx, dy] = places[i];
        const [x, y] = onCard(atX, atY);
        label.classList.toggle("is-on", isOn);
        label.style.transform = `translate(${Math.round(x + dx)}px, ${Math.round(y + dy)}px) translate(${isStacked ? "-50%" : "0"}, -50%)`;
        lines[i].classList.toggle("is-on", isOn && !isStacked);
        lines[i].setAttribute("x1", x);
        lines[i].setAttribute("y1", y);
        lines[i].setAttribute("x2", x + dx);
        lines[i].setAttribute("y2", y + dy);
      });
      const [x, y] = onCard(0, -0.5);
      scale.classList.toggle("is-on", p > 0.52);
      scale.style.transform = `translate(${Math.round(x)}px, ${Math.round(y + (isStacked ? 92 : 74))}px) translate(-50%, 0)`;
      levels.forEach((level, i) => level.classList.toggle("is-lit", p > 0.56 + i * 0.043));

      renderer.render(scene, camera);
    },
    dispose() {
      isGone = true;
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      stream.forEach((set) => {
        set.fronts.dispose();
        set.bodies.dispose();
      });
      resting.forEach((mesh) => {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.dispose();
      });
      arts.forEach(({ texture }) => texture.dispose());
      chrome.matcap.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
