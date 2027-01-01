import { whenStill } from "./whenQuiet";
import "./rehearse.css";

/**
 * Browsers build a small drawing program the first time they paint a kind of
 * gradient, shadow or scaled text, and that freezes the page for up to a
 * quarter of a second. This paints one of each while nothing is moving yet, too
 * faint to see, so that it never happens during a scroll. It waits whenever
 * somebody scrolls, clicks or types. The browser keeps the programs, so on a
 * second visit it costs nothing.
 */

const SHAPES = `
  <i class="rehearse__radial"></i>
  <i class="rehearse__radial is-round"></i>
  <i class="rehearse__linear"></i>
  <i class="rehearse__linear is-round"></i>
  <i class="rehearse__plain"></i>
  <i class="rehearse__plain is-round"></i>
  <i class="rehearse__spot"></i>
  <i class="rehearse__clip"><i class="rehearse__linear"></i></i>
  <i class="rehearse__clip"><i class="rehearse__linear is-round"></i></i>
  <i class="rehearse__clip is-filled"><i class="rehearse__radial"></i></i>
  <i class="rehearse__clip is-filled"><i class="rehearse__radial is-round"></i></i>
  <i class="rehearse__shadow"></i>
  <i class="rehearse__dashed is-round"></i>
  <i class="rehearse__dashed is-pill"></i>
  <i class="rehearse__clip"><img alt="" class="is-round" /></i>
  <i class="rehearse__clip"><img alt="" /></i>
  <i class="rehearse__clip rehearse__words"><u>Aa Aa</u></i>
  <i class="rehearse__clip rehearse__words is-filled"><s class="rehearse__radial"></s><u>Aa Aa</u></i>
  <b>500</b>
  <u>Aa</u>
`.trim();
/**
 * Parts of the page that move by themselves are put together at the end, which
 * takes programs of its own: for turned, faded and cut ones. These have the
 * colour of the page, as they must be on the page itself and not in a faded box.
 */
const LAYERS = ["", "<i></i>"].flatMap((flat) => {
  const layer = flat || `<i class="is-painted"></i>`;
  const glow = layer.replace("<i", '<i style="opacity: 0.5"');
  return [
    `<i>${layer}</i>`,
    `<i class="is-faded">${layer}</i>`,
    `<i class="is-turned">${layer}</i>`,
    `<i class="is-turned is-faded">${layer}</i>`,
    `<i class="is-tilted">${layer}</i>`,
    `<i class="is-cut">${layer}</i>`,
    `<i class="is-cut is-faded">${layer}${layer}</i>`,
    `<i class="is-cut is-turned">${layer}</i>`,
    `<i class="is-cut is-layer">${glow}${layer}</i>`,
    `<i class="is-cut is-layer is-faded">${glow}${layer}</i>`,
    `<i class="is-cut is-layer is-faded">${glow}</i>`,
    `<i class="is-layer is-faded is-turned">${glow}${layer}</i>`,
    `<i class="is-cut is-turned is-faded">${layer}${layer}</i>`,
    `<i class="is-faded">${layer}${layer}</i>`,
    `<i class="is-shaped">${layer}${layer}</i>`,
    `<i class="is-shaped is-faded">${layer}${layer}</i>`,
  ];
});
/** With a curved line next to them, the same shapes are painted another way. */
const CURVE = `<svg viewBox="0 0 24 24" width="24" height="24"><path d="M3 12c4-12 9 12 18 0 2 8-6 12-9 6s-9 2-9-6Z"/></svg>`;

const box = (name = "rehearse") => {
  const element = document.createElement("div");
  element.className = name;
  element.setAttribute("aria-hidden", "true");
  return element;
};

