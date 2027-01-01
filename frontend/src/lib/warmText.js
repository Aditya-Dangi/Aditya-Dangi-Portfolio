import { createBreather, nextFrame } from "./frames";

const FACE = "Archivo, sans-serif";
/** What the pictures write in. A weight takes 3 ms the first time, which is half a frame. */
const FONTS = [
  ...[400, 500, 550, 600, 650, 700, 750, 800].map((weight) => `${weight} 20px ${FACE}`),
  ...[600, 700, 750].map((weight) => `${weight} semi-expanded 20px ${FACE}`),
];
const SAMPLE = "Aa 0123";

let warmed = null;
/** Sets up every weight once, one in each frame. */
export function warmFonts() {
  const run = async () => {
    await document.fonts?.load(FONTS[0]).catch(() => {});
    const c = document.createElement("canvas").getContext("2d");
    for (const font of FONTS) {
      await nextFrame();
      c.font = font;
      c.fillText(SAMPLE, 0, 20);
    }
  };
  warmed = warmed ?? run();
  return warmed;
}

/**
 * Text in a new size takes about a millisecond the first time, and a scene has
 * dozens. So before a scene is seen, it is drawn without its text, and then
 * the text it would have written is set up a little at a time.
 *
 * @param {HTMLCanvasElement} canvas of the scene, not visible yet
 */
export function createTextWarmer(canvas) {
  // There is none on a canvas that is drawn on with WebGL.
  const c = canvas.getContext("2d");
  const known = new Set();
  let waiting = [];

  return {
    /** Draws once. The text is only noted down. */
    draw(action) {
      if (!c) {
        action();
        return;
      }
      c.fillText = (text) => {
        const key = `${c.font}|${text}`;
        if (known.has(key)) return;
        known.add(key);
        waiting.push([c.font, text]);
      };
      try {
        action();
      } finally {
        // Its own method is behind this one.
        delete c.fillText;
      }
    },
    /** @param {() => boolean} isOver true once there is no point in going on */
    async settle(isOver) {
      const breathe = createBreather();
      const texts = waiting;
      waiting = [];
      for (const [font, text] of texts) {
        await breathe();
        if (isOver()) return;
        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalAlpha = 0.01;
        c.font = font;
        c.fillText(text, 0, 60);
        c.restore();
      }
    },
  };
}
