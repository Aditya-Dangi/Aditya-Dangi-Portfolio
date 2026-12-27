/**
 * The 13 ways to play, and the picture of each one. A picture is a list of
 * tiles in a square from -0.5 to 0.5, with y pointing down:
 *
 *   x, y, size
 *   look    what it turns into: 2 is the right place, 1 the wrong place, 0 no
 *   at      when it turns over while the picture plays, from 0 to 1
 *   before  what it is until then; -1 is an empty tile
 *
 * Whatever is not a tile (a clock, a calendar) is drawn in WordleStory.js.
 */

/** Between 0 and 1, and always the same for the same two numbers. */
export const chance = (a, b) => {
  const value = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

/** 2 is the right place, 1 the wrong place, 0 not in the word. */
export const GUESSES = [
  ["TRADE", "00002"],
  ["SLOPE", "21102"],
  ["SOLVE", "22222"],
];

/** Size of a tile on a board that fills the picture, and the room it takes. */
const TILE = 0.139;
const ROOM = 1.1;

/** What a guess looks like: more and more right, until the last one. */
const guess = (seed, row, column, used) => {
  if (row >= used) return -1;
  if (row === used - 1) return 2;
  const luck = chance(seed * 40 + row * 5 + column, 9) + (row / used) * 0.4;
  if (luck > 1) return 2;
  return luck > 0.66 ? 1 : 0;
};

/** @returns a board of 5 columns, played row by row */
function board(seed, { x = 0, y = 0, scale = 1, rows = 6, used, looks } = {}) {
  const size = TILE * scale;
  const played = used ?? 3 + Math.floor(chance(seed, 3) * 3);
  return Array.from({ length: rows * 5 }, (_, i) => {
    const row = Math.floor(i / 5);
    const column = i % 5;
    return {
      x: x + (column - 2) * size * ROOM,
      y: y + (row - (rows - 1) / 2) * size * ROOM,
      size,
      look: looks ? looks(row, column) : guess(seed, row, column, played),
      at: ((row + column * 0.12) / played) * 0.85,
      before: -1,
      row,
    };
  });
}

const steps = Array.from({ length: 5 }, (_, i) => i);

export const MODES = [
  {
    name: "Classic",
    rule: "The standard game",
    isWide: true,
    tiles: board(0, { used: 3, looks: (row, column) => Number(GUESSES[row]?.[1][column] ?? -1) }),
  },
  {
    name: "Daily Challenge",
    rule: "One shared puzzle a day",
    art: "calendar",
    tiles: board(7, { y: 0.085, scale: 0.84 }),
  },
  {
    name: "Endless",
    rule: "Keep solving until you lose",
    /** The rows move up, and come back in at the bottom. */
    isRolling: true,
    tiles: board(50, {
      looks: (row, column) => (row % 3 === 2 ? 2 : guess(51, row, column, 9)),
    }).map((tile) => ({ ...tile, before: tile.look })),
  },
  {
    name: "Blitz",
    rule: "As many words as you can in time",
    art: "ring",
    tiles: board(12, { scale: 0.76 }),
  },
  {
    name: "Time Attack",
    rule: "One word, your best time",
    art: "clock",
    tiles: board(9, { y: 0.13, scale: 0.92, rows: 5, used: 4 }),
  },
  {
    name: "Survival",
    rule: "Every win raises the difficulty",
    tiles: steps.flatMap((column) =>
      steps.slice(0, column + 1).map((height) => ({
        x: (column - 2) * 0.17,
        y: (2 - height) * 0.17,
        size: 0.155,
        look: height === column ? 2 : 1,
        at: (column * 0.8 + height * 0.2) / 5,
        before: -1,
      }))
    ),
  },
  {
    name: "Marathon",
    rule: "10 words back to back",
    tiles: Array.from({ length: 50 }, (_, i) => {
      const word = Math.floor(i / 5);
      return {
        x: (word % 2 ? 0.245 : -0.245) + ((i % 5) - 2) * 0.09,
        y: (Math.floor(word / 2) - 2) * 0.19,
        size: 0.081,
        look: 2,
        at: (word + (i % 5) * 0.1) / 11,
        before: -1,
      };
    }),
  },
  {
    name: "Sudden Death",
    rule: "One wrong guess ends the run",
    tiles: steps.map((column) => ({
      x: (column - 2) * 0.195,
      y: -0.02,
      size: 0.178,
      look: column === 3 ? 0 : 2,
      at: column * 0.14,
      before: -1,
      /** The wrong one drops out of the row. */
      falls: column === 3,
    })),
  },
  {
    name: "Double Word",
    rule: "Two boards at once",
    tiles: [-1, 1].flatMap((x) => board(21 + x, { x: x * 0.255, scale: 0.61 })),
  },
  {
    name: "Triple Word",
    rule: "Three boards at once",
    tiles: [[-1, -1], [1, -1], [0, 1]].flatMap(([x, y], i) =>
      board(23 + i, { x: x * 0.25, y: y * 0.255, scale: 0.52 })
    ),
  },
  {
    name: "Quad Word",
    rule: "Four boards at once",
    tiles: [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([x, y], i) =>
      board(26 + i, { x: x * 0.25, y: y * 0.255, scale: 0.52 })
    ),
  },
  {
    name: "Reverse Mode",
    rule: "You think of a word, it guesses",
    tiles: [
      ...steps.map((column) => ({
        x: (column - 2) * TILE * ROOM,
        y: -0.39,
        size: TILE,
        look: 2,
        at: 0,
        before: 2,
        isSecret: true,
      })),
      ...board(31, { y: 0.12, rows: 4, used: 4 }),
    ],
  },
  {
    name: "Custom Challenge",
    rule: "Combine your own rules",
    isWide: true,
    art: "switches",
    tiles: [true, false, true, true].map((isOn, row) => ({
      x: 0.19,
      y: (row - 1.5) * 0.24,
      size: 0.15,
      look: isOn ? 2 : 0,
      at: 0.1 + row * 0.2,
      before: 0,
      /** How far a switch slides. */
      slides: isOn ? 0.17 : 0,
    })),
  },
];

/** Column and row of each card. The two wide ones fill up the wall. */
export const WALLS = {
  beside: {
    columns: 5,
    rows: 3,
    places: [[0, 0], [2, 0], [3, 0], [4, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2]],
  },
  below: {
    columns: 3,
    rows: 5,
    places: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3], [0, 4], [1, 4]],
  },
};