/** What the scenes that are drawn flat use. */
const strokes = [
  (c) => {
    c.fillStyle = "#808080";
    c.strokeStyle = "#808080";
    c.fillRect(0, 0, 20, 20);
    c.beginPath();
    c.roundRect(24, 0, 40, 20, 6);
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(90, 14, 9, 0, 7);
    c.fill();
    c.beginPath();
    c.arc(120, 14, 9, 0, 2);
    c.stroke();
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(4, 34);
    c.lineTo(60, 40);
    c.lineTo(90, 30);
    c.stroke();
  },
  (c) => {
    c.beginPath();
    c.moveTo(100, 40);
    c.bezierCurveTo(120, 20, 140, 70, 170, 40);
    c.bezierCurveTo(180, 80, 120, 90, 100, 40);
    c.fill();
  },
  (c) => {
    c.font = "600 15px Archivo, sans-serif";
    c.fillText("Aa 500", 4, 70);
  },
  (c) => {
    c.font = "800 190px Archivo, sans-serif";
    c.fillText("5", 180, 160);
    c.save();
    c.scale(1.7, 1.7);
    c.rotate(0.1);
    c.font = "600 44px Archivo, sans-serif";
    c.fillText("Aa", 6, 90);
    c.restore();
  },
  (c) => {
    const linear = c.createLinearGradient(0, 0, 60, 40);
    linear.addColorStop(0, "#204080");
    linear.addColorStop(1, "#102040");
    c.fillStyle = linear;
    c.fillRect(0, 180, 40, 30);
    c.beginPath();
    c.roundRect(44, 180, 40, 30, 6);
    c.fill();
    c.beginPath();
    c.moveTo(4, 220);
    c.bezierCurveTo(20, 210, 50, 230, 60, 260);
    c.lineTo(4, 260);
    c.fill();
  },
  (c) => {
    const radial = c.createRadialGradient(120, 200, 0, 120, 200, 30);
    radial.addColorStop(0, "rgba(255,255,255,0.3)");
    radial.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = radial;
    c.beginPath();
    c.roundRect(90, 225, 60, 40, 8);
    c.fill();
    c.beginPath();
    c.arc(120, 200, 16, 0, 7);
    c.fill();
    c.beginPath();
    c.moveTo(100, 180);
    c.lineTo(150, 190);
    c.lineTo(110, 220);
    c.fill();
    c.save();
    c.beginPath();
    c.roundRect(90, 180, 60, 40, 8);
    c.clip();
    c.fillStyle = "#808080";
    c.fillRect(90, 180, 60, 40);
    c.globalAlpha = 0.5;
    c.fillStyle = radial;
    c.fillRect(90, 180, 60, 40);
    c.beginPath();
    c.roundRect(92, 182, 50, 30, 8);
    c.fill();
    c.restore();
  },
  (c, picture) => {
    c.drawImage(picture, 160, 180, 40, 40);
    c.globalAlpha = 0.5;
    c.save();
    c.rotate(0.05);
    c.drawImage(picture, 205, 170, 40, 40);
    c.restore();
    c.globalAlpha = 1;
  },
];

let done = null;

/** @returns {Promise<void>} resolves when everything has been painted once */
export function rehearse() {
  done = done ?? perform();
  return done;
}

async function perform() {
  // The first picture of the page goes first.
  await whenStill();
  await whenStill();
  const kinds = document.createElement("template");
  kinds.innerHTML = SHAPES;
  const dots = document.createElement("canvas");
  dots.width = 8;
  dots.height = 8;
  dots.getContext("2d").fillRect(1, 1, 5, 6);
  kinds.content.querySelectorAll("img").forEach((image) => (image.src = dots.toDataURL()));

  const layers = box("rehearse-layers");
  document.body.append(layers);
  const used = [layers];
  for (const layer of LAYERS) {
    layers.insertAdjacentHTML("beforeend", layer);
    await whenStill();
  }
  for (const extra of ["", CURVE]) {
    const host = box();
    host.innerHTML = extra;
    document.body.append(host);
    used.push(host);
    for (const kind of kinds.content.children) {
      host.append(kind.cloneNode(true));
      await whenStill();
    }
  }

  const host = box();
  const [canvas, picture] = [0, 1].map(() => {
    const sheet = document.createElement("canvas");
    sheet.width = 300;
    sheet.height = 300;
    return sheet;
  });
  const context = canvas.getContext("2d");
  const small = picture.getContext("2d");
  host.append(canvas);
  document.body.append(host);
  used.push(host);
  for (const stroke of strokes) {
    small.fillRect(0, 0, 90, 90);
    context.fillStyle = "#808080";
    stroke(context, picture);
    await whenStill();
  }
  await whenStill();
  used.forEach((element) => element.remove());
}
