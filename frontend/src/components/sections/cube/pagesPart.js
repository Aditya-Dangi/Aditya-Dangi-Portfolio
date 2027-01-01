import { BoxGeometry, DynamicDrawUsage, Euler, InstancedMesh, Mesh, MeshLambertMaterial, Object3D, PlaneGeometry, Quaternion, RepeatWrapping } from "three";
import { createRandom, mix, smooth } from "./motion";

/**
 * The belt of the cube and the pages on it, and its front side, where they
 * arrive: the "Documents in" part. The cube draws them, and so do the rooms
 * that open out of it, so that one can take over from the other unseen.
 */
const { PI } = Math;
export const SIDE = 3.2;
export const HALF = SIDE / 2;
export const WALL = 0.13;
export const OUTER = SIDE + WALL * 2;

/** Belt: slots of pages in two lanes, looping over the whole strip. */
const SLOT = 0.4;
const SLOTS = 32;
export const LOOP = SLOT * SLOTS;
export const ENTRY = 4.75;
/** How fast it goes, in units a second. */
export const BELT_PACE = 1.55;

export const PAGE = [0.46, 0.58, 0.04];
/** What a page is made of and printed with: block, paper, ink, mark, and whether it is an answer. */
const PAGE_TONES = [
  ["paper", "paper", "soft", "accent"],
  ["mid", "face", "dim", "accent"],
  ["accent", "accent", "onAccent", "onAccent"],
  ["paper", "paper", "soft", "accent", true],
];
export const DROPPED = 2;
export const ANSWER = 3;

const drawPage = (fill, ink, mark, isAnswer) => (c, w, h, css) => {
  c.fillStyle = css[fill];
  c.fillRect(0, 0, w, h);
  c.strokeStyle = css.dim;
  c.lineWidth = 0.014;
  c.strokeRect(0.006, 0.006, w - 0.012, h - 0.012);
  const line = (y, length, tall = 0.026) => c.fillRect(0.06, y, length, tall);
  if (isAnswer) {
    // The proof, marked, and a tick once it has been found on the page.
    c.fillStyle = css[mark];
    line(0.2, 0.34, 0.15);
    c.fillStyle = css.onAccent;
    c.fillRect(0.085, 0.235, 0.28, 0.024);
    c.fillRect(0.085, 0.29, 0.2, 0.024);
    c.strokeStyle = css[mark];
    c.lineWidth = 0.032;
    c.beginPath();
    c.moveTo(0.29, 0.1);
    c.lineTo(0.325, 0.135);
    c.lineTo(0.39, 0.06);
    c.stroke();
    c.fillStyle = css[ink];
    line(0.09, 0.17, 0.04);
    line(0.41, 0.34);
    line(0.47, 0.22);
    return;
  }
  c.fillStyle = css[ink];
  line(0.07, 0.2, 0.045);
  [0.34, 0.31, 0.34, 0.26, 0.33, 0.3, 0.18].forEach((length, i) => line(0.17 + i * 0.054, length, 0.02));
};

/** Many pages in a few draw calls: `begin`, set `pose`, `place` each one, and `end`. */
export function createPages(kit, parent, count, tones = [0, 1, 2, 3]) {
  const geometry = new BoxGeometry(...PAGE);
  const meshes = PAGE_TONES.map(([tone, ...face], i) => {
    if (!tones.includes(i)) return null;
    const edge = kit.fills[tone];
    const printed = kit.dress(new MeshLambertMaterial({ map: kit.texture(PAGE[0], PAGE[1], drawPage(...face), 300) }));
    const mesh = new InstancedMesh(geometry, [edge, edge, edge, edge, printed, printed], count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  });
  const dummy = new Object3D();
  const pose = new Quaternion();
  return {
    meshes: meshes.filter(Boolean),
    pose,
    begin: () => meshes.forEach((mesh) => mesh && (mesh.count = 0)),
    place(tone, x, y, z, scale) {
      const mesh = meshes[tone];
      if (scale < 0.01 || !mesh || mesh.count === count) return;
      dummy.position.set(x, y, z);
      dummy.quaternion.copy(pose);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count, dummy.matrix);
      mesh.count += 1;
    },
    end: () => meshes.forEach((mesh) => mesh && (mesh.instanceMatrix.needsUpdate = true)),
  };
}

