import React, { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../../../lib/cn";
import { Choice, Names, Room, Steps, Tip } from "./room/Room";
import { putAt, putTipAt, useRoom } from "./room/useRoom";
import { layoutPage, measureWords } from "./documents/pageText";
import { SAMPLE } from "./documents/sample";
import { checkQuote, keysOf } from "./quotes/check";
import { BOARD, createQuotesScene } from "./quotes/scene";
import "./quotes/quotes.css";

/** Sentences of the sample, and the page each of them is from. */
const QUOTES = [
  { name: "Notice", page: 2, text: "The tenant must give 60 days notice in writing before leaving the flat." },
  { name: "Deposit", page: 0, text: "It is paid back within 30 days after the keys are returned, unless something in the flat is broken." },
  { name: "Painting", page: 2, text: "The walls do not have to be painted." },
];
/** What a word turns into when it is clicked. Those that are not here are taken out. */
const SWAPS = {
  the: "a", tenant: "landlord", must: "may", give: "send", 60: "30", days: "weeks", notice: "warning", in: "on",
  writing: "person", before: "after", leaving: "quitting", flat: "house", it: "this", is: "was", paid: "sent",
  back: "out", within: "after", 30: "90", after: "before", keys: "papers", returned: "lost", unless: "if",
  something: "anything", broken: "missing", walls: "floors", do: "did", have: "need", painted: "cleaned",
};
/** Ways to change it in one go: the word, and what comes instead. */
const TRICKS = [
  [["Another number", "60"], ["May instead of must", "must"], ["A harmless word", "leaving"]],
  [["Another number", "30"], ["If instead of unless", "unless"], ["A harmless word", "broken"]],
  [["Leave out not", "not"], ["A harmless word", "painted"]],
];
const LARGEST = 1.9;

const keyOf = (word) => keysOf(word)[0] ?? "";
const swap = (word) => {
  const key = keyOf(word);
  const other = SWAPS[key];
  if (!other) return "";
  const next = /^[A-Z]/.test(word) ? other[0].toUpperCase() + other.slice(1) : other;
  return word.replace(new RegExp(key, "i"), next);
};
const fresh = (i) => QUOTES[i].text.split(" ").map((base) => ({ base, now: base }));

/** What the check says, and what the scene needs to show it. */
function compare(words, cited) {
  const kept = words.filter(({ now }) => now);
  const text = kept.map(({ now }) => now).join(" ");
  const inLines = SAMPLE.map((blocks) => blocks.map((block) => ({ words: block.text.split(/\s+/).map((word) => ({ text: word })) })));
  const result = checkQuote(text, cited, inLines);
  // The paragraph the quote is from, large enough to read.
  const source = SAMPLE[cited].find((block) => block.text.includes(QUOTES.find(({ page, text: its }) => page === cited && words.map(({ base }) => base).join(" ") === its).text));
  const page = layoutPage([{ type: "paragraph", text: source.text }], BOARD, LARGEST);
  const quote = layoutPage([{ type: "paragraph", text: text || "." }], BOARD, LARGEST);
  const onPage = page.lines.flatMap(({ words: its, y, h }, line) => its.map((word) => ({ ...word, y, h, line })));
  const first = source.text.slice(0, source.text.indexOf(words.map(({ base }) => base).join(" "))).split(" ").length - 1;
  // Which words of the quote have a place on the page.
  let key = -1;
  const hits = new Set(result.hits.map(([i]) => i));
  const places = new Map();
  let place = -1;
  words.forEach((word, i) => {
    if (word.now) places.set((place += 1), first + i);
  });
  const printed = quote.lines.flatMap(({ words: its, y, h }) => its.map((word) => ({ ...word, y, h })));
  const tiles = printed.map((word, i) => {
    const its = keysOf(word.text);
    const isHit = its.every(() => hits.has((key += 1)));
    const to = onPage[places.get(i)];
    return { ...word, isHit, line: to.line, to: [to.x + to.w / 2, to.y] };
  });
  const stop = result.found ? 0 : result.isShort || result.score < 0.85 ? 1 : !result.meaning ? 2 : 3;
  const total = keysOf(text).length;
  const found = result.hits.length;
  return {
    found: result.found,
    stop,
    scene: { page, quote, words: text ? tiles : [], found: result.found, stop },
    steps: [
      result.isShort
        ? "Too short to be sure of anything."
        : result.exact
          ? `The same, letter for letter, on page ${result.page + 1}.`
          : `${found} of ${total} words are there in this order, ${Math.floor(result.score * 100)}%. It takes 85%.`,
      result.exact ? "Nothing to compare." : result.meaning ? "The same on both sides." : "Different. That turns a sentence around.",
      result.exact ? "Nothing to compare." : result.numbers ? "The same on both sides." : "Different. A number is never nearly right.",
    ],
  };
}

export const prepare = () => measureWords(SAMPLE.flat());

/** The inside of "Held back": a quote is compared with its page, word by word. */
export function HeldBackRoom({ isOpen, locate, onReady, onClosed }) {
  const nameRefs = useRef([]);
  const tipRef = useRef(null);
  const [picked, setPicked] = useState(0);
  const [words, setWords] = useState(() => fresh(0));
  const [passed, setPassed] = useState(0);
  const cited = QUOTES[picked].page;
  const result = useMemo(() => compare(words, cited), [words, cited]);
  /** The words that are in the scene, as places in `words`. */
  const shown = useMemo(() => words.flatMap(({ now }, i) => (now ? [i] : [])), [words]);

  const change = (i) =>
    setWords((all) => all.map((word, k) => (k === i ? { ...word, now: word.now === word.base ? swap(word.base) : word.base } : word)));
  const pick = (i) => {
    setPicked(i);
    setWords(fresh(i));
  };

  const room = useRoom({
    isOpen,
    locate,
    onReady,
    onClosed,
    create: (canvas, options) => createQuotesScene(canvas, { ...options, onStep: setPassed }),
    onLayout({ names, tops }, hovered) {
      names.forEach((name, i) => putAt(nameRefs.current[i], name));
      if (hovered >= 0 && tops[hovered]) putTipAt(tipRef.current, tops[hovered]);
    },
    find: (scene, x, y, spare) => scene.wordAt(x, y, spare),
    onPress: (found) => change(shown[found]),
  });
  const { scene, hovered, point, phase, canHover, failed } = room;

  useEffect(() => {
    if (phase !== "open") return;
    point(-1);
    setPassed(scene.current ? 0 : 4);
    scene.current?.compare(result.scene);
  }, [phase, result, scene, point]);

  const isSaid = passed >= 4;
  const isTouched = words.some(({ base, now }) => base !== now);
  const over = words[shown[hovered]];
  const about = over && [
    over.now.replace(/[.,]$/, ""),
    over.now !== over.base ? `Click to put ${over.base.replace(/[.,]$/, "")} back.` : swap(over.base) ? `Click to make it ${swap(over.base).replace(/[.,]$/, "")}.` : "Click to take it out.",
  ];

  return (
    <Room
      room={room}
      id="dropped"
      title="Held back"
      intro="Every statement in Docamend comes with a quote, and the quote has to be in the document. Change a word and see whether it still counts."
      help={failed ? "This browser cannot draw the page, but the check works." : canHover ? "Click a word here or in the scene to change it, drag to turn." : "Tap a word here to change it, swipe to turn the scene."}
      className="room--quotes"
      marks={
        <>
          <Names names={[`Page ${cited + 1}`, "Held back"]} refs={nameRefs} />
          <Tip tipRef={tipRef} about={about} />
        </>
      }
    >
      <Choice label="A quote about" options={QUOTES.map(({ name }) => name)} picked={picked} onPick={pick} />
      <p className="quote">
        {words.map(({ base, now }, i) => (
          <React.Fragment key={i}>
            <button
              type="button"
              className={cn(now !== base && "is-changed", !now && "is-out", shown[hovered] === i && "is-on")}
              aria-label={now ? `${now}. Change this word` : `${base}, taken out. Put it back`}
              onClick={() => change(i)}
            >
              {now || base}
            </button>{" "}
          </React.Fragment>
        ))}
      </p>
      <div className="room__chips">
        {TRICKS[picked].map(([name, key]) => (
          <button
            key={name}
            type="button"
            onClick={() => setWords(fresh(picked).map((word) => (keyOf(word.base) === key ? { ...word, now: swap(word.base) } : word)))}
          >
            {name}
          </button>
        ))}
        {isTouched && (
          <button type="button" onClick={() => setWords(fresh(picked))}>
            Put it all back
          </button>
        )}
      </div>

      <div className="room__answer" aria-live="polite">
        <Steps
          steps={[
            ["The words", "Is it there word for word, or nearly?"],
            ["Must, may, not", "Words like these have to be the same."],
            ["The numbers", "And so does every number."],
          ].map(([name, text], i) => {
            const isPast = passed > i && (!result.stop || i < result.stop);
            return { name, text: isPast ? result.steps[i] : text, isPast, isStop: isPast && result.stop === i + 1 };
          })}
        />
        <p className={cn("verdict", isSaid && "is-shown", !result.found && "is-refused")}>
          {isSaid && (
            <>
              <b>{result.found ? "Shown." : "Held back."}</b>{" "}
              {result.found
                ? isTouched
                  ? "Close enough. What gets marked is the line on the page, in its own words."
                  : "The line on the page gets marked, so anyone can check it."
                : "A statement with this quote is not shown."}
            </>
          )}
        </p>
      </div>
    </Room>
  );
}

export default HeldBackRoom;
