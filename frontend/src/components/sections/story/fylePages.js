import { blend, css } from "./flat";

/**
 * The websites that Fyle makes, drawn on a canvas. The words, colours, type and
 * drawings are what its draft engine gives for each of these businesses, and
 * the measurements are those of its pages.
 */

/** Drawings in a square of 400. The letters say which colour each part takes. */
const ART = {
  tooth: [
    ["b", "M250 106a46 46 0 1 0 92 0a46 46 0 1 0-92 0z"],
    ["d", "M200 118c-34-30-112-22-112 58 0 70 26 154 56 154 26 0 22-78 56-78s30 78 56 78c30 0 56-84 56-154 0-80-78-88-112-58z"],
    ["c", "M150 188a10 10 0 1 0 20 0a10 10 0 1 0-20 0z"],
    ["c", "M230 188a10 10 0 1 0 20 0a10 10 0 1 0-20 0z"],
    ["lc", "M170 216q30 26 60 0"],
    ["la", "M54 80v44M32 102h44"],
  ],
  noodles: [
    ["lc", "M236 60L176 214M282 66L206 214"],
    ["b", "M100 196a36 36 0 1 0 72 0a36 36 0 1 0-72 0z"],
    ["a", "M52 206h296c0 88-58 134-148 134S52 294 52 206z"],
    ["c", "M46 194h308a10 10 0 0 1 10 10v0a10 10 0 0 1-10 10h-308a10 10 0 0 1-10-10a10 10 0 0 1 10-10z"],
    ["ld", "M96 256h208"],
    ["c", "M154 336h92a8 8 0 0 1 8 8v0a8 8 0 0 1-8 8h-92a8 8 0 0 1-8-8a8 8 0 0 1 8-8z"],
  ],
  papers: [
    ["d", "M110 52h180a6 6 0 0 1 6 6v248a6 6 0 0 1-6 6h-180a6 6 0 0 1-6-6v-248a6 6 0 0 1 6-6z"],
    ["lc", "M136 100h128M136 136h128M136 172h76"],
    ["a", "M136 238h26v42h-26z"],
    ["b", "M174 216h26v64h-26z"],
    ["a", "M212 194h26v86h-26z"],
    ["c", "M69 312h262a9 9 0 0 1 9 9v0a9 9 0 0 1-9 9h-262a9 9 0 0 1-9-9a9 9 0 0 1 9-9z"],
    ["b", "M270 84a34 34 0 1 0 68 0a34 34 0 1 0-68 0z"],
  ],
  pot: [
    ["b", "M216 126a64 64 0 1 0 128 0a64 64 0 1 0-128 0z"],
    ["a", "M150 120h92c-4 36 46 60 46 122 0 50-38 80-92 80s-92-30-92-80c0-62 50-86 46-122z"],
    ["c", "M148 104h96a10 10 0 0 1 10 10v0a10 10 0 0 1-10 10h-96a10 10 0 0 1-10-10a10 10 0 0 1 10-10z"],
    ["ld", "M112 218q42 26 84 0t84 0M108 252q44 26 88 0t88 0"],
    ["c", "M68 320h264a8 8 0 0 1 8 8v0a8 8 0 0 1-8 8h-264a8 8 0 0 1-8-8a8 8 0 0 1 8-8z"],
  ],
  record: [
    ["c", "M44 204a140 140 0 1 0 280 0a140 140 0 1 0-280 0z"],
    ["groove", "M184 92a112 112 0 0 1 112 112M184 120a84 84 0 0 1 84 84M184 316a112 112 0 0 1-112-112M184 288a84 84 0 0 1-84-84"],
    ["a", "M134 204a50 50 0 1 0 100 0a50 50 0 1 0-100 0z"],
    ["d", "M175 204a9 9 0 1 0 18 0a9 9 0 1 0-18 0z"],
    ["lb", "M344 64v124l-76 72"],
    ["b", "M320 64a24 24 0 1 0 48 0a24 24 0 1 0-48 0z"],
  ],
  dog: [
    ["b", "M82 292h236a22 22 0 0 1 22 22v0a22 22 0 0 1-22 22h-236a22 22 0 0 1-22-22a22 22 0 0 1 22-22z"],
    ["a", "M108 300V160c0-56 40-84 92-84s92 28 92 84v140z"],
    ["c", "M112 104c-46-8-64 40-54 100 32 6 58-12 62-44zM288 104c46-8 64 40 54 100-32 6-58-12-62-44z"],
    ["d", "M148 208a52 42 0 1 0 104 0a52 42 0 1 0-104 0z"],
    ["c", "M181 190a19 13 0 1 0 38 0a19 13 0 1 0-38 0z"],
    ["c", "M153 146a9 9 0 1 0 18 0a9 9 0 1 0-18 0z"],
    ["c", "M229 146a9 9 0 1 0 18 0a9 9 0 1 0-18 0z"],
    ["lc", "M200 202v18M178 224q22 16 44 0"],
  ],
  weights: [
    ["b", "M72 200a128 128 0 1 0 256 0a128 128 0 1 0-256 0z"],
    ["c", "M52 188h296a12 12 0 0 1 12 12v0a12 12 0 0 1-12 12h-296a12 12 0 0 1-12-12a12 12 0 0 1 12-12z"],
    ["a", "M98 104h18a14 14 0 0 1 14 14v164a14 14 0 0 1-14 14h-18a14 14 0 0 1-14-14v-164a14 14 0 0 1 14-14z"],
    ["a", "M284 104h18a14 14 0 0 1 14 14v164a14 14 0 0 1-14 14h-18a14 14 0 0 1-14-14v-164a14 14 0 0 1 14-14z"],
    ["c", "M66 140h8a10 10 0 0 1 10 10v100a10 10 0 0 1-10 10h-8a10 10 0 0 1-10-10v-100a10 10 0 0 1 10-10z"],
    ["c", "M326 140h8a10 10 0 0 1 10 10v100a10 10 0 0 1-10 10h-8a10 10 0 0 1-10-10v-100a10 10 0 0 1 10-10z"],
  ],
  plant: [
    ["b", "M58 112a50 50 0 1 0 100 0a50 50 0 1 0-100 0z"],
    ["lc", "M200 262V110"],
    ["a", "M200 214c-14-66-66-88-118-78 4 58 54 92 118 78zM200 174c6-66 56-96 114-92 2 60-46 100-114 92z"],
    ["c", "M200 128c-24-26-22-60 0-84 22 24 24 58 0 84z"],
    ["d", "M134 258h132l-18 88h-96z"],
    ["c", "M130 246h140a8 8 0 0 1 8 8v6a8 8 0 0 1-8 8h-140a8 8 0 0 1-8-8v-6a8 8 0 0 1 8-8z"],
  ],
  mountains: [
    ["b", "M252 102a44 44 0 1 0 88 0a44 44 0 1 0-88 0z"],
    ["a", "M12 316L136 118l92 146 46-66 114 118z"],
    ["d", "M136 118l-34 54 24 14 18-14 24 18z"],
    ["c", "M168 316v-68l52-44 52 44v68z"],
    ["b", "M206 266h28v50h-28z"],
    ["c", "M0 312h400v16h-400z"],
  ],
  bread: [
    ["b", "M236 112a56 56 0 1 0 112 0a56 56 0 1 0-112 0z"],
    ["a", "M58 304C44 184 122 148 200 148s156 36 142 156z"],
    ["ld", "M128 184l-22 62M186 172l-18 74M246 176l-14 70M300 198l-10 48"],
    ["c", "M36 304h328a8 8 0 0 1 8 8v0a8 8 0 0 1-8 8h-328a8 8 0 0 1-8-8a8 8 0 0 1 8-8z"],
  ],
};
/** a: main colour, b: second, c: ink, d: background. An l in front: only a line. */
const PARTS = { a: "main", b: "second", c: "ink", d: "bg" };
/** The thin lines on a record. */
const GROOVE = "groove";

