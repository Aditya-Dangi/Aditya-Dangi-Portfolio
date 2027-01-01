import { nextFrame } from "../../../../lib/frames";
import { Figure, REGIONS, STRIDE, solvePose } from "./figure";
import { framingFor } from "./framing";
import { MOVES, blendPose, poseAt } from "./moves";

/**
 * Draws FitApp's body with plain WebGL. Everything follows from what is passed
 * in, with no clock of its own, so scrolling back plays it backwards.
 */

const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
attribute vec2 level;
uniform mat4 camera;
uniform vec2 turn;
varying vec3 vNormal;
varying vec2 vLevel;
void main() {
  vNormal = vec3(normal.x * turn.x + normal.z * turn.y, normal.y, normal.z * turn.x - normal.x * turn.y);
  vLevel = level;
  gl_Position = camera * vec4(position, 1.0);
}`;
const FRAGMENT = `
precision mediump float;
uniform vec3 body;
uniform vec3 shade;
uniform vec3 line;
uniform vec3 gear;
uniform vec3 muscle;
uniform vec3 muscleLine;
uniform float lines;
varying vec3 vNormal;
varying vec2 vLevel;
void main() {
  vec3 n = normalize(vNormal);
  float working = smoothstep(0.02, 0.98, vLevel.x);
  float helping = smoothstep(0.35, 0.65, vLevel.y) * (1.0 - working) * 0.42;
  float heat = max(working, helping);
  // Equipment is marked with a negative level.
  float isGear = step(vLevel.x, -0.5);
  if (lines > 0.5) {
    float facing = smoothstep(0.0, 0.3, n.z);
    float alpha = facing * mix(0.6, 0.75, heat);
    gl_FragColor = vec4(mix(line, muscleLine, heat) * alpha, alpha);
  } else {
    float light = clamp(dot(n, vec3(0.38, 0.55, 0.74)), 0.0, 1.0);
    vec3 cool = mix(mix(shade, body, light), gear * mix(0.55, 1.3, light), isGear);
    vec3 warm = muscle * mix(0.62, 1.08, light);
    gl_FragColor = vec4(mix(cool, warm, heat), 1.0);
  }
}`;
const SHADOW_VERTEX = `
attribute vec2 corner;
uniform mat4 camera;
uniform vec2 centre;
uniform vec2 size;
varying vec2 vCorner;
void main() {
  vCorner = corner;
  gl_Position = camera * vec4(corner.x * size.x + centre.x, 0.0, corner.y * size.y + centre.y, 1.0);
}`;
const SHADOW_FRAGMENT = `
precision mediump float;
uniform float strength;
varying vec2 vCorner;
void main() {
  float d = 1.0 - clamp(length(vCorner), 0.0, 1.0);
  float a = d * d * strength;
  gl_FragColor = vec4(vec3(0.03, 0.05, 0.06) * a, a);
}`;

const FIELD_OF_VIEW = Math.tan((14 * Math.PI) / 180);
const COLOR_NAMES = ["body", "shade", "line", "gear", "muscle", "muscleLine"];
/** How far from the pointer, in pixels, a muscle may still be picked. */
const PICK_WITHIN = 18;

const gearFor = (load, held) => ({
  barbell: load === "barbell" ? held : 0,
  dumbbell: load === "dumbbell" ? held : 0,
  kettlebell: 0,
  ball: 0,
  plate: 0,
  cable: 0,
  props: 1,
});

/** Starts on a program. The graphics driver goes on with it by itself. */
const compile = (gl, vertex, fragment) => {
  const program = gl.createProgram();
  [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ].forEach(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  });
  gl.linkProgram(program);
  return program;
};

/** Longest wait for a program, in frames. */
const MOST_FRAMES = 90;
/** Asking about a program that is not ready holds up the page until it is. */
const isLinked = async (gl, program) => {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  for (let i = 0; parallel && i < MOST_FRAMES; i += 1) {
    if (gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return;
    await nextFrame();
  }
};

/** A finished program with the places of all it is given. */
const describe = async (gl, program) => {
  await isLinked(gl, program);
  await nextFrame();
  const names = (count, get) => Array.from({ length: gl.getProgramParameter(program, count) }, (_, i) => get(i).name);
  return {
    program,
    uniforms: Object.fromEntries(
      names(gl.ACTIVE_UNIFORMS, (i) => gl.getActiveUniform(program, i)).map((name) => [
        name,
        gl.getUniformLocation(program, name),
      ])
    ),
    attributes: Object.fromEntries(
      names(gl.ACTIVE_ATTRIBUTES, (i) => gl.getActiveAttrib(program, i)).map((name) => [
        name,
        gl.getAttribLocation(program, name),
      ])
    ),
  };
};

/** Perspective, tilt and turn, sized so that the whole movement fits. */
function cameraFor(view, aspect, yaw) {
  const distance = Math.max(
    view.halfHeight / FIELD_OF_VIEW,
    view.halfWidth / (FIELD_OF_VIEW * aspect)
  );
  const near = 1;
  const far = distance + 5;
  const fy = 1 / FIELD_OF_VIEW;
  const a = (far + near) / (near - far);
  const b = (2 * far * near) / (near - far);
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  const [ct, st] = [Math.cos(view.tilt), Math.sin(view.tilt)];
  const right = [cos, 0, sin, -view.z * sin];
  const up = [st * sin, ct, -st * cos, -view.y * ct + view.z * st * cos];
  const depth = [-ct * sin, st, ct * cos, -view.y * st - view.z * ct * cos - distance];
  const matrix = new Float32Array(16);
  for (let column = 0; column < 4; column += 1) {
    matrix[column * 4] = (fy / aspect) * right[column];
    matrix[column * 4 + 1] = fy * up[column];
    matrix[column * 4 + 2] = a * depth[column] + (column === 3 ? b : 0);
    matrix[column * 4 + 3] = -depth[column];
  }
  return matrix;
}

/** Where the body shades the floor: under its feet, hips and shoulders. */
function contactOf({ pelvis, legs, arms }) {
  const points = [pelvis, legs[0].ankle, legs[1].ankle, arms[0].shoulder, arms[1].shoulder];
  const middle = (axis) => points.reduce((sum, p) => sum + p[axis], 0) / points.length;
  const [x, z] = [middle(0), middle(2)];
  const spread = (axis, centre) =>
    Math.max(...points.map((p) => Math.abs(p[axis] - centre))) + 0.4;
  const lowest = Math.min(...points.map((p) => p[1]), arms[0].wrist[1], arms[1].wrist[1]);
  return {
    centre: [x, z],
    size: [spread(0, x), spread(2, z)],
    strength: 0.42 / (1 + 3 * Math.max(0, lowest - 0.12)),
  };
}

/** Several bodies share one canvas, each in a box of its own. */
export async function createBodyRenderer() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) throw new Error("WebGL is not available");

  await nextFrame();
  const compiled = [compile(gl, VERTEX, FRAGMENT), compile(gl, SHADOW_VERTEX, SHADOW_FRAGMENT)];
  const bodyProgram = await describe(gl, compiled[0]);
  const shadowProgram = await describe(gl, compiled[1]);
  const indexBuffer = (data) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  };
  const meshOf = async (detail) => {
    const figure = await Figure.create(detail);
    return {
      figure,
      vertices: gl.createBuffer(),
      triangles: indexBuffer(figure.triangles),
      lines: indexBuffer(figure.lines),
    };
  };
  const meshes = { large: await meshOf(1), small: await meshOf(0.52) };
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.SCISSOR_TEST);
  gl.clearColor(0, 0, 0, 0);

  let ratio = 1;
  let colors = null;
  const primary = new Float32Array(REGIONS.length);
  const secondary = new Float32Array(REGIONS.length);
  /** What was drawn last, which is what the pointer is over. */
  let shown = null;

  const attribute = (location, count, stride, offset) => {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, count, gl.FLOAT, false, stride, offset);
  };

  const project = (point) => {
    const { matrix: m, box } = shown;
    const [x, y, z] = point;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [
      box[0] + (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5) * box[2],
      box[1] + (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5) * box[3],
      w,
    ];
  };

  /** Calls back for the points of the last body that face the viewer, of one muscle or all. */
  const eachVisible = (action, only = 0) => {
    const { figure, yaw, matrix: m, box } = shown;
    const v = figure.vertices;
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    for (let i = 0; i < figure.region.length; i += 1) {
      const region = figure.region[i];
      const o = i * STRIDE;
      if (!region || (only && region !== only) || v[o + 5] * cos - v[o + 3] * sin <= 0.1) continue;
      const [x, y, z] = [v[o], v[o + 1], v[o + 2]];
      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      action(
        box[0] + (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5) * box[2],
        box[1] + (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5) * box[3],
        w,
        region
      );
    }
  };

  return {
    canvas,
    setColors(next) {
      colors = next;
    },
    resize(width, height, pixels) {
      ratio = pixels;
      canvas.width = Math.max(1, Math.round(width * pixels));
      canvas.height = Math.max(1, Math.round(height * pixels));
    },

    /**
     * @param {number[]} box where to draw, in the pixels of the page
     * @param {object} body
     * @param {string} body.move
     * @param {number} body.phase 0 at the start of the movement, 1 at its end
     * @param {string} [body.from] a movement it is still coming from, by `blend`
     * @param {number} [body.held] the size of what is held
     * @param {number} [body.zoom] above 1 it fills more of its box
     * @param {Record<string, number>} body.working how far each muscle is lit
     */
    draw(box, body) {
      if (!colors) return;
      const { move, load = "none", phase, from, blend = 1, held = 1, yaw, isSmall, zoom = 1 } = body;
      const { working = {}, helping = {}, view = framingFor(move, load) } = body;
      const [x, y, w, h] = box;
      const area = [
        Math.round(x * ratio),
        Math.round(canvas.height - (y + h) * ratio),
        Math.round(w * ratio),
        Math.round(h * ratio),
      ];
      const { figure, vertices, triangles, lines } = isSmall ? meshes.small : meshes.large;
      REGIONS.forEach((region, i) => {
        primary[i] = working[region] ?? 0;
        secondary[i] = helping[region] ?? 0;
      });
      const pose = poseAt(move, phase);
      const joints = solvePose(from ? blendPose(poseAt(from, 0), pose, blend) : pose);
      figure.update(joints, MOVES[move], gearFor(load, held), primary, secondary);
      const { halfHeight, halfWidth } = view;
      const near = { ...view, halfHeight: halfHeight / zoom, halfWidth: halfWidth / zoom };
      const matrix = cameraFor(near, w / h, yaw);
      shown = { matrix, box, figure, yaw, joints };

      gl.viewport(...area);
      gl.scissor(...area);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(shadowProgram.program);
      const contact = contactOf(joints);
      gl.uniformMatrix4fv(shadowProgram.uniforms.camera, false, matrix);
      gl.uniform2fv(shadowProgram.uniforms.centre, contact.centre);
      gl.uniform2fv(shadowProgram.uniforms.size, contact.size);
      gl.uniform1f(shadowProgram.uniforms.strength, contact.strength);
      gl.bindBuffer(gl.ARRAY_BUFFER, corners);
      attribute(shadowProgram.attributes.corner, 2, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.useProgram(bodyProgram.program);
      const { uniforms, attributes } = bodyProgram;
      gl.uniformMatrix4fv(uniforms.camera, false, matrix);
      gl.uniform2f(uniforms.turn, Math.cos(yaw), Math.sin(yaw));
      COLOR_NAMES.forEach((name) => gl.uniform3fv(uniforms[name], colors[name]));
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      gl.bufferData(gl.ARRAY_BUFFER, figure.vertices, gl.DYNAMIC_DRAW);
      attribute(attributes.position, 3, STRIDE * 4, 0);
      attribute(attributes.normal, 3, STRIDE * 4, 12);
      attribute(attributes.level, 2, STRIDE * 4, 24);
      gl.uniform1f(uniforms.lines, 0);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 2);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
      gl.drawElements(gl.TRIANGLES, figure.triangles.length, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.uniform1f(uniforms.lines, 1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lines);
      gl.drawElements(gl.LINES, figure.lines.length, gl.UNSIGNED_SHORT, 0);
    },

    /** The joints of the last body, and where they are on the page. */
    joints: () => shown.joints,
    project,

    /** The muscle under a point, or null. */
    pick([x, y]) {
      let best = 0;
      let bestScore = Infinity;
      eachVisible((px, py, depth, region) => {
        const far = Math.sqrt((px - x) ** 2 + (py - y) ** 2);
        // The closest surface wins; depth grows away from the viewer.
        const score = far + depth * 130;
        if (far < PICK_WITHIN && score < bestScore) {
          bestScore = score;
          best = region;
        }
      });
      return best ? REGIONS[best] : null;
    },

    /** The middle of what can be seen of a muscle, on the side a label is. */
    find(name, side = 1) {
      const wanted = REGIONS.indexOf(name);
      const seen = [];
      if (wanted > 0) eachVisible((x, y) => seen.push([x, y]), wanted);
      if (!seen.length) return null;
      const centre = seen.reduce((sum, [x]) => sum + x, 0) / seen.length;
      const half = seen.filter(([x]) => (x - centre) * side >= 0);
      return [0, 1].map((axis) => half.reduce((sum, p) => sum + p[axis], 0) / half.length);
    },

    dispose() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
