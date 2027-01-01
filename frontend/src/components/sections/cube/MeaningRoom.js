import React, { useEffect, useRef, useState } from "react";
import { FiArrowUpRight, FiSearch } from "react-icons/fi";
import { cn } from "../../../lib/cn";
import { Room } from "./room/Room";
import { putAt, putTipAt, useRoom } from "./room/useRoom";
import { FOUND, createMeaningScene } from "./meaning/scene";
import { LINES, createSearch } from "./meaning/search";
import "./meaning/meaning.css";

/** What gathers where. The places come from the vectors, only the names are mine. */
const HILLS = [
  ["Fitness", [-0.72, -0.84]],
  ["Games", [-0.8, -0.2]],
  ["Documents", [0.12, -0.72], "minor"],
  ["Banking", [0.6, -0.42]],
  ["Websites", [-0.16, -0.22], "minor"],
  ["Java and APIs", [0.62, 0.3], "minor"],
  ["Angular", [0.36, 0.8]],
  ["AI tools", [-0.36, 0.34]],
];
/** Asked in other words than the lines they find. */
const QUESTIONS = ["A thief spends money abroad", "Lifting weights", "Summarise a PDF", "A homepage for my bakery", "University"];
/** Below this, a line is only the nearest one and not an answer. */
const CLOSE_ENOUGH = 0.3;
const ALSO_CLOSE = 0.24;
const TYPING_MS = 110;

const PLACES = {
  Experience: "#experience",
  Docamend: "#docamend-title",
  "AI Bank": '[aria-label="How AI Bank catches a fraud"]',
  FitApp: '[aria-label="How FitApp trains a body"]',
  "Games 4 Fun": '[aria-label="What is in Games 4 Fun"]',
  Wordle: '[aria-label="How the Wordle project plays"]',
  "Site Drafts": '[aria-label="How one line becomes a website"]',
  Skills: "#skills",
  About: "#about",
  Achievements: "#achievements",
  Contact: "#contact",
};

/** The lines worth showing. The two nearest ones when nothing is close. */
const listOf = ({ scores, order, like }) => {
  const others = order.filter((i) => i !== like);
  if (scores[others[0]] < CLOSE_ENOUGH) return others.slice(0, 2);
  return others.slice(0, FOUND).filter((i) => scores[i] >= ALSO_CLOSE);
};

const inMs = (took) => (took < 0.01 ? "less than 0.01" : took.toFixed(2));

/**
 * The inside of "Vector search": a map of what this site says, and a search
 * that runs on it.
 *
 * @param {object} props
 * @param {boolean} props.isOpen
 * @param {() => object} props.locate the part as the cube shows it now
 * @param {() => void} props.onReady the room shows the part itself, so the cube can hide it
 * @param {() => void} props.onClosed
 */