const hex = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));

/** Background, ink, main, second and soft colour. */
export const PALETTES = [
  ["#FFF6E9", "#33170B", "#D9541E", "#F5B83D", "#FBDDB4"],
  ["#F3F7F2", "#0F2A1D", "#1E7A4C", "#F28C6A", "#CFE5D3"],
  ["#F2F8FC", "#0D2540", "#1C6FD1", "#FF9E80", "#CBE3F6"],
  ["#FFF3F6", "#3B0A22", "#D81E5B", "#FFC145", "#FBCFDD"],
  ["#F4F4EF", "#17181A", "#E23D28", "#2B50AA", "#DAD9CF"],
  ["#F7F5FB", "#1F1642", "#5A3FC0", "#F2A541", "#DAD2F2"],
  ["#F0F6F6", "#06282B", "#0B7A75", "#F4D35E", "#C2E0DE"],
  ["#FBF7F0", "#2A211C", "#8C4A2F", "#7C9A92", "#E6D8C7"],
  ["#F5F7FA", "#111C2D", "#27406B", "#D9A441", "#D3DCE8"],
].map((colors) => colors.map(hex));

const BODY = "Figtree";
/** `scale` evens out wide and narrow faces. */
const FACES = {
  bagel: { name: "Bagel Fat One", weight: 400, scale: 1 },
  newsreader: { name: "Newsreader", weight: 600, scale: 1.08 },
  anton: { name: "Anton", weight: 400, scale: 1.12 },
  unbounded: { name: "Unbounded", weight: 700, scale: 0.7 },
  young: { name: "Young Serif", weight: 400, scale: 0.94 },
  familjen: { name: "Familjen Grotesk", weight: 600, scale: 1 },
  gloock: { name: "Gloock", weight: 400, scale: 1 },
};
/** The typefaces that can be picked in the editor. */
export const TYPES = ["bagel", "young", "unbounded", "anton"];
export const LAYOUTS = ["split", "side", "poster"];

