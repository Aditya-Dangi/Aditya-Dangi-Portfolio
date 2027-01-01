import React from "react";
import { createPortal } from "react-dom";
import { FiArrowLeft, FiArrowUpRight, FiCheck, FiX } from "react-icons/fi";
import { cn } from "../../../../lib/cn";
import { Button } from "../../../ui";
import { tagOf } from "../parts";
import "./room.css";

/**
 * The page of a room: the scene, the marks on it, and the words beside it.
 *
 * @param {object} props
 * @param {ReturnType<typeof import("./useRoom").useRoom>} props.room
 * @param {string} props.id of the part of the cube
 * @param {string} props.title
 * @param {React.ReactNode} props.intro
 * @param {string} props.help
 * @param {React.ReactNode} props.marks moved along with the scene by the room
 */
export function Room({ room, id, title, intro, help, marks, className, children }) {
  return createPortal(
    <div
      ref={room.ref}
      className={cn("room", room.isOpen ? `is-${room.phase}` : "is-waiting", className)}
      role="dialog"
      aria-label={`Inside ${title}`}
      tabIndex={-1}
    >
      <div ref={room.stageRef} className="room__stage" aria-hidden="true" {...room.stageProps}>
        <div className="room__marks">{marks}</div>
      </div>

      <Button variant="secondary" size="sm" className="room__back" onClick={() => room.leave(false)}>
        <FiArrowLeft aria-hidden="true" />
        Back to the cube
      </Button>

      <div ref={room.panelRef} className="room__panel">
        <Tag {...tagOf(id)} />
        <h2 className="room__title">{title}</h2>
        <p className="room__intro">{intro}</p>
        {room.isFull && children}
        <p className="room__help">{help}</p>
      </div>
    </div>,
    document.body
  );
}

/** Whether this is part of a project or a technology, and where to see the whole of it. */
function Tag({ text, step, steps, link }) {
  return (
    <p className={cn("room__tag-line", step && "is-project")}>
      <span className="room__kind">
        {step && (
          <span className="room__steps" aria-hidden="true">
            {Array.from({ length: steps }, (_, i) => (
              <i key={i} className={cn(i < step && "is-past")} />
            ))}
          </span>
        )}
        {text}
      </span>
      {link?.href && (
        <a href={link.href} target="_blank" rel="noreferrer">
          {link.label}
          <FiArrowUpRight aria-hidden="true" />
        </a>
      )}
    </p>
  );
}

/** The names of things in the scene, centred above them. The first few may have a number. */
export function Names({ names, numbered = 0, refs, isHidden }) {
  return names.map((name, i) => (
    <span
      key={name}
      ref={(node) => {
        refs.current[i] = node;
      }}
      className={cn("room__name", isHidden?.(i) && "is-hidden")}
    >
      <span>
        {i < numbered && <b>{i + 1}</b>}
        <span>{name}</span>
      </span>
    </span>
  ));
}

/** What is said about the thing that is pointed at. @param {[string, React.ReactNode]} [props.about] */
export function Tip({ tipRef, about }) {
  return (
    <span ref={tipRef} className="room__tip" hidden={!about}>
      {about && (
        <span>
          <b>{about[0]}</b>
          {about[1]}
        </span>
      )}
    </span>
  );
}

/** One of a few. */
export function Choice({ label, options, picked, onPick }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      <span className="choice__label">{label}</span>
      <div className="room__chips">
        {options.map((option, i) => (
          <button key={option} type="button" className={cn(i === picked && "is-on")} aria-pressed={i === picked} onClick={() => onPick(i)}>
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * What happens, step by step.
 *
 * @param {object} props
 * @param {{name: string, text: React.ReactNode, isPast?: boolean, isStop?: boolean}[]} props.steps
 */
export function Steps({ steps }) {
  return (
    <ol className="checks">
      {steps.map(({ name, text, isPast, isStop }, i) => (
        <li key={name} className={cn(isPast && "is-past", isStop && "is-stop")}>
          <span className="checks__mark">
            {isStop ? <FiX aria-label="Refused" /> : isPast ? <FiCheck aria-label="Done" /> : i + 1}
          </span>
          <span>
            <b>{name}</b>
            {text}
          </span>
        </li>
      ))}
    </ol>
  );
}