export function MeaningRoom({ isOpen, locate, onReady, onClosed }) {
  const inputRef = useRef(null);
  const tipRef = useRef(null);
  const hillRefs = useRef([]);
  const tagRefs = useRef([]);
  const search = useRef(null);
  const typing = useRef(0);
  /** Asked before the words had arrived. */
  const waiting = useRef(null);
  const foundRef = useRef([]);
  const [text, setText] = useState("");
  const [result, setResult] = useState(null);

  const room = useRoom({
    isOpen,
    locate,
    onReady,
    onClosed,
    create: (canvas, options) => createMeaningScene(canvas, { ...options, lines: LINES }),
    onLayout({ head, ground }, hovered) {
      HILLS.forEach(([, at], i) => putAt(hillRefs.current[i], ground(at)));
      foundRef.current.forEach((line, k) => putAt(tagRefs.current[k], head(line)));
      if (hovered >= 0) putTipAt(tipRef.current, head(hovered));
    },
    find: (scene, x, y, spare) => scene.lineAt(x, y, spare),
    onPress: (line) => more(line),
    focusRef: inputRef,
  });
  const { scene, hovered, point, leave, canHover, failed } = room;

  useEffect(() => {
    let cancelled = false;
    createSearch().then(
      (ready) => {
        if (cancelled) return;
        search.current = ready;
        waiting.current?.();
      },
      () => {
        if (!cancelled) setResult({ isMissing: true });
      }
    );
    return () => {
      cancelled = true;
      clearTimeout(typing.current);
    };
  }, []);

  /* --- asking --- */
  const answer = (next, isTyping) => {
    const listed = next?.order ? listOf(next) : [];
    foundRef.current = listed;
    setResult(next && { ...next, listed });
    if (listed.length) scene.current?.show(next.scores, listed, isTyping);
    else scene.current?.clear();
  };
  const ask = (words, isTyping) => {
    clearTimeout(typing.current);
    if (!search.current) {
      waiting.current = () => ask(words, isTyping);
      return;
    }
    if (!words.trim()) {
      answer(null);
      return;
    }
    answer(search.current.ask(words) ?? { isUnknown: true }, isTyping);
  };
  const onType = ({ target }) => {
    setText(target.value);
    clearTimeout(typing.current);
    typing.current = setTimeout(() => ask(target.value, true), TYPING_MS);
  };
  const pick = (question) => {
    setText(question);
    ask(question, false);
  };
  const more = (line) => {
    if (!search.current) return;
    setText("");
    point(-1);
    answer({ ...search.current.like(line), like: line }, false);
  };
  const goTo = (place) => {
    const element = document.querySelector(PLACES[place]);
    leave(true);
    element?.scrollIntoView({ behavior: "instant", block: "start" });
  };

  const listed = result?.listed ?? [];
  const isClose = listed.length > 0 && result.scores[listed[0]] >= CLOSE_ENOUGH;

  return (
    <Room
      room={room}
      id="vectors"
      title="Vector search"
      intro="Docamend finds its passages like this. The pages here are real lines from this site, placed by what they mean. Ask something, and the ground rises where the answer is."
      help={
        failed
          ? "This browser cannot draw the map, but the search works."
          : canHover
            ? "Point at a page to read it, click it for similar ones, drag to turn the map."
            : "Tap a page to read it, tap again for similar ones, swipe to turn the map."
      }
      className={cn(listed.length > 0 && "has-answer")}
      marks={
        <>
          {HILLS.map(([name, , kind], i) => (
            <span
              key={name}
              ref={(node) => {
                hillRefs.current[i] = node;
              }}
              className={cn("room__name", kind && `is-${kind}`)}
            >
              <span>{name}</span>
            </span>
          ))}
          {Array.from({ length: FOUND }, (_, k) => (
            <span
              key={k}
              ref={(node) => {
                tagRefs.current[k] = node;
              }}
              className="room__tag"
              hidden={k >= listed.length}
            >
              <span>{k + 1}</span>
            </span>
          ))}
          <span ref={tipRef} className="room__tip" hidden={hovered < 0}>
            {hovered >= 0 && (
              <span>
                <b>{LINES[hovered].place}</b>
                {LINES[hovered].text}
              </span>
            )}
          </span>
        </>
      }
    >
      <form
        className="room__ask"
        onSubmit={(event) => {
          event.preventDefault();
          ask(text, false);
        }}
      >
        <FiSearch aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={onType}
          maxLength={120}
          placeholder="Ask in your own words"
          aria-label="Ask about my work in your own words"
          autoComplete="off"
          spellCheck="false"
        />
      </form>
      <div className="room__chips">
        {QUESTIONS.map((question) => (
          <button key={question} type="button" className={cn(question === text && "is-on")} onClick={() => pick(question)}>
            {question}
          </button>
        ))}
      </div>

      <div className="room__answer" aria-live="polite">
        {result?.isMissing && <p className="room__note">The words did not load, so the search is off. Reload the page to try again.</p>}
        {result?.isUnknown && <p className="room__note">I don&rsquo;t know that word yet. Try another one.</p>}
        {listed.length > 0 && (
          <>
            <p className="room__note">
              {result.like !== undefined
                ? `Closest in meaning to: “${LINES[result.like].text}”`
                : isClose
                  ? `Compared with ${LINES.length} lines in ${inMs(result.took)} ms, on your device.`
                  : "Nothing on this site comes close to that. The nearest lines are:"}
            </p>
            <ol className={cn("room__list", !isClose && "is-faint")}>
              {listed.map((i, k) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => goTo(LINES[i].place)}
                    onPointerEnter={() => canHover && point(i)}
                    onPointerLeave={() => canHover && point(-1)}
                  >
                    <span className="room__rank">{k + 1}</span>
                    <span className="room__line">
                      <span className="room__place">
                        {LINES[i].place}
                        <FiArrowUpRight aria-hidden="true" />
                      </span>
                      {LINES[i].text}
                    </span>
                    <span className="room__score">
                      <b>{result.scores[i].toFixed(2)}</b>
                      <span>{result.shares(i) ? "same word" : "by meaning"}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </>
        )}
        {!result && (
          <dl className="room__parts">
            <div>
              <dt>Embeddings</dt>
              <dd>A small language model turned each line into numbers that stand for its meaning.</dd>
            </div>
            <div>
              <dt>Cosine similarity</dt>
              <dd>How closely two meanings point the same way. 1 is identical, 0 is unrelated.</dd>
            </div>
            <div>
              <dt>PostgreSQL and pgvector</dt>
              <dd>In Docamend, the database makes this comparison for every passage of your document.</dd>
            </div>
          </dl>
        )}
      </div>
    </Room>
  );
}

export default MeaningRoom;
