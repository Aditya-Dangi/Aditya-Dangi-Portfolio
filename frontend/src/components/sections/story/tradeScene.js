import { clamp, easeInOut, mix, ramp, token, whenFontReady, writeSized } from "./motion";
import { endOfWords, freeArea } from "./area";
import { createRandom } from "./puzzles";

/**
 * Six results from one job, all happening to the same settlement dashboard:
 * it is built in ten releases, moved to a newer Angular, exported, filtered,
 * matched against 10,000 records and taken through three environments. Drawn
 * flat, with made-up trades.
 */

/** When each part happens. The words change at the times in TradeStory.js. */
const RELEASE_EVERY = 0.0125;
const RELEASE_IN = 0.024;
const SWEEP = [0.16, 0.295];
const SWEEP_HOVER = [0.15, 0.31];
const PICKER = [0.318, 0.352];
const PICKING = [0.345, 0.452];
const PICKED_BACK = [0.462, 0.5];
/** Which trades are shown from when on: all of them (-1), or those with one status. */
const FILTERS = [
  [0, -1],
  [0.505, 0],
  [0.545, 1],
  [0.585, 2],
  [0.622, -1],
];
const FILTER_IN = 0.026;
const TO_GRID = [0.645, 0.7];
const BY_HAND = [0.695, 0.735];
const SHEET_IN = [0.728, 0.765];
const MATCHING = [0.757, 0.822];
const REPORT = [0.812, 0.84];
const TO_CARD = [0.842, 0.892];
const PROMOTED = [
  [0.9, 0.935],
  [0.94, 0.975],
];

const RELEASES = 10;
/** What is drawn. Each block stands for four records, as 10,000 would be too small to see. */
const RECORDS = 2500;
const PER_BLOCK = 4;
const SIDE = 50;
const STATUSES = ["Failed", "Partially settled", "Pending"];
const REGIONS = ["Europe", "Asia", "Americas"];
const ENVIRONMENTS = ["Test", "UAT", "Production"];

/* ---- made-up trades ---- */
const COLUMNS = [
  "Trade ID",
  "Status",
  "Age",
  "Amount",
  "Currency",
  "Trade date",
  "Due date",
  "Side",
  "Quantity",
  "Price",
  "Market",
  "Region",
  "Desk",
  "Account",
  "Broker",
  "Reason",
  "Owner",
  "Updated",
  "Notes",
  "Reference",
];
/** The columns picked while scrolling, after the ones that are always there. */
const PICKS = [5, 11, 8, 7, 10, 15, 16];
const WIDTHS = [1.15, 1.9, 0.8, 1.15, 1];

const random = createRandom(4242);
const any = (list) => list[Math.floor(random() * list.length)];
const digits = (count) => String(Math.floor((0.1 + random() * 0.9) * 10 ** count));
const TRADES = [0, 2, 1, 0, 2, 2, 1, 0, 2].map((status, i) => {
  const day = 3 + Math.floor(random() * 20);
  const age = 1 + ((i * 3 + status) % 7);
  return {
    status,
    cells: [
      `TR-${1042 + i * 7}`,
      STATUSES[status],
      `${age} ${age === 1 ? "day" : "days"}`,
      `${digits(3)},${digits(3)}`,
      any(["USD", "EUR", "GBP", "JPY"]),
      `${day} Mar`,
      `${day + 2} Mar`,
      any(["Buy", "Sell"]),
      `${digits(2)}00`,
      `${digits(2)}.${digits(2)}`,
      any(["Equity", "Bond", "FX"]),
      any(REGIONS),
      `Desk ${1 + (i % 4)}`,
      digits(5),
      `B-${digits(2)}`,
      any(["No stock", "Late", "Mismatch"]),
      any(["A. Rao", "J. Lee", "M. Roy"]),
      `${8 + i}:30`,
      "Open",
      `R${digits(4)}`,
    ],
  };
});
/** How many trades of each status have been open for 1, 2, 3, 4 and 5 days or more. */
const AGEING = [
  [2, 3, 5, 4, 3],
  [4, 5, 3, 2, 1],
  [5, 4, 3, 1, 1],
];

const FACE = "Archivo, sans-serif";
const OLD_FACE = "Tahoma, Verdana, sans-serif";

const blend = (a, b, t) => a.map((value, i) => mix(value, b[i], t));
const css = (color) => `rgb(${color.map(Math.round).join(",")})`;
/** A box is [left, top, width, height]. */
const between = (a, b, t) => a.map((value, i) => mix(value, b[i], t));
const isIn = ([x, y, w, h], point) =>
  point && point[0] >= x && point[0] <= x + w && point[1] >= y && point[1] <= y + h;

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ stage: HTMLElement }} options
 */
