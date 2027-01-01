import { BufferAttribute, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";

/**
 * Pieces of one printed sheet, each a thin block that stands upright and looks
 * along z. All of them are there from the start, so none is made on the way.
 *
 * @param {object} kit
 * @param {import("three").Object3D} parent
 * @param {object} options
 * @param {number} options.count
 * @param {import("three").Texture} options.map the whole sheet
 * @param {number} options.thick
 * @param {string} [options.tone]
 */
export function createStrips(kit, parent, { count, map, thick, tone = "paper" }) {
  const material = kit.dress(new MeshBasicMaterial({ map }));
  return Array.from({ length: count }, () => {
    const block = new kit.Part(parent);
    block.box(tone, 1, 1, thick, 0, 0, 0);
    block.done();
    const geometry = new PlaneGeometry(1, 1);
    const uv = new BufferAttribute(new Float32Array(8), 2);
    geometry.setAttribute("uv", uv);
    const face = new Mesh(geometry, material);
    face.position.set(0, 0.5, thick / 2 + 0.006);
    block.group.add(face);
    return {
      group: block.group,
      /** Which part of the sheet is on it, from 0 to 1, from the left and from the top. */
      show(left, top, right, bottom) {
        uv.array.set([left, 1 - top, right, 1 - top, left, 1 - bottom, right, 1 - bottom]);
        uv.needsUpdate = true;
      },
    };
  });
}
