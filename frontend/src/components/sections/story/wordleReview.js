import { clamp, mix, ramp } from "./motion";
import { GUESSES } from "./wordleModes";

/**
 * The review after a game, as the Wordle project does it: how many words still
 * fitted after each guess, what would have been better, and how much was skill
 * or luck. All of it comes from the project's own solver, for these guesses
 * and its own list of 5,910 words.
 */
const LEFT = [5910, 166, 2, 1];
const TURNS = [
  { skill: 89, better: "Better: TARES" },
  { skill: 81, better: "Better: LOINS" },
  { skill: 100, better: "Found it" },
];
export const SCORES = [
  ["Skill", 90],
  ["Luck", 63],
];

/** Some of the words that TRADE rules out, and of those that SLOPE rules out. */
const FIRST_OUT =
  "about actor agent album apple audio beach birth blend board brand brick bring build candy chart child clean cloud coast count crisp dance diary drift early empty equal fable field flash focus frame frost giant grace green happy honey image ivory judge label learn light lucky magic march model month mount night ocean paint paper pearl pilot plant power quiet rapid river royal".split(" ");
const THEN_OUT =
  "bible biome choke chose close clove cycle elope ensue evoke fence flume genie globe glove gnome goose hinge house imbue issue juice knife loose moose mouse movie niece noble noise olive ounce phone piece plume poise pulse queue scene scope sense shine shone shove voice whole".split(" ");

/** Every word on show, mixed, with the number of guesses it outlives. */
const WORDS = (() => {
  const words = [
    ...FIRST_OUT.map((word) => ({ word, stays: 0 })),
    ...THEN_OUT.map((word) => ({ word, stays: 1 })),
    { word: "socle", stays: 2 },
    { word: "solve", stays: 3 },
  ];
  // A step that shares no factor with the number of words reaches each of them once.
  const mixed = words.map((_, i) => words[(i * 47 + 5) % words.length]);
  const seen = LEFT.map(() => 0);
  mixed.forEach((entry) => {
    entry.at = seen.map((count, state) => {
      if (state > entry.stays) return -1;
      seen[state] += 1;
      return count;
    });
  });
  return mixed;
})();
const SHOWN = LEFT.map((_, state) => WORDS.filter(({ stays }) => stays >= state).length);
export const FIELD_TILES = WORDS.length * 5;

/** What is known of each letter after so many guesses. */
const KNOWN = [
  () => -1,
  (letter, i) => (i === 4 ? 2 : -1),
  (letter, i) => (i === 0 || i === 4 ? 2 : "lo".includes(letter) ? 1 : -1),
  () => 2,
];

/** The panel comes in, and then the three guesses are gone through. */
export const REVIEW = [0.615, 0.69];
const MARKED = [0.697, 0.812, 0.91];
/** When the words that no longer fit leave, and the others close up. */
const SORTED = [
  [0.712, 0.802],
  [0.826, 0.9],
  [0.922, 0.956],
];
const SCORED = [0.96, 0.982];
/** The part of that in which they leave, line by line from the top. */
const LEAVING = 0.5;
/** How fast it catches up with the scrolling, which comes in jerks. */
const FOLLOW = 7;
/** Width of a word and the space after it, in tiles, and of a line. */
const WORD = 5.7;
const LINE = 1.16;

/** The words set as large as fits. */
const setWords = (count, { w, h }, most) => {
  let best = { cell: 0, columns: 1 };
  for (let columns = 1; columns <= count; columns += 1) {
    const rows = Math.ceil(count / columns);
    const cell = Math.min(most, w / (columns * WORD - 0.7), h / (rows * LINE));
    if (cell <= best.cell + 0.01) continue;
    // The room that is left goes between the words.
    const spare = columns > 1 ? (w / cell - columns * WORD + 0.7) / (columns - 1) : 0;
    best = { cell, columns, rows, word: WORD + Math.min(3, spare) };
  }
  return best;
};

/**
 * Gives the words that stay their places in the next grid. Each keeps to the
 * side it is on, so that they do not cross on their way.
 */
const settle = (grids) => {
  for (let state = 1; state < SHOWN.length; state += 1) {
    const before = grids[state - 1].columns;
    const { columns } = grids[state];
    const staying = WORDS.filter(({ stays }) => stays >= state).sort((a, b) => a.at[state - 1] - b.at[state - 1]);
    for (let start = 0; start < staying.length; start += columns) {
      staying
        .slice(start, start + columns)
        .sort((a, b) => (a.at[state - 1] % before) - (b.at[state - 1] % before))
        .forEach((entry, i) => {
          entry.at[state] = start + i;
        });
    }
  }
};

