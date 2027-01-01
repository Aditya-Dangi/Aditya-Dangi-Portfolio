/**
 * Signals in a few lines, working as Angular's do: reading one while something
 * is being worked out ties the two together, and setting it marks only what
 * has read it.
 */
let reader = null;

/** Works something out, and keeps note of every signal that was read for it. */
function follow(node, work) {
  node.sources.forEach((readers) => readers.delete(node));
  node.sources.clear();
  const outer = reader;
  reader = node;
  try {
    return work();
  } finally {
    reader = outer;
  }
}
const note = (readers) => {
  if (!reader) return;
  readers.add(reader);
  reader.sources.add(readers);
};

export function signal(value) {
  const readers = new Set();
  const read = () => {
    note(readers);
    return value;
  };
  read.set = (next) => {
    if (Object.is(next, value)) return;
    value = next;
    [...readers].forEach((node) => node.mark());
  };
  return read;
}

/** Worked out from other signals, and only when one of them has changed. */
export function computed(work) {
  const readers = new Set();
  let value;
  const node = {
    sources: new Set(),
    isStale: true,
    mark() {
      if (node.isStale) return;
      node.isStale = true;
      [...readers].forEach((other) => other.mark());
    },
  };
  return () => {
    note(readers);
    if (node.isStale) {
      value = follow(node, work);
      node.isStale = false;
    }
    return value;
  };
}

/** Something that is shown: it has to be drawn again when a signal it has read changes. */
export function view(work) {
  const node = {
    sources: new Set(),
    isStale: true,
    mark() {
      node.isStale = true;
    },
  };
  return {
    get isStale() {
      return node.isStale;
    },
    render() {
      const shown = follow(node, work);
      node.isStale = false;
      return shown;
    },
  };
}
