import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  ShaderMaterial,
  Vector2,
  Vector4,
} from "three";

/** Everything the paper of the Docamend scene is made of. */

const vertexShader = /* glsl */ `
  #ifdef CROWD
    attribute vec4 look;
  #else
    uniform vec4 look;
  #endif
  #ifdef BANDS
    attribute float band;
  #endif
  uniform vec2 row;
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
    // Which part of the sheet with all the pages this is.
    float down = mix(row.x, row.y, uv.y);
    #ifdef BANDS
      down = (band + uv.y) / float(BANDS);
    #endif
    #ifdef CROWD
      placed = instanceMatrix * placed;
      facing = mat3(instanceMatrix) * facing;
      vPage = vec2((uv.x + look.x) / float(CROWD), down);
    #else
      vPage = vec2(uv.x, down);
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
  uniform float shape;
  uniform float seam;
  uniform float quiet;
  uniform vec2 ground;
  varying vec2 vPage;
  varying vec2 vEdge;
  varying vec3 vFacing;
  varying float vDim;
  varying float vGlow;

  void main() {
    vec3 facing = normalize(gl_FrontFacing ? vFacing : -vFacing);
    float light = 0.4 + 0.62 * clamp(dot(facing, normalize(vec3(-0.25, 0.5, 1.0))), 0.0, 1.0);
    vec3 paper = gl_FrontFacing ? texture2D(page, vPage, crispness).rgb : vec3(0.72, 0.72, 0.78);
    #ifdef CROWD
      // The picture on the last kind of page, in a pale accent.
      vec2 inside = step(vec2(0.78, 0.19), vPage) * step(vPage, vec2(0.97, 0.37));
      if (gl_FrontFacing) paper = mix(paper, accent, 0.28 * inside.x * inside.y);
    #endif
    // Print that has nothing to say right now steps back.
    paper = mix(paper, vec3(0.93, 0.92, 0.89), quiet);
    // A sheen that runs over the sheet as it turns.
    float sheen = pow(clamp(dot(facing, normalize(vec3(-0.62, 0.42, 1.0))), 0.0, 1.0), 40.0);
    vec3 color = paper * light + sheen * 0.07;
    // A thin shaded edge keeps stacked sheets apart: a fine line up close,
    // never more than EDGE of the page from afar.
    float inward = min(vEdge.x, mix(vEdge.y * shape, 1.0, seam));
    color *= mix(0.42, 1.0, smoothstep(0.0, min(EDGE, fwidth(inward) * 3.0), inward));
    color = mix(color, color * accent * 2.6 + accent * 0.12, vGlow * 0.75);
    // Where the words begin below it, a page that is close up ends softly.
    float shown = smoothstep(ground.x, ground.x + ground.y, gl_FragCoord.y);
    gl_FragColor = vec4(mix(color, backdrop, vDim), 1.0);
    #include <colorspace_fragment>
    gl_FragColor *= shown;
  }
`;

/**
 * @param {object} options
 * @param {import("three").Texture} options.map what is printed on it
 * @param {object} options.shared uniforms that all the paper has in common:
 *   backdrop, accent, crispness and ground
 * @param {number} options.shape height of the piece in widths
 * @param {number[]} [options.row] the part of the map on it, from its bottom up
 * @param {object} options.defines EDGE, and CROWD and BANDS for instances
 */
export const createPaper = ({ map, shared, shape, row = [0, 1], defines }) =>
  new ShaderMaterial({
    vertexShader,
    fragmentShader,
    defines,
    side: 2,
    uniforms: {
      ...shared,
      page: { value: map },
      look: { value: new Vector4() },
      row: { value: new Vector2(...row) },
      shape: { value: shape },
      /** 1 while a strip is a part of its page, so that no cut shows. */
      seam: { value: 0 },
      quiet: { value: 0 },
    },
  });

/** Many pieces of paper in one draw call. */
export function createCrowd(geometry, material, count) {
  const looks = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  geometry.setAttribute("look", looks);
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  return {
    mesh,
    set(i, matrix, variant, { bend, dim, glow }) {
      mesh.setMatrixAt(i, matrix);
      looks.setXYZW(i, variant, bend, dim, glow);
    },
    commit() {
      mesh.instanceMatrix.needsUpdate = true;
      looks.needsUpdate = true;
    },
  };
}

/** The soft shadow of a strip, as wide as the page it falls on and a little taller than the strip. */
export const createShade = (shape) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { strength: { value: 0 }, shape: { value: shape } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float strength;
      uniform float shape;
      varying vec2 vUv;
      void main() {
        float soft = smoothstep(0.0, 0.07, (0.5 - abs(vUv.y - 0.5)) * shape);
        gl_FragColor = vec4(vec3(0.05, 0.05, 0.09), soft * strength);
      }
    `,
  });

/** Words that fly: white print on nothing, in any colour. */
export const createInk = (map, count) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: 2,
    uniforms: { page: { value: map }, ink: { value: null }, accent: { value: null } },
    vertexShader: /* glsl */ `
      // word: which one, its share of the sheet, how solid, how much accent.
      attribute vec4 word;
      varying vec2 vPage;
      varying vec2 vLook;
      void main() {
        vPage = vec2(uv.x * word.y, 1.0 - (word.x + 1.0 - uv.y) / ${count}.0);
        vLook = word.zw;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D page;
      uniform vec3 ink;
      uniform vec3 accent;
      varying vec2 vPage;
      varying vec2 vLook;
      void main() {
        float solid = texture2D(page, vPage).a * vLook.x;
        if (solid < 0.01) discard;
        gl_FragColor = vec4(mix(ink, accent, vLook.y), solid);
        #include <colorspace_fragment>
      }
    `,
  });
