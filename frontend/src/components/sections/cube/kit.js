import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Path,
  PlaneGeometry,
  SRGBColorSpace,
  Shape,
  Vector2,
  Vector3,
} from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LETTERS } from "../../../lib/letters";

/**
 * Drawing kit for the hero cube: solid shapes with inked edges, in tones that
 * follow the site theme. Everything added to a `Part` is merged into one mesh
 * per tone, so a detailed scene still costs few draw calls.
 */

const { PI } = Math;
export const LETTER_UNITS = 52;
export const LETTER_WIDTH = { A: 48, S: 42, D: 46 };

/** Axes for drawing on a face: right, up, and the way it looks. */
const FACES = {
  // Tops: `top` reads up to the right on screen, `floor` down to the right.
  top: [new Vector3(0, 0, -1), new Vector3(-1, 0, 0), new Vector3(0, 1, 0)],
  floor: [new Vector3(1, 0, 0), new Vector3(0, 0, -1), new Vector3(0, 1, 0)],
  // Upright faces on the right and left of the screen.
  right: [new Vector3(0, 0, -1), new Vector3(0, 1, 0), new Vector3(1, 0, 0)],
  left: [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)],
  // Undersides of the unfolded sides, which are the outside of the cube.
  underFront: [new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, -1, 0)],
  underRight: [new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, -1, 0)],
  underLid: [new Vector3(0, 0, 1), new Vector3(-1, 0, 0), new Vector3(0, -1, 0)],
};
const basis = (face) => new Matrix4().makeBasis(...FACES[face]);

/** Read the live theme tokens and derive every tone in the scene from them. */
export function readPalette() {
  const style = getComputedStyle(document.documentElement);
  const token = (name) => new Color(style.getPropertyValue(name).trim());
  const bg = token("--bg-canvas");
  const text = token("--text-primary");
  const accent = token("--accent");
  const isLight = bg.getHSL({}).l > 0.5;
  const mix = (amount, from = bg, to = text) => from.clone().lerp(to, amount);
  // Mixing happens in linear light, where dark tones need smaller steps.
  const step = isLight ? [0.1, 0.05, 0.13, 0.42, 0.72] : [0.004, 0.014, 0.034, 0.25, 0.3];

  return {
    isLight,
    tones: {
      ink: [isLight ? mix(0.2) : mix(0.004), mix(step[4] * 0.6)],
      base: [mix(step[1]), mix(step[4])],
      raised: [mix(step[2]), mix(step[4])],
      mid: [mix(step[3]), mix(isLight ? 0.85 : 0.03)],
      paper: [isLight ? token("--surface-1") : mix(0.93), mix(isLight ? 0.6 : 0.12)],
      accent: [accent, mix(0.72, accent, new Color("#000000"))],
      mark: [token("--text-on-accent"), token("--text-on-accent")],
    },
    css: {
      bg: bg.getStyle(),
      ink: mix(step[0]).getStyle(),
      faint: mix(isLight ? 0.22 : 0.05).getStyle(),
      dim: mix(isLight ? 0.45 : 0.12).getStyle(),
      soft: mix(isLight ? 0.6 : 0.3).getStyle(),
      text: text.getStyle(),
      face: mix(isLight ? 0.55 : 0.27).getStyle(),
      paper: (isLight ? token("--surface-1") : mix(0.93)).getStyle(),
      onPaper: (isLight ? text : bg).getStyle(),
      accent: accent.getStyle(),
      onAccent: token("--text-on-accent").getStyle(),
    },
    accent,
    bg,
    text,
  };
}

/**
 * How a few things look together: x is how grey they are, which only the accent
 * shows, and y how far they have faded into the page. Both run from 0 to 1.
 */
const createLook = () => ({ value: new Vector2() });
const LOOK_UNIFORMS = "uniform vec2 uLook;\nuniform vec3 uTint;\nuniform vec3 uGround;\n";
const LOOK_CODE = `#include <colorspace_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)) * uTint, uLook.x);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uGround, uLook.y);`;

