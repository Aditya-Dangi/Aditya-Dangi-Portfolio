/**
 * The four things the 500 dots turn into, worked out once: which column swaps
 * with which, who is whose parent in the tree, and the way through the maze.
 */
export const COUNT = 500;
export const COLUMNS = 25;
export const ROWS = 20;

/** Repeatable random numbers, so the dots move the same way on every visit. */
export function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

export function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const random = createRandom(11);

/* ---- sorting: 25 columns, 8 to 32 dots high, which makes 500 ------------- */
const SHORTEST = 8;

/** Every state of the selection sort: which column stands at each place. */
export const sortFrames = [shuffle(Array.from({ length: COLUMNS }, (_, i) => i), random)];
{
  const order = [...sortFrames[0]];
  for (let i = 0; i < COLUMNS; i += 1) {
    const j = order.indexOf(i);
    if (j !== i) {
      [order[i], order[j]] = [order[j], order[i]];
      sortFrames.push([...order]);
    }
  }
}

/** The same states the other way round: at which place each column stands. */
export const sortPlaces = sortFrames.map((frame) => {
  const places = [];
  frame.forEach((column, place) => {
    places[column] = place;
  });
  return places;
});

/** Column and height of every dot. */
export const barOf = [];
for (let column = 0; column < COLUMNS; column += 1) {
  for (let height = 0; height < column + SHORTEST; height += 1) barOf.push([column, height]);
}

/* ---- binary tree --------------------------------------------------------- */
/**
 * Level, turn around the centre (0 to 1) and parent of every dot. The last
 * level has fewer dots than places, so some parents there have one child
 * instead of two. Those are spread out, which leaves no hole in the ring.
 */
export const treeNodes = Array.from({ length: COUNT }, (_, i) => {
  const level = Math.floor(Math.log2(i + 1));
  const first = 2 ** level - 1;
  const size = Math.min(2 ** level, COUNT - first);
  const turn = (i - first + 0.5) / size;
  const parents = 2 ** (level - 1);
  return { level, turn, parent: i === 0 ? -1 : parents - 1 + Math.floor(turn * parents) };
});

/* ---- maze ---------------------------------------------------------------- */
const start = 1;
const goal = (ROWS - 2) * COLUMNS + 23;

function carve() {
  const wall = new Uint8Array(COUNT);
  for (let i = 0; i < COUNT; i += 1) {
    const isWallRow = Math.floor(i / COLUMNS) % 2 === 1;
    if (random() < (isWallRow ? 0.72 : 0.13)) wall[i] = 1;
  }
  wall[start] = 0;
  wall[goal] = 0;

  // Breadth-first search, so the first way found to a dot is the shortest.
  const distance = new Int16Array(COUNT).fill(-1);
  const previous = new Int16Array(COUNT).fill(-1);
  const queue = [start];
  distance[start] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const i = queue[head];
    const x = i % COLUMNS;
    [
      [i - 1, x > 0],
      [i + 1, x < COLUMNS - 1],
      [i - COLUMNS, i >= COLUMNS],
      [i + COLUMNS, i < COUNT - COLUMNS],
    ].forEach(([next, inside]) => {
      if (!inside || wall[next] || distance[next] >= 0) return;
      distance[next] = distance[i] + 1;
      previous[next] = i;
      queue.push(next);
    });
  }
  return { wall, distance, previous, reached: queue.length };
}

let maze = carve();
// Keep one that is worth solving: a long way round and few closed-off parts.
for (let tries = 0; tries < 4000 && (maze.distance[goal] < 48 || maze.reached < 290); tries += 1) {
  maze = carve();
}

/** The way from a dot back to the start. */
export const routeFrom = (index) => {
  const route = [];
  for (let i = index; i >= 0; i = maze.previous[i]) route.push(i);
  return route;
};

export const { wall, distance } = maze;
export const mazeEnds = [start, goal];
export const farthest = Math.max(...distance);
export const answer = routeFrom(goal).reverse();