const BLUE = "#2F55E0";
const PINK = "#F9B4CF";
const GREEN = "#0E6B4A";
const ORANGE = "#FF8A3D";
export const MANILA = hex("#F4CF7B");

/** From the back of the drawer to the front. The last one is made while scrolling. */
export const SITES = [
  ["Dentist", "#F4CF7B", "Milk Teeth", "Gentle care in Delhi.", "A children’s dentist in Delhi.", "Book a visit", "tooth", 2, "familjen", "split", 0.4],
  ["Ramen", BLUE, "Slow Broth", "Come hungry, Pune.", "A ramen bar in Pune.", "Book a table", "noodles", 4, "anton", "poster", 0.1],
  ["Accounts", PINK, "Plain Figures", "In plain words.", "An accountant for freelancers.", "Ask a question", "papers", 8, "newsreader", "side", 0.4],
  ["Pottery", GREEN, "Kiln Nine", "Made in Udaipur.", "A pottery studio in Udaipur.", "See the shelf", "pot", 7, "young", "side", 0.4],
  ["Records", ORANGE, "Side B", "Shillong after dark.", "A record shop and gig night in Shillong.", "See what is on", "record", 3, "unbounded", "poster", 0.85],
  ["Dogs", BLUE, "Long Lead", "Best walks in Bengaluru.", "A dog walking service in Bengaluru.", "Meet the team", "dog", 6, "bagel", "side", 0.4],
  ["Boxing", PINK, "Southpaw", "Get moving, Mumbai.", "A boxing gym in Mumbai.", "Try a session", "weights", 4, "anton", "poster", 0.85],
  ["Plants", GREEN, "Damp Fern", "A greener Kochi.", "A plant shop in Kochi.", "Find your plant", "plant", 1, "young", "split", 0.4],
  ["Guesthouse", ORANGE, "Last Bend", "Wake up in Manali.", "A guesthouse in Manali.", "Check dates", "mountains", 6, "gloock", "split", 0.1],
  ["Yours", "#F4CF7B", "Warm Crumb", "Warm by 5am.", "A bakery in Jaipur that opens at 5am.", "Reserve a loaf", "bread", 0, "bagel", "split", 0.4],
].map(([label, folder, name, headline, sub, action, art, palette, face, layout, loud]) => ({
  label,
  folder: hex(folder),
  hasLightLabel: folder === BLUE || folder === GREEN,
  name,
  headline,
  sub,
  action,
  art: ART[art].map(([part, path]) => ({
    color: part === GROOVE ? PARTS.d : PARTS[part[part.length - 1]],
    thickness: part.length === 1 ? 0 : part === GROOVE ? 2 : 10,
    path: new Path2D(path),
  })),
  look: { palette, face, layout, loud },
}));

