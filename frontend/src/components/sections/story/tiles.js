import {
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { warmUp } from "../../../lib/warmUp";
import { plastic, rounded } from "./pieces";

const BEVEL = 0.03;
const FRONT = 0.1;

/**
 * Many rounded tiles, each with a colour and something printed on its front,
 * in two draw calls. A tile is 1 wide and faces the visitor.
 *
 * @param {number} count
 * @param {object} print everything that can be printed, on one sheet
 * @param {number} print.columns
 * @param {number} print.rows
 * @param {number} print.cell size of one print on the sheet, in pixels
 * @param {(context: CanvasRenderingContext2D, cell: number) => void} print.paint
 *   draws the sheet in white
 */
export function createTiles(count, { columns, rows, cell, paint }) {
  const canvas = document.createElement("canvas");
  canvas.width = columns * cell;
  canvas.height = rows * cell;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const sheet = new CanvasTexture(canvas);
  sheet.colorSpace = SRGBColorSpace;
  sheet.anisotropy = 8;

  const side = 1 - BEVEL * 2;
  const shape = new ExtrudeGeometry(rounded(side, side, 0.11), {
    depth: (FRONT - BEVEL) * 2,
    bevelSize: BEVEL,
    bevelThickness: BEVEL,
    bevelSegments: 3,
    curveSegments: 6,
  });
  shape.translate(0, 0, BEVEL - FRONT);
  const bodies = new InstancedMesh(shape, plastic({ specular: "#1d1d1d" }), count);

  const plane = new PlaneGeometry(1, 1);
  plane.translate(0, 0, FRONT + 0.004);
  const glyphs = new InstancedBufferAttribute(new Float32Array(count), 1);
  plane.setAttribute("glyph", glyphs);
  const ink = new MeshBasicMaterial({
    map: sheet,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  ink.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute float glyph;
      ${shader.vertexShader.replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        vec2 sheetSize = vec2(${columns}.0, ${rows}.0);
        float sheetRow = floor(glyph / sheetSize.x);
        vMapUv += vec2(glyph - sheetRow * sheetSize.x, sheetSize.y - 1.0 - sheetRow);
        vMapUv /= sheetSize;`
      )}`;
  };
  ink.customProgramCacheKey = () => `tile-print-${columns}-${rows}`;
  const prints = new InstancedMesh(plane, ink, count);

  const meshes = [bodies, prints];
  const white = new Color("#ffffff");
  meshes.forEach((mesh) => {
    mesh.frustumCulled = false;
    for (let i = 0; i < count; i += 1) mesh.setColorAt(i, white);
  });
  const tile = new Object3D();

  const repaint = () => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#ffffff";
    context.strokeStyle = "#ffffff";
    context.textAlign = "center";
    context.textBaseline = "middle";
    paint(context, cell);
    sheet.needsUpdate = true;
  };

  return {
    meshes,
    repaint,
    /** Move, turn and scale this one, then `set` it. */
    tile,
    set(i, color, inkColor, glyph) {
      tile.updateMatrix();
      bodies.setMatrixAt(i, tile.matrix);
      prints.setMatrixAt(i, tile.matrix);
      bodies.setColorAt(i, color);
      prints.setColorAt(i, inkColor);
      glyphs.array[i] = glyph;
    },
    commit() {
      meshes.forEach((mesh) => {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      });
      glyphs.needsUpdate = true;
    },
    /** One thing at a time: all at once would freeze the page for a moment. */
    async warmUp(renderer, scene, camera) {
      repaint();
      const parts = [];
      scene.traverse((object) => object.isMesh && parts.push(object));
      for (const mesh of parts) await renderer.compileAsync(mesh, camera, scene);
      await warmUp(renderer, scene, camera, [sheet]);
    },
    dispose() {
      meshes.forEach((mesh) => mesh.dispose());
      sheet.dispose();
    },
  };
}
