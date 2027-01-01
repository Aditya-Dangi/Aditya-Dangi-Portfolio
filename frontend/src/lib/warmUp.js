import { BackSide, BoxGeometry, Color, InstancedMesh, Mesh, MeshDepthMaterial, RGBADepthPacking, Scene, WebGLRenderTarget } from "three";
import { createBreather, nextFrame } from "./frames";

/** Rows of a texture that are sent to the graphics card at once. */
const STRIP = 160;

const pause = () => new Promise((resolve) => setTimeout(resolve, 16));

/** Waits, without blocking, until the graphics card has done what it was given. */
async function settled(gl) {
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  // Not for ever: a lost context never answers.
  for (let i = 0; i < 60; i += 1) {
    await pause();
    if (!fence || gl.clientWaitSync(fence, 0, 0) !== gl.TIMEOUT_EXPIRED) break;
  }
  gl.deleteSync(fence);
}

/**
 * Sends a texture that was painted on a canvas to the graphics card, a strip
 * per frame. A large one takes 30 ms in one piece.
 */
async function sendInStrips(renderer, texture) {
  const gl = renderer.getContext();
  const { image, source } = texture;
  const { width, height } = image;
  const context = image.getContext("2d");
  // Only makes the room for it.
  source.dataReady = false;
  texture.needsUpdate = true;
  renderer.initTexture(texture);
  source.dataReady = true;
  const target = renderer.properties.get(texture).__webglTexture;
  const breathe = createBreather();
  for (let top = 0; top < height; top += STRIP) {
    await breathe();
    const rows = Math.min(STRIP, height - top);
    const strip = context.getImageData(0, top, width, rows);
    renderer.state.bindTexture(gl.TEXTURE_2D, target);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, texture.flipY);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, texture.premultiplyAlpha);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, texture.unpackAlignment);
    const y = texture.flipY ? height - top - rows : top;
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, strip);
  }
  await nextFrame();
  if (!texture.generateMipmaps) return;
  renderer.state.bindTexture(gl.TEXTURE_2D, target);
  gl.generateMipmap(gl.TEXTURE_2D);
}

/**
 * Shadows are drawn by programs of their own, which three.js only asks for in
 * the middle of the first drawing. These are the same ones, asked for early.
 */
function prepareShadows(renderer, scene, camera) {
  const probes = new Scene();
  const geometry = new BoxGeometry();
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: BackSide });
  const [many, coloured] = [0, 1].map(() => new InstancedMesh(geometry, material, 1));
  coloured.setColorAt(0, new Color());
  probes.add(new Mesh(geometry, material.clone()), many);
  coloured.material = material.clone();
  probes.add(coloured);
  // Shadows are not drawn on the screen, which makes for another program.
  const sheet = new WebGLRenderTarget(1, 1);
  renderer.setRenderTarget(sheet);
  const ready = renderer.compileAsync(probes, camera, scene);
  renderer.setRenderTarget(null);
  sheet.dispose();
  return ready;
}

/**
 * Draws everything once, a few things in each frame, before any of it can be
 * seen. The first drawing of a thing takes much longer than the ones after it.
 *
 * @param {import("three").WebGLRenderer} renderer
 * @param {import("three").Scene} scene
 * @param {import("three").Camera} camera
 */
export async function drawInPieces(renderer, scene, camera) {
  const ALONE = 1;
  const things = [];
  const hidden = [];
  const lights = [];
  scene.traverse((object) => {
    if (object.isLight) lights.push(object);
    else if (object.material) things.push(object);
    if (!object.visible) hidden.push(object);
  });
  hidden.forEach((object) => (object.visible = true));
  lights.forEach((light) => light.layers.enable(ALONE));
  camera.layers.set(ALONE);
  const breathe = createBreather();
  for (const thing of things) {
    await breathe();
    thing.layers.set(ALONE);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    thing.layers.set(0);
  }
  camera.layers.set(0);
  hidden.forEach((object) => (object.visible = false));
}

/**
 * Gets a 3D scene ready without holding up the page. Left to the first draw,
 * shaders and textures are prepared all at once and freeze any scrolling.
 *
 * @param {import("three").WebGLRenderer} renderer
 * @param {import("three").Scene} scene
 * @param {import("three").Camera} camera
 * @param {import("three").CanvasTexture[]} textures
 */
export async function warmUp(renderer, scene, camera, textures) {
  const gl = renderer.getContext();
  // Asking whether shaders are right makes the page wait for the answer.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  // One object in each frame. What is left for the end is only the waiting.
  for (const part of scene.children) {
    await nextFrame();
    renderer.compile(part, camera, scene);
  }
  await nextFrame();
  await Promise.all([
    renderer.compileAsync(scene, camera),
    renderer.shadowMap.enabled && prepareShadows(renderer, scene, camera),
  ]);
  for (const texture of textures) {
    await sendInStrips(renderer, texture);
    await settled(gl);
  }
}