const OFFERS = [
  ["Bread", "Baked through the night, sliced if you ask."],
  ["Something sweet", "A short counter that changes with the season."],
  ["To order", "Tell us the day and we will have it ready."],
];
/** The parts of the drawing that go with them: left, top, width and height. */
const CROPS = [
  [40, 60, 200, 150],
  [180, 50, 200, 150],
  [100, 200, 200, 150],
];

/**
 * Adds all the typefaces of a stylesheet in one go. As a stylesheet, each would
 * make the browser lay out the whole page again when it arrives.
 */
async function fetchFaces(address) {
  const styles = await (await fetch(address)).text();
  const valueOf = (rule, name) => rule.match(new RegExp(`${name}:\\s*([^;}]+)`))?.[1].trim();
  const faces = await Promise.all(
    (styles.match(/@font-face\s*{[^}]*}/g) ?? []).map((rule) =>
      new FontFace(valueOf(rule, "font-family").replace(/['"]/g, ""), valueOf(rule, "src"), {
        weight: valueOf(rule, "font-weight"),
      })
        .load()
        .catch(() => null)
    )
  );
  faces.forEach((face) => face && document.fonts.add(face));
}

let loading = null;
/**
 * Fetches the typefaces, with only the letters that are needed.
 * Resolves in any case: without them the pages use the site's own typeface.
 */
export function loadFaces() {
  if (loading) return loading;
  const words = [...SITES.flatMap((site) => [site.name, site.headline, site.sub, site.action])]
    .concat(OFFERS.flat(), "What we do About Contact Aa")
    .join("");
  const letters = [...new Set(words)].sort().join("");
  const faces = Object.values(FACES);
  const families = [
    ...faces.map(({ name, weight }) => (weight === 400 ? name : `${name}:wght@${weight}`)),
    `${BODY}:wght@400;600`,
  ].map((family) => `family=${family.replace(/ /g, "+")}`);
  const address = `https://fonts.googleapis.com/css2?${families.join("&")}&display=swap&text=${encodeURIComponent(letters)}`;
  loading = fetchFaces(address).catch(() => {});
  return loading;
}

