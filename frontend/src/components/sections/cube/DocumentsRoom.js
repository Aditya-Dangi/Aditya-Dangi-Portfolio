import React, { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../../../lib/cn";
import { Choice, Room, Steps, Tip } from "./room/Room";
import { putAt, putTipAt, useRoom } from "./room/useRoom";
import { SHEET, layoutPage, measureWords } from "./documents/pageText";
import { cutIntoPassages } from "./documents/passages";
import { SAMPLE, readBlocks } from "./documents/sample";
import { createDocumentsScene } from "./documents/scene";
import "./documents/documents.css";

const OWN = SAMPLE.length;
const MOST_LETTERS = 2400;
const TYPED_MS = 600;
const STARTER = `My own page

Write or paste anything here. A short line without a full stop is taken for a heading, and an empty line ends a paragraph.

What happens then

A passage ends at the next paragraph once it has about 230 characters. Short ones next to each other are put together, so that none is left without its context.

- a line that starts like this is part of a list

Page 1`;
const KINDS = { heading: "heading", paragraph: "paragraph", list: "list item" };
const TONES = { heading: "accent", paragraph: "mid", list: "mid", header: "base", footer: "base" };
const many = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const inWords = (items) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0]);

/** Everything there is to say and show about one page. */
function read(blocks, passages) {
  const layout = layoutPage(blocks);
  // Each passage with the headings above it, and what is left out on its own.
  const pieces = [];
  let headings = [];
  blocks.forEach((block, i) => {
    if (block.type === "header" || block.type === "footer") pieces.push({ blocks: [i], isNoise: true });
    else if (block.type === "heading") headings.push(i);
    else {
      const passage = passages.findIndex((one) => one.blocks.includes(i));
      const last = pieces[pieces.length - 1];
      if (last && last.passage === passage) last.blocks.push(...headings, i);
      else pieces.push({ blocks: [...headings, i], passage });
      headings = [];
    }
  });
  if (headings.length) pieces.push({ blocks: headings, isNoise: true });
  const [, tall] = SHEET;
  const edges = pieces.map(({ blocks: its }) => [layout.spans[its[0]][0], layout.spans[its[its.length - 1]][1]]);
  const strips = pieces.map(({ isNoise = false }, i) => ({
    isNoise,
    // Cut halfway between two of them.
    top: i ? (edges[i - 1][1] + edges[i][0]) / 2 : 0,
    bottom: i < pieces.length - 1 ? (edges[i][1] + edges[i + 1][0]) / 2 : tall,
  }));
  const marks = pieces.flatMap(({ blocks: its }, strip) =>
    its.map((i) => ({ strip, top: layout.spans[i][0], bottom: layout.spans[i][1], tone: TONES[blocks[i].type] }))
  );
  const left = blocks.filter(({ type }) => type === "header" || type === "footer");
  const kinds = Object.entries(KINDS)
    .map(([type, name]) => [blocks.filter((block) => block.type === type).length, name])
    .filter(([count]) => count);
  return {
    scene: { layout, strips, marks },
    passages,
    steps: [
      `${blocks.reduce((sum, { text }) => sum + text.length, 0).toLocaleString("en-US")} characters.`,
      kinds.length ? `${inWords(kinds.map(([count, name]) => many(count, name)))}.` : "Nothing to keep.",
      left.length ? `${inWords(left.map(({ type }) => (type === "header" ? "The line at the top" : "the page number")))}.`.replace(/^t/, "T") : "Nothing this time.",
      `${many(passages.length, "passage")}: ${inWords(passages.map(({ text }) => String(text.length)))} characters.`,
    ],
  };
}

const inSample = cutIntoPassages(SAMPLE);

export const prepare = () => measureWords(SAMPLE.flat());

/** The inside of "Documents in": a page is read and cut into the passages that can be searched. */
export function DocumentsRoom({ isOpen, locate, onReady, onClosed }) {
  const tagRefs = useRef([]);
  const tipRef = useRef(null);
  const [picked, setPicked] = useState(0);
  const [own, setOwn] = useState(STARTER);
  const [settled, setSettled] = useState(STARTER);
  const [passed, setPassed] = useState(0);

  const room = useRoom({
    isOpen,
    locate,
    onReady,
    onClosed,
    create: (canvas, options) => createDocumentsScene(canvas, { ...options, onStep: setPassed }),
    onLayout({ tags, tops }, hovered) {
      tags.forEach((tag, i) => putAt(tagRefs.current[i], tag));
      if (hovered >= 0 && tops[hovered]) putTipAt(tipRef.current, tops[hovered]);
    },
    find: (scene, x, y, spare) => scene.stripAt(x, y, spare),
  });
  const { scene, hovered, point, phase, canHover, failed } = room;

  // Typing waits until it pauses, or the page would be cut with every letter.
  useEffect(() => {
    const timer = setTimeout(() => setSettled(own), TYPED_MS);
    return () => clearTimeout(timer);
  }, [own]);
  const result = useMemo(() => {
    if (picked < OWN) return read(SAMPLE[picked], inSample.filter(({ page }) => page === picked));
    const blocks = readBlocks(settled);
    return read(blocks, cutIntoPassages([blocks]));
  }, [picked, settled]);

  useEffect(() => {
    if (phase !== "open") return;
    point(-1);
    setPassed(scene.current ? 0 : 4);
    scene.current?.read(result.scene);
  }, [phase, result, scene, point]);

  const isCut = passed >= 4;
  const about = isCut && result.passages[hovered];

  return (
    <Room
      room={room}
      id="pages"
      title="Documents in"
      intro="Docamend prepares every document like this before it can be searched. Pick a page, or write your own."
      help={
        failed
          ? "This browser cannot draw the page, but the cutting works."
          : canHover
            ? "Point at a passage to read it, drag to turn the scene."
            : "Tap a passage to read it, swipe to turn the scene."
      }
      className="room--documents"
      marks={
        <>
          {result.passages.map((passage, i) => (
            <span
              key={i}
              ref={(node) => {
                tagRefs.current[i] = node;
              }}
              className="room__tag is-middle"
              hidden={!isCut}
            >
              <span>{i + 1}</span>
            </span>
          ))}
          <Tip tipRef={tipRef} about={about && [about.path || "No heading", `${about.text.length} characters`]} />
        </>
      }
    >
      <Choice label="What to read" options={["Page 1", "Page 2", "Page 3", "Your own"]} picked={picked} onPick={setPicked} />
      {picked === OWN && (
        <label className="payload payload--tall">
          <span>Your page. It stays in this browser.</span>
          <textarea rows={5} value={own} maxLength={MOST_LETTERS} spellCheck="false" onChange={(event) => setOwn(event.target.value)} />
        </label>
      )}

      <div className="room__answer" aria-live="polite">
        <Steps
          steps={[
            ["Read", "The words are taken from the page. A scan has none, so OCR reads it."],
            ["Sort", "Each piece is a heading, a paragraph, a list, a table or a figure."],
            ["Leave out", "What is on every page says nothing about this one."],
            ["Cut", "Where a paragraph or a section ends, into 1,100 characters at most."],
          ].map(([name, text], i) => ({ name, text: passed > i ? result.steps[i] : text, isPast: passed > i }))}
        />
        <ol className={cn("passages", isCut && "is-shown")}>
          {result.passages.map(({ path, text }, i) => (
            <li
              key={i}
              className={cn(i === hovered && "is-on")}
              onPointerEnter={() => isCut && canHover && point(i)}
              onPointerLeave={() => canHover && point(-1)}
            >
              <b>{path || "No heading"}</b>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </div>
    </Room>
  );
}

export default DocumentsRoom;
