import { clamp, mix, ramp } from "./motion";

/**
 * The agency's landing page, taken apart. It is made of page elements and
 * moved by the browser, so it needs no canvas: this only places the layers.
 */

/** How the page leans: at first, taken apart, and finished. In degrees. */
const FIRST = { x: 8, y: -20, z: 1 };
const APART = { x: -6, y: -50, z: 1 };
const LAST = { x: 3, y: -11, z: 0 };

const between = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) });

/**
 * @param {HTMLCanvasElement} canvas stays empty
 * @param {{ stage: HTMLElement }} options stage holds the page
 */
export function createAgencyScene(canvas, { stage }) {
  const page = stage.querySelector("[data-page]");
  const phone = stage.querySelector("[data-phone]");
  const layers = [...page.children];
  const size = { w: 1, h: 1 };
  const lean = { x: 0, y: 0 };
  let width = 1;
  let isStacked = false;
  let filled = -1;
  let named = null;

  canvas.hidden = true;

  return {
    resize(w, h, ratio, stacked) {
      Object.assign(size, { w, h });
      isStacked = stacked;
      width = page.offsetWidth;
      filled = -1;
    },
    refreshTheme() {},
    draw(p, dt, time, pointer) {
      const follow = Math.min(1, dt * 4);
      lean.x += ((pointer ? pointer[0] / size.w - 0.5 : 0) - lean.x) * follow;
      lean.y += ((pointer ? pointer[1] / size.h - 0.5 : 0) - lean.y) * follow;

      const apart = ramp(p, 0.16, 0.36) * (1 - ramp(p, 0.6, 0.74));
      const closed = ramp(p, 0.6, 0.76);
      const beside = ramp(p, 0.75, 0.9);
      const calm = 1 - apart * 0.6;
      const { x, y, z } = between(between(FIRST, LAST, closed), APART, apart);
      const drift = Math.sin(time / 1500) * width * 0.006;
      const left = (apart * 0.19 - beside * (isStacked ? 0.03 : 0.055)) * width;
      page.style.transform = [
        `translate3d(${left.toFixed(2)}px, ${(drift - apart * width * 0.02).toFixed(2)}px, 0)`,
        `rotateX(${(x - lean.y * 9 * calm).toFixed(3)}deg)`,
        `rotateY(${(y + lean.x * 14 * calm).toFixed(3)}deg)`,
        `rotateZ(${(z + lean.x * 6 * apart).toFixed(3)}deg)`,
        `scale(${mix(1, isStacked ? 0.74 : 0.82, apart).toFixed(4)})`,
      ].join(" ");
      layers.forEach((layer, i) => {
        const gap = i * width * mix(0.012, 0.155, apart);
        layer.style.transform = `translateZ(${gap.toFixed(2)}px)`;
      });

      // The finished design settles onto the wireframe, layer by layer.
      const fill = clamp((p - 0.36) / 0.17);
      if (fill !== filled) {
        filled = fill;
        layers.forEach((layer, i) => {
          const share = ramp(fill, i * 0.13, i * 0.13 + 0.48);
          layer.style.setProperty("--fill", share.toFixed(3));
          layer.dataset.fill = share > 0 ? "some" : "none";
        });
      }
      const isNamed = apart > 0.6;
      if (isNamed !== named) {
        named = isNamed;
        page.classList.toggle("is-apart", isNamed);
      }

      phone.style.opacity = ramp(beside, 0, 0.4).toFixed(3);
      phone.style.transform = [
        `translate3d(${((1 - beside) * width * 0.16).toFixed(2)}px, ${((1 - beside) * width * 0.22 - drift).toFixed(2)}px, ${(width * 0.16).toFixed(1)}px)`,
        `rotateX(${(3 - lean.y * 10).toFixed(3)}deg)`,
        `rotateY(${(-13 - (1 - beside) * 34 + lean.x * 16).toFixed(3)}deg)`,
      ].join(" ");
    },
    dispose() {},
  };
}
