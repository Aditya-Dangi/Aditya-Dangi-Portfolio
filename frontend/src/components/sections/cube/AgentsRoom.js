import React, { useEffect, useRef, useState } from "react";
import { FiArrowUp } from "react-icons/fi";
import { cn } from "../../../lib/cn";
import { Names, Room, Steps, Tip } from "./room/Room";
import { putAt, putTipAt, useRoom } from "./room/useRoom";
import { TASKS, TOOLS, work } from "./agents/agent";
import { createAgentsScene } from "./agents/scene";
import { createSearch } from "./meaning/search";
import "./meaning/meaning.css";
import "./agents/agents.css";

const ABOUT = [...TOOLS, ["The model", "Reads the task and what came back so far, and decides what to do next."]];
const asCall = ({ tool, input }) => JSON.stringify({ name: TOOLS[tool][0], arguments: input }).replace(/([:,])"/g, '$1 "').replace(/:\{/g, ": {");

/** The inside of "AI agents": a task, and the tools that are called for it. */
export function AgentsRoom({ isOpen, locate, onReady, onClosed }) {
  const nameRefs = useRef([]);
  const tipRef = useRef(null);
  const tagRef = useRef(null);
  const inputRef = useRef(null);
  const search = useRef(null);
  /** Given before the words had arrived. */
  const waiting = useRef(null);
  const [text, setText] = useState("");
  const [run, setRun] = useState(null);
  const [passed, setPassed] = useState(0);

  const room = useRoom({
    isOpen,
    locate,
    onReady,
    onClosed,
    create: (canvas, options) => createAgentsScene(canvas, { ...options, onStep: setPassed }),
    onLayout({ names, tops, head }, hovered) {
      names.forEach((name, i) => putAt(nameRefs.current[i], name));
      putAt(tagRef.current, head);
      if (hovered >= 0) putTipAt(tipRef.current, tops[hovered]);
    },
    find: (scene, x, y, spare) => scene.partAt(x, y, spare),
    focusRef: inputRef,
  });
  const { scene, hovered, canHover, failed } = room;

  useEffect(() => {
    let cancelled = false;
    const start = (ready) => {
      if (cancelled) return;
      search.current = ready;
      waiting.current?.();
    };
    // Without the words it finds nothing, and says so.
    createSearch().then(start, () => start({ ask: () => null }));
    return () => {
      cancelled = true;
    };
  }, []);

  const give = (task) => {
    const wanted = task.trim();
    if (!wanted) return;
    setText(task);
    if (!search.current) {
      waiting.current = () => give(task);
      return;
    }
    const next = { task: wanted, ...work(wanted, search.current) };
    setRun(next);
    setPassed(scene.current ? 0 : next.calls.length * 3 + 1);
    scene.current?.perform(next);
  };

  const calls = run?.calls ?? [];
  const isOver = Boolean(run) && passed > calls.length * 3;
  const current = Math.min(calls.length - 1, Math.floor((passed - 1) / 3));
  const phase = (passed - 1) % 3;
  const tag = run && passed > 0 && !isOver && calls[current] && (phase === 0 ? "thinking" : phase === 1 ? TOOLS[calls[current].tool][0] : "result");

  return (
    <Room
      room={room}
      id="agents"
      title="AI agents"
      intro="An agent gets a task and some tools, and works out by itself which to use. Give this one something to do."
      help={failed ? "This browser cannot draw the scene, but the tools work." : canHover ? "Point at a tool to see what it does, drag to turn the scene." : "Tap a tool to see what it does, swipe to turn the scene."}
      className="room--agents"
      marks={
        <>
          <Names names={TOOLS.map(([name]) => name)} refs={nameRefs} isHidden={(i) => i === hovered || (Boolean(tag) && phase > 0 && i === calls[current].tool)} />
          <span ref={tagRef} className="room__code" hidden={!tag}>
            <span key={`${passed}`}>{tag}</span>
          </span>
          <Tip tipRef={tipRef} about={ABOUT[hovered]} />
        </>
      }
    >
      <form
        className="room__ask"
        onSubmit={(event) => {
          event.preventDefault();
          give(text);
        }}
      >
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={({ target }) => setText(target.value)}
          maxLength={120}
          placeholder="Give it a task"
          aria-label="A task for the agent"
          autoComplete="off"
          spellCheck="false"
        />
        <button type="submit" aria-label="Start">
          <FiArrowUp aria-hidden="true" />
        </button>
      </form>
      <div className="room__chips">
        {TASKS.map((task) => (
          <button key={task} type="button" className={cn(run?.task === task && "is-on")} onClick={() => give(task)}>
            {task}
          </button>
        ))}
      </div>

      <div className="room__answer" aria-live="polite">
        {run && (
          <Steps
            steps={calls.flatMap((call, i) => {
              if (passed <= i * 3) return [];
              const isCalled = passed > i * 3 + 1;
              const isBack = passed > i * 3 + 2;
              return [
                {
                  name: call.why,
                  text: (
                    <>
                      {isCalled && <code>{asCall(call)}</code>}
                      {isBack && <span className="result">{call.result}</span>}
                    </>
                  ),
                  isPast: isBack,
                  isStop: isBack && !run.isDone && i === calls.length - 1,
                },
              ];
            })}
          />
        )}
        <p className={cn("verdict", isOver && "is-shown", run && !run.isDone && "is-refused")}>{isOver && <b>{run.answer}</b>}</p>
      </div>
      <p className="room__aside">
        The tools are real and work on this site. A few simple rules pick them here, where a real agent asks a language model.
      </p>
    </Room>
  );
}

export default AgentsRoom;
