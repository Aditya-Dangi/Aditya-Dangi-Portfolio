import { blend, createPen, css, isIn, middle } from "./flat";
import { clamp, easeInOut, mix, ramp } from "./motion";
import {
  DESKTOP,
  LAYOUTS,
  MANILA,
  PALETTES,
  PHONE,
  SITES,
  TYPES,
  createPages,
  loadFaces,
} from "./fylePages";

export { loadFaces };

/**
 * Fyle, a website maker: a drawer of folders with a website in each. One line
 * is typed, its website comes up out of a new folder, moves into the editor,
 * is changed there, rearranges itself for a phone and leaves as a file.
 * Drawn flat. The websites themselves are in fylePages.js.
 */

/** When each part happens. The words change at the times in FyleStory.js. */
const FLIPPING = [0.02, 0.265];
const TYPING = [0.3, 0.385];
const MARKING = [0.385, 0.408];
const PRESS = 0.415;
const NEW_FOLDER = [0.415, 0.44];
const RISING = [0.43, 0.468];
const FLYING = [0.44, 0.488];
const TO_EDITOR = [0.518, 0.575];
const PANEL_AWAY = [0.755, 0.785];
const TO_PHONE = [0.775, 0.83];
const READING = [0.838, 0.885];
const DOWNLOAD = 0.912;
const FILE = [0.914, 0.945];

const LINE = "A bakery in Jaipur that opens at 5am";
/** What is picked out of the line, and where it ends up on the page. */
const MARKS = [
  { text: "bakery", color: "#F4CF7B", ink: "#14181C", to: "art" },
  { text: "Jaipur", color: "#2F55E0", ink: "#FFFFFF", to: "sub" },
  { text: "5am", color: "#F9B4CF", ink: "#14181C", to: "headline" },
];

const NEW = SITES.length - 1;
const START = SITES[NEW].look;
/** What is changed in the editor, one after the other. */
const CHANGES = [
  { at: [0.602, 0.63], option: "palette3", change: { palette: 3 } },
  { at: [0.645, 0.67], option: "face2", change: { face: TYPES[2] } },
  { at: [0.682, 0.71], option: "layout1", change: { layout: LAYOUTS[1] }, isMove: true },
  { at: [0.72, 0.752], option: "mood", change: { loud: 0.85 }, isMove: true },
];
const LOOKS = CHANGES.reduce(
  (looks, { change }) => [...looks, { ...looks[looks.length - 1], ...change }],
  [START]
);

const RED = [[255, 67, 87], [240, 38, 60]];
const CARD = "#FFFDF5";
const DARK = "#14181C";

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ stage: HTMLElement }} options
 */
