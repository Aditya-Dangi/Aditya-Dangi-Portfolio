import React, { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../../../lib/cn";
import { Choice, Names, Room, Tip } from "./room/Room";
import { putAt, putTipAt, useRoom } from "./room/useRoom";
import { ANSWER_SHEET, createAnswersScene } from "./answers/scene";
import { boxesOf, layoutPage, measureWords } from "./documents/pageText";
import { SAMPLE } from "./documents/sample";
import { checkQuote } from "./quotes/check";
import "./answers/answers.css";

/** Answers about the sample: each sentence with its quote, and the page it is said to be from. */
const QUESTIONS = [
  {
    short: "How do I move out?",
    sentences: [
      ["You give 60 days notice, in writing.", 2, "The tenant must give 60 days notice in writing before leaving the flat."],
      ["You hand the flat back clean and empty, with all the keys.", 2, "On the last day the flat is handed back clean, empty and with all of its keys."],
      ["You get the deposit back within 30 days, if nothing is broken.", 0, "It is paid back within 30 days after the keys are returned, unless something in the flat is broken."],
    ],
  },
  {
    short: "What does it cost me?",
    sentences: [
      ["The rent is 900 euros a month.", 0, "The tenant must pay 900 euros on the first day of each month."],
      ["Before you move in, there is a deposit of 1,800 euros.", 0, "Before moving in, the tenant pays a deposit of 1,800 euros."],
      ["You pay small repairs of up to 75 euros yourself.", 1, "Small repairs of up to 75 euros are paid by the tenant."],
    ],
  },
  {
    short: "Can I keep a dog?",
    sentences: [
      ["Yes, a small one.", 1, "The tenant may keep a cat or a small dog."],
      ["Any other animal needs a written yes from the landlord.", 1, "Any other animal needs the written consent of the landlord."],
    ],
  },
];
const PAGES = () => SAMPLE.map((blocks) => layoutPage(blocks));

export const prepare = () => measureWords(SAMPLE.flat());

/** The inside of "Answers out": from a sentence to the line that proves it. */
export function AnswersRoom({ isOpen, locate, onReady, onClosed }) {
  const nameRefs = useRef([]);
  const tipRef = useRef(null);
  const proofRef = useRef(null);
  const [asked, setAsked] = useState(0);
  const [picked, setPicked] = useState(-1);
  const [isFound, setIsFound] = useState(false);
  // Measured once the room is there, and the font with it.
  const pages = useMemo(PAGES, []);
  const { sentences } = QUESTIONS[asked];
  const proofs = useMemo(
    () =>
      sentences.map(([, cited, quote]) => {
        const { page, at } = checkQuote(quote, cited, pages.map(({ lines }) => lines));
        return { page, line: at[0].line, lines: boxesOf(pages[page], at) };
      }),
    [sentences, pages]
  );

  const pick = (i) => {
    setPicked(i);
    setIsFound(!room.scene.current);
    room.scene.current?.follow({ sentence: i, ...proofs[i] });
  };
  const room = useRoom({
    isOpen,
    locate,
    onReady,
    onClosed,
    create: (canvas, options) => createAnswersScene(canvas, { ...options, pages, onFound: () => setIsFound(true) }),
    onLayout({ names, tops, proof }, hovered) {
      names.forEach((name, i) => putAt(nameRefs.current[i], name));
      putAt(proofRef.current, proof);
      if (hovered >= 0 && tops[hovered]) putTipAt(tipRef.current, tops[hovered]);
    },
    find: (scene, x, y, spare) => scene.sentenceAt(x, y, spare),
    onPress: pick,
  });
  const { scene, hovered, point, phase, canHover, failed } = room;

  useEffect(() => {
    if (phase !== "open") return;
    setPicked(-1);
    setIsFound(false);
    point(-1);
    const layout = layoutPage(sentences.map(([text]) => ({ type: "paragraph", text })), ANSWER_SHEET, 1.06);
    const pieces = layout.spans.map(([top, bottom]) => ({ top: top - 0.13, bottom: bottom + 0.13 }));
    scene.current?.answer({ layout, sentences: pieces });
  }, [phase, sentences, scene, point]);

  const proof = proofs[picked];

  return (
    <Room
      room={room}
      id="answers"
      title="Answers out"
      intro="In Docamend every sentence of an answer leads to the line it is from. Ask something about this made-up agreement, then click a sentence."
      help={failed ? "This browser cannot draw the pages, but the proof works." : canHover ? "Click a sentence here or in the scene, drag to turn." : "Tap a sentence to follow it, swipe to turn the scene."}
      className="room--answers"
      marks={
        <>
          <Names names={pages.map((_, i) => `Page ${i + 1}`)} refs={nameRefs} isHidden={(i) => picked >= 0 && (isFound || i !== proof.page)} />
          <span ref={proofRef} className="room__code" hidden={!isFound || !proof}>
            <span>{proof && `Page ${proof.page + 1}, line ${proof.line + 1}`}</span>
          </span>
          <Tip tipRef={tipRef} about={hovered >= 0 && hovered !== picked && [`Page ${proofs[hovered].page + 1}`, "Click to follow it to its line."]} />
        </>
      }
    >
      <Choice label="A question" options={QUESTIONS.map(({ short }) => short)} picked={asked} onPick={setAsked} />
      <ol className="sentences">
        {sentences.map(([text], i) => (
          <li key={text}>
            <button
              type="button"
              className={cn(i === picked && "is-picked", i === hovered && "is-on")}
              aria-pressed={i === picked}
              onPointerEnter={() => canHover && point(i)}
              onPointerLeave={() => canHover && point(-1)}
              onClick={() => pick(i)}
            >
              {text}
              <sup>{proofs[i].page + 1}</sup>
            </button>
          </li>
        ))}
      </ol>
      <div className={cn("proof", isFound && proof && "is-shown")} aria-live="polite">
        {proof && isFound && (
          <>
            <b>
              Page {proof.page + 1}, line {proof.line + 1}
            </b>
            <q>{sentences[picked][2]}</q>
          </>
        )}
      </div>
      <p className="room__aside">
        These answers were written in advance. The lines are looked up as you click, by the rules Docamend uses.
      </p>
    </Room>
  );
}

export default AnswersRoom;
