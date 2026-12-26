import { Color, DirectionalLight, HemisphereLight, MeshPhongMaterial, Shape } from "three";
import { clamp, token } from "./motion";

/** Parts the 3D scroll stories have in common. */

/** A rectangle with round corners, centred on the origin. */
export function rounded(w, h, r) {
  const shape = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  shape.lineTo(x + w, y + h - r);
  shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  shape.lineTo(x + r, y + h);
  shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return shape;
}

/** Glossy plastic. Phong, because it is ready far sooner than the physical materials. */
export const plastic = (options) =>
  new MeshPhongMaterial({ specular: "#3a3a3a", shininess: 38, ...options });

/** The colours a 3D scene takes from the current theme. */
export function readColors() {
  const color = (name) => new Color(token(name));
  const ground = color("--bg-canvas");
  const hsl = ground.getHSL({});
  return {
    color,
    ground,
    accent: color("--accent"),
    onAccent: color("--text-on-accent"),
    ink: color("--text-primary"),
    isLight: hsl.l > 0.5,
    /** The page's own hue at another (linear) lightness, so things belong to the theme. */
    tint: (lightness, strength = 1) =>
      new Color().setHSL(hsl.h, Math.min(0.32, hsl.s * strength), lightness),
  };
}

/**
 * Plain lights: working out reflections of a room would hold up the page while
 * the visitor is scrolling towards the scene.
 * @returns {(isLight: boolean) => void} fits them to a light or dark theme
 */
export function addLights(scene) {
  const sky = new HemisphereLight("#ffffff", "#8d93a0", 2);
  const light = new DirectionalLight("#ffffff", 1.5);
  light.position.set(-3, 5, 7);
  const shine = new DirectionalLight("#ffffff", 1.4);
  shine.position.set(-4.5, 4.5, 3);
  scene.add(sky, light, shine);
  return (isLight) => {
    sky.intensity = isLight ? 2.1 : 1.5;
    light.intensity = isLight ? 1.5 : 1.3;
  };
}

/** Where the picture goes, in shares of the stage: left, top, right, bottom. */
const BESIDE = [0.41, 0.12, 0.97, 0.95];
const BELOW = [0.05, 0.33, 0.95, 0.94];

/** The same place in pixels, for pictures that are drawn flat. */
export function freeArea(w, h, stacked) {
  const [left, top, right, bottom] = stacked ? BELOW : BESIDE;
  return { x: w * left, y: h * top, w: w * (right - left), h: h * (bottom - top) };
}

/**
 * Aims the camera so that the origin is in the middle of the free part of the
 * stage, seen straight on.
 * @returns {{ width: number, height: number, full: number }} the size of that
 *   part where z is 0, and the height of the whole stage
 */
export function aimCamera(camera, w, h, stacked) {
  const [left, top, right, bottom] = stacked ? BELOW : BESIDE;
  camera.aspect = w / h;
  camera.setViewOffset(w, h, w * (0.5 - (left + right) / 2), h * (0.5 - (top + bottom) / 2), w, h);
  const full = 2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360);
  return { width: full * camera.aspect * (right - left), height: full * (bottom - top), full };
}

/** A label that follows a point above it, and never leaves the stage. */
export function createTip(element, size) {
  let current = null;
  let half = 0;
  let highest = 0;
  return {
    hide() {
      if (current === null) return;
      current = null;
      element.classList.remove("is-on");
    },
    /** @param {string[]} texts one for each child of the label */
    show(id, texts, x, y) {
      if (id !== current) {
        current = id;
        [...element.children].forEach((child, i) => {
          child.textContent = texts[i] ?? "";
        });
        half = element.offsetWidth / 2 + 12;
        // The menu bar covers the first 64 pixels of the stage.
        highest = element.offsetHeight + 76;
        element.classList.add("is-on");
      }
      const left = Math.round(clamp(x, half, size.w - half));
      element.style.transform = `translate(${left}px, ${Math.round(Math.max(y, highest))}px) translate(-50%, -100%)`;
    },
  };
}
