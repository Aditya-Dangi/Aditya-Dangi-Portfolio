import { clamp, easeInOut, mix, ramp, writeSized } from "./motion";

/**
 * The posters of Games 4 Fun, brought over from the site: ink, paper and red on
 * the colour of the game, 380 by 290. Each one plays a moment of its game while
 * `t` goes from 0 to 1.
 */

export const ART_W = 380;
export const ART_H = 290;
const INK = "#0c0f14";
const PAPER = "#fbfcf8";
const RED = "#f2543d";
const TINT = "rgba(251, 252, 248, 0.42)";
const SHADE = "rgba(11, 14, 13, 0.14)";
const TINT_INK = "rgba(11, 14, 13, 0.3)";

const paths = new Map();
const pathOf = (d) => {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  return paths.get(d);
};
/** Comes down fast and lands with a small bounce. */
const fall = (t) => (t < 0.7 ? (t / 0.7) ** 2 : 1 - 0.07 * Math.sin(((t - 0.7) / 0.3) * Math.PI));
/** Goes there and back again. */
const swell = (t, from, to) => Math.sin(clamp((t - from) / (to - from)) * Math.PI);
const range = (count) => Array.from({ length: count }, (_, i) => i);

/** @param {CanvasRenderingContext2D} c */
function createBrush(c) {
  const brush = {
    c,
    box(x, y, w, h, corner, color) {
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(x, y, w, h, corner);
      c.fill();
    },
    disc(x, y, radius, color) {
      if (radius <= 0) return;
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, radius, 0, Math.PI * 2);
      c.fill();
    },
    shape(d, color) {
      c.fillStyle = color;
      c.fill(pathOf(d));
    },
    /** `share` draws only the first part of a line that is `long` in all. */
    line(d, color = INK, thick = 7, share = 1, long = 0) {
      if (share <= 0) return;
      c.strokeStyle = color;
      c.lineWidth = thick;
      if (share < 1) c.setLineDash([long * share, long * 2]);
      c.stroke(pathOf(d));
      if (share < 1) c.setLineDash([]);
    },
    text(words, x, y, size, color = INK) {
      c.textAlign = "center";
      c.fillStyle = color;
      writeSized(c, words, x, y, size, (set) => `750 ${set}px Archivo, sans-serif`);
    },
    /** Draws moved, turned about a point and faded. */
    at({ x = 0, y = 0, turn = 0, scale = 1, wide = 1, about = [0, 0], alpha = 1 }, action) {
      if (alpha <= 0 || !scale || !wide) return;
      c.save();
      c.globalAlpha *= clamp(alpha);
      c.translate(x + about[0], y + about[1]);
      if (turn) c.rotate(turn);
      c.scale(scale * wide, scale);
      c.translate(-about[0], -about[1]);
      action();
      c.restore();
    },
  };
  return brush;
}

