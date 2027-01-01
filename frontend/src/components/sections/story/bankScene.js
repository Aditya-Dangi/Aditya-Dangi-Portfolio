import { nextFrame } from "../../../lib/frames";
import { createAssistant } from "./bankAssistant";
import { blend, createEase, createPen, css, hex, isIn, middle } from "./flat";
import { clamp, easeInOut, mix, ramp } from "./motion";

/**
 * AI Bank, drawn flat with its own card, banknote pattern and rules. A card
 * pays, each payment is checked, one is flagged, explained and rejected. Then
 * the visitor's own payment goes past the same rules, and the assistant
 * in bankAssistant.js answers questions about the account.
 */

/** When each part happens. The words change at the times in FraudStory.js. */
const CARD_UP = [0.085, 0.175];
const ROWS_OUT = [0.1, 0.2];
const SCAN = [0.205, 0.325];
const FLAG = [0.33, 0.375];
const REVIEW = [0.4, 0.45];
const METER = [0.44, 0.5];
const REASON = [0.465, 0.55];
const DECIDE = [0.572, 0.625];
const PRESS = 0.648;
const STAMP = [0.65, 0.675];
const CHECKER = [0.708, 0.755];
/**
 * All these times are of the fraud, which has its own clock. It runs this much
 * faster than the scrolling, to leave the end to the assistant.
 */
const PACE = 1.17;
const ASK_FROM = 0.875;

const PAYMENTS = [
  ["Swiggy", "India", "₹560"],
  ["Uber", "India", "₹310"],
  ["Apple", "Singapore", "₹84,000"],
  ["Spotify", "India", "₹119"],
  ["Flipkart", "India", "₹2,450"],
];
const FLAGGED = 2;
const WHY =
  "An unusually large purchase in another country. It does not match the small payments made at home the same day.";
const LEVELS = ["Low", "Medium", "High", "Critical"];

/** The checks in the order the server runs them. The first that matches wins. */
const RULES = [
  { name: "Amount", limit: "Under ₹50,000", catches: ({ amount }) => amount >= 50000 },
  { name: "Country", limit: "Made in India", catches: ({ country }) => country > 0 },
  { name: "In the last minute", limit: "Two or fewer", catches: ({ recent }) => recent >= 3 },
];
const COUNTRIES = ["India", "USA", "UK", "UAE"];
const LEAST = 100;
const MOST = 200000;
const amountAt = (share) => {
  const exact = LEAST * (MOST / LEAST) ** share;
  const step = exact < 1000 ? 50 : exact < 10000 ? 100 : 1000;
  return Math.round(exact / step) * step;
};
const rupees = (amount) => `₹${amount.toLocaleString("en-IN")}`;

/** The colours of six Indian banknotes: the paper and its lines. */
const NOTES = [
  ["#e8ebe8", "#0d6350"],
  ["#e9e6f5", "#5636b3"],
  ["#e9eecb", "#465d00"],
  ["#06161f", "#35c6ee"],
  ["#141519", "#ffb224"],
].map(([paper, line]) => ({ paper: hex(paper), line: hex(line) }));
/** The note that suits each theme of this site. */
const NOTE_FOR = { light: 0, beige: 2, dark: 3, nordic: 3, contrast: 3, brown: 4 };

/** The woven lines of a banknote: one wavy ring, drawn several times over. */
const BANDS = [
  { radius: 0.86, height: 0.13, waves: 24, lines: 9, turn: 0.9 },
  { radius: 0.6, height: 0.17, waves: 12, lines: 12, turn: -1.4 },
  { radius: 0.31, height: 0.15, waves: 7, lines: 10, turn: 2 },
];
const ROUND = Math.PI * 2;
const STEPS = 420;
const ringOf = ({ radius, height, waves, lines }, index) =>
  Array.from({ length: STEPS + 1 }, (_, step) => {
    const angle = (step / STEPS) * ROUND;
    const wave = Math.sin(waves * angle + (index / lines) * ROUND);
    return radius + height * wave * (0.72 + 0.28 * Math.cos(3 * angle));
  });
