import React, { useRef, useState } from "react";
import { cn } from "../../../lib/cn";
import { Names, Room, Tip } from "./room/Room";
import { putAt, putTipAt, useRoom } from "./room/useRoom";
import { createAngularScene } from "./angular/scene";
import { measureWords } from "./documents/pageText";
import { SAMPLE } from "./documents/sample";
import { COMPONENTS, READS, SIGNALS, createWorkspace } from "./angular/workspace";
import "./angular/angular.css";

const FIRST = COMPONENTS.length;
const readersOf = (i) => COMPONENTS.filter((_, k) => READS[k].includes(i)).map(([name]) => name);

export const prepare = () => measureWords(SAMPLE.flat());

/** The inside of "Angular": a screen taken apart into components, and the signals that tell them to change. */
export function AngularRoom({ isOpen, locate, onReady, onClosed }) {
  const nameRefs = useRef([]);
  const tipRef = useRef(null);
  const copy = useRef(null);
  copy.current ??= createWorkspace();
  const workspace = copy.current;
  const [drawn, setDrawn] = useState(() => COMPONENTS.map(() => 1));
  /** What the last thing that happened has changed. */
  const [last, setLast] = useState({ changed: [], drawn: [], at: 0 });

  const note = (result) => {
    setLast(({ at }) => ({ ...result, at: at + 1 }));
    setDrawn((counts) => counts.map((count, i) => count + Number(result.drawn.includes(i))));
  };
  const room = useRoom({
    isOpen,
    locate,
    onReady,
    onClosed,
    create: (canvas, options) => createAngularScene(canvas, { ...options, workspace, onDrawn: note }),
    onLayout({ tops }, hovered) {
      COMPONENTS.forEach((_, i) => putAt(nameRefs.current[i], tops[i]));
      if (hovered >= 0 && tops[hovered]) putTipAt(tipRef.current, tops[hovered]);
    },
    find: (scene, x, y, spare) => scene.partAt(x, y, spare),
    onPress: (found) => [ask, () => perform(workspace.nextSource()), () => perform(workspace.clear()), () => perform(workspace.nextQuote())][found]?.(),
  });
  const { scene, hovered, point, canHover, failed } = room;

  const perform = (steps) => {
    if (scene.current) scene.current.perform(steps);
    else steps.forEach(({ act }) => note(act()));
  };
  const [isAsked, setIsAsked] = useState(false);
  const isBusy = isAsked || workspace.isAsking;
  function ask() {
    if (isBusy) return;
    const steps = workspace.ask();
    setIsAsked(true);
    const end = steps[steps.length - 1];
    perform([
      ...steps.slice(0, -1),
      {
        ...end,
        act() {
          setIsAsked(false);
          return end.act();
        },
      },
    ]);
  }

  const values = workspace.values();
  const signal = hovered - FIRST;
  const about =
    hovered >= FIRST
      ? [SIGNALS[signal], `Now ${values[signal]}. Read by ${readersOf(signal).join(" and ")}.`]
      : hovered >= 0 && [COMPONENTS[hovered][0], COMPONENTS[hovered][1]];

  return (
    <Room
      room={room}
      id="ui"
      title="Angular"
      intro="This is Docamend's workspace in small, taken apart. The keys in front are its signals. Do something, and see which parts are drawn again."
      help={failed ? "This browser cannot draw the scene, but the signals work." : canHover ? "Point at a part to see what it reads, click it to use it, drag to turn." : "Tap a part to see what it reads, tap again to use it."}
      className="room--angular"
      marks={
        <>
          <Names names={COMPONENTS.map(([name]) => name)} refs={nameRefs} isHidden={(i) => i === hovered || (i === 1 && !workspace.isOpen)} />
          <Tip tipRef={tipRef} about={about} />
        </>
      }
    >
      <div className="room__chips">
        <button type="button" className={cn(isBusy && "is-on")} aria-disabled={isBusy} onClick={ask}>
          {isBusy ? "Answering…" : "Ask a question"}
        </button>
        <button type="button" onClick={() => perform(workspace.nextQuote())}>
          Click a quote
        </button>
        <button type="button" onClick={() => perform(workspace.clear())}>
          Clear the marks
        </button>
        <button type="button" onClick={() => perform(workspace.toggleSources())}>
          {workspace.isOpen ? "Hide the sources" : "Show the sources"}
        </button>
      </div>

      <h3 className="drawn__title">Drawn so far</h3>
      <ul className="drawn">
        {COMPONENTS.map(([name], i) => {
          const isNew = last.drawn.includes(i);
          return (
            <li key={name} className={cn(i === hovered && "is-on")} onPointerEnter={() => canHover && point(i)} onPointerLeave={() => canHover && point(-1)}>
              {isNew && <i key={last.at} aria-hidden="true" />}
              <b>{name}</b>
              <span>{READS[i].map((k) => SIGNALS[k]).join(", ")}</span>
              <em>{drawn[i]}</em>
            </li>
          );
        })}
      </ul>

      <dl className="signals">
        {SIGNALS.map((name, i) => (
          <div key={name}>
            {last.changed.includes(i) && <i key={last.at} aria-hidden="true" />}
            <dt>{name}</dt>
            <dd>{values[i]}</dd>
          </div>
        ))}
      </dl>
      <p className="verdict is-shown" aria-live="polite">
        {last.at > 0 &&
          (last.drawn.length
            ? `${last.changed.length} ${last.changed.length === 1 ? "signal" : "signals"} changed, ${last.drawn.length} of ${COMPONENTS.length} parts drawn again.`
            : "Nothing changed, so nothing was drawn again.")}
      </p>
      <p className="room__aside">The signals have their real names. The document and the answers are made up.</p>
    </Room>
  );
}

export default AngularRoom;