const ARTS = {
  "snake-ladder": ({ box, disc, line, at }, t) => {
    at({ x: 40, y: 66 }, () => {
      range(15).forEach((i) => box((i % 5) * 60, Math.floor(i / 5) * 60, 60, 60, 0, i % 2 ? TINT : SHADE));
      line("M66 166 116 16M92 174 142 24M73 145l26 8M82 118l26 8M91 91l26 8M100 64l26 8M109 37l26 8", PAPER);
    });
    at({ turn: Math.sin(t * Math.PI * 2) * 0.04, about: [290, 230] }, () => {
      line("M300 34c-50 14 24 52-22 74s26 48-20 74-6 40-34 52", INK, 24);
      disc(302, 34, 15, INK);
      disc(307, 30, 3.6, PAPER);
      line("M315 40l14 5M315 40l11 12", RED, 4);
    });
    // Along the bottom row, then up the ladder.
    const walk = clamp(t / 0.4);
    const climb = easeInOut(clamp((t - 0.45) / 0.4));
    const hop = Math.abs(Math.sin(walk * Math.PI * 2)) * (walk < 1 ? 18 : 0);
    const x = mix(mix(70, 128, walk), 170, climb);
    disc(x, mix(214, 96, climb) - hop, 17, RED);
    disc(x - 5, mix(208, 90, climb) - hop, 5, "rgba(255,255,255,0.6)");
  },

  "block-fit": ({ box, at }, t) => {
    at({ x: 70, y: 26 }, () => {
      const gone = ramp(t, 0.68, 0.84);
      range(25).forEach((i) => {
        const [row, col] = [Math.floor(i / 5), i % 5];
        const isLast = row === 4 && col < 3;
        const isPaper = (row === 3 && col < 2) || (row === 2 && col === 0);
        const [x, y] = [col * 48 + 2, row * 48 + 2];
        box(x, y, 44, 44, 8, SHADE);
        if (isPaper) box(x, y, 44, 44, 8, PAPER);
        if (isLast) at({ scale: 1 - gone, about: [x + 22, y + 22] }, () => box(x, y, 44, 44, 8, INK));
      });
      const down = ramp(t, 0.1, 0.5);
      at({ x: (1 - down) * 26, y: (1 - down) * -150 }, () => {
        at({ scale: 1 - gone, about: [192, 216] }, () => {
          box(146, 194, 44, 44, 8, RED);
          box(194, 194, 44, 44, 8, RED);
        });
        box(194, 146, 44, 44, 8, RED);
      });
    });
  },

  chess: ({ box, disc, shape, line, at }, t) => {
    at({ x: 16, y: 164 }, () =>
      range(12).forEach((i) =>
        box((i % 6) * 58, Math.floor(i / 6) * 58, 58, 58, 0, (i + Math.floor(i / 6)) % 2 ? INK : PAPER)
      )
    );
    const leap = easeInOut(clamp((t - 0.2) / 0.45));
    const taken = ramp(t, 0.52, 0.66);
    at({ x: taken * 46, turn: taken * 0.9, about: [277, 190], alpha: 1 - taken }, () => {
      const pawn = "M254 176c0-28 14-34 16-54h14c2 20 16 26 16 54Z";
      disc(277, 92, 20, RED);
      line("M297 92a20 20 0 1 1-40 0a20 20 0 1 1 40 0Z");
      [pawn, "M244 176h66v18h-66Z"].forEach((d) => {
        shape(d, RED);
        line(d);
      });
    });
    at({ x: leap * 150, y: -Math.sin(leap * Math.PI) * 60, turn: Math.sin(leap * Math.PI) * 0.12, about: [126, 150] }, () => {
      const horse =
        "M80 176c0-38 30-44 32-68-14 2-22 18-36 18-12 0-18-12-12-22l26-34c8-12 18-16 30-16l6-14 16 18c26 14 36 40 36 72 0 20-4 32-4 46Z";
      [horse, "M68 176h116v20H68Z"].forEach((d) => {
        shape(d, PAPER);
        line(d);
      });
      disc(106, 82, 5, INK);
    });
  },

  "fruit-merge": ({ disc, shape, line, at }, t) => {
    const face = (x, y, gap, eye, color) => {
      disc(x - gap, y, eye, color);
      disc(x + gap, y, eye, color);
    };
    disc(132, 196, 76, INK);
    line("M88 142c-8 34-8 76 0 108M132 122v148M176 142c8 34 8 76 0 108", "rgba(251,252,248,0.35)", 6);
    disc(262, 212, 60, PAPER);
    shape("M262 154c2-16 12-26 28-28-2 16-12 26-28 28Z", INK);
    face(132, 190, 22, 7, PAPER);
    line("M122 208q10 10 20 0", PAPER, 5);
    face(262, 206, 18, 6, INK);
    line("M254 222q8 8 16 0", INK, 5);
    at({ y: (1 - fall(clamp((t - 0.1) / 0.55))) * -170 }, () => {
      disc(214, 116, 38, RED);
      line("M214 80c0-14 8-24 22-28", INK, 6);
      face(214, 114, 12, 5, INK);
      line("M208 125q6 6 12 0", INK, 5);
    });
  },

  2048: ({ box, text, at }, t) => {
    const slide = ramp(t, 0.15, 0.45);
    const pop = swell(t, 0.44, 0.66) * 0.14;
    const tile = (x, y, value, color, ink, scale = 1) =>
      at({ x, y, scale, about: [56, 56] }, () => {
        box(0, 0, 112, 112, 18, color);
        text(value, 56, 84, 78, ink);
      });
    range(4).forEach((i) => box(74 + (i % 2) * 122, 24 + Math.floor(i / 2) * 122, 112, 112, 18, SHADE));
    tile(74, 24, "2", PAPER, INK);
    tile(196, 24, "0", INK, PAPER);
    if (slide < 1) {
      tile(196, 146, "4", INK, PAPER);
      tile(mix(74, 196, slide), 146, "4", INK, PAPER);
    } else {
      tile(74, 146, "4", INK, PAPER, ramp(t, 0.55, 0.75));
      tile(196, 146, "8", RED, INK, 1 + pop);
    }
  },

  sudoku: ({ box, text, at }, t) => {
    const late = [1, 4, 6];
    at({ x: 84, y: 40 }, () =>
      [5, 3, 8, 1, 9, 6, 7, 2, 4].forEach((digit, i) => {
        const [x, y] = [(i % 3) * 72, Math.floor(i / 3) * 72];
        const order = late.indexOf(i);
        const show = order < 0 ? 1 : ramp(t, 0.15 + order * 0.24, 0.3 + order * 0.24);
        box(x, y, 66, 66, 8, order < 0 ? INK : PAPER);
        at({ x, y, scale: mix(1.7, 1, show), alpha: show, about: [33, 33] }, () =>
          text(digit, 33, 47, 42, order < 0 ? PAPER : INK)
        );
      })
    );
  },

  ludo: ({ box, disc, shape, line, at }, t, accent) => {
    at({ x: 70, y: 25 }, () => {
      box(0, 0, 240, 240, 18, PAPER);
      shape("M0 18A18 18 0 0 1 18 0h78v96H0ZM144 144h96v78a18 18 0 0 1-18 18h-78Z", INK);
      shape("M144 0h78a18 18 0 0 1 18 18v78h-96ZM0 144h96v96H18a18 18 0 0 1-18-18Z", TINT_INK);
      line("M104 0v240M136 0v240M0 104h240M0 136h240", INK, 3);
      box(96, 96, 48, 48, 0, accent);
      line("M96 96l48 48M144 96l-48 48", INK, 3);
      disc(48, 48, 26, PAPER);
      disc(192, 192, 26, PAPER);
      const steps = clamp((t - 0.42) / 0.5) * 3;
      const x = 24 + (Math.floor(steps) + easeInOut(steps % 1)) * 26;
      disc(x, 120 - Math.sin((steps % 1) * Math.PI) * 14, 15, INK);
      disc(x, 120 - Math.sin((steps % 1) * Math.PI) * 14, 5, PAPER);
    });
    const roll = 1 - ramp(t, 0.05, 0.38);
    at({ x: roll * 24, y: roll * -40, turn: roll * Math.PI * 2, about: [305, 69] }, () => {
      box(262, 26, 86, 86, 18, INK);
      [[284, 48], [326, 48], [305, 69], [284, 90], [326, 90]].forEach(([x, y]) => disc(x, y, 8, PAPER));
    });
  },

  queens: ({ box, shape, line, at }, t) => {
    const tint = [0, 1, 4, 10, 11, 14, 15];
    const shade = [2, 3, 6, 7];
    at({ x: 70, y: 25 }, () => {
      range(16).forEach((i) =>
        box((i % 4) * 60, Math.floor(i / 4) * 60, 60, 60, 0, tint.includes(i) ? TINT : shade.includes(i) ? SHADE : PAPER)
      );
      line("M0 0h240v240H0ZM120 0v120M0 60h60v60h180M120 120v60M60 120h60M120 180H60v60M60 120v0", INK, 5);
      [[60, 0], [180, 60], [0, 120], [120, 180]].forEach(([x, y], i) => {
        const come = ramp(t, 0.08 + i * 0.2, 0.24 + i * 0.2);
        at({ x, y: y - (1 - come) * 46, alpha: come }, () => shape("M14 42 10 20l11 9 9-14 9 14 11-9-4 22Z", INK));
      });
    });
  },

  "tic-tac-toe": ({ line, at }, t) => {
    const mark = (i) => clamp((t - 0.04 - i * 0.15) / 0.14);
    const cross = (d, i) => line(d, PAPER, 7, mark(i), 54);
    const ring = (x, y, i) => line(`M${x} ${y - 22}a22 22 0 1 1 0 44a22 22 0 1 1 0-44`, INK, 7, mark(i), 139);
    at({ x: 75, y: 30 }, () => {
      line("M80 4v222M150 4v222M4 80h222M4 150h222", INK, 7);
      cross("M96 96l38 38M134 96l-38 38", 0);
      ring(39, 39, 1);
      cross("M171 21l38 38M209 21l-38 38", 2);
      ring(190, 190, 3);
      cross("M21 171l38 38M59 171l-38 38", 4);
      line("M10 220L220 10", RED, 10, mark(5), 297);
    });
  },

  "water-sort": ({ c, box, shape, line, at }, t) => {
    const glass = "M5-4v151a25 25 0 0 0 50 0V-4";
    const tip = ramp(t, 0.1, 0.34) * (1 - ramp(t, 0.66, 0.9));
    const poured = clamp((t - 0.34) / 0.3);
    at({ x: -30 }, () => {
      [
        [134, [INK, INK, RED]],
        [212, [PAPER, RED, PAPER]],
        [290, [INK, INK, INK]],
      ].forEach(([x, layers], tube) =>
        at({ x, y: 86 }, () => {
          box(5, 0, 50, 172, 25, TINT);
          layers.forEach((color, i) =>
            at({ y: 134 - i * 38 }, () => shape(i ? "M5 0h50v38H5Z" : "M5 0h50v13a25 25 0 0 1-50 0Z", color))
          );
          if (!tube) box(5, 58 - 38 * poured, 50, 38 * poured, 0, RED);
          line(glass, INK, 6);
        })
      );
      if (poured > 0 && poured < 1) box(155, 40, 9, 106 - poured * 38, 4, RED);
      at({ x: tip * -14, y: tip * -92, turn: tip * 1.08, about: [90, 170] }, () => {
        box(65, 86, 50, 172, 25, TINT);
        shape("M65 172h50v61a25 25 0 0 1-50 0Z", PAPER);
        c.save();
        c.globalAlpha *= 1 - poured;
        box(65, 134, 50, 38, 0, RED);
        c.restore();
        line("M65 82v151a25 25 0 0 0 50 0V82", INK, 6);
      });
    });
  },

  snake: ({ disc, shape, line, at }, t) => {
    const way = "M50 232h70v-70H60V72h90v90h70v66h70v-96h-60V62h40";
    line(way, SHADE, 26);
    line(way, INK, 26, mix(0.35, 0.97, t), 942);
    at({ scale: 1 + swell(t, 0.8, 1) * 0.16, about: [310, 64] }, () => {
      disc(310, 64, 21, RED);
      shape("M310 44c1-12 8-18 18-20-1 12-8 19-18 20Z", INK);
    });
  },

  "stone-paper-scissors": ({ c, disc, shape, line, at }, t) => {
    const bob = (i) => -Math.abs(Math.sin(clamp(t * 1.5 - i * 0.2) * Math.PI * 2)) * 16;
    at({ y: bob(0) }, () => {
      shape("M34 176c-10-34 8-70 44-78 38-8 66 18 66 52 0 32-22 48-56 48-28 0-48-4-54-22Z", INK);
      line("M58 138c6-12 16-18 28-18", PAPER, 6);
    });
    at({ y: bob(1) }, () => {
      shape("M150 54h64l28 28v98h-92Z", PAPER);
      shape("M214 54v28h28Z", INK);
      line("M168 108h54M168 128h54M168 148h34", INK, 6);
    });
    at({ y: bob(2) }, () => {
      const snip = Math.abs(Math.sin(t * Math.PI * 3)) * 0.2;
      const blade = (d, x, turn) =>
        at({ turn, about: [310, 154] }, () => {
          shape(d, PAPER);
          c.lineWidth = 8;
          c.strokeStyle = INK;
          c.beginPath();
          c.arc(x, 186, 21, 0, Math.PI * 2);
          c.stroke();
        });
      blade("M300 156L340 62l8 6-34 98Z", 294, -snip);
      blade("M320 156L280 62l-8 6 34 98Z", 326, snip);
      disc(310, 154, 6, INK);
    });
  },

  "four-in-a-row": ({ box, disc, at }, t, accent) => {
    const discs = [
      [1, 3, RED],
      [2, 3, PAPER],
      [2, 2, RED],
      [3, 3, PAPER],
      [3, 2, PAPER],
      [3, 1, RED],
      [4, 3, RED],
      [4, 2, PAPER],
      [4, 1, PAPER],
      [4, 0, RED],
    ];
    at({ x: 48, y: 28 }, () => {
      box(0, 0, 284, 232, 22, INK);
      range(20).forEach((i) => disc(38 + (i % 5) * 52, 38 + Math.floor(i / 5) * 52, 21, accent));
      discs.forEach(([col, row, color], i) => {
        const down = clamp((t - i * 0.085) / 0.13);
        if (down > 0) disc(38 + col * 52, mix(12, 38 + row * 52, fall(down)), 21, color);
      });
    });
  },

  "word-groups": ({ box, line, at }, t) => {
    const picks = [1, 3, 8, 10];
    at({ x: 36, y: 32 }, () =>
      range(12).forEach((i) => {
        const order = picks.indexOf(i);
        const at0 = 0.1 + order * 0.17;
        const isPicked = order >= 0 && t > at0 + 0.05;
        const color = isPicked ? RED : i % 2 ? PAPER : INK;
        const grow = order < 0 ? 0 : swell(t, at0, at0 + 0.16) * 0.1;
        at({ x: (i % 3) * 104, y: Math.floor(i / 3) * 58, scale: 1 + grow, about: [48, 25] }, () => {
          box(0, 0, 96, 50, 10, color);
          line(i % 3 ? "M24 25h48" : "M18 25h28M58 25h20", color === INK ? PAPER : INK, 6);
        });
      })
    );
  },

  "falling-blocks": ({ box, line, at }, t) => {
    const stack = [
      [0, 5, INK],
      [1, 5, INK],
      [2, 5, INK],
      [4, 5, PAPER],
      [5, 5, PAPER],
      [0, 4, INK],
      [1, 4, PAPER],
      [5, 4, PAPER],
      [0, 3, PAPER],
      [5, 3, RED],
    ];
    at({ x: 76, y: 13 }, () => {
      stack.forEach(([x, y, color]) => box(x * 38 + 1, y * 38 + 37, 36, 36, 6, color));
      const steps = Math.min(4, Math.floor(clamp(t / 0.8) * 5));
      at({ y: (4 - steps) * -38 }, () =>
        [[77, 189], [115, 189], [153, 189], [115, 227]].forEach(([x, y]) => box(x, y, 36, 36, 6, RED))
      );
      line("M-8 40v234h244V40", INK, 6);
    });
  },

  "memory-matcher": ({ box, shape, line, at }, t, accent) => {
    const diamond = "M42 40l17 17-17 17-17-17Z";
    [0, 1, 2].forEach((i) => {
      const turn = i === 1 ? 0 : clamp((t - 0.15 - i * 0.18) / 0.22);
      const isOpen = turn > 0.5;
      at({ x: 52 + i * 96, y: 22, wide: Math.max(0.02, Math.abs(Math.cos(turn * Math.PI))), about: [42, 57] }, () => {
        box(0, 0, 84, 114, 12, isOpen ? PAPER : INK);
        if (isOpen) shape("M47 24 26 60h15l-3 32 24-41H46Z", RED);
        else shape(diamond, accent);
      });
      at({ x: 52 + i * 96, y: 152 }, () => {
        box(0, 0, 84, 114, 12, i === 1 ? PAPER : INK);
        if (i === 1) line("M59 57a17 17 0 1 1-34 0a17 17 0 1 1 34 0Z", INK, 8);
        else shape(diamond, accent);
      });
    });
  },

  minesweeper: ({ box, disc, shape, line, text, at }, t) => {
    at({ x: 48, y: 38 }, () =>
      ["1", "1", "2", "", "", "", "3", "", "", "1", "2", "1"].forEach((number, i) => {
        const [x, y] = [(i % 4) * 72, Math.floor(i / 4) * 72];
        const isLast = i === 3 || i === 7;
        const open = isLast ? 1 : ramp(t, 0.06 + ((i * 5) % 11) * 0.045, 0.16 + ((i * 5) % 11) * 0.045);
        at({ x, y }, () => {
          box(0, 0, 67, 67, 10, isLast || open < 0.5 ? INK : number ? PAPER : SHADE);
          if (!isLast && open >= 0.5 && number) text(number, 33.5, 48, 42);
          if (i === 3) {
            const plant = ramp(t, 0.6, 0.74);
            at({ y: (1 - plant) * -26, alpha: plant }, () => {
              line("M25 14v40", PAPER, 6);
              shape("M28 14l26 12-26 12Z", RED);
            });
          }
          if (i === 7) {
            at({ scale: 1 + swell(t, 0.76, 1) * 0.16, alpha: ramp(t, 0.7, 0.78), about: [33, 33] }, () => {
              line("M33 12v42M12 33h42M18 18l30 30M48 18 18 48", RED, 6);
              disc(33, 33, 14, RED);
            });
          }
        });
      })
    );
  },

  hangman: ({ c, box, disc, line, text, at }, t) => {
    line("M46 268h118M84 268V28h118M84 74l46-46");
    at({ turn: Math.sin(t * Math.PI * 3) * 0.09, about: [202, 28] }, () => {
      const part = (i) => clamp((t - 0.05 - i * 0.12) / 0.1);
      line("M202 28v40", INK, 6);
      if (part(0) > 0) {
        c.save();
        c.globalAlpha *= part(0);
        disc(202, 90, 21, PAPER);
        line("M223 90a21 21 0 1 1-42 0a21 21 0 1 1 42 0Z");
        c.restore();
      }
      line("M202 112v62", INK, 7, part(1), 62);
      line("M202 128l-28 24M202 128l28 24", INK, 7, part(2), 37);
      line("M202 174l-20 34M202 174l20 34", INK, 7, part(3), 40);
    });
    at({ x: 248, y: 222 }, () => {
      const turn = clamp((t - 0.6) / 0.2);
      box(0, 0, 40, 50, 6, INK);
      text("H", 20, 36, 32, PAPER);
      at({ wide: Math.max(0.02, Math.abs(Math.cos(turn * Math.PI))), about: [66, 25] }, () => {
        box(46, 0, 40, 50, 6, RED);
        text(turn > 0.5 ? "A" : "?", 66, 36, 32);
      });
      box(92, 0, 40, 50, 6, INK);
      text("N", 112, 36, 32, PAPER);
    });
  },

  "sky-hop": ({ c, box, shape, line, at }, t, accent) => {
    c.save();
    c.beginPath();
    c.rect(0, 0, ART_W, ART_H);
    c.clip();
    [40, 240, 440].forEach((x) =>
      at({ x: x - t * 200 }, () => {
        box(0, 6, 70, 66, 0, INK);
        box(0, 196, 70, 88, 0, INK);
        shape(
          "M16 22h12v14H16ZM42 22h12v14H42ZM16 48h12v14H16ZM42 212h12v14H42ZM16 212h12v14H16ZM42 240h12v14H42Z",
          accent
        );
      })
    );
    c.restore();
    const lift = Math.sin(t * Math.PI * 4);
    at({ y: lift * -10, turn: Math.cos(t * Math.PI * 4) * -0.09, about: [190, 134] }, () => {
      [
        ["M250 124 128 88l44 46Z", PAPER],
        ["M250 124 172 134l-8 46Z", RED],
      ].forEach(([d, color]) => {
        shape(d, color);
        line(d, INK, 6);
      });
    });
  },

  "bubble-game": ({ c, disc, text, at }, t) => {
    [
      [96, 96, 44, 4],
      [206, 64, 30, 9],
      [296, 118, 52, 2],
      [172, 176, 62, 7],
      [72, 214, 32, 1],
      [290, 232, 36, 5],
    ].forEach(([x, y, radius, digit], i) => {
      const isIt = digit === 7;
      const pop = isIt ? clamp((t - 0.5) / 0.14) : 0;
      const back = isIt ? ramp(t, 0.8, 1) : 0;
      const scale = back > 0 ? back : 1 + pop * 0.3;
      at(
        { y: Math.sin(t * Math.PI * 2 + i) * 5, scale, alpha: back > 0 ? 1 : 1 - pop, about: [x, y] },
        () => {
          disc(x, y, radius, isIt ? INK : PAPER);
          c.strokeStyle = isIt ? "rgba(251,252,248,0.7)" : "rgba(12,15,20,0.4)";
          c.lineWidth = 5;
          c.beginPath();
          c.arc(x, y, radius * 0.72, Math.PI * 1.08, Math.PI * 1.36);
          c.stroke();
          text(digit, x, y + radius * 0.32, radius * 0.9, isIt ? PAPER : INK);
        }
      );
    });
  },
};