const luminance = (color) => {
  const [r, g, b] = color.map((value) => {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Black or white, whichever reads better. */
const textOn = (color) => {
  const l = luminance(color);
  return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? [17, 17, 17] : [255, 255, 255];
};

export const DESKTOP = 900;
export const PHONE = 390;

/**
 * Works out and draws the pages. All sizes are in pixels of the page itself.
 * @param {CanvasRenderingContext2D} c
 */
export function createPages(c) {
  const widths = new Map();
  const places = new Map();

  const fontOf = (face, size) => {
    const { name, weight } = FACES[face];
    return `${weight} ${size}px "${name}", Archivo, sans-serif`;
  };
  const bodyFont = (size, weight = 400) => `${weight} ${size}px ${BODY}, Archivo, sans-serif`;
  /** Measured once at 100 px: the width grows with the size. */
  const measure = (text, font, size) => {
    const large = font.replace(`${size}px`, "100px");
    const key = `${large}|${text}`;
    if (!widths.has(key)) {
      c.font = large;
      widths.set(key, c.measureText(text).width / 100);
    }
    return widths.get(key) * size;
  };

  /** Breaks a text into lines, about equally long if `isEven`. Gives each word its place. */
  const wrap = (text, font, size, x, top, width, lineHeight, isEven) => {
    const words = text.split(" ");
    const space = measure("n n", font, size) - measure("nn", font, size);
    const breakAt = (limit) => {
      const lines = [];
      let used = Infinity;
      words.forEach((word) => {
        const wide = measure(word, font, size);
        if (used + space + wide > limit) {
          lines.push([]);
          used = -space;
        }
        lines[lines.length - 1].push([word, used + space]);
        used += space + wide;
      });
      return lines;
    };
    let lines = breakAt(width);
    if (isEven && lines.length > 1) {
      const count = lines.length;
      for (let limit = width * 0.95; limit > width * 0.3; limit -= width * 0.05) {
        const tighter = breakAt(limit);
        if (tighter.length > count) break;
        lines = tighter;
      }
    }
    return {
      size,
      height: lines.length * lineHeight,
      words: lines.flatMap((line, i) =>
        line.map(([word, left]) => ({
          text: word,
          x: x + left,
          y: top + lineHeight * (i + 0.5) + size * 0.34,
        }))
      ),
    };
  };

  const place = (site, look, isPhone) => {
    const { face, layout, loud } = look;
    const wide = isPhone ? PHONE : DESKTOP;
    const pad = isPhone ? 22 : 36;
    const inner = wide - pad * 2;
    const nav = isPhone ? 64 : 70;
    const isPoster = layout === "poster";
    const scale = FACES[face].scale;
    const size = isPhone
      ? (11.5 + loud * 4.5) * 3.9 * scale
      : (5.6 + loud * 5.4) * 9 * scale * (isPoster ? 1 : 0.7);
    const corner = 18 - loud * 14;

    let textX = pad;
    let textW = inner;
    let art = [pad, 0, inner, isPhone ? 260 : 310];
    if (!isPhone && layout === "split") {
      textW = 396;
      art = [pad + 432, 0, 396, 396];
    } else if (!isPhone && layout === "side") {
      textX = pad + 388;
      textW = 440;
      art = [pad, 0, 352, 352];
    }
    const isBeside = !isPhone && !isPoster;

    const text = (top) => {
      const headline = wrap(site.headline, fontOf(face, size), size, textX, top, textW, size * 1.04, true);
      const subSize = isPhone ? 16 : 17;
      const subTop = top + headline.height + (isPhone ? 14 : 18);
      const sub = wrap(site.sub, bodyFont(subSize), subSize, textX, subTop, Math.min(textW, subSize * 19), subSize * 1.5);
      const button = [
        textX,
        subTop + sub.height + 24,
        measure(site.action, bodyFont(16, 600), 16) + 44,
        45,
      ];
      return { headline, sub, button, bottom: button[1] + 45 };
    };
    const heroTop = nav + (isPhone ? 8 : 16);
    let words = text(heroTop);
    let heroBottom;
    if (isBeside) {
      const free = art[3] - (words.bottom - heroTop);
      if (free > 0) words = text(heroTop + free / 2);
      art[1] = heroTop + Math.max(0, -free / 2);
      heroBottom = Math.max(words.bottom, art[1] + art[3]) + 45;
    } else {
      art[1] = words.bottom + (isPhone ? 28 : 34);
      heroBottom = art[1] + art[3] + (isPhone ? 36 : 45);
    }

    let top = heroBottom + (isPhone ? 36 : 45);
    const offers = OFFERS.map(([title, line], i) => {
      const cell = isPhone ? inner : (inner - 54) / 3;
      const x = isPhone ? pad : pad + i * (cell + 27);
      const crop = [x, top, cell, cell * 0.75];
      const titleTop = top + crop[3] + 14;
      const name = wrap(title, fontOf(face, 21 * Math.sqrt(scale)), 21 * Math.sqrt(scale), x, titleTop, cell, 26);
      const about = wrap(line, bodyFont(16), 16, x, titleTop + 32, cell, 24);
      if (isPhone) top = titleTop + 32 + about.height + 30;
      return { crop, name, about };
    });
    return {
      width: wide,
      pad,
      corner,
      nav: { y: nav / 2 + 2, links: isPhone ? 0 : 1 },
      headline: words.headline,
      sub: words.sub,
      button: words.button,
      art,
      heroBottom,
      offers,
    };
  };

  /** Where everything goes on a site's page. `phone` goes from 0, desktop, to 1. */
  const placed = (site, look, phone = 0) => {
    const at = (isPhone) => {
      const key = [site.name, look.face, look.layout, look.loud, isPhone].join();
      if (!places.has(key)) places.set(key, place(site, look, isPhone));
      return places.get(key);
    };
    if (phone <= 0) return at(false);
    if (phone >= 1) return at(true);
    return blend(at(false), at(true), phone);
  };

  const colorsOf = ({ palette, loud }) => {
    const [bg, ink, main, second, soft] = PALETTES[palette];
    const isLoud = loud > 0.6;
    const button = isLoud ? ink : main;
    return {
      bg,
      ink,
      main,
      second,
      soft,
      ground: isLoud ? main : bg,
      text: isLoud ? textOn(main) : ink,
      button,
      onButton: textOn(button),
    };
  };

  const box = ([x, y, w, h], corner, color) => {
    c.fillStyle = css(color);
    c.beginPath();
    c.roundRect(x, y, w, h, corner);
    c.fill();
  };
  const write = ({ words }, font, color) => {
    c.font = font;
    c.fillStyle = css(color);
    words.forEach(({ text, x, y }) => c.fillText(text, x, y));
  };
  const picture = (site, colors) => {
    c.lineCap = "round";
    site.art.forEach(({ color, thickness, path }) => {
      if (thickness) {
        c.lineWidth = thickness;
        c.strokeStyle = css(colors[color]);
        c.stroke(path);
      } else {
        c.fillStyle = css(colors[color]);
        c.fill(path);
      }
    });
  };

  /**
   * Draws a page with its top left corner at the origin.
   * @param {object} page from `placed`
   * @param {object} colors from `colorsOf`
   * @param {string} face
   * @param {number} [bottom] nothing is needed below this
   */
  const draw = (site, page, colors, face, bottom = Infinity) => {
    const { width, pad, corner, nav, headline, sub, button, art, heroBottom, offers } = page;
    c.textBaseline = "alphabetic";
    c.textAlign = "left";
    write({ words: [{ text: site.name, x: pad, y: nav.y + 7 }] }, fontOf(face, 22), colors.text);
    const contact = [width - pad - 90, nav.y - 19, 90, 38];
    box(contact, Math.min(corner, 14), colors.button);
    c.textAlign = "center";
    c.font = bodyFont(15, 600);
    c.fillStyle = css(colors.onButton);
    c.fillText("Contact", contact[0] + 45, nav.y + 5);
    if (nav.links > 0.01) {
      const before = c.globalAlpha;
      c.globalAlpha = before * nav.links;
      c.font = bodyFont(15);
      c.fillStyle = css(colors.text);
      c.fillText("What we do", contact[0] - 135, nav.y + 5);
      c.fillText("About", contact[0] - 43, nav.y + 5);
      c.globalAlpha = before;
    }
    c.textAlign = "left";

    box(art, corner * 1.5, colors.soft);
    c.save();
    const scale = Math.min(art[2], art[3]) / 400;
    c.translate(art[0] + art[2] / 2 - 200 * scale, art[1] + art[3] / 2 - 200 * scale);
    c.scale(scale, scale);
    picture(site, colors);
    c.restore();

    // Over the picture, which passes them when the layout changes.
    write(headline, fontOf(face, headline.size), colors.text);
    write(sub, bodyFont(sub.size), colors.text);
    box(button, corner, colors.button);
    c.textAlign = "center";
    c.font = bodyFont(16, 600);
    c.fillStyle = css(colors.onButton);
    c.fillText(site.action, button[0] + button[2] / 2, button[1] + button[3] / 2 + 5.5);
    c.textAlign = "left";

    if (heroBottom > bottom) return;
    c.fillStyle = css(colors.bg);
    c.fillRect(0, heroBottom, width, 2000);
    offers.forEach(({ crop, name, about }, i) => {
      if (crop[1] > bottom) return;
      box(crop, corner, colors.soft);
      c.save();
      c.beginPath();
      c.roundRect(...crop, corner);
      c.clip();
      const [left, top, wide] = CROPS[i];
      c.translate(crop[0], crop[1]);
      c.scale(crop[2] / wide, crop[2] / wide);
      c.translate(-left, -top);
      picture(site, colors);
      c.restore();
      write(name, fontOf(face, name.size), colors.ink);
      write(about, bodyFont(16), colors.ink);
    });
  };

  return {
    placed,
    colorsOf,
    draw,
    fontOf,
    /** Once other typefaces have arrived, everything has to be measured again. */
    forget() {
      widths.clear();
      places.clear();
    },
  };
}