export function createKit() {
  let palette = readPalette();
  const fills = {};
  const lines = {};
  const decals = [];
  const accents = [];
  let lineScale = 1;
  const look = createLook();
  const tint = { value: new Color() };
  const ground = { value: new Color() };
  /** What each material looks like, until it is first drawn. */
  const worn = new Map();
  /** Materials that many things share, and their copies for things with a look of their own. */
  const shared = new Map();

  const dress = (material, as = look) => {
    worn.set(material, as);
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uLook: worn.get(material), uTint: tint, uGround: ground });
      shader.fragmentShader = LOOK_UNIFORMS + shader.fragmentShader.replace("#include <colorspace_fragment>", LOOK_CODE);
    };
    return material;
  };
  const copyFor = (material, as) => {
    const copies = shared.get(material);
    // Without copies it belongs to one thing, or is one itself.
    if (!copies) {
      if (worn.has(material)) worn.set(material, as);
      return material;
    }
    if (!copies.has(as)) copies.set(as, dress(material.clone(), as));
    return copies.get(as);
  };
  const eachCopy = (run) => shared.forEach((copies, material) => copies.forEach((copy) => run(copy, material)));

  Object.keys(palette.tones).forEach((tone) => {
    fills[tone] = dress(
      new MeshLambertMaterial({
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      })
    );
    lines[tone] = dress(new LineMaterial({ linewidth: 1.2 }));
  });
  lines.glow = dress(new LineMaterial({ linewidth: 2 }));
  [...Object.values(fills), ...Object.values(lines)].forEach((material) => shared.set(material, new Map()));

  const paint = () => {
    Object.entries(palette.tones).forEach(([tone, [fill, line]]) => {
      fills[tone].color.copy(fill);
      lines[tone].color.copy(line);
    });
    lines.glow.color.copy(palette.accent);
    accents.forEach((material) => material.color.copy(palette.accent));
    eachCopy((copy, material) => copy.color.copy(material.color));
    // Greys keep the warmth of the theme. Both are mixed as the screen shows them.
    const { bg, text } = palette;
    tint.value.copy(palette.isLight ? bg : text).convertLinearToSRGB();
    const { r, g, b } = tint.value;
    tint.value.multiplyScalar(1 / (0.299 * r + 0.587 * g + 0.114 * b));
    ground.value.copy(bg).convertLinearToSRGB();
  };

  const redraw = ({ canvas, context, texture, scale, w, h, draw }) => {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.scale(scale, scale);
    context.save();
    draw(context, w, h, palette.css);
    context.restore();
    texture.needsUpdate = true;
  };

  /** A canvas texture that redraws itself when the theme changes. */
  const texture = (w, h, draw, scale = 300) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    // Kept in ordinary memory: WebGL copies it from there several times faster.
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const entry = { canvas, context, scale, w, h, draw };
    entry.texture = new CanvasTexture(canvas);
    entry.texture.colorSpace = SRGBColorSpace;
    entry.texture.anisotropy = 16;
    decals.push(entry);
    redraw(entry);
    return entry.texture;
  };

  const accentMaterial = (options) => {
    const material = dress(new MeshBasicMaterial({ color: palette.accent, ...options }));
    accents.push(material);
    return material;
  };

  const lineSegments = (positions, material) => {
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(positions);
    return new LineSegments2(geometry, material);
  };

  /** A group whose shapes are merged once `done()` is called. */
  class Part {
    constructor(parent, x = 0, y = 0, z = 0) {
      this.group = new Group();
      this.group.position.set(x, y, z);
      parent.add(this.group);
      this.solids = {};
      this.edges = {};
    }

    solid(tone, geometry, x = 0, y = 0, z = 0, { edge = tone, turn = 0, edges } = {}) {
      const placed = geometry.index ? geometry.toNonIndexed() : geometry;
      if (turn) placed.rotateY(turn);
      placed.translate(x, y, z);
      placed.deleteAttribute("uv");
      placed.clearGroups();
      (this.solids[tone] ??= []).push(placed);
      if (edge) this.ink(edges?.map((value, i) => value + [x, y, z][i % 3]) ?? new EdgesGeometry(placed, 28).attributes.position.array, edge);
      return this;
    }

    ink(positions, tone = "base") {
      const list = (this.edges[tone] ??= []);
      for (let i = 0; i < positions.length; i += 1) list.push(positions[i]);
      return this;
    }

    box(tone, w, h, d, x, y, z, options) {
      return this.solid(tone, new BoxGeometry(w, h, d), x, y + h / 2, z, options);
    }

    /** Box with rounded corners seen from above. */
    slab(tone, w, h, d, r, x, y, z, holes) {
      const { geometry, edges } = slabOf(w, h, d, r, holes);
      return this.solid(tone, geometry.clone(), x, y, z, { edges });
    }

    drum(tone, r, h, x, y, z) {
      this.solid(tone, new CylinderGeometry(r, r, h, 40), x, y + h / 2, z);
      // Side outlines, for the one angle this scene is seen from.
      const q = r * Math.SQRT1_2;
      return this.ink([x + q, y, z - q, x + q, y + h, z - q, x - q, y, z + q, x - q, y + h, z + q], tone);
    }

    stack(tones, r, h, x, y, z, gap = 0.05) {
      tones.forEach((tone, i) => this.drum(tone, r, h, x, y + i * (h + gap), z));
      return this;
    }

    letters(tone, size, depth, x, y, z) {
      const gap = size * 0.1;
      const width = (k) => (LETTER_WIDTH[k] / LETTER_UNITS) * size;
      let from = z + (width("A") + width("S") + width("D") + gap * 2) / 2;
      ["A", "S", "D"].forEach((k) => {
        const geometry = letterGeometry(k, size, depth).applyMatrix4(basis("top"));
        this.solid(tone, geometry, x + size / 2, y, from);
        from -= width(k) + gap;
      });
      return this;
    }

    chip(size, x, y, z, core = "accent") {
      this.box("ink", size, 0.1, size, x, y, z, { edge: "base" });
      const pins = [];
      const top = y + 0.105;
      for (let i = 0; i < 5; i += 1) {
        const at = (i - 2) * 0.18 * size;
        [-1, 1].forEach((side) => {
          const [outer, inner] = [side * size * 0.5, side * size * 0.37];
          pins.push(x + at, top, z + outer, x + at, top, z + inner);
          pins.push(x + outer, top, z + at, x + inner, top, z + at);
        });
      }
      this.ink(pins, "base");
      return this.box(core, size * 0.62, size * 0.2, size * 0.62, x, y + 0.1, z);
    }

    decal(face, w, h, x, y, z, draw, scale) {
      const mesh = new Mesh(
        new PlaneGeometry(w, h),
        dress(
          new MeshBasicMaterial({
            map: texture(w, h, draw, scale),
            transparent: true,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          })
        )
      );
      mesh.quaternion.setFromRotationMatrix(basis(face));
      mesh.position.set(x, y, z).addScaledVector(FACES[face][2], 0.006);
      this.group.add(mesh);
      return mesh;
    }

    done() {
      Object.entries(this.solids).forEach(([tone, list]) => {
        const mesh = new Mesh(mergeGeometries(list), fills[tone]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);
        list.forEach((geometry) => geometry.dispose());
      });
      Object.entries(this.edges).forEach(([tone, list]) => {
        this.group.add(lineSegments(list, lines[tone]));
      });
      this.solids = {};
      this.edges = {};
      return this;
    }
  }

  paint();

  return {
    Part,
    fills,
    texture,
    get textures() {
      return decals.map((entry) => entry.texture);
    },
    /** Draws a texture anew, once what is on it has changed. */
    redraw(changed) {
      const entry = decals.find((decal) => decal.texture === changed);
      redraw(entry);
    },
    accentMaterial,
    /** The look of everything that has none of its own. */
    look,
    createLook,
    dress,
    /**
     * Gives an object and all that is in it a look. Before it is first drawn.
     *
     * @param {(object: object) => boolean} [isApart] what is left as it is
     */
    wear(object, as, isApart = () => false) {
      if (isApart(object)) return;
      const { material } = object;
      if (material) object.material = Array.isArray(material) ? material.map((one) => copyFor(one, as)) : copyFor(material, as);
      object.children.forEach((child) => this.wear(child, as, isApart));
    },
    get palette() {
      return palette;
    },
    setLineScale(scale, width, height) {
      lineScale = scale;
      Object.entries(lines).forEach(([tone, material]) => {
        material.linewidth = (tone === "glow" ? 2 : 1.2) * lineScale;
        material.resolution.set(width, height);
      });
      eachCopy((copy, material) => {
        if (!material.resolution) return;
        copy.linewidth = material.linewidth;
        copy.resolution.copy(material.resolution);
      });
    },
    refresh() {
      palette = readPalette();
      paint();
      decals.forEach(redraw);
    },
    dispose() {
      Object.values(fills).forEach((material) => material.dispose());
      Object.values(lines).forEach((material) => material.dispose());
      eachCopy((copy) => copy.dispose());
      decals.forEach((entry) => entry.texture.dispose());
    },
  };
}