/** The games in the order of the site, with their colour and what their AI does. */
export const GAMES = [
  ["snake-ladder", "Snake & Ladder", "#aadb45", "Works out your exact chance of winning after every roll."],
  ["block-fit", "Block Fit", "#ff9f40", "Checks every spot for every shape and points to the best one."],
  ["chess", "Chess", "#d6d9ce", "Reads the board several moves deep, and shows who it thinks is winning."],
  ["fruit-merge", "Fruit Merge", "#ffab9d", "Spots a match you can reach and shows where to let go."],
  ["2048", "2048", "#ecb574", "Looks several moves ahead. Ask it for one, or let it play."],
  ["sudoku", "Sudoku", "#f9c23c", "A coach that finds your next move and explains the logic behind it."],
  ["ludo", "Ludo", "#ff8060", "Weighs up captures, safe squares and danger before every move."],
  ["queens", "Queens", "#d8a6f8", "A coach that finds the next step by logic and tells you why."],
  ["tic-tac-toe", "Tic-Tac-Toe", "#9aa8ff", "Searches every possible game, and can show you what it sees."],
  ["water-sort", "Water Sort", "#57d7e4", "Solves the whole puzzle behind the scenes and shows you the next pour."],
  ["snake", "Snake", "#62e286", "Plans a route to the food that never traps its own tail."],
  ["stone-paper-scissors", "Stone Paper Scissors", "#fc7a9a", "Learns your habits round by round and tries to guess your next throw."],
  ["four-in-a-row", "Four in a Row", "#72acff", "Plays out thousands of drops before it picks a column."],
  ["word-groups", "Word Groups", "#bde8d3", "No AI here. Sixteen words, four hidden groups, plenty of traps."],
  ["falling-blocks", "Falling Blocks", "#bb9dff", "Tests every landing spot for each piece and marks its favourite."],
  ["memory-matcher", "Memory Matcher", "#4ad2a6", "Remembers the cards it has seen, as well or as badly as you choose."],
  ["minesweeper", "Minesweeper", "#cbd277", "Works out the exact risk of every square you could open."],
  ["hangman", "Hangman", "#e9deb0", "Narrows down the dictionary and tells you which letter is most likely."],
  ["sky-hop", "Sky Hop", "#fbd98a", "An autopilot that thinks half a second ahead. Try to beat it."],
  ["bubble-game", "Bubble Game", "#5fc8fc", "Watches your reaction time and adds or removes bubbles to match."],
].map(([id, name, color, ai]) => ({ id, name, color, ai }));

/** @returns {(id: string, box: number[], t: number, color: string) => void} */
export function createGameArt(c) {
  const brush = createBrush(c);
  return (id, [x, y, w, h], t, color) => {
    const scale = Math.min(w / ART_W, h / ART_H);
    c.save();
    c.translate(x + (w - ART_W * scale) / 2, y + (h - ART_H * scale) / 2);
    c.scale(scale, scale);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.textBaseline = "alphabetic";
    ARTS[id](brush, clamp(t), color);
    c.restore();
  };
}

export { INK, PAPER, RED, TINT };
