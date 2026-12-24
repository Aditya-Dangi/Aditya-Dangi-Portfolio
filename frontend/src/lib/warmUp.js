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
 * Gets a 3D scene ready without holding up the page. Left to the first draw,
 * shaders and textures are prepared all at once and freeze any scrolling.
 *
 * @param {import("three").WebGLRenderer} renderer
 * @param {import("three").Scene} scene
 * @param {import("three").Camera} camera
 * @param {import("three").Texture[]} textures
 */
export async function warmUp(renderer, scene, camera, textures) {
  const gl = renderer.getContext();
  await renderer.compileAsync(scene, camera);
  for (const texture of textures) {
    renderer.initTexture(texture);
    await settled(gl);
  }
}
