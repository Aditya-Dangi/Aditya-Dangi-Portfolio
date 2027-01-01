/**
 * How Docamend cuts a document into the passages it searches, after its
 * ChunkBuilder. A passage ends at a paragraph once it has a third of its
 * length, and never goes on past a heading or a page.
 */
const TARGET = 700;
const MOST = 1100;
const ENOUGH = Math.floor(TARGET / 3);
const SEPARATOR = " › ";

/**
 * @param {{type: string, level?: number, text: string}[][]} pages
 * @returns {{page: number, text: string, path: string, blocks: number[]}[]}
 */
export function cutIntoPassages(pages) {
  const passages = [];
  const headings = new Map();
  let lastLevel = 0;
  let open = null;
  const close = () => {
    if (open) passages.push({ ...open, path: [...headings.keys()].sort().map((level) => headings.get(level)).join(SEPARATOR) });
    open = null;
  };
  pages.forEach((blocks, page) => {
    close();
    blocks.forEach(({ type, level, text }, i) => {
      // What is the same on every page says nothing about this one.
      if (type === "header" || type === "footer") return;
      if (type === "heading") {
        const isInside = lastLevel > 0 && level > lastLevel;
        if (!isInside) close();
        [...headings.keys()].filter((other) => other >= level).forEach((other) => headings.delete(other));
        headings.set(level, text);
        lastLevel = level;
        return;
      }
      if (open && (open.text.length + 1 + text.length > MOST || open.text.length >= ENOUGH)) close();
      open = open ? { ...open, text: `${open.text} ${text}`, blocks: [...open.blocks, i] } : { page, text, blocks: [i] };
      if (open.text.length >= TARGET) close();
    });
  });
  close();
  return passages;
}