/** Those of the same size are worked out once. */
const slabs = new Map();
function slabOf(...size) {
  const key = JSON.stringify(size);
  if (!slabs.has(key)) {
    const geometry = slabGeometry(...size);
    slabs.set(key, { geometry, edges: new EdgesGeometry(geometry, 28).attributes.position.array });
  }
  return slabs.get(key);
}

function slabGeometry(w, h, d, r, holes = []) {
  const shape = new Shape();
  roundedRect(shape, 0, 0, w, d, r);
  // Shape y points away from the viewer once the outline is laid flat.
  holes.forEach(({ x, z, r: radius, w: holeW, d: holeD }) => {
    const hole = new Path();
    if (holeW) roundedRect(hole, x, -z, holeW, holeD, 0.12);
    else hole.absarc(x, -z, radius, 0, PI * 2, true);
    shape.holes.push(hole);
  });
  return new ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: false,
    curveSegments: 20,
  }).rotateX(-PI / 2);
}

function roundedRect(path, x, y, w, h, r) {
  const [l, b, right, t] = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
  path.moveTo(l + r, b);
  path.lineTo(right - r, b);
  path.absarc(right - r, b + r, r, -PI / 2, 0, false);
  path.lineTo(right, t - r);
  path.absarc(right - r, t - r, r, 0, PI / 2, false);
  path.lineTo(l + r, t);
  path.absarc(l + r, t - r, r, PI / 2, PI, false);
  path.lineTo(l, b + r);
  path.absarc(l + r, b + r, r, PI, PI * 1.5, false);
}