/** @param {HTMLElement} stage holds the words of the review ([data-review]) */
export function createReview(stage) {
  const element = stage.querySelector("[data-review]");
  const count = element.querySelector("[data-count]");
  const unit = element.querySelector("[data-unit]");
  const scores = [...element.querySelectorAll("[data-score]")];
  const turns = [...element.querySelectorAll("[data-turn]")];
  let field = { x: 0, y: 0, w: 1, h: 1 };
  let grids = [];
  let rows = [];
  let shown = 0;
  /** How many guesses have been gone through. */
  let passed = 0;
  let isMoving = false;
  let last = "";

  const place = { x: 0, y: 0, size: 0, fall: 0, turn: 0, letter: "", from: -1, to: -1, blend: 0 };

  return {
    /** @param {{ x: number, y: number, w: number, h: number }} area for all of it */
    resize(area, stacked) {
      const head = stacked ? 50 : clamp(area.h * 0.13, 64, 104);
      const tall = stacked ? clamp(area.h * 0.075, 26, 40) : clamp(area.h * 0.088, 44, 72);
      const foot = tall * 3 + (stacked ? 12 : 28);
      field = { x: area.x, y: area.y + head, w: area.w, h: area.h - head - foot };
      grids = SHOWN.map((words) => setWords(words, field, stacked ? 62 : 150));
      settle(grids);
      rows = TURNS.map((_, i) => ({
        x: area.x,
        y: area.y + area.h - tall * (3 - i),
        w: area.w,
        h: tall,
        size: tall * 0.86,
      }));
      element.style.transform = `translate(${area.x}px, ${area.y}px)`;
      element.style.width = `${area.w}px`;
      element.style.height = `${area.h}px`;
      element.style.setProperty("--row", `${tall}px`);
    },
    /** The row a tile of a guess belongs to, in pixels, and how far it is written. */
    rowTile(row, column, p) {
      const { x, y, h, size } = rows[row];
      const start = MARKED[row] + column * 0.0018;
      return {
        x: x + (column + 0.5) * size,
        y: y + h / 2,
        size: size * 0.92,
        letter: GUESSES[row][0][column],
        look: Number(GUESSES[row][1][column]),
        written: clamp((p - start) / 0.011),
      };
    },
    update({ p, pointer, dt }) {
      shown = ramp(p, ...REVIEW);
      const scrolled = SORTED.reduce((sum, [from, to]) => sum + clamp((p - from) / (to - from)), 0);
      const over =
        p > REVIEW[1] && pointer
          ? rows.findIndex(
              ({ x, y, w, h }, i) =>
                p > SORTED[i][1] &&
                pointer[0] > x && pointer[0] < x + w && pointer[1] > y && pointer[1] < y + h
            )
          : -1;
      const goal = over >= 0 ? over + 1 : scrolled;
      if (shown <= 0) passed = goal;
      passed += (goal - passed) * (1 - Math.exp(-dt * FOLLOW));
      isMoving = Math.abs(goal - passed) > 0.001;
      if (!isMoving) passed = goal;

      const state = Math.min(2, Math.floor(passed));
      const left = Math.round(mix(LEFT[state], LEFT[state + 1], clamp((passed - state) / LEAVING)));
      const scored = ramp(p, ...SCORED);
      const now = [shown.toFixed(3), left, scored.toFixed(3), over, ...MARKED.map((at) => ramp(p, at + 0.01, at + 0.024).toFixed(2))].join();
      if (now === last) return;
      last = now;
      element.style.opacity = ramp(shown, 0.45, 1);
      count.textContent = left.toLocaleString("en-US");
      unit.textContent = left === 1 ? "word still fits" : left === 2 ? "words still fit" : "words still fit, some of them here";
      scores.forEach((score, i) => {
        score.parentElement.style.setProperty("--score", ((SCORES[i][1] / 100) * scored).toFixed(3));
        score.textContent = Math.round(SCORES[i][1] * scored);
      });
      element.style.setProperty("--scored", scored.toFixed(3));
      turns.forEach((turn, i) => {
        turn.style.opacity = ramp(p, MARKED[i] + 0.01, MARKED[i] + 0.024);
        turn.classList.toggle("is-on", i === over);
      });
    },
    shown: () => shown,
    /** Where a tile of the words is now. The same object each time. */
    fieldTile(i) {
      const entry = WORDS[Math.floor(i / 5)];
      const column = i % 5;
      const state = Math.min(2, Math.floor(passed));
      const part = passed - state;
      const from = Math.min(state, entry.stays);
      // The words are looked at from the top to the bottom, and then close up.
      const order = entry.at[from] / SHOWN[from];
      const looked = ramp(part, order * (LEAVING - 0.2), order * (LEAVING - 0.2) + 0.2);
      const moved = ramp(part, LEAVING - 0.08 + order * 0.08, 0.92 + order * 0.08);
      const isOut = state >= entry.stays;
      const spot = (index) => {
        const { cell, columns, rows: lines, word } = grids[index];
        const at = entry.at[index];
        const top = field.y + (field.h - lines * LINE * cell) / 2;
        return [
          field.x + ((at % columns) * word + column + 0.5) * cell,
          top + (Math.floor(at / columns) + 0.5) * LINE * cell,
          cell * 0.92,
        ];
      };
      const here = spot(from);
      Object.assign(place, { x: here[0], y: here[1], size: here[2], fall: 0, turn: 0, letter: entry.word[column] });
      place.from = KNOWN[from](place.letter, column);
      place.to = place.from;
      place.blend = 0;
      if (isOut) {
        // Ruled out: it tips over and sinks away, or is long gone.
        place.fall = state > entry.stays ? 1 : looked;
        place.size *= 1 - place.fall;
        place.y += place.fall * grids[from].cell * 0.5;
        place.turn = place.fall * 1.2;
      } else {
        const next = spot(from + 1);
        place.x = mix(place.x, next[0], moved);
        place.y = mix(place.y, next[1], moved);
        place.size = mix(place.size, next[2], moved);
        place.to = KNOWN[from + 1](place.letter, column);
        place.blend = looked;
      }
      return place;
    },
    isMoving: () => isMoving,
  };
}

export const REVIEW_TURNS = TURNS.map(({ skill, better }, i) => ({
  cut: `${LEFT[i].toLocaleString("en-US")} to ${LEFT[i + 1]}`,
  skill,
  better,
}));