/** The pages that go around on the belt. */
export function createStream(light) {
  const random = createRandom(7);
  const pages = [];
  for (let slot = 0; slot < SLOTS; slot += 1) {
    for (let lane = 0; lane < 2; lane += 1) {
      for (let level = 0; level < (light ? 1 : 2); level += 1) {
        const isDropped = slot % 8 === 4 && lane === 1 && level === 0;
        const tone = isDropped ? DROPPED : Number((slot * 7 + lane * 3 + level * 5) % 9 === 0);
        pages.push({ slot, lane, level, tone, jitter: Array.from({ length: 6 }, () => random() * 2 - 1) });
      }
    }
  }
  return pages;
}

/** How far a page has come along the belt. */
export const alongOf = ({ slot }, travelled) => (slot * SLOT + travelled) % LOOP;
export const rowOf = ({ lane, level }) => [lane ? 0.42 : -0.42, 0.31 + level * 0.6];

const upright = new Quaternion();
const tumble = new Quaternion();
const euler = new Euler();
/**
 * Puts a page where it is on the belt: a loose pile at the start, in rows
 * further on. Sets the pose of `pages` and returns its place and size.
 */
export function layPage(pages, page, along, shown) {
  const { jitter, level } = page;
  const z = ENTRY - along;
  const mess = smooth(1.45, 2.5, z);
  const early = smooth(1.7, 4.7, z);
  const [laneX, rowY] = rowOf(page);
  tumble.setFromEuler(euler.set(jitter[0] * 1.5, jitter[1] * 1.7, jitter[2] * 1.5));
  pages.pose.copy(upright).slerp(tumble, mess);
  const falling = (1 - smooth(0, 0.75, along)) * 2 + (1 - shown) * 0.6;
  const pileY = 0.3 + (level * 0.7 + Math.abs(jitter[4]) * 0.45) * (0.7 + early * 0.5);
  return [
    mix(laneX, laneX * 0.9 + jitter[3] * 0.42, mess),
    mix(rowY, pileY, mess) + falling,
    z + jitter[5] * 0.28 * mess,
    smooth(0, 0.3, along) * shown * (1 - smooth(11.75, 12.05, along)),
  ];
}

export function createBelt(kit) {
  const texture = kit.texture(1, 0.125, (c, w, h, css) => {
    c.fillStyle = css.ink;
    c.fillRect(0, 0, w, h);
    c.fillStyle = css.faint;
    c.fillRect(0, 0, w, h * 0.09);
  }, 512);
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(1, SIDE / SLOT);
  const material = kit.dress(new MeshLambertMaterial({ map: texture, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  return {
    /** A stretch of it on one side of the cube, with its rails. */
    lay(part, z) {
      const belt = new Mesh(new PlaneGeometry(2.05, SIDE), material);
      belt.rotation.x = -PI / 2;
      belt.position.set(0, 0.008, z);
      belt.receiveShadow = true;
      part.group.add(belt);
      [-1, 1].forEach((edge) => part.box("raised", 0.1, 0.13, SIDE - 0.04, edge * 1.1, 0, z));
    },
    move(travelled) {
      texture.offset.y = -(travelled / SLOT) % 1;
    },
  };
}

/** Rollers along the outside of the rails. */
export const buildRollers = (part, z) =>
  [-1, 1].forEach((edge) => {
    for (let i = 0; i < 7; i += 1) part.drum("base", 0.09, 0.05, edge * 1.4, 0, z - 1.26 + i * 0.42);
  });
/** The posts at the start of the belt. */
export const buildPosts = (part) =>
  [-1.1, 1.1].forEach((x) => {
    part.box("mid", 0.17, 0.26, 0.17, x, 0, SIDE - 0.1);
    part.box("accent", 0.17, 0.05, 0.17, x, 0.26, SIDE - 0.1);
  });
/** One side of the cube. The inside is dark whatever colour the logo face is. */
export const buildSide = (part, tone, w, d, x, z) => {
  part.box(tone, w, WALL - 0.012, d, x, -WALL, z, { edge: tone === "mid" ? "base" : tone });
  part.box("base", w - 0.02, 0.012, d - 0.02, x, -0.012, z, { edge: null });
};