/** One of the logo letters as a solid, standing on its left bottom corner. */
function letterGeometry(letter, size, depth) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="${LETTERS[letter]}"/></svg>`;
  const shapes = SVGLoader.createShapes(new SVGLoader().parse(svg).paths[0]);
  const extruded = new ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 16 });
  const geometry = extruded.index ? extruded.toNonIndexed() : extruded;
  const scale = size / LETTER_UNITS;
  geometry.scale(scale, -scale, depth);
  geometry.translate(0, size, 0);
  // SVG's y points down; flipping it turns every triangle inside out.
  const { array, count } = geometry.attributes.position;
  for (let i = 0; i < count; i += 3) {
    for (let axis = 0; axis < 3; axis += 1) {
      const first = array[i * 3 + axis];
      array[i * 3 + axis] = array[(i + 1) * 3 + axis];
      array[(i + 1) * 3 + axis] = first;
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Text on a decal, sized in scene units. */
export function write(context, text, x, y, size, color, align = "center") {
  context.save();
  context.translate(x, y);
  context.scale(0.01, 0.01);
  context.font = `700 ${size * 100}px Archivo, sans-serif`;
  context.textAlign = align;
  context.textBaseline = "middle";
  context.fillStyle = color;
  context.fillText(text, 0, size * 5);
  context.restore();
}
