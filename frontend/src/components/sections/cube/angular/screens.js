import { drawPage } from "../documents/pageText";
import { say } from "../room/say";

/** What the components of the small workspace look like. Sizes are in units of the scene. */
export const WHOLE = [10.35, 6.7];
/** Where each one is on the whole: left, top, width and height. */
export const AREAS = [
  [0, 0, ...WHOLE],
  [0.25, 2, 2.5, 4.45],
  [2.95, 2, 3.6, 4.45],
  [6.75, 2, 3.35, 4.45],
];
const box = (c, x, y, w, h, r, fill, line) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = 0.03;
    c.stroke();
  }
};

function drawWorkspace(c, [w, h], css, { question, points }) {
  c.fillStyle = css.ink;
  c.fillRect(0, 0, w, h);
  c.fillStyle = css.faint;
  c.fillRect(0, 0, w, 1.8);
  say(c, "Tenancy agreement.pdf", 0.35, 0.28, { size: 0.27, color: css.text });
  box(c, w - 2.3, 0.2, 1.95, 0.48, 0.24, question ? css.accent : null, question ? null : css.soft);
  say(c, question ? "Reading…" : "Ready", w - (question ? 1.93 : 1.72), 0.32, { size: 0.25, weight: 700, color: question ? css.onAccent : css.text });
  if (question) {
    say(c, question, 0.35, 0.78, { size: 0.37, weight: 700, color: css.text });
    const point = points[points.length - 1];
    if (point) say(c, `Found on page ${point.page + 1}: “${point.text}”`, 0.35, 1.34, { size: 0.24, color: css.text, room: w - 0.9, most: 1 });
  } else {
    say(c, "Ask a question about this document", 0.35, 0.95, { size: 0.33, color: css.soft });
  }
  // The places the others have come from.
  c.setLineDash([0.14, 0.12]);
  AREAS.slice(1).forEach(([x, y, wide, tall]) => box(c, x, y, wide, tall, 0.06, null, css.dim));
}

function drawSources(c, [w, h], css, shown) {
  c.fillStyle = css.paper;
  c.fillRect(0, 0, w, h);
  if (!shown) return;
  const { count, groups, active } = shown;
  say(c, "Sources", 0.2, 0.22, { size: 0.27, weight: 700, color: css.onPaper });
  box(c, w - 0.68, 0.18, 0.48, 0.38, 0.19, css.onPaper);
  say(c, String(count), w - 0.52, 0.25, { size: 0.24, weight: 700, color: css.paper });
  let y = 0.8;
  [...groups].reverse().forEach(({ question, sources }) => {
    if (y > h - 0.9) return;
    y = say(c, question, 0.2, y, { size: 0.19, weight: 700, color: css.onPaper, room: w - 0.4, most: 2 }) + 0.08;
    sources.forEach(({ key, text, page }) => {
      if (y > h - 0.62) return;
      const isOn = key === active;
      box(c, 0.14, y, w - 0.28, 0.66, 0.06, isOn ? css.accent : null, isOn ? null : css.soft);
      say(c, text, 0.24, y + 0.09, { size: 0.17, color: isOn ? css.onAccent : css.onPaper, room: w - 0.75, most: 2 });
      say(c, `p.${page + 1}`, w - 0.48, y + 0.09, { size: 0.17, weight: 700, color: isOn ? css.onAccent : css.onPaper });
      y += 0.76;
    });
    y += 0.12;
  });
}

function drawViewer(c, [w, h], css, { page, rects, layout, hasThumbnails }) {
  c.fillStyle = css.dim;
  c.fillRect(0, 0, w, h);
  const left = hasThumbnails ? 0.62 : 0.05;
  const scale = (w - left - 0.05) / 3.5;
  const top = 0.52;
  // Scrolled so that the marked lines are in the middle.
  const middle = rects ? rects[0].y + 1 : 0;
  const scroll = Math.max(0, Math.min(layout.bottom + 0.4 - (h - top) / scale, middle - (h - top) / scale / 2));
  c.save();
  c.beginPath();
  c.rect(left, top, w - left, h - top);
  c.clip();
  c.translate(left, top);
  c.scale(scale, scale);
  c.translate(0, -scroll);
  drawPage(c, [3.5, 14], css, layout);
  if (rects) {
    c.globalAlpha = 0.42;
    c.fillStyle = css.accent;
    rects.forEach((rect) => c.fillRect(rect.x - 0.04, rect.y, rect.w + 0.08, rect.h));
    c.globalAlpha = 1;
  }
  c.restore();
  if (hasThumbnails) {
    [1, 2, 3].forEach((number) => {
      box(c, 0.1, top + 0.1 + (number - 1) * 0.66, 0.42, 0.54, 0.02, css.paper, number === page ? css.accent : null);
      say(c, String(number), 0.25, top + 0.26 + (number - 1) * 0.66, { size: 0.2, weight: 700, color: css.onPaper });
    });
  }
  c.fillStyle = css.ink;
  c.fillRect(0, 0, w, top);
  say(c, `Page ${page} of 3`, 0.2, 0.14, { size: 0.25, weight: 700, color: css.text });
}

function drawCard(c, [w, h], css, { entry, isBusy }) {
  c.fillStyle = css.paper;
  c.fillRect(0, 0, w, h);
  let y = say(c, entry.question, 0.25, 0.25, { size: 0.27, weight: 700, color: css.onPaper, room: w - 0.5 }) + 0.16;
  y = say(c, entry.answer, 0.25, y, { size: 0.225, color: css.onPaper, room: w - 0.5 }) + 0.2;
  entry.sources.forEach(({ text, page }) => {
    c.fillStyle = css.accent;
    c.fillRect(0.25, y, 0.06, 0.54);
    say(c, `“${text}”`, 0.42, y + 0.03, { size: 0.185, color: css.onPaper, room: w - 1.2, most: 2 });
    say(c, `p.${page + 1}`, w - 0.58, y + 0.03, { size: 0.185, weight: 700, color: css.onPaper });
    y += 0.68;
  });
  box(c, 0.25, h - 0.62, w - 0.5, 0.42, 0.08, null, isBusy ? css.soft : css.onPaper);
  say(c, isBusy ? "Wait for the answer" : "Try again in Quality", 0.5, h - 0.52, { size: 0.21, weight: 700, color: isBusy ? css.soft : css.onPaper });
}

export const DRAW = [drawWorkspace, drawSources, drawViewer, drawCard];