const RINGS = BANDS.map((band) =>
  Array.from({ length: band.lines }, (_, index) => ringOf(band, index))
);
const pathOf = (rings) => {
  const path = new Path2D();
  rings.forEach((ring) =>
    ring.forEach((radius, step) => {
      const angle = (step / STEPS) * ROUND;
      path[step ? "lineTo" : "moveTo"](radius * Math.cos(angle), radius * Math.sin(angle));
    })
  );
  return path;
};
/** The largest radius of each ring, and how far the pointer moves it. */
const REACH = BANDS.map(({ radius, height }) => radius + height + 0.01);
const DRIFT = [-9, 7, 22];

const CARD_RATIO = 1.586;
const GLOW_STRIPS = 20;

/** A lighter pattern for the card. */
let sparse = null;
const everyOther = () => {
  sparse = sparse ?? pathOf(RINGS.flatMap((rings) => rings.filter((_, i) => i % 2 === 0)));
  return sparse;
};

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ stage: HTMLElement }} options
 */
export function createBankScene(canvas, { stage }) {
  const pen = createPen(canvas, stage);
  const { c, colors } = pen;

  /* The woven lines are thousands of points, too many to draw on every frame.
     Whatever has them is painted once, and moved around as a picture. */
  const pictures = new Map();
  /**
   * Paints something once and keeps it.
   * @param {string} name
   * @param {number[]} size width and height in page pixels
   * @param {(brush: object) => void} paint draws around the middle
   */
  const picture = (name, [w, h], paint) => {
    let kept = pictures.get(name);
    if (!kept) {
      const sheet = document.createElement("canvas");
      const brush = createPen(sheet, stage);
      brush.resize(w, h, pen.size.pixels, pen.size.isStacked);
      brush.c.translate(w / 2, h / 2);
      paint(brush);
      kept = { sheet, w, h };
      pictures.set(name, kept);
    }
    return kept;
  };
  const show = ({ sheet, w, h }) => c.drawImage(sheet, -w / 2, -h / 2, w, h);
  let run = 0;
  /** Paints the pictures before they are needed, one in each frame and too faint to see. */
  const prepare = async () => {
    run += 1;
    const mine = run;
    const { cx, cy, hero } = place;
    const jobs = [
      ...BANDS.map((_, i) => () => drawRing(i, [cx, cy], 1, 0)),
      () => drawCard([cx, cy], hero, { light: 0.2 }),
      () => drawCard([cx, cy], hero, { grey: 0.5, stamp: 0.5 }),
    ];
    for (const job of jobs) {
      await nextFrame();
      if (mine !== run) return;
      pen.withAlpha(0.01, job);
    }
  };
  let ready = null;

  let area = null;
  let own = 3;
  let good = [];
  let bad = [];
  /** The colour of the lines, from the note that suits the theme. */
  let line = null;
  const lean = [createEase(7), createEase(7)];
  const near = createEase(8);
  const assistant = createAssistant(pen);
  const rows = PAYMENTS.map(() => createEase(14));

  const readColors = () => {
    pen.readColors();
    own = NOTE_FOR[document.documentElement.dataset.theme] ?? 3;
    good = hex(colors.isLight ? "#17764a" : "#6fdd9d");
    bad = hex(colors.isLight ? "#c2352b" : "#ff8a7a");
    line = NOTES[own].line;
    pictures.clear();
  };
  readColors();

  /* ---- the banknote pattern ---------------------------------------------- */
  const drawRing = (i, [x, y], scale, turn) => {
    const wide = place.rosette * REACH[i] * 2;
    const ring = picture(`ring ${i}`, [wide, wide], (brush) => {
      brush.c.scale(place.rosette, place.rosette);
      brush.c.strokeStyle = css(line);
      brush.c.lineWidth = 0.9 / place.rosette;
      brush.c.stroke(pathOf(RINGS[i]));
    });
    // The rings lie one behind the other, and part as the pointer moves.
    const at = [x + lean[0].value * DRIFT[i], y + lean[1].value * DRIFT[i]];
    pen.at(at, { turn, scale }, () => show(ring));
  };
  const drawRosette = (at, size, p, alpha) =>
    pen.withAlpha(alpha, () =>
      BANDS.forEach((band, i) => drawRing(i, at, size / place.rosette, p * band.turn * ROUND))
    );

  /* ---- the card ---------------------------------------------------------- */
  const CARD = [428, 428 / CARD_RATIO];
  /** Room around the card for its shadow. */
  const MARGIN = 60;

  const paintCard = (brush, isBlocked) => {
    const scale = place.hero / CARD[0];
    const [w, h] = CARD;
    brush.c.scale(scale, scale);
    const box = [-w / 2, -h / 2, w, h];
    brush.shadow(box, 18, 26);
    const face = brush.c.createLinearGradient(-w * 0.4, -h / 2, w * 0.2, h / 2);
    face.addColorStop(0, isBlocked ? "#6d6f72" : "#1c4fa8");
    face.addColorStop(1, isBlocked ? "#2b2d30" : "#0a2354");
    brush.inside(box, 18, () => {
      brush.c.fillStyle = face;
      brush.c.fillRect(...box);
      brush.c.strokeStyle = "rgba(255,255,255,0.17)";
      brush.at([86, -65], { scale: 210 }, () => {
        brush.c.lineWidth = 0.7 / 210;
        brush.c.stroke(everyOther());
      });
    });
    brush.stroke(box, 18, "rgba(255,255,255,0.16)", 1);

    const left = -w / 2 + 28;
    const right = w / 2 - 28;
    const white = "#ffffff";
    brush.write("AI Bank", left, -h / 2 + 38, 25, white, { weight: 700, isWide: true });
    brush.write("VISA", right, -h / 2 + 38, 20, white, { weight: 700, isWide: true, align: "right" });
    const chip = [left, -h / 2 + 76, 50, 37];
    const gold = brush.c.createLinearGradient(left, chip[1], left + 50, chip[1] + 37);
    gold.addColorStop(0, isBlocked ? "#d8d8d8" : "#f0dca0");
    gold.addColorStop(1, isBlocked ? "#8f8f8f" : "#c49a45");
    brush.c.fillStyle = gold;
    brush.c.beginPath();
    brush.c.roundRect(...chip, 7);
    brush.c.fill();
    const groove = "rgba(0,0,0,0.32)";
    brush.line([[left + 17, chip[1]], [left + 17, chip[1] + 37]], groove, 1.4);
    brush.line([[left + 33, chip[1]], [left + 33, chip[1] + 37]], groove, 1.4);
    brush.line([[left, chip[1] + 18.5], [left + 50, chip[1] + 18.5]], groove, 1.4);
    [0, 1, 2].forEach((group) =>
      [0, 1, 2, 3].forEach((i) =>
        brush.dot([left + 5 + group * 78 + i * 14, h / 2 - 70], 3.6, "rgba(255,255,255,0.75)")
      )
    );
    brush.write("4831", left + 234, h / 2 - 70, 30, white, { weight: 600 });
    brush.write("Sample card", left, h / 2 - 30, 18, white);
    brush.write("09/31", right, h / 2 - 30, 18, white, { align: "right" });
  };

  const drawCard = ([x, y], wide, { turn = 0, grey = 0, stamp = 0, light = near.value }) => {
    const [w, h] = CARD;
    const [tx, ty] = [lean[0].value, lean[1].value];
    const sheet = CARD.map((side) => ((side + MARGIN * 2) * place.hero) / w);
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    // Leans towards the pointer.
    c.transform(1 - Math.abs(tx) * 0.05, tx * ty * 0.05, tx * -0.05, 1 - Math.abs(ty) * 0.05, 0, 0);
    c.scale(wide / place.hero, wide / place.hero);
    if (grey < 1) show(picture("card", sheet, (brush) => paintCard(brush, false)));
    if (grey > 0) {
      pen.withAlpha(grey, () => show(picture("blocked", sheet, (brush) => paintCard(brush, true))));
    }
    c.scale(place.hero / w, place.hero / w);
    if (light > 0.01) {
      // Light that follows the pointer over the card.
      const [gx, gy] = [tx * w * 0.6, ty * h * 0.6];
      const glare = c.createRadialGradient(gx, gy, 0, gx, gy, w * 0.55);
      glare.addColorStop(0, `rgba(255,255,255,${0.24 * light})`);
      glare.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = glare;
      c.beginPath();
      c.roundRect(-w / 2, -h / 2, w, h, 18);
      c.fill();
    }

    if (stamp > 0) {
      const white = "#ffffff";
      pen.withAlpha(stamp * 1.6, () =>
        pen.at([0, 0], { turn: -0.17, scale: mix(1.9, 1, stamp) }, () => {
          const label = [-105, -32, 210, 64];
          pen.fill(label, 8, "rgba(0,0,0,0.62)");
          pen.stroke(label, 8, white, 3.5);
          pen.write("Blocked", 0, 1, 37, white, { weight: 800, isWide: true, align: "center" });
        })
      );
    }
    c.restore();
  };

  /* ---- where everything is ----------------------------------------------- */
  let place = null;
  const layout = () => {
    area = pen.room();
    const { x, y, w, h } = area;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const hero = Math.min(w * 0.68, h * 0.82, 520);
    const small = Math.min(w * 0.46, h * 0.46);
    const wide = Math.min(w * 0.92, 600);
    // The card and its payments together, in the middle of the room.
    const gap = Math.max(5, h * 0.011);
    const under = h * 0.035;
    const tall = Math.min((h - small / CARD_RATIO - under - gap * 4) / 5, 76);
    const start = y + (h - small / CARD_RATIO - under - tall * 5 - gap * 4) / 2;
    const listTop = start + small / CARD_RATIO + under;
    const list = PAYMENTS.map((_, i) => [cx - wide / 2, listTop + i * (tall + gap), wide, tall]);
    const reviewTop = listTop + tall + gap * 2;
    const reviewTall = Math.max(tall * 3.1 + gap * 2, Math.min(210, tall * 4 + gap * 3));
    const across = Math.min(w, 660);
    const down = pen.size.isStacked ? h : Math.min(h * 0.9, 640);
    const checker = [cx - across / 2, cy - down / 2, across, down];
    const broad = Math.min(w, 900);
    const talk = [cx - broad / 2, cy - down / 2, broad, down];
    place = {
      cx,
      cy,
      hero,
      small,
      list,
      tall,
      rosette: Math.min(w * 0.62, h * (pen.size.isStacked ? 0.5 : 0.545)),
      top: [cx, start + small / CARD_RATIO / 2],
      review: [cx - wide / 2, reviewTop, wide, reviewTall],
      checker,
      talk,
      parts: partsOf(checker),
    };
  };

  /** Everything in the checker: a track on the left with three checks and a verdict. */
  function partsOf([x, y, w, h]) {
    const isTall = pen.size.isStacked;
    const pad = isTall ? 16 : 34;
    const text = isTall ? 12.5 : clamp(h * 0.026, 13, 16);
    const track = x + pad + text * 0.8;
    const left = track + text * 2.1;
    const inner = x + w - pad - left;
    const verdict = h * 0.17;
    const each = (h - verdict - pad * 0.6) / 3;
    const chip = clamp(each * 0.3, 24, 42);
    const checks = [0, 1, 2].map((i) => {
      const top = y + pad * 0.6 + each * i;
      return { top, name: top + each * 0.24, control: top + each * 0.62 };
    });
    const row = (count, { control }) => {
      const gap = 6;
      const wide = (inner - gap * (count - 1)) / count;
      return Array.from({ length: count }, (_, i) => [left + i * (wide + gap), control - chip / 2, wide, chip]);
    };
    return {
      pad,
      text,
      track,
      left,
      inner,
      checks,
      verdict: y + h - verdict,
      slider: [left, checks[0].control - 2, inner, 4],
      countries: row(COUNTRIES.length, checks[1]),
      recents: row(5, checks[2]),
    };
  }

  /* ---- the payments ------------------------------------------------------ */
  const drawTick = ([x, y], size, share, color) =>
    pen.trace(
      [[x - size * 0.5, y], [x - size * 0.1, y + size * 0.4], [x + size * 0.55, y - size * 0.45]],
      share,
      color,
      Math.max(1.8, size * 0.2)
    );
  const drawBang = ([x, y], size, share, color) => {
    pen.trace([[x, y - size * 0.6], [x, y + size * 0.12]], share, color, Math.max(2, size * 0.24));
    pen.dot([x, y + size * 0.58], share * Math.max(1.3, size * 0.15), color);
  };

  const drawPayment = (i, box, { checked, flagged = 0, lift = 0 }) => {
    const [x, y, w, h] = box;
    const isBad = i === FLAGGED;
    const corner = h * 0.2;
    const back = blend(pen.tone(0.06 + lift * 0.05), blend(colors.ground, bad, 0.2), isBad ? checked : 0);
    if (flagged > 0) pen.withAlpha(flagged, () => pen.shadow(box, corner, 16));
    pen.fill(box, corner, back);
    pen.stroke(box, corner, isBad ? blend(pen.tone(0.16), bad, checked) : pen.tone(0.16 + lift * 0.2), 1 + flagged * 0.6);
    const pad = h * 0.3;
    const [name, country, amount] = PAYMENTS[i];
    const text = clamp(h * 0.27, 12, 17);
    pen.write(name, x + pad, y + h * 0.36, text, colors.ink, { weight: 650 });
    pen.write(country, x + pad, y + h * 0.68, text * 0.8, isBad && checked > 0.5 ? colors.ink : colors.soft);
    pen.write(amount, x + w - pad - text * 2.1, y + h / 2, text * 1.08, colors.ink, { weight: 700, align: "right" });
    const sign = [x + w - pad - text * 0.4, y + h / 2];
    if (isBad) drawBang(sign, text * 0.95, checked, bad);
    else drawTick(sign, text * 0.85, checked, good);
  };

  const drawPayments = (p, pointer) => {
    const out = ramp(p, ...DECIDE);
    if (p < ROWS_OUT[0] || out >= 1) return;
    const { list, tall, cx } = place;
    const scan = clamp((p - SCAN[0]) / (SCAN[1] - SCAN[0]));
    const from = list[0][1] - tall * 0.3;
    const to = list[4][1] + tall * 1.3;
    const scanY = mix(from, to, scan);
    const flag = ramp(p, ...FLAG);
    const review = ramp(p, ...REVIEW);
    const canPoint = p > ROWS_OUT[1] && p < REVIEW[0];

    // They come out from under the card all together, like a printed statement.
    const printed = ramp(p, ...ROWS_OUT);
    const under = place.top[1] + place.small / CARD_RATIO / 2;
    const held = (1 - printed) * (list[4][1] + tall - under);
    [0, 1, 3, 4, FLAGGED].forEach((i) => {
      const isBad = i === FLAGGED;
      const home = list[i];
      const free = clamp((home[1] - held + tall * 0.25 - under) / (tall * 0.75));
      if (free <= 0) return;
      const wide = home[2] * mix(0.55, 1, easeInOut(free));
      let box = [cx - wide / 2, home[1] - held, wide, home[3]];
      if (isBad) {
        box = blend(box, list[0], review);
        const grow = flag * (1 - review) * 0.035;
        box = [box[0] - box[2] * grow, box[1] - box[3] * grow, box[2] * (1 + grow * 2), box[3] * (1 + grow * 2)];
      }
      box = [box[0], box[1] + out * 60, box[2], box[3]];
      const checked = clamp((scanY - (home[1] + home[3] / 2)) / (tall * 0.55) + 0.2);
      const fade = isBad ? 1 - out : mix(1, 0.32, flag) * (1 - review);
      const lift = rows[i].value * (canPoint ? 1 : 0);
      pen.withAlpha(free * fade, () => drawPayment(i, box, { checked, flagged: isBad ? flag : 0, lift }));
    });

    if (scan > 0 && scan < 1) {
      const [x, , w] = list[0];
      const edge = clamp(Math.min(scan, 1 - scan) * 14);
      pen.withAlpha(edge, () => {
        // In strips: the first gradient of this kind would hold up the scrolling.
        const strip = Math.ceil((tall * 0.9) / GLOW_STRIPS);
        for (let i = 0; i < GLOW_STRIPS; i += 1) {
          c.fillStyle = css(line, 0.2 * (1 - (i + 0.5) / GLOW_STRIPS));
          c.fillRect(x - 12, Math.round(scanY) - strip * (i + 1), w + 24, strip);
        }
        pen.line([[x - 12, scanY], [x + w + 12, scanY]], line, 2.5);
      });
    }

    // What caught it, on a label that hangs from the payment.
    const label = flag * (1 - review);
    if (label > 0) {
      const [x, y, w, h] = list[FLAGGED];
      const size = clamp(h * 0.23, 11, 14);
      const words = "Risk score 90 of 100";
      const wide = pen.widthOf(words, size, 650) + size * 1.8;
      const box = [x + w - wide - h * 0.2, y + h * 1.02 + (1 - label) * -12, wide, size * 2.1];
      pen.withAlpha(label, () => {
        pen.fill(box, size * 0.6, bad);
        pen.write(words, box[0] + size * 0.9, box[1] + box[3] / 2, size, colors.isLight ? "#fff" : "#250805", { weight: 650 });
      });
    }
    rows.forEach((row, i) => row.goal = canPoint && isIn(list[i], pointer) ? 1 : 0);
  };

  /* ---- the risk review --------------------------------------------------- */
  const drawReview = (p) => {
    const t = ramp(p, ...REVIEW) * (1 - ramp(p, ...DECIDE));
    if (t <= 0) return;
    const out = ramp(p, ...DECIDE);
    const [x, top, w, h] = place.review;
    const box = [x, top + (1 - ramp(p, ...REVIEW)) * 70 + out * 60, w, h];
    pen.withAlpha(t, () => {
      pen.shadow(box, 16, 22);
      pen.fill(box, 14, pen.tone(0.05));
      pen.stroke(box, 14, pen.tone(0.2));
      const pad = clamp(w * 0.055, 16, 30);
      const text = clamp(w * 0.029, 12.5, 17);
      const y = box[1];
      const head = Math.min(h * 0.14, 40);
      pen.write("Risk review", x + pad, y + head, text * 1.25, colors.ink, { weight: 700, isWide: true });
      pen.write("Gemini", x + w - pad, y + head, text, colors.soft, { align: "right" });

      const level = clamp((p - METER[0]) / (METER[1] - METER[0])) * 3;
      const gap = 6;
      const part = (w - pad * 2 - gap * 3) / 4;
      const meterY = y + head + text * 1.9;
      LEVELS.forEach((name, i) => {
        const left = x + pad + i * (part + gap);
        const isHere = Math.ceil(level) - 1 === i;
        pen.fill([left, meterY, part, 5], 2.5, pen.tone(0.2));
        const share = clamp(level - i);
        pen.withAlpha(isHere || i > 2 ? 1 : 0.55, () =>
          pen.fill([left, meterY, part * share, 5], 2.5, blend(line, bad, i / 2))
        );
        pen.write(name, left, meterY + text * 1.5, text * 0.92, isHere ? colors.ink : colors.soft, {
          weight: isHere ? 700 : 500,
        });
      });

      const read = clamp((p - REASON[0]) / (REASON[1] - REASON[0]));
      let left = Math.round(read * WHY.length);
      const whyY = meterY + text * 3.6;
      pen.wrap(WHY, text, 500, w - pad * 2).forEach((words, i) => {
        if (left > 0) pen.write(words.slice(0, left), x + pad, whyY + i * text * 1.5, text, colors.ink);
        left -= words.length + 1;
      });
      const advice = ramp(p, REASON[1] - 0.012, REASON[1] + 0.012);
      pen.withAlpha(advice, () =>
        pen.write("Suggested: reject", x + pad, y + h - Math.min(h * 0.12, 34), text * 1.06, bad, { weight: 700 })
      );
    });
  };

  /* ---- the decision ------------------------------------------------------ */
  const drawDecision = (p) => {
    const t = ramp(p, DECIDE[0] + 0.02, DECIDE[1]) * (1 - ramp(p, 0.695, CHECKER[0] + 0.02));
    if (t <= 0) return;
    const { cx, cy, hero } = place;
    const y = cy + hero / CARD_RATIO / 2 + Math.min(area.h * 0.1, 56);
    const tall = clamp(area.w * 0.09, 40, 52);
    const each = Math.min(area.w * 0.3, 176);
    const pressed = p > PRESS;
    const push = clamp(1 - Math.abs(p - PRESS) / 0.012);
    [["Approve", -1], ["Reject", 1]].forEach(([name, side]) => {
      const isIt = side > 0;
      const squeeze = isIt ? push * 0.05 : 0;
      const wide = each * (1 - squeeze);
      const box = [cx + side * (each / 2 + 6) - wide / 2, y + (1 - t) * 24, wide, tall * (1 - squeeze)];
      const solid = isIt && pressed;
      pen.withAlpha(t * (pressed && !isIt ? 0.45 : 1), () => {
        pen.fill(box, 10, solid ? bad : pen.tone(0.07));
        pen.stroke(box, 10, isIt ? bad : pen.tone(0.28), 1.3);
        const ink = solid ? (colors.isLight ? "#fff" : "#250805") : isIt ? bad : colors.ink;
        pen.write(name, ...middle(box), tall * 0.34, ink, { weight: 650, align: "center" });
      });
    });
  };

  /* ---- the checker ------------------------------------------------------- */
  const tried = { share: null, country: null, recent: null };
  const verdict = createEase(13);
  /** How far down the track the payment gets. */
  const reached = createEase(9);

  /** What scrolling has set, unless the visitor has pointed at something else. */
  const paymentAt = (p, pointer) => {
    const { parts, checker } = place;
    if (isIn(checker, pointer) && p > CHECKER[1] && p < ASK_FROM) {
      const { slider, countries, recents } = parts;
      if (isIn([slider[0] - 8, slider[1] - 22, slider[2] + 16, 48], pointer)) {
        tried.share = clamp((pointer[0] - slider[0]) / slider[2]);
      }
      const country = countries.findIndex((box) => isIn(box, pointer));
      if (country >= 0) tried.country = country;
      const recent = recents.findIndex((box) => isIn(box, pointer));
      if (recent >= 0) tried.recent = recent;
    } else {
      Object.assign(tried, { share: null, country: null, recent: null });
    }
    const up = easeInOut(clamp((p - 0.762) / 0.034)) - easeInOut(clamp((p - 0.808) / 0.018));
    const share = tried.share ?? mix(0.38, 0.845, up);
    const abroad = p > 0.829 && p < 0.846 ? 1 : 0;
    const quick = Math.floor(clamp((p - 0.85) / 0.014) * 3.01);
    return {
      share,
      amount: amountAt(share),
      country: tried.country ?? abroad,
      recent: tried.recent ?? quick,
    };
  };

  const drawChecker = (p, dt, pointer) => {
    const enter = ramp(p, ...CHECKER);
    const leave = ramp(p, 0.868, 0.9);
    const t = enter * (1 - leave);
    if (t <= 0) return;
    const { checker, parts } = place;
    const payment = paymentAt(p, pointer);
    const caught = RULES.findIndex((rule) => rule.catches(payment));
    const isCaught = caught >= 0;
    const mood = blend(good, bad, verdict.to(Number(isCaught), dt));
    const chosen = NOTES[own];
    const { text, track, left, inner, checks, slider } = parts;
    const [x, y, w, h] = checker;
    const end = parts.verdict + (y + h - parts.verdict) / 2;
    const stops = [...checks.map(({ name }) => name), end];
    const far = reached.to(isCaught ? caught : 3, dt);
    const farY = mix(stops[Math.floor(far)], stops[Math.min(3, Math.floor(far) + 1)], far % 1);

    c.save();
    c.translate(0, (1 - enter) * 80 - leave * 60);
    pen.withAlpha(t, () => {
      pen.shadow(checker, 18, 24);
      pen.fill(checker, 18, pen.tone(0.05));
      pen.stroke(checker, 18, pen.tone(0.18));
      pen.fill(
        [x, parts.verdict, w, y + h - parts.verdict],
        [0, 0, 18, 18],
        blend(pen.tone(0.05), mood, colors.isLight ? 0.16 : 0.2)
      );

      pen.line([[track, stops[0]], [track, end]], pen.tone(0.2), 2);
      pen.line([[track, stops[0]], [track, farY]], mood, 3);

      const chips = (boxes, names, picked) =>
        boxes.forEach((box, i) => {
          const isOn = i === picked;
          pen.fill(box, 8, isOn ? chosen.line : pen.tone(0.09));
          pen.write(names[i], ...middle(box), text * 0.98, isOn ? chosen.paper : colors.ink, {
            weight: 600,
            align: "center",
          });
        });

      RULES.forEach((rule, i) => {
        const { name, top } = checks[i];
        const isHit = i === caught;
        const isSkipped = isCaught && i > caught;
        const isPassed = !isHit && !isSkipped && far > i - 0.05;
        if (i > 0) pen.line([[left, top], [left + inner, top]], pen.tone(0.13), 1);
        const node = [track, name];
        pen.dot(node, text * 0.86, isHit ? bad : isPassed ? good : pen.tone(0.2));
        const mark = colors.ground;
        if (isHit) drawBang(node, text * 0.72, 1, mark);
        else if (isPassed) drawTick(node, text * 0.68, 1, mark);
        pen.withAlpha(isSkipped ? 0.4 : 1, () => {
          pen.write(rule.name, left, name, text * 1.1, colors.ink, { weight: 650 });
          if (i === 0) {
            pen.write(rupees(payment.amount), left + inner, name, text * 1.9, colors.ink, {
              weight: 750,
              isWide: true,
              align: "right",
            });
          } else {
            pen.write(rule.limit, left + inner, name, text, isHit ? bad : colors.soft, { align: "right" });
          }
        });
      });

      // Where the first rule draws its line, on the slider itself.
      const limit = left + inner * (Math.log(50000 / LEAST) / Math.log(MOST / LEAST));
      const knob = [left + inner * payment.share, slider[1] + 2];
      pen.fill(slider, 2, pen.tone(0.2));
      pen.fill([left, slider[1], knob[0] - left, 4], 2, chosen.line);
      pen.line([[limit, slider[1] - 6], [limit, slider[1] + 10]], colors.soft, 1.5);
      pen.write("₹50,000", limit, slider[1] + text * 1.75, text * 0.9, colors.soft, { align: "center" });
      pen.dot(knob, text * 0.78, pen.tone(0.05));
      pen.dot(knob, text * 0.6, chosen.line);
      pen.withAlpha(caught === 0 ? 0.4 : 1, () => chips(parts.countries, COUNTRIES, payment.country));
      pen.withAlpha(isCaught && caught < 2 ? 0.4 : 1, () =>
        chips(parts.recents, ["0", "1", "2", "3", "4"], payment.recent)
      );

      pen.dot([track, end], text * 0.5, far > 2.95 || isCaught ? mood : pen.tone(0.2));
      const big = clamp(h * 0.052, 19, 32);
      const result = isCaught ? "Flagged" : "Goes through";
      pen.write(result, left, end, big, mood, { weight: 750, isWide: true });
      // The longest that fits beside it, or nothing.
      const room = inner - pen.widthOf(result, big, 750, true) - text * 1.2;
      const why = (
        isCaught ? ["Sent to a reviewer", "To a reviewer"] : ["All three checks passed", "All checks passed"]
      ).find((words) => pen.widthOf(words, text, 550) <= room);
      if (why) {
        pen.write(why, left + inner, end, text, colors.ink, { weight: 550, align: "right" });
      }
    });
    c.restore();
  };

  return {
    resize(...size) {
      pen.resize(...size);
      pictures.clear();
      layout();
      assistant.layout(place.talk);
      ready = prepare();
    },
    warmUp: () => ready,
    refreshTheme() {
      readColors();
      prepare();
    },
    draw(progress, dt, time, pointer) {
      if (!place) return;
      const p = progress * PACE;
      pen.clear();
      const { cx, cy, hero, small, top, rosette } = place;

      near.to(pointer ? 1 : 0, dt);
      lean[0].to(pointer ? clamp((pointer[0] - cx) / (area.w * 0.5), -1, 1) : 0, dt);
      lean[1].to(pointer ? clamp((pointer[1] - cy) / (area.h * 0.5), -1, 1) : 0, dt);

      const behind = ramp(p, ...CARD_UP);
      drawRosette([cx, cy], rosette * mix(1, 1.25, behind), p, 0.7 * (1 - behind));

      drawPayments(p, pointer);
      rows.forEach((row) => row.to(row.goal ?? 0, dt));
      drawReview(p);

      // The card: large, then above its payments, then large again to be judged.
      const back = ramp(p, ...DECIDE);
      const gone = ramp(p, CHECKER[0] - 0.012, CHECKER[1] - 0.012);
      if (gone < 1) {
        const up = behind * (1 - back);
        const at = blend(blend([cx, cy], top, behind), [cx, cy - area.h * 0.05], back);
        const stamp = ramp(p, ...STAMP);
        const thud = Math.sin(clamp((p - STAMP[0]) / 0.03) * Math.PI) * 0.02;
        const drawIt = () =>
          drawCard([at[0], at[1] - gone * area.h * 0.22], mix(hero, small, up) * (1 - gone * 0.2) * (1 - thud), {
            turn: mix(-0.1, 0, behind) + back * 0.06 * (1 - gone),
            grey: ramp(p, STAMP[0], STAMP[1] + 0.01),
            stamp,
          });
        pen.withAlpha(1 - gone, drawIt);
      }
      drawDecision(p);
      drawChecker(p, dt, pointer);
      assistant.draw((p - ASK_FROM) / (PACE - ASK_FROM), dt, pointer, NOTES[own]);
    },
    isMoving: () =>
      assistant.isMoving() ||
      [near, verdict, reached, ...lean, ...rows].some((ease) => ease.isMoving()),
    dispose() {
      run += 1;
      pictures.clear();
    },
  };
}