export function createFyleScene(canvas, { stage }) {
  const pen = createPen(canvas, stage);
  const { c, fill, stroke, shadow, write, line, withAlpha } = pen;
  /** The size of the canvas, and whether the words stand above the drawing. */
  const view = pen.size;
  const pages = createPages(c);
  let colors = {};
  let shape = null;
  let isBusy = false;
  let isGone = false;

  /** How far the pointer has turned the folders away from where scrolling has them. */
  let swing = 0;
  /** The option that is pointed at, how far it shows, and the one before it. */
  const hot = { id: null, t: 0, under: null };

  const readColors = () => {
    pen.readColors();
    const { ground, dim } = pen.colors;
    colors = {
      ...pen.colors,
      panel: blend(ground, dim, 0.1),
      quiet: blend(ground, dim, 0.24),
      line: blend(ground, dim, 0.5),
    };
  };
  readColors();

  /* ---- where everything is ----------------------------------------------- */

  const placeDrawer = (area) => {
    const bottom = view.isStacked ? area.y + area.h : view.h;
    const front = view.isStacked ? 62 : clamp(view.h * 0.125, 78, 118);
    const tab = view.isStacked ? 19 : clamp(view.h * 0.029, 21, 28);
    const field = view.isStacked ? 44 : clamp(view.h * 0.062, 46, 60);
    const gap = view.isStacked ? 12 : clamp(view.h * 0.026, 14, 26);
    const free = bottom - front - area.y - field - gap;
    // The folders share the height with the page that comes up out of them.
    let step = clamp(free * 0.034, view.isStacked ? 8 : 11, 24);
    const most = (area.w * (view.isStacked ? 0.78 : 0.62)) / 1.72;
    const rise = Math.min(free - step * (NEW + 1) - tab - 14, most);
    step = Math.min(step + Math.max(0, free - rise - step * (NEW + 1) - tab - 14) / 14, tab * 1.15);
    const frontTop = bottom - front;
    const first = frontTop - step * (NEW + 1) - 6;
    const top = Math.max(area.y, first - rise - gap - field);
    const wide = Math.min(area.w, 700);
    const folders = SITES.map((_, i) => {
      const at = i / NEW;
      const inset = area.w * 0.06 * (1 - at) + area.w * 0.012;
      const width = area.w - inset * 2;
      const tabW = width * (view.isStacked ? 0.185 : 0.118);
      return {
        x: area.x + inset,
        y: first + step * i,
        w: width,
        tab: [area.x + inset + (width - tabW) * at, first + step * i - tab, tabW, tab],
      };
    });
    const sheetW = (rise + 20) * 1.72;
    return {
      bottom,
      folders,
      tab,
      rise,
      front: [area.x, frontTop, area.w, bottom - frontTop + (view.isStacked ? 0 : 20)],
      frontH: front,
      sheet: [area.x + (area.w - sheetW) / 2, 0, sheetW, rise + 20],
      field: [area.x + (area.w - wide) / 2, top, wide, field],
    };
  };

  const placeEditor = (area) => {
    const u = view.isStacked
      ? clamp(Math.min(area.w / 34, area.h / 38), 9, 17)
      : clamp(Math.min(area.w / 60, area.h / 43), 9.5, 17);
    const frame = view.isStacked
      ? [area.x, area.y, area.w, area.h]
      : [area.x, area.y, area.w, Math.min(area.h, u * 50)];
    if (!view.isStacked) frame[1] += (area.h - frame[3]) / 2;
    const [x, y, wide, high] = frame;
    const bar = [x, y, wide, u * 3.8];
    const options = {};
    const labels = [];
    let canvasBox;
    let panel;
    if (view.isStacked) {
      const row = u * 2.7;
      const gap = u * 0.8;
      const panelH = row * 2 + u * 1.9 + gap * 4;
      panel = [x, y + high - panelH, wide, panelH];
      canvasBox = [x, y + bar[3], wide, high - bar[3] - panelH];
      const left = x + gap;
      const inner = wide - gap * 2;
      const small = gap * 0.6;
      const swatch = (inner - small * 8) / 9;
      PALETTES.forEach((_, i) => {
        options[`palette${i}`] = [left + i * (swatch + small), panel[1] + gap, swatch, row];
      });
      const tile = (inner - small * 6) / 7;
      const second = panel[1] + gap * 2 + row;
      TYPES.forEach((_, i) => {
        options[`face${i}`] = [left + i * (tile + small), second, tile, row];
      });
      LAYOUTS.forEach((_, i) => {
        options[`layout${i}`] = [left + (i + 4) * (tile + small), second, tile, row];
      });
      const slider = second + row + gap + u * 0.95;
      labels.push(["Mood", left, slider]);
      options.mood = [left + u * 5, slider, inner - u * 6, 0];
    } else {
      const pad = u * 1.3;
      const panelW = u * 15.5;
      panel = [x, y + bar[3], panelW, high - bar[3]];
      canvasBox = [x + panelW, y + bar[3], wide - panelW, high - bar[3]];
      const left = x + pad;
      const inner = panelW - pad * 2;
      const small = u * 0.6;
      // Spread over the height there is.
      const spare = clamp((panel[3] - u * 34) / 5, 0, u * 1.6);
      let top = panel[1] + pad;
      const label = (text) => {
        labels.push([text, left, top + u * 0.6]);
        top += u * 2;
      };
      const tiles = (names, across, height) => {
        const width = (inner - small * (across - 1)) / across;
        names.forEach((name, i) => {
          options[name] = [
            left + (i % across) * (width + small),
            top + Math.floor(i / across) * (height + small),
            width,
            height,
          ];
        });
        const rows = Math.ceil(names.length / across);
        top += rows * (height + small) - small + u * 1.2 + spare;
      };
      label("Colours");
      tiles(PALETTES.map((_, i) => `palette${i}`), 3, u * 2.6);
      label("Type");
      tiles(TYPES.map((_, i) => `face${i}`), 2, u * 3);
      label("Layout");
      tiles(LAYOUTS.map((_, i) => `layout${i}`), 3, u * 3);
      label("Mood");
      options.mood = [left + u * 0.7, top + u * 0.5, inner - u * 1.4, 0];
    }
    const buttonW = u * (view.isStacked ? 8.6 : 9.6);
    const button = [x + wide - buttonW - u * 0.7, y + u * 0.7, buttonW, u * 2.4];
    const deviceW = u * 3.1;
    const devices = [0, 1, 2].map((i) => [
      (view.isStacked ? x + u * 0.8 : x + wide / 2 - deviceW * 1.5) + i * deviceW,
      y + u * 0.7,
      deviceW,
      u * 2.4,
    ]);
    return { u, frame, bar, panel, canvas: canvasBox, options, labels, button, devices };
  };

  /** The page's window on the editor's canvas, on a desktop and on a phone. */
  const windowsIn = ([x, y, wide, high], u) => {
    const pad = u * (view.isStacked ? 1 : 1.6);
    const chrome = u * 2.2;
    const phoneH = high - pad * 2;
    const phoneW = Math.min(phoneH * 0.52, wide * 0.8);
    return {
      chrome,
      desktop: [x + pad, y + pad + chrome, wide - pad * 2, high - pad * 2 - chrome],
      phone: [x + (wide - phoneW) / 2, y + pad, phoneW, phoneH],
    };
  };

  const layout = () => {
    if (view.w < 2 || view.h < 2) return;
    const area = pen.room();
    shape = { drawer: placeDrawer(area), editor: placeEditor(area) };
  };

  /* ---- the drawer -------------------------------------------------------- */
  const drawPage = (site, look, [x, y, wide], { page, bottom } = {}) => {
    const placed = page || pages.placed(site, look);
    const scale = wide / placed.width;
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    pages.draw(site, placed, pages.colorsOf(look), look.face, bottom);
    c.restore();
  };

  const drawSheet = (i, open, sink) => {
    const { sheet, rise, folders } = shape.drawer;
    const site = SITES[i];
    const box = [sheet[0], folders[i].y + 14 - open * (rise + 14) + sink, sheet[2], sheet[3]];
    const corner = view.isStacked ? 6 : 9;
    shadow(box, corner, view.isStacked ? 8 : 14);
    fill(box, [corner, corner, 0, 0], pages.colorsOf(site.look).ground);
    drawPage(site, site.look, box, { bottom: 0 });
  };

  const drawFolder = (i, lean, move) => {
    const { folders, bottom } = shape.drawer;
    const { x, y, w: wide, tab } = folders[i];
    const { folder, label, hasLightLabel } = SITES[i];
    const down = move + lean * (view.isStacked ? 5 : 9);
    const grow = lean * wide * 0.004;
    const corner = view.isStacked ? 6 : 9;
    const top = y + down;
    if (top > bottom) return;
    const shade = c.createLinearGradient(0, top - 12, 0, top + 2);
    shade.addColorStop(0, "rgba(10, 12, 16, 0)");
    shade.addColorStop(1, "rgba(10, 12, 16, 0.2)");
    c.fillStyle = shade;
    c.fillRect(x + 4, top - 12, wide - 8, 14);
    fill([tab[0], tab[1] + down, tab[2], tab[3] + 4], [corner, corner, 0, 0], folder);
    fill([x - grow, top, wide + grow * 2, bottom - top], [corner, corner, 0, 0], folder);
    c.fillStyle = "rgba(255, 255, 255, 0.3)";
    c.fillRect(x + corner - grow, top, wide - corner * 2 + grow * 2, 1.5);
    const size = view.isStacked ? 9.5 : clamp(tab[3] * 0.54, 11, 15);
    write(label, tab[0] + tab[2] / 2, tab[1] + down + tab[3] * 0.55, size, hasLightLabel ? "#FFFFFF" : DARK, {
      weight: 600,
      align: "center",
      most: tab[2] - 6,
    });
  };

  const drawFront = (site, sink) => {
    const { front, frontH } = shape.drawer;
    const [x, y, wide, high] = front;
    const top = y + sink;
    if (top > view.h) return;
    const shade = c.createLinearGradient(0, top - 16, 0, top);
    shade.addColorStop(0, "rgba(10, 12, 16, 0)");
    shade.addColorStop(1, "rgba(10, 12, 16, 0.28)");
    c.fillStyle = shade;
    c.fillRect(x + 6, top - 16, wide - 12, 18);
    const red = c.createLinearGradient(0, top, 0, top + frontH);
    red.addColorStop(0, css(RED[0]));
    red.addColorStop(1, css(RED[1]));
    c.fillStyle = red;
    c.beginPath();
    c.roundRect(x, top, wide, high, view.isStacked ? 10 : [12, 12, 0, 0]);
    c.fill();
    c.fillStyle = "rgba(255, 255, 255, 0.45)";
    c.fillRect(x + 12, top, wide - 24, 1.5);

    // The label in its holder, between two buttons.
    const pad = frontH * 0.2;
    const round = frontH * (view.isStacked ? 0.26 : 0.21);
    const card = [
      x + pad * 1.6 + round * 2,
      top + pad,
      Math.min(wide - (pad * 1.6 + round * 2) * 2, 460),
      frontH - pad * 2,
    ];
    [card[0] - pad * 0.6 - round, card[0] + card[2] + pad * 0.6 + round].forEach((left, side) => {
      const center = [left, top + frontH / 2];
      fill([center[0] - round, center[1] - round, round * 2, round * 2], round, DARK);
      const arm = round * 0.32 * (side ? 1 : -1);
      line(
        [
          [center[0] - arm * 0.6, center[1] - Math.abs(arm) * 1.2],
          [center[0] + arm * 0.7, center[1]],
          [center[0] - arm * 0.6, center[1] + Math.abs(arm) * 1.2],
        ],
        "#FFFFFF",
        Math.max(1.6, round * 0.12)
      );
    });
    fill(card, 6, "#E9EEF0");
    fill([card[0] + 4, card[1] + 4, card[2] - 8, card[3] - 8], 3, CARD);
    const size = card[3] * 0.27;
    const left = card[0] + 4 + size * 0.8;
    const most = card[2] - 8 - size * 1.6;
    write(site.name, left, card[1] + card[3] * 0.34, size, DARK, { weight: 700, most });
    write(site.sub, left, card[1] + card[3] * 0.68, size * 0.8, DARK, { most });
  };

  /** The line being typed, and what is picked out of it. */
  const fieldText = () => {
    const [x, y, wide, high] = shape.drawer.field;
    const button = high - 10;
    const isWide = wide > 560;
    const buttonW = isWide ? 158 : button;
    const inner = wide - buttonW - high * 0.35 - 16;
    let size = view.isStacked ? 14.5 : clamp(high * 0.3, 14, 18);
    const full = pen.widthOf(LINE, size);
    if (full > inner) size *= inner / full;
    return { x: x + high * 0.32, y: y + high / 2, size, button: [x + wide - buttonW - 5, y + 5, buttonW, button], isWide };
  };
  const drawField = (p, time) => {
    const box = shape.drawer.field;
    const { x, y, size, button, isWide } = fieldText();
    const corner = view.isStacked ? 10 : 12;
    shadow(box, corner, 10);
    fill(box, corner, colors.panel);
    stroke(box, corner, colors.line);
    const typed = clamp((p - TYPING[0]) / (TYPING[1] - TYPING[0]));
    const text = LINE.slice(0, Math.round(typed * LINE.length));
    const marked = clamp((p - MARKING[0]) / (MARKING[1] - MARKING[0]));
    const marks = MARKS.map((mark, i) => {
      const start = LINE.indexOf(mark.text);
      const left = x + pen.widthOf(LINE.slice(0, start), size);
      const wide = pen.widthOf(mark.text, size);
      return { ...mark, t: ramp(marked, i * 0.25, i * 0.25 + 0.5), box: [left - 4, y - size * 0.85, wide + 8, size * 1.7] };
    });
    if (typed > 0) {
      write(text, x, y, size, colors.ink);
      marks.forEach(({ t, color, ink, text: word, box: [left, top, wide, high] }) => {
        if (t <= 0) return;
        fill([left, top, wide * t, high], 5, color);
        withAlpha(t, () => write(word, left + 4, y, size, ink));
      });
    } else {
      write("What is your business?", x, y, size, colors.soft);
    }
    // Writing stops for the cursor once the line is complete.
    if (p > TYPING[0] - 0.012 && p < PRESS && (typed % 1 > 0 || time % 1000 < 560)) {
      const end = x + pen.widthOf(text, size) + 2;
      fill([end, y - size * 0.7, 1.6, size * 1.4], 1, colors.ink);
    }
    const press = ramp(p, PRESS - 0.008, PRESS) * (1 - ramp(p, PRESS, PRESS + 0.008));
    const pressed = [button[0] + press * 3, button[1] + press * 2, button[2] - press * 6, button[3] - press * 4];
    fill(pressed, corner * 0.7, press > 0.3 ? colors.accent : colors.ink);
    const [cx, cy] = middle(pressed);
    if (isWide) {
      write("Make my website", cx, cy, 14.5, colors.ground, { weight: 600, align: "center" });
    } else {
      const arm = button[3] * 0.16;
      line([[cx - arm, cy], [cx + arm, cy]], colors.ground, 2);
      line([[cx, cy - arm], [cx + arm, cy], [cx, cy + arm]], colors.ground, 2);
    }
    return marks;
  };

  /** Where a picked out word belongs on the page that has come up. */
  const landingOf = ({ to, text }) => {
    const { sheet, folders, rise } = shape.drawer;
    const page = pages.placed(SITES[NEW], START);
    const scale = sheet[2] / DESKTOP;
    const top = folders[NEW].y - rise;
    if (to === "art") {
      const [x, y] = middle(page.art);
      return [sheet[0] + x * scale, top + y * scale];
    }
    const word = page[to].words.find((item) => item.text.startsWith(text));
    return [
      sheet[0] + (word.x + text.length * page[to].size * 0.28) * scale,
      top + (word.y - page[to].size * 0.34) * scale,
    ];
  };

  const drawFlying = (p, marks) => {
    const t = clamp((p - FLYING[0]) / (FLYING[1] - FLYING[0]));
    if (t <= 0 || t >= 1) return;
    marks.forEach((mark, i) => {
      const own = clamp((t - i * 0.14) / 0.72);
      if (own <= 0) return;
      const move = ramp(own, 0, 0.82);
      const from = middle(mark.box);
      const to = landingOf(mark);
      const x = mix(from[0], to[0], move);
      const y = mix(from[1], to[1], move) - Math.sin(move * Math.PI) * 26;
      withAlpha(1 - ramp(own, 0.8, 1), () => {
        const [, , wide, high] = mark.box;
        const grow = 1 + Math.sin(move * Math.PI) * 0.25;
        c.save();
        c.translate(x, y);
        c.scale(grow, grow);
        fill([-wide / 2, -high / 2, wide, high], 5, mark.color);
        write(mark.text, 0, 0, high / 1.7, mark.ink, { align: "center" });
        c.restore();
      });
    });
  };

  /** The front-most folder at a point, where the folders rest: they never slip away. */
  const folderAt = (point) => {
    const { folders, field, front } = shape.drawer;
    if (!point || point[1] < field[1] + field[3] || point[1] > front[1]) return -1;
    for (let i = NEW - 1; i >= 0; i -= 1) {
      const { x, y, w: wide, tab } = folders[i];
      if (point[0] >= x && point[0] <= x + wide && point[1] >= y) return i;
      if (isIn(tab, point)) return i;
    }
    return -1;
  };

  const drawDrawer = (p, dt, time, pointer) => {
    const moving = clamp((p - FLIPPING[0]) / (FLIPPING[1] - FLIPPING[0])) * (NEW - 1);
    // Each page stays up for a moment before the next one comes.
    const whole = Math.floor(moving);
    const flipped = whole + ramp(moving - whole, 0.28, 0.92);
    const scrolled = flipped + ramp(p, ...RISING);

    const pointed = p < TYPING[0] - 0.005 ? folderAt(pointer) : -1;
    const wanted = pointed < 0 ? 0 : pointed - scrolled;
    swing += (wanted - swing) * (1 - Math.exp(-dt * 11));
    if (Math.abs(wanted - swing) < 0.002) swing = wanted;
    else isBusy = true;
    const position = scrolled + swing;

    const leaving = ramp(p, ...TO_EDITOR);
    const { front, rise } = shape.drawer;
    const sink = leaving * (view.h - front[1] + rise * 0.7);
    const added = 1 - ramp(p, ...NEW_FOLDER);
    const isInEditor = leaving > 0;
    const drawOne = (i) => {
      if (i === NEW && added >= 1) return;
      const near = Math.max(0, 1 - Math.abs(i - position));
      const open = near * near * (3 - 2 * near);
      const isTaken = i === NEW && isInEditor;
      if (open > 0.01 && !isTaken) drawSheet(i, open, sink);
      const lean = clamp(i - position);
      drawFolder(i, i === NEW ? 0 : lean, sink + (i === NEW ? added * front[3] * 0.5 : 0));
    };
    return {
      behind() {
        for (let i = 0; i < NEW; i += 1) drawOne(i);
      },
      inFront() {
        drawOne(NEW);
        drawFront(SITES[Math.round(clamp(position, 0, NEW))], sink);
        const gone = ramp(p, TO_EDITOR[0] - 0.012, TO_EDITOR[0] + 0.012);
        withAlpha(1 - gone, () => {
          const marks = drawField(p, time);
          drawFlying(p, marks);
        });
      },
    };
  };

  /* ---- the editor -------------------------------------------------------- */
  const drawOption = (id, box, isChosen, u) => {
    const kind = id.slice(0, -1);
    const index = Number(id.slice(-1));
    const [x, y, wide, high] = box;
    const corner = u * 0.45;
    if (kind === "palette") {
      const [bg, , main, second] = PALETTES[index];
      fill(box, corner, bg);
      fill([x, y, wide * 0.5, high], [corner, 0, 0, corner], main);
      fill([x + wide * 0.5, y, wide * 0.27, high], 0, second);
      stroke(box, corner, colors.line, 0.8);
    } else {
      fill(box, corner, colors.quiet);
      if (kind === "face") {
        const size = Math.min(high * 0.56, wide * 0.42);
        c.font = pages.fontOf(TYPES[index], size);
        c.textAlign = "center";
        c.textBaseline = "alphabetic";
        c.fillStyle = css(colors.ink);
        c.fillText("Aa", x + wide / 2, y + high / 2 + size * 0.35);
      } else {
        const g = Math.min(high * 0.5, wide * 0.4);
        const cx = x + wide / 2;
        const cy = y + high / 2;
        const bars = (left, top, long) =>
          [1, 0.75, 1].forEach((share, i) =>
            fill([left, top + i * g * 0.34, long * share, g * 0.15], 1, colors.ink)
          );
        if (index === 0) {
          bars(cx - g * 0.95, cy - g * 0.42, g * 0.75);
          fill([cx + g * 0.05, cy - g / 2, g * 0.9, g], 2, colors.ink);
        } else if (index === 1) {
          fill([cx - g * 0.95, cy - g / 2, g * 0.9, g], 2, colors.ink);
          bars(cx + g * 0.2, cy - g * 0.42, g * 0.75);
        } else {
          fill([cx - g, cy - g * 0.5, g * 1.4, g * 0.16], 1, colors.ink);
          fill([cx - g, cy - g * 0.1, g * 2, g * 0.6], 2, colors.ink);
        }
      }
    }
    if (isChosen) stroke([x - 2.5, y - 2.5, wide + 5, high + 5], corner + 2.5, colors.ink, 2);
  };

  const changeOf = (id) => {
    const index = Number(id.slice(-1));
    if (id.startsWith("palette")) return { palette: index };
    return id.startsWith("face") ? { face: TYPES[index] } : { layout: LAYOUTS[index] };
  };

  const drawToolbar = (editor, p, phone) => {
    const { u, bar, button, devices } = editor;
    const [x, y, wide, high] = bar;
    fill([x, y + high - 1, wide, 1], 0, colors.line);
    if (!view.isStacked) {
      // Undo and redo.
      [0, 1].forEach((i) => {
        const cx = x + u * (2.2 + i * 2.6);
        const cy = y + high / 2;
        const side = i ? -1 : 1;
        const s = u * 0.62;
        c.globalAlpha *= i ? 0.4 : 1;
        c.strokeStyle = css(colors.ink);
        c.lineWidth = u * 0.13;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(cx - side * s, cy - s * 0.25);
        c.lineTo(cx + side * s * 0.35, cy - s * 0.25);
        c.arc(cx + side * s * 0.35, cy + s * 0.35, s * 0.6, -Math.PI / 2, Math.PI / 2, i === 1);
        c.lineTo(cx - side * s * 0.3, cy + s * 0.95);
        c.moveTo(cx - side * s * 0.45, cy - s * 0.8);
        c.lineTo(cx - side * s, cy - s * 0.25);
        c.lineTo(cx - side * s * 0.45, cy + s * 0.3);
        c.stroke();
        c.globalAlpha /= i ? 0.4 : 1;
      });
    }
    const [first] = devices;
    fill([first[0] - 2, first[1], first[2] * 3 + 4, first[3]], u * 0.6, colors.quiet);
    const slide = phone * 2 * first[2];
    fill([first[0] + slide, first[1] + 2, first[2], first[3] - 4], u * 0.5, colors.ground);
    devices.forEach((device, i) => {
      const [cx, cy] = middle(device);
      const size = [
        [1.3, 0.85],
        [0.85, 1.1],
        [0.62, 1.15],
      ][i].map((value) => value * u);
      stroke([cx - size[0] / 2, cy - size[1] / 2, ...size], u * 0.16, colors.ink, u * 0.12);
      if (i === 0) line([[cx - u * 0.3, cy + u * 0.7], [cx + u * 0.3, cy + u * 0.7]], colors.ink, u * 0.12);
    });
    const press = ramp(p, DOWNLOAD - 0.008, DOWNLOAD) * (1 - ramp(p, DOWNLOAD, DOWNLOAD + 0.008));
    fill(button, u * 0.5, press > 0.3 ? colors.accent : colors.ink);
    write("Download free", ...middle(button), u * (view.isStacked ? 1.08 : 1.1), colors.ground, {
      weight: 600,
      align: "center",
      most: button[2] - u,
    });
  };

  const drawFile = (p, canvasBox, u) => {
    const t = ramp(p, ...FILE);
    if (t <= 0) return;
    const { button } = shape.editor;
    const wide = u * 16.5;
    const high = u * 5;
    const [x, y, room, tall] = canvasBox;
    const rest = view.isStacked
      ? [x + (room - wide) / 2, y + tall - high - u * 1.2]
      : [x + room - wide - u * 1.4, y + tall - high - u * 1.8];
    const from = [button[0] + button[2] - wide, button[1] + button[3]];
    const left = mix(from[0], rest[0], t);
    const top = mix(from[1], rest[1], t);
    withAlpha(ramp(t, 0, 0.3), () => {
      const box = [left, top, wide, high];
      shadow(box, u * 0.8, u * 1.2);
      fill(box, u * 0.8, colors.ground);
      stroke(box, u * 0.8, colors.line);
      const page = [left + u * 1.1, top + u * 0.9, u * 2.5, u * 3.2];
      const fold = u * 0.9;
      c.fillStyle = css(RED[0]);
      c.beginPath();
      c.moveTo(page[0], page[1]);
      c.lineTo(page[0] + page[2] - fold, page[1]);
      c.lineTo(page[0] + page[2], page[1] + fold);
      c.lineTo(page[0] + page[2], page[1] + page[3]);
      c.lineTo(page[0], page[1] + page[3]);
      c.fill();
      write("</>", page[0] + page[2] / 2, page[1] + page[3] * 0.62, u * 0.95, "#FFFFFF", {
        weight: 700,
        align: "center",
      });
      write("warm-crumb.html", left + u * 4.6, top + u * 1.85, u * 1.15, colors.ink, { weight: 600 });
      write("One file, yours to keep", left + u * 4.6, top + u * 3.35, u * 0.95, colors.soft);
    });
  };

  const drawCursor = (p, editor, page) => {
    const { options, devices, button, canvas: canvasBox, u } = editor;
    const target = (id) => {
      const [x, y, wide, high] = options[id];
      return [x + wide * 0.62, y + high * 0.62];
    };
    const mood = options.mood;
    const stops = [
      [0.572, middle(canvasBox)],
      [0.598, target("palette3")],
      [0.612, target("palette3")],
      [0.641, target("face2")],
      [0.652, target("face2")],
      [0.678, target("layout1")],
      [0.689, target("layout1")],
      [0.715, [mood[0] + mood[2] * START.loud, mood[1]]],
      [0.752, [mood[0] + mood[2] * 0.85, mood[1]]],
      [0.772, middle(devices[2])],
      [0.79, middle(devices[2])],
      [0.835, [page[0] + page[2] * 0.6, page[1] + page[3] * 0.62]],
      [0.885, [page[0] + page[2] * 0.6, page[1] + page[3] * 0.5]],
      [0.908, middle(button)],
      [0.93, middle(button)],
    ];
    const next = stops.findIndex(([at]) => at > p);
    if (next <= 0) return;
    const [[from, a], [to, b]] = [stops[next - 1], stops[next]];
    const [x, y] = blend(a, b, easeInOut((p - from) / (to - from)));
    const shown = ramp(p, 0.572, 0.585) * (1 - ramp(p, 0.918, 0.93));
    const clicks = [0.602, 0.645, 0.682, 0.776, DOWNLOAD];
    withAlpha(shown, () => {
      clicks.forEach((at) => {
        const t = clamp((p - at + 0.002) / 0.016);
        if (t <= 0 || t >= 1) return;
        withAlpha(1 - t, () => {
          const r = u * (0.5 + t * 1.8);
          stroke([x - r, y - r, r * 2, r * 2], r, colors.accent, 2.5);
        });
      });
      const s = u * 0.115;
      c.beginPath();
      [[0, 0], [0, 14.5], [3.6, 11.2], [6.2, 17], [8.8, 15.8], [6.2, 10.2], [11, 10]].forEach(([dx, dy], i) =>
        i ? c.lineTo(x + dx * s, y + dy * s) : c.moveTo(x, y)
      );
      c.closePath();
      c.fillStyle = DARK;
      c.strokeStyle = "#FFFFFF";
      c.lineWidth = 2.5;
      c.lineJoin = "round";
      c.stroke();
      c.fill();
    });
  };

  const drawEditor = (p, dt, pointer) => {
    const { editor, drawer } = shape;
    const { u, frame, panel, options, labels } = editor;
    const site = SITES[NEW];
    const entering = ramp(p, ...TO_EDITOR);
    const here = ramp(entering, 0.35, 0.95);
    const phone = ramp(p, ...TO_PHONE);
    const corner = u * 0.9;

    // On a small screen the panel makes room for the page.
    const away = view.isStacked ? ramp(p, ...PANEL_AWAY) : 0;
    const canvasBox = [...editor.canvas];
    canvasBox[3] += away * panel[3];
    const slip = away * panel[3];

    withAlpha(here, () => {
      shadow(frame, corner, u);
      fill(frame, corner, colors.panel);
      c.save();
      c.beginPath();
      c.roundRect(...frame, corner);
      c.clip();
      fill(canvasBox, 0, MANILA);
      if (slip > 0) fill([panel[0], panel[1] + slip, panel[2], panel[3]], 0, colors.panel);
      c.restore();
      stroke(frame, corner, colors.line);
      drawToolbar(editor, p, phone);
    });

    /* --- how the page looks now --- */
    const done = CHANGES.filter(({ at }) => p >= at[1]).length;
    const current = CHANGES[done];
    const t = current ? clamp((p - current.at[0]) / (current.at[1] - current.at[0])) : 0;
    const look = LOOKS[done];
    const nextLook = LOOKS[Math.min(done + 1, LOOKS.length - 1)];
    const chosen = t > 0.4 ? nextLook : look;

    withAlpha(here * (1 - away), () => {
      labels.forEach(([text, x, y]) => write(text, x, y, u * 1.05, colors.ink, { weight: 600 }));
      Object.entries(options).forEach(([id, box]) => {
        if (id === "mood") return;
        const [key, value] = Object.entries(changeOf(id))[0];
        drawOption(id, box, chosen[key] === value, u);
      });
      const [x, y, long] = options.mood;
      const share = mix(look.loud, nextLook.loud, t);
      fill([x, y - u * 0.14, long, u * 0.28], u, colors.quiet);
      fill([x, y - u * 0.14, long * share, u * 0.28], u, colors.ink);
      const r = u * 0.75;
      fill([x + long * share - r, y - r, r * 2, r * 2], r, colors.ground);
      stroke([x + long * share - r, y - r, r * 2, r * 2], r, colors.ink, u * 0.16);
      if (!view.isStacked) {
        write("Calm", x - u * 0.7, y + u * 1.7, u * 0.9, colors.soft);
        write("Bold", x + long + u * 0.7, y + u * 1.7, u * 0.9, colors.soft, { align: "right" });
      }
    });

    /* --- what is pointed at --- */
    const canTry = p > TO_EDITOR[1] && away === 0;
    const pointed =
      (canTry &&
        pointer &&
        Object.keys(options).find((id) => id !== "mood" && isIn(options[id], pointer))) ||
      null;
    if (pointed && pointed !== hot.id) {
      hot.under = hot.id && hot.t > 0.5 ? hot.id : null;
      hot.id = pointed;
      hot.t = 0;
    }
    if (!pointed) hot.under = null;
    const goal = pointed ? 1 : 0;
    hot.t = clamp(hot.t + Math.sign(goal - hot.t) * dt * 2.6);
    if (hot.t !== goal) isBusy = true;
    if (!pointed && hot.t === 0) hot.id = null;

    /* --- its window --- */
    const { chrome, desktop, phone: small } = windowsIn(canvasBox, u);
    const start = [drawer.sheet[0], drawer.folders[NEW].y - drawer.rise, ...drawer.sheet.slice(2)];
    const box = blend(blend(start, desktop, entering), small, phone);
    const wide = mix(DESKTOP, PHONE, phone);
    const scale = box[2] / wide;
    const round = mix(view.isStacked ? 6 : 9, mix(u * 0.5, u * 1.7, phone), entering);
    const barH = chrome * entering * (1 - phone);
    const outer = [box[0], box[1] - barH, box[2], box[3] + barH];
    const scroll = ramp(p, ...READING) * 420;

    const drawLook = (base, page, inside) => {
      const own = inside || pages.colorsOf(base);
      c.fillStyle = css(own.ground);
      c.fillRect(...box);
      c.save();
      c.translate(box[0], box[1]);
      c.scale(scale, scale);
      c.translate(0, -scroll);
      pages.draw(site, page, own, base.face, scroll + box[3] / scale);
      c.restore();
    };
    /** A new look spreads from the option that was clicked. */
    const spread = (option, share, base) => {
      if (share <= 0) return;
      const [x, y] = middle(options[option]);
      const far = Math.hypot(
        Math.max(Math.abs(x - outer[0]), Math.abs(x - outer[0] - outer[2])),
        Math.max(Math.abs(y - outer[1]), Math.abs(y - outer[1] - outer[3]))
      );
      const nearest = Math.hypot(
        Math.max(0, outer[0] - x, x - outer[0] - outer[2]),
        Math.max(0, outer[1] - y, y - outer[1] - outer[3])
      );
      c.save();
      c.beginPath();
      c.arc(x, y, mix(nearest, far, share), 0, Math.PI * 2);
      c.clip();
      drawLook(base, pages.placed(site, base, phone));
      c.restore();
    };

    shadow(outer, round, u * (0.8 + phone * 0.5));
    c.save();
    c.beginPath();
    c.roundRect(...outer, round);
    c.clip();
    const eased = easeInOut(t);
    if (current && current.isMove && t > 0) {
      const page = blend(pages.placed(site, look, phone), pages.placed(site, nextLook, phone), eased);
      drawLook(look, page, blend(pages.colorsOf(look), pages.colorsOf(nextLook), eased));
    } else {
      drawLook(look, pages.placed(site, look, phone));
      if (current && t > 0) spread(current.option, ramp(t, 0, 1), nextLook);
    }
    if (hot.id) {
      if (hot.under) spread(hot.under, 1, { ...chosen, ...changeOf(hot.under) });
      spread(hot.id, easeInOut(hot.t), { ...chosen, ...changeOf(hot.id) });
    }
    if (barH > 1) {
      fill([outer[0], outer[1], outer[2], barH], 0, colors.ground);
      const [cx] = middle(outer);
      const pill = [cx - outer[2] * 0.3, outer[1] + barH * 0.2, outer[2] * 0.6, barH * 0.6];
      fill(pill, barH, colors.quiet);
      withAlpha(entering * (1 - phone * 2), () =>
        write("warm-crumb.example", cx, outer[1] + barH / 2, u * 0.95, colors.ink, { align: "center" })
      );
    }
    c.restore();
    if (phone > 0) withAlpha(phone, () => stroke(outer, round, DARK, u * 0.45));

    drawFile(p, canvasBox, u);
    if (!isIn(frame, pointer)) drawCursor(p, editor, box);
  };

  return {
    /** Waits for the typefaces, but not for long. */
    warmUp() {
      const ready = loadFaces().then(() => {
        if (isGone) return;
        pages.forget();
      });
      return Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 2500))]);
    },
    resize(...box) {
      pen.resize(...box);
      layout();
    },
    refreshTheme: readColors,
    draw(p, dt, time, pointer) {
      if (!shape) return;
      isBusy = p > TYPING[0] - 0.012 && p < PRESS;
      pen.clear();
      const drawer = p < TO_EDITOR[1] ? drawDrawer(p, dt, time, pointer) : null;
      drawer?.behind();
      if (p > TO_EDITOR[0]) drawEditor(p, dt, pointer);
      drawer?.inFront();
    },
    isMoving: () => isBusy,
    dispose() {
      isGone = true;
    },
  };
}