export function createTradeScene(canvas, { stage }) {
  const stageContext = canvas.getContext("2d");
  /** Where everything below draws: the stage, or for a moment a picture of its own. */
  let c = stageContext;
  let w = 1;
  let h = 1;
  let ratio = 1;
  let isStacked = false;
  let colors = {};
  let shape = null;
  /** Everything below is drawn this strongly. */
  let strength = 1;
  /** Nothing below the picture, because the next part already says something. */
  let isQuiet = false;
  const widths = new Map();

  /** What the pointer does fades in and out instead of jumping. */
  const eased = { sweep: 0, filter: 0 };
  let sweepAt = 0;
  let filterHot = 0;
  const columnShown = new Float32Array(COLUMNS.length);
  const environmentHot = [0, 0, 0];
  let front = -1;

  /** Red, green and blue. The canvas writes every colour out as #rrggbb. */
  const parse = (color) => {
    c.fillStyle = color;
    return [1, 3, 5].map((i) => parseInt(c.fillStyle.slice(i, i + 2), 16));
  };
  const readColors = () => {
    const [ink, soft, dim, ground, accent, onAccent] = [
      "--text-primary",
      "--text-secondary",
      "--text-tertiary",
      "--bg-canvas",
      "--accent",
      "--text-on-accent",
    ].map((name) => parse(token(name)));
    colors = {
      ink,
      soft,
      dim,
      ground,
      accent,
      onAccent,
      panel: blend(ground, dim, 0.07),
      quiet: blend(ground, dim, 0.17),
      rest: blend(ground, dim, 0.36),
      line: blend(ground, dim, 0.62),
      tinted: blend(ground, accent, 0.42),
    };
  };
  readColors();

  /* ---- drawing ----------------------------------------------------------- */
  const alphaOf = (alpha) => {
    c.globalAlpha = clamp(alpha * strength);
    return alpha * strength > 0.004;
  };
  const outline = ([x, y, width, height], corner) => {
    c.beginPath();
    c.roundRect(x, y, Math.max(0, width), Math.max(0, height), corner);
  };
  const fill = (box, corner, color, alpha = 1) => {
    if (box[2] <= 0 || box[3] <= 0 || !alphaOf(alpha)) return;
    c.fillStyle = css(color);
    outline(box, Math.min(corner, box[2] / 2, box[3] / 2));
    c.fill();
  };
  const stroke = (box, corner, color, alpha = 1, width = 1) => {
    if (box[2] <= 0 || box[3] <= 0 || !alphaOf(alpha)) return;
    c.strokeStyle = css(color);
    c.lineWidth = width;
    outline(box, Math.min(corner, box[2] / 2, box[3] / 2));
    c.stroke();
  };
  const write = (text, x, y, size, color, { alpha = 1, weight = 500, align = "left", old } = {}) => {
    if (!alphaOf(alpha)) return;
    c.textAlign = align;
    c.fillStyle = css(color);
    writeSized(c, text, x, y, old ? size * 0.92 : size, (set) =>
      old ? `400 ${set}px ${OLD_FACE}` : `${weight} ${set}px ${FACE}`
    );
  };
  const widthOf = (text, size) => {
    if (!widths.has(text)) {
      c.font = `500 100px ${FACE}`;
      widths.set(text, c.measureText(text).width / 100);
    }
    return widths.get(text) * size;
  };
  const tick = (x, y, size, color, t = 1, alpha = 1) => {
    if (t <= 0 || !alphaOf(alpha)) return;
    const points = [
      [x - size * 0.5, y],
      [x - size * 0.12, y + size * 0.36],
      [x + size * 0.55, y - size * 0.4],
    ];
    c.strokeStyle = css(color);
    c.lineWidth = Math.max(1.5, size * 0.24);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(...points[0]);
    c.lineTo(...between(points[0], points[1], clamp(t * 3)));
    if (t > 1 / 3) c.lineTo(...between(points[1], points[2], clamp((t - 1 / 3) * 1.5)));
    c.stroke();
  };

  /* ---- where everything is ----------------------------------------------- */
  const layout = () => {
    if (w < 2 || h < 2) return;
    let area = freeArea(w, h, isStacked, stage);
    if (isStacked) {
      // Its caption is at the bottom, beside the round button.
      const top = endOfWords(stage) + 18;
      area = { ...area, y: top, h: Math.max(200, h * 0.965 - top) };
    }
    const u = clamp(Math.min(area.w / 62, area.h / 42), isStacked ? 10.5 : 11, 17);
    const caption = u * 3.4;
    const frame = [area.x, area.y, area.w, area.h - caption];
    const pad = u * (isStacked ? 0.8 : 1.2);
    const gap = u * 0.8;
    const left = frame[0] + pad;
    const wide = frame[2] - pad * 2;
    const bar = [left, frame[1] + pad, wide, u * 2.8];
    const tab = u * (isStacked ? 4 : 4.6);
    const tabs = REGIONS.map((_, i) => [
      left + wide - tab * (3 - i) + gap * 0.2,
      bar[1],
      tab - gap * 0.4,
      bar[3],
    ]);
    const zoneTop = bar[1] + bar[3] + gap;
    const zone = [left, zoneTop, wide, Math.max(u * 11, frame[3] * 0.32)];
    const search = [left, zoneTop, wide, u * 2.6];
    const tileTop = zoneTop + search[3] + gap;
    const tileW = (wide - gap * 2) / 3;
    const tiles = STATUSES.map((_, i) => [
      left + i * (tileW + gap),
      tileTop,
      tileW,
      zone[1] + zone[3] - tileTop,
    ]);
    const across = isStacked ? 4 : 5;
    const down = COLUMNS.length / across;
    const chipGap = gap * 0.6;
    const chipW = (wide - chipGap * (across - 1)) / across;
    const chipH = (zone[3] - chipGap * (down - 1)) / down;
    const chips = COLUMNS.map((_, i) => [
      left + (i % across) * (chipW + chipGap),
      zoneTop + Math.floor(i / across) * (chipH + chipGap),
      chipW,
      chipH,
    ]);
    const tableTop = zone[1] + zone[3] + gap;
    const head = [left, tableTop, wide, u * 2.2];
    const rowsTop = tableTop + head[3] + gap * 0.3;
    const rows = [left, rowsTop, wide, frame[1] + frame[3] - pad - rowsTop];

    /* The records in the place of everything below the bar. */
    const records = [left, zoneTop, wide, frame[1] + frame[3] - pad - zoneTop];
    const sheetH = Math.min(records[3] * 0.62, u * 19);
    const sheet = [0, 0, sheetH * 0.78, sheetH];
    sheet[0] = records[0] + (records[2] - sheet[2]) * 0.62;
    sheet[1] = records[1] + (records[3] - sheet[3]) / 2;

    /* Three places for the finished screen, each in front of the last. */
    const shrink = isStacked ? 0.64 : 0.6;
    const places = ENVIRONMENTS.map((_, i) => [
      frame[0] + (i / 2) * frame[2] * (1 - shrink),
      frame[1] + u * 2.2 + (i / 2) * (frame[3] * (1 - shrink) - u * 2.2),
      frame[2] * shrink,
      frame[3] * shrink,
    ]);
    const base = isStacked ? 3 : 5;
    shape = {
      area,
      u,
      gap,
      frame,
      bar,
      tabs,
      search,
      tiles,
      chips,
      head,
      rows,
      records,
      sheet,
      places,
      shrink,
      base,
      picks: isStacked ? PICKS.slice(0, 4) : PICKS,
      captionY: area.y + area.h - caption / 2 + u * 0.4,
    };
  };

  let isGone = false;
  whenFontReady(`600 16px ${FACE}`, () => {
    if (isGone) return;
    widths.clear();
    sheets.clear();
    layout();
  });

  const recordAt = (i) => {
    const [x, y, width, height] = shape.records;
    const [cw, ch] = [width / SIDE, height / SIDE];
    return [
      x + Math.floor(i / SIDE) * cw + cw * 0.09,
      y + (i % SIDE) * ch + ch * 0.12,
      cw * 0.82,
      ch * 0.76,
    ];
  };

  /* ---- the dashboard ----------------------------------------------------- */
  /** How far release number `i` has landed. The first is there from the start. */
  const landed = (p, i) => ramp(p, i * RELEASE_EVERY - RELEASE_IN, i * RELEASE_EVERY);

  /** Draws one piece where it is on its way in. */
  const piece = (p, i, box, paint) => {
    const t = landed(p, i);
    if (t < 1) {
      c.setLineDash([4, 5]);
      stroke(box, 4, colors.line, 0.5 * (1 - t));
      c.setLineDash([]);
    }
    if (t <= 0) return;
    if (t === 1) {
      paint();
      return;
    }
    const before = strength;
    strength *= clamp(t * 1.6);
    c.save();
    const [x, y] = [box[0] + box[2] / 2, box[1] + box[3] / 2];
    c.translate(x, y - (1 - t) * shape.u * 7);
    c.scale(1.12 - 0.12 * t, 1.12 - 0.12 * t);
    c.translate(-x, -y);
    paint();
    c.restore();
    strength = before;
  };

  /**
   * @param {number} p
   * @param {object} look
   * @param {boolean} [look.old] as it was before the move to the newer Angular
   * @param {number} [look.picker] 1 while columns are being picked
   * @param {number[]} [look.active] how much each status is filtered on
   * @param {number[]} [look.shows] how much each trade is shown
   * @param {number} [look.lower] strength of everything below the bar
   */
  const dashboard = (p, { old = false, picker = 0, active, shows, lower = 1 }) => {
    const { u, gap, frame, bar, tabs, search, tiles, chips, head, rows, base } = shape;
    const round = old ? 0 : u * 0.6;
    const text = u * 0.95;
    const box = (at, isStrong) => {
      if (old) {
        fill(at, 0, colors.panel);
        stroke(at, 0, colors.line, 0.9);
      } else fill(at, round, isStrong ? colors.rest : colors.quiet);
    };
    if (old) stroke(frame, 0, colors.line, 0.9);
    else {
      fill(frame, u, colors.panel);
      stroke(frame, u, colors.rest, 0.8);
    }

    piece(p, 0, bar, () => {
      if (old) box(bar);
      const x = bar[0] + (old ? u * 0.7 : u * 0.3);
      const name = isStacked ? "Settlements" : "Settlement dashboard";
      write(name, x, bar[1] + bar[3] / 2, u * 1.3, colors.ink, { weight: 700, old });
    });
    tabs.forEach((tab, i) =>
      piece(p, 1, tab, () => {
        const isOn = i === 0;
        if (old) box(tab);
        else if (isOn) fill(tab, round, colors.ink);
        const color = isOn && !old ? colors.ground : colors.soft;
        write(REGIONS[i], tab[0] + tab[2] / 2, tab[1] + tab[3] / 2, text, color, {
          align: "center",
          weight: 600,
          old,
        });
      })
    );
    if (lower <= 0) return;
    const before = strength;

    /* Search and the three statuses, unless columns are being picked. */
    strength = before * lower * clamp(1 - picker * 2);
    if (strength > 0.004) {
      piece(p, 2, search, () => {
        box(search);
        const y = search[1] + search[3] / 2;
        const color = old ? colors.soft : colors.dim;
        write("Search trades", search[0] + u, y, text, color, { old });
        write("Sample data", search[0] + search[2] - u, y, text * 0.9, color, { align: "right", old });
      });
      tiles.forEach((tile, i) =>
        piece(p, 3 + i, tile, () => {
          const on = active?.[i] ?? 0;
          box(tile);
          if (on) fill(tile, round, colors.accent, on);
          const ink = blend(colors.ink, colors.onAccent, on);
          const count = TRADES.filter(({ status }) => status === i).length;
          const x = tile[0] + u * 0.8;
          write(STATUSES[i], x, tile[1] + u * 1.3, isStacked ? u * 0.88 : text, ink, { weight: 600, old });
          const size = Math.min(u * 2.6, tile[3] * 0.34);
          write(String(count), x, tile[1] + tile[3] - size * 0.75, size, ink, { weight: 700, old });
          const room = tile[3] - u * 3.4;
          const each = Math.min((tile[2] * 0.5) / 5, u * 1.5);
          AGEING[i].forEach((value, k) => {
            const tall = (room * value * (0.8 + 0.2 * on)) / 5;
            const at = [
              tile[0] + tile[2] - u * 0.8 - each * (5 - k),
              tile[1] + tile[3] - u * 0.8 - tall,
              each * 0.72,
              tall,
            ];
            const color = old ? colors.line : blend(i === 2 ? colors.line : colors.accent, colors.onAccent, on);
            fill(at, old ? 0 : u * 0.2, color, i === 1 && !old ? mix(0.55, 1, on) : 1);
          });
        })
      );
    }

    /* The columns to pick from. */
    if (picker > 0) {
      strength = before * lower;
      chips.forEach((chip, i) => {
        const t = easeInOut(clamp(picker * 1.6 - (i / COLUMNS.length) * 0.6));
        const on = columnShown[i];
        const at = [chip[0], chip[1] + (1 - t) * u * 2, chip[2], chip[3]];
        fill(at, round, blend(colors.quiet, i < base ? colors.rest : colors.accent, on), t);
        const ink = blend(colors.soft, i < base ? colors.ink : colors.onAccent, on);
        const size = Math.min(text, chip[3] * 0.5);
        write(COLUMNS[i], at[0] + at[2] / 2, at[1] + at[3] / 2, size, ink, { alpha: t, align: "center" });
      });
    }

    /* The table. A column too narrow for its words shows them as bars. */
    strength = before * lower;
    const order = [...COLUMNS.keys()].filter((i) => i < base || columnShown[i] > 0.002);
    order.sort((a, b) => (a < base ? a : 100 + PICKS.indexOf(a)) - (b < base ? b : 100 + PICKS.indexOf(b)));
    const wide = order.map((i) => (WIDTHS[i] ?? 1.05) * (i < base ? 1 : columnShown[i]));
    const total = wide.reduce((sum, value) => sum + value, 0);
    let x = head[0];
    const columns = order.map((i, k) => {
      const width = (wide[k] / total) * head[2];
      x += width;
      return { i, x: x - width, width };
    });
    const put = (words, column, y, size, color, options) => {
      const room = column.width - u * 0.9;
      // First a little smaller, then a bar instead: never both at once.
      const smaller = clamp(room / widthOf(words, size), 0.8, 1) * size;
      const fits = clamp((room - widthOf(words, smaller)) / (u * 0.5) + 1);
      const at = column.x + u * 0.7;
      write(words, at, y, smaller, color, { ...options, alpha: fits * 2 - 1 });
      const line = [at, y - size * 0.2, Math.min(room * 0.8, u * 4), size * 0.4];
      fill(line, size, color, (1 - fits * 2) * 0.45);
    };
    piece(p, 6, head, () => {
      if (old) box(head);
      columns.forEach((column) => {
        const color = column.i < base ? colors.soft : colors.accent;
        put(COLUMNS[column.i], column, head[1] + head[3] / 2, text * 0.92, color, { weight: 600, old });
      });
    });
    const shown = shows ?? TRADES.map(() => 1);
    // On a short screen the table runs on below what can be seen.
    const room = Math.max(rows[3] / TRADES.length, u * 1.75);
    const count = Math.max(1, shown.reduce((a, b) => a + b, 0));
    const stretch = clamp(rows[3] / (room * count), 1, 2.1);
    const bottom = rows[1] + rows[3];
    let y = rows[1];
    TRADES.forEach(({ status, cells }, i) => {
      const tall = room * shown[i] * stretch;
      const at = [rows[0], y, rows[2], Math.max(0, tall - (old ? 0 : gap * 0.35))];
      y += tall;
      const seen = shown[i] ** 2 * clamp((bottom - y) / (tall * 0.5) + 1);
      if (seen < 0.01) return;
      const outer = strength;
      const paint = () => {
        strength *= seen;
        box(at);
        const middle = at[1] + at[3] / 2;
        columns.forEach((column) => {
          const words = cells[column.i];
          if (column.i !== 1 || old) {
            const color = column.i ? colors.soft : colors.ink;
            put(words, column, middle, text, color, { weight: column.i ? 500 : 600, old });
            return;
          }
          const tallest = Math.min(at[3] * 0.74, u * 1.9);
          const width = Math.min(column.width - u * 0.7, widthOf(words, text * 0.92) + u * 1.3);
          const pill = [column.x + u * 0.3, middle - tallest / 2, width, tallest];
          fill(pill, tallest, [colors.accent, colors.tinted, colors.rest][status]);
          const ink = status === 0 ? colors.onAccent : colors.ink;
          put(words, { ...column, x: column.x + u * 0.2 }, middle, text * 0.92, ink, { weight: 600 });
        });
      };
      piece(p, 7 + Math.floor(i / 3), at, paint);
      strength = outer;
    });
    strength = before;
  };

  /* ---- what is below the picture ----------------------------------------- */
  const caption = (text, done, parts = 1) => {
    if (isQuiet) return;
    const { area, u, captionY } = shape;
    const size = u * 1.35;
    write(text, area.x, captionY, size, colors.ink, { weight: 700 });
    // The corner belongs to auto-scroll and its speed.
    const end = area.x + area.w * (isStacked ? 0.74 : 0.92);
    // Never closer to the text than this, which is as wide as it gets.
    const left = Math.max(area.x + area.w * (isStacked ? 0.55 : 0.42), area.x + c.measureText(text).width + u);
    const width = Math.max(u * 2, end - left);
    const each = width / parts;
    const space = parts > 1 ? Math.min(u * 0.4, each * 0.35) : 0;
    for (let i = 0; i < parts; i += 1) {
      const at = [left + i * each, captionY - u * 0.2, each - space, u * 0.4];
      fill(at, u, colors.rest);
      fill([at[0], at[1], at[2] * clamp(done * parts - i), at[3]], u, colors.accent);
    }
  };

  /* ---- the parts --------------------------------------------------------- */
  const drawSweep = (p, dt, pointer) => {
    const { frame, u } = shape;
    const isHot = p > SWEEP_HOVER[0] && p < SWEEP_HOVER[1] && isIn(frame, pointer);
    if (isHot) {
      const goal = (pointer[0] - frame[0]) / frame[2];
      sweepAt = eased.sweep < 0.02 ? goal : mix(sweepAt, goal, Math.min(1, dt * 16));
    }
    eased.sweep += ((isHot ? 1 : 0) - eased.sweep) * Math.min(1, dt * 9);
    const own = clamp((p - SWEEP[0]) / (SWEEP[1] - SWEEP[0]));
    const at = mix(own, sweepAt, eased.sweep);
    const x = frame[0] + frame[2] * at;
    const half = (from, to, old) => {
      if (to <= from) return;
      c.save();
      c.beginPath();
      c.rect(from, 0, to - from, h);
      c.clip();
      dashboard(p, { old });
      c.restore();
    };
    if (at <= 0) dashboard(p, { old: true });
    else if (at >= 1) dashboard(p, {});
    else {
      half(0, x, false);
      half(x, w, true);
      fill([x - 1.5, frame[1] - u * 0.6, 3, frame[3] + u * 1.2], 2, colors.accent);
      const version = String(8 + Math.round(at * 7));
      const r = u * 1.9;
      const middle = frame[1] + frame[3] / 2;
      fill([x - r, middle - r, r * 2, r * 2], r, colors.accent);
      write(version, x, middle, u * 1.6, colors.onAccent, { weight: 700, align: "center" });
    }
    if (p < SWEEP_HOVER[0]) {
      let count = 0;
      while (count < RELEASES && landed(p, count) > 0.5) count += 1;
      const done = clamp((p + RELEASE_EVERY) / (RELEASES * RELEASE_EVERY));
      caption(`Release ${count} of ${RELEASES}`, Math.max(done, 1 / RELEASES), RELEASES);
    } else caption(`Angular ${8 + Math.round(at * 7)}`, at, 7);
  };

  const drawPicker = (p, dt, pointer) => {
    const { chips, base, picks, head, u } = shape;
    const picker = ramp(p, ...PICKER) * (1 - ramp(p, ...PICKED_BACK));
    const each = (PICKING[1] - PICKING[0]) / picks.length;
    const back = 1 - ramp(p, ...PICKED_BACK);
    const hot = picker > 0.9 ? chips.findIndex((chip) => isIn(chip, pointer)) : -1;
    const flights = [];
    let count = base;
    COLUMNS.forEach((_, i) => {
      const k = picks.indexOf(i);
      let goal = i < base ? 1 : 0;
      if (k >= 0) {
        const from = PICKING[0] + k * each;
        const t = clamp((p - from) / (each * 1.25));
        goal = ramp(t, 0.35, 1) * back;
        if (t > 0 && t < 1 && back === 1) flights.push([i, k, t]);
        if (t > 0.5) count += 1;
      }
      if (hot === i && i >= base) {
        count += goal > 0.5 ? -1 : 1;
        goal = goal > 0.5 ? 0 : 1;
      }
      columnShown[i] += (goal - columnShown[i]) * (dt ? 1 - Math.exp(-dt * 20) : 1);
      if (Math.abs(goal - columnShown[i]) < 0.001) columnShown[i] = goal;
    });
    dashboard(p, { picker });
    // Each name flies from the list to the end of the table.
    flights.forEach(([i, , t]) => {
      const chip = chips[i];
      const to = [head[0] + head[2] - u * 6, head[1], u * 6, head[3]];
      const at = between(chip, to, easeInOut(clamp(t / 0.8)));
      const alpha = clamp(t * 6) * clamp((1 - t) * 4);
      fill(at, u * 0.6, colors.accent, alpha);
      const size = u * 0.95;
      write(COLUMNS[i], at[0] + at[2] / 2, at[1] + at[3] / 2, size, colors.onAccent, {
        alpha,
        align: "center",
        weight: 600,
      });
    });
    caption(`${count} columns picked for the export`, count / COLUMNS.length);
  };

  const drawFilter = (p, dt, pointer) => {
    const hot = shape.tiles.findIndex((tile) => isIn(tile, pointer));
    if (hot >= 0) filterHot = hot;
    eased.filter += ((hot >= 0 ? 1 : 0) - eased.filter) * Math.min(1, dt * 10);
    let at = FILTERS.length - 1;
    while (at > 0 && p < FILTERS[at][0]) at -= 1;
    const now = FILTERS[at][1];
    const last = at ? FILTERS[at - 1][1] : now;
    const t = at ? ramp(p, FILTERS[at][0], FILTERS[at][0] + FILTER_IN) : 1;
    const isShown = (filter, status) => (filter < 0 || filter === status ? 1 : 0);
    const shows = TRADES.map(({ status }) =>
      mix(mix(isShown(last, status), isShown(now, status), t), isShown(filterHot, status), eased.filter)
    );
    const active = STATUSES.map((_, i) =>
      mix(mix(last === i ? 1 : 0, now === i ? 1 : 0, t), filterHot === i ? 1 : 0, eased.filter)
    );
    dashboard(p, { active, shows });
    let filter = t > 0.5 ? now : last;
    if (eased.filter > 0.5) filter = filterHot;
    const count = TRADES.filter(({ status }) => filter < 0 || status === filter).length;
    const name = filter < 0 ? "trades" : STATUSES[filter].toLowerCase();
    caption(`${count} ${name}`, count / TRADES.length, TRADES.length);
  };

  const spread = createRandom(99);
  const jitter = Float32Array.from({ length: RECORDS }, spread);

  const drawRecords = (p, pointer) => {
    const { u, rows, records, sheet } = shape;
    const t = clamp((p - TO_GRID[0]) / (TO_GRID[1] - TO_GRID[0]));
    dashboard(p, { lower: 1 - clamp(t * 3) });

    const hand = clamp((p - BY_HAND[0]) / (BY_HAND[1] - BY_HAND[0]));
    const byHand = Math.min(3, Math.floor(hand * 3.4));
    const match = clamp((p - MATCHING[0]) / (MATCHING[1] - MATCHING[0]));
    const from = [sheet[0] + sheet[2] / 2, sheet[1] + sheet[3] / 2];
    const farthest = Math.hypot(records[2], records[3]) * 0.78;
    const front = match * (farthest + u * 9);

    /* One path for each colour: far quicker than 2,500 separate ones. */
    const paths = [new Path2D(), new Path2D(), new Path2D()];
    let matched = 0;
    for (let i = 0; i < RECORDS; i += 1) {
      let at = recordAt(i);
      const [mx, my] = [at[0] + at[2] / 2, at[1] + at[3] / 2];
      if (i < TRADES.length) {
        const row = [rows[0], rows[1] + (i * rows[3]) / TRADES.length, rows[2], rows[3] / TRADES.length - u * 0.3];
        at = between(row, at, easeInOut(clamp(t / 0.8)));
      } else if (t < 1) {
        const lag = (Math.floor(i / SIDE) + (i % SIDE)) / (SIDE * 2);
        const grown = easeInOut(clamp((t - lag * 0.6) / 0.35));
        if (!grown) continue;
        at = [mx - (at[2] * grown) / 2, my - (at[3] * grown) / 2, at[2] * grown, at[3] * grown];
      }
      const behind = front - Math.hypot(mx - from[0], my - from[1]) - jitter[i] * u * 5;
      let kind = 0;
      if (match === 1 || (match && behind > u * 3) || i < byHand) kind = 2;
      else if (match && behind > 0) kind = 1;
      if (kind) matched += 1;
      if (kind === 0 && pointer && Math.hypot(mx - pointer[0], my - pointer[1]) < u * 3) kind = 1;
      paths[kind].rect(...at);
    }
    alphaOf(clamp(t * 4));
    [colors.rest, colors.tinted, colors.accent].forEach((color, i) => {
      c.fillStyle = css(color);
      c.fill(paths[i]);
    });

    /* Ticking them off one at a time. */
    const pointing = clamp(hand * 8) * (1 - ramp(p, ...SHEET_IN));
    if (pointing > 0) {
      const [x, y, width, height] = recordAt(0);
      const down = Math.min(2, hand * 3.4 - 0.4);
      const tip = [x + width * 0.6, y + height * 0.5 + Math.max(0, down) * (records[3] / SIDE)];
      const s = u * 0.17;
      alphaOf(pointing);
      c.beginPath();
      [[0, 0], [0, 14], [3.6, 10.8], [6.2, 16.4], [8.8, 15.2], [6.3, 9.8], [11, 9.4]].forEach(([a, b], i) =>
        i ? c.lineTo(tip[0] + a * s, tip[1] + b * s) : c.moveTo(tip[0], tip[1])
      );
      c.closePath();
      c.fillStyle = css(colors.ink);
      c.strokeStyle = css(colors.ground);
      c.lineWidth = 2;
      c.stroke();
      c.fill();
    }

    /* The spreadsheet, whose other side is the report. */
    const coming = ramp(p, ...SHEET_IN);
    if (coming > 0) {
      const turn = ramp(p, ...REPORT);
      const isReport = turn > 0.5;
      const [, , sw, sh] = sheet;
      c.save();
      c.translate(from[0] + (1 - coming) * (w - from[0] + sw), from[1] - (1 - coming) * u * 6);
      c.rotate((1 - coming) * 0.5 - 0.05);
      c.scale(Math.max(0.01, Math.abs(Math.cos(turn * Math.PI))), 1);
      const page = [-sw / 2, -sh / 2, sw, sh];
      fill([page[0] - 5, page[1] - 5, sw + 10, sh + 10], u, colors.ground);
      fill(page, u * 0.8, colors.ink);
      const x = page[0] + u;
      const inner = sw - u * 2;
      const title = isReport ? "Report" : "Trade IDs";
      write(title, x, page[1] + u * 1.8, u * 1.25, colors.ground, { weight: 700 });
      const top = page[1] + u * 3.4;
      const room = sh - u * 4.4;
      if (isReport) {
        AGEING[0].forEach((value, k) => {
          const tall = (room * 0.8 * value) / 5;
          fill([x + (k * inner) / 5, top + room - tall, (inner / 5) * 0.74, tall], u * 0.3, colors.accent);
        });
      } else {
        const lines = Math.floor(room / (u * 1.5));
        for (let k = 0; k < lines; k += 1) {
          const y = top + ((k + 0.5) * room) / lines;
          write(`TR-${1042 + k * 7}`, x, y, u * 0.95, colors.ground, { weight: 600 });
          tick(x + inner - u * 0.6, y, u * 0.8, colors.accent, clamp(match * lines * 1.4 - k));
        }
      }
      c.restore();
    }
    const count = (match ? matched * PER_BLOCK : matched).toLocaleString("en-US");
    const all = (RECORDS * PER_BLOCK).toLocaleString("en-US");
    const words = match || coming === 1 ? "matched" : "ticked by hand";
    caption(`${count} of ${all} ${words}`, matched / RECORDS);
  };

  /** Around a picture, so that its outline is not cut off. */
  const EDGE = 2;
  const sheets = new Map();
  /**
   * The finished dashboard as a picture, `zoom` times as large. Words cost the
   * most when their size changes in every frame, and here there are three
   * dashboards of them on the move.
   */
  const sheetOf = (zoom) => {
    if (sheets.has(zoom)) return sheets.get(zoom);
    const { frame, u } = shape;
    const sheet = document.createElement("canvas");
    sheet.width = Math.ceil((frame[2] * zoom + EDGE * 2) * ratio);
    sheet.height = Math.ceil((frame[3] * zoom + EDGE * 2) * ratio);
    const before = strength;
    c = sheet.getContext("2d");
    strength = 1;
    c.textBaseline = "middle";
    c.scale(ratio, ratio);
    c.translate(EDGE, EDGE);
    c.scale(zoom, zoom);
    c.translate(-frame[0], -frame[1]);
    fill(frame, u, colors.ground);
    dashboard(1, {});
    c = stageContext;
    strength = before;
    sheets.set(zoom, sheet);
    return sheet;
  };

  const drawEnvironments = (p, dt, pointer) => {
    const { places, frame, shrink, u } = shape;
    // Both are ready before either is seen.
    const [large, finished] = [sheetOf(1), sheetOf(shrink)];
    const folding = clamp((p - TO_CARD[0]) / (TO_CARD[1] - TO_CARD[0]));
    // The finished screen first comes back over the records, then gets smaller.
    const back = ramp(folding, 0, 0.4);
    const small = ramp(folding, 0.35, 1);
    const moves = PROMOTED.map((times) => ramp(p, ...times));
    const reached = [1, ...moves].map((t) => t > 0.96);

    const show = (at, zoom, alpha = 1) => {
      if (!alphaOf(alpha)) return;
      // At rest it is not scaled, and sits on whole pixels: that keeps it sharp.
      const isResting = Math.abs(zoom / shrink - 1) < 0.0005;
      const sheet = isResting ? finished : large;
      const by = (isResting ? 1 : zoom) / ratio;
      const edge = EDGE * (isResting ? 1 : zoom);
      const [x, y] = [at[0] - edge, at[1] - edge].map((value) =>
        isResting ? Math.round(value * ratio) / ratio : value
      );
      c.imageSmoothingQuality = "high";
      c.drawImage(sheet, x, y, sheet.width * by, sheet.height * by);
    };
    if (small < 1) {
      places.slice(1).forEach((place) => {
        c.setLineDash([5, 6]);
        stroke(place, u * 0.7, colors.line, small);
        c.setLineDash([]);
      });
      show(between(frame, places[0], small), mix(1, shrink, small), back);
      return;
    }

    // Whichever is pointed at stays in front until the pointer leaves it.
    if (!(front >= 0 && reached[front] && isIn(places[front], pointer))) {
      front = [2, 1, 0].find((i) => reached[i] && isIn(places[i], pointer)) ?? -1;
    }
    const tag = (i, [x, top]) => {
      // Mostly above the screen, so that its own title stays readable.
      const y = top - u * 0.95;
      const t = i ? clamp((moves[i - 1] - 0.85) / 0.15) : clamp((p - TO_CARD[1]) / 0.008 + 0.3);
      const size = u * 1.2;
      const wide = widthOf(ENVIRONMENTS[i], size) * 1.06 + u * 3.6;
      const at = [x + u * 1.2, y - u * 1.25, wide, u * 2.5];
      fill([at[0] - 3, at[1] - 3, at[2] + 6, at[3] + 6], u * 2, colors.ground);
      fill(at, u * 2, blend(colors.rest, colors.accent, t));
      const dot = u * 0.35 * (1 - t);
      fill([at[0] + u * 1.5 - dot, y - dot, dot * 2, dot * 2], u, colors.line);
      tick(at[0] + u * 1.5, y, u * 0.9, colors.onAccent, t);
      const ink = blend(colors.ink, colors.onAccent, t);
      write(ENVIRONMENTS[i], at[0] + u * 2.6, y, size, ink, { weight: 700 });
    };
    const order = [0, 1, 2].sort((a, b) => (a === front) - (b === front) || a - b);
    order.forEach((i) => {
      const place = places[i];
      const goal = i === front ? 1 : 0;
      environmentHot[i] += (goal - environmentHot[i]) * Math.min(1, dt * 10);
      const t = i ? moves[i - 1] : 1;
      if (t <= 0) {
        fill(place, u * 0.7, colors.ground, 0.7);
        c.setLineDash([5, 6]);
        stroke(place, u * 0.7, colors.line);
        c.setLineDash([]);
        tag(i, place);
        return;
      }
      // A copy goes on to the next place, and the one before stays where it is.
      const grow = environmentHot[i] * 0.05 + Math.sin(t * Math.PI) * 0.06;
      const at = i ? between(places[i - 1], place, t) : place;
      const spot = [at[0] - (at[2] * grow) / 2, at[1] - (at[3] * grow) / 2];
      show(spot, shrink * (1 + grow));
      if (i === 2 && t === 1) {
        const edge = [spot[0], spot[1], at[2] * (1 + grow), at[3] * (1 + grow)];
        stroke(edge, u * 0.7, colors.accent, 1, 2.5);
      }
      tag(i, spot);
    });
    const last = reached.lastIndexOf(true);
    caption(["Tested", "Checked in UAT", "Live in production"][last], (last + 1) / 3, 3);
  };

  return {
    resize(width, height, pixels, stacked) {
      w = width;
      h = height;
      ratio = pixels;
      isStacked = stacked;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      sheets.clear();
      layout();
    },
    refreshTheme() {
      readColors();
      sheets.clear();
    },
    draw(p, dt, time, pointer) {
      if (!shape) return;
      strength = 1;
      c.globalAlpha = 1;
      c.clearRect(0, 0, w, h);
      c.textBaseline = "middle";
      if (p <= PICKER[0] || p >= PICKED_BACK[1]) {
        columnShown.forEach((_, i) => {
          columnShown[i] = i < shape.base ? 1 : 0;
        });
      }
      if (p < PICKER[0]) drawSweep(p, dt, pointer);
      else if (p < PICKED_BACK[1]) drawPicker(p, dt, pointer);
      else if (p < TO_GRID[0]) drawFilter(p, dt, pointer);
      else {
        const isBack = p > mix(...TO_CARD, 0.4);
        isQuiet = p > TO_CARD[0];
        if (!isBack) drawRecords(p, pointer);
        isQuiet = false;
        if (p > TO_CARD[0]) drawEnvironments(p, dt, pointer);
      }
      c.globalAlpha = 1;
    },
    dispose() {
      isGone = true;
    },
  };
}
