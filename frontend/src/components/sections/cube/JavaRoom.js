import React, { useRef, useState } from "react";
import { FiSend } from "react-icons/fi";
import { cn } from "../../../lib/cn";
import { Button } from "../../ui";
import { Choice, Names, Room, Steps, Tip } from "./room/Room";
import { putAt, putTipAt, useRoom } from "./room/useRoom";
import { AMOUNTS, CARDS, COUNTRIES, createBank, rupees } from "./java/bank";
import { createJavaScene } from "./java/scene";
import "./java/java.css";

const LAYERS = [
  ["Controller", "Knows the address, turns the JSON into a Java object, and hands it on."],
  ["Service", "Has the rules. Nothing else decides whether a payment goes through."],
  ["Repository", "An interface. Spring Data writes the SQL for it."],
  ["PostgreSQL", "Keeps the cards, the payments and the alerts."],
];
const json = (value) =>
  Object.entries(value)
    .map(([key, its]) => `${key}: ${typeof its === "string" ? `"${its}"` : its}`)
    .join(", ");

/** What each layer got to see, in its own words. */
function tell({ cardId, amount, country }, { stop, flag, code, message, payment }) {
  const wanted = `{ ${json({ cardId, amount, country })} }`;
  const steps = [
    { text: "createTransaction(request)", code: wanted },
    {
      text: stop
        ? message
        : flag
          ? `${payment.reason}. It goes through, and a reviewer gets an alert with risk ${payment.risk}.`
          : "Card found, yours, active, enough credit. Nothing odd about it.",
    },
  ];
  if (stop) return { steps, reply: message, code };
  steps.push({ text: flag ? "Saves the card, the payment and the alert." : "Saves the card and the payment.", code: "transactionRepository.save(transaction)" });
  steps.push({ text: `Payment ${payment.id} is in. ${rupees(payment.left)} of credit left.`, code: `INSERT INTO transactions … '${payment.status}'` });
  return { steps, reply: payment.status === "SUCCESS" ? "The payment went through." : "The payment went through and was marked for review.", code };
}

/** The inside of "Java and Spring Boot": a payment goes through the layers of AI Bank and back. */
export function JavaRoom({ isOpen, locate, onReady, onClosed }) {
  const nameRefs = useRef([]);
  const tipRef = useRef(null);
  const tagRef = useRef(null);
  const bank = useRef(null);
  bank.current ??= createBank();
  const [asked, setAsked] = useState({ card: 0, amount: 0, country: 0 });
  const [told, setTold] = useState(null);
  const [stop, setStop] = useState(0);
  const [passed, setPassed] = useState(0);

  const room = useRoom({
    isOpen,
    locate,
    onReady,
    onClosed,
    create: (canvas, options) => createJavaScene(canvas, { ...options, onStep: setPassed }),
    onLayout({ names, tops, head }, hovered) {
      names.forEach((name, i) => putAt(nameRefs.current[i], name));
      putAt(tagRef.current, head);
      if (hovered >= 0) putTipAt(tipRef.current, tops[hovered]);
    },
    find: (scene, x, y, spare) => scene.layerAt(x, y, spare),
  });
  const { scene, hovered, canHover, failed } = room;

  const send = (change = {}) => {
    const next = { ...asked, ...change };
    setAsked(next);
    const request = { cardId: CARDS[next.card].id, amount: AMOUNTS[next.amount], country: COUNTRIES[next.country] };
    const outcome = bank.current.pay(request);
    setTold(tell(request, outcome));
    setStop(outcome.stop);
    setPassed(scene.current ? 0 : 5);
    scene.current?.send({ stop: outcome.stop, flag: outcome.flag, stored: bank.current.count });
  };

  const isDone = told && passed >= 5;
  const tags = ["POST", "request", stop ? told?.code : "save", "INSERT", "row"];
  const tag = isDone ? told.code : tags[passed];

  return (
    <Room
      room={room}
      id="machine"
      title="Java and Spring Boot"
      intro="This is how AI Bank takes a card payment, with its own checks and its own words. Send one and follow it down to the database and back."
      help={failed ? "This browser cannot draw the layers, but the bank works." : canHover ? "Point at a layer to see what it is for, drag to turn the scene." : "Tap a layer to see what it is for, swipe to turn the scene."}
      className="room--java"
      marks={
        <>
          <Names names={LAYERS.map(([name]) => name)} numbered={4} refs={nameRefs} isHidden={(i) => i === hovered} />
          <span ref={tagRef} className={cn("room__code", isDone && stop && "is-refused")} hidden={!told}>
            <span key={tag}>{tag}</span>
          </span>
          <Tip tipRef={tipRef} about={LAYERS[hovered]} />
        </>
      }
    >
      <Choice label="Card" options={CARDS.map(({ name }) => name)} picked={asked.card} onPick={(card) => send({ card })} />
      <div className="choices">
        <Choice label="Amount" options={AMOUNTS.map(rupees)} picked={asked.amount} onPick={(amount) => send({ amount })} />
        <Choice label="Country" options={COUNTRIES} picked={asked.country} onPick={(country) => send({ country })} />
      </div>
      <div className="request">
        <code>POST /api/transactions</code>
        <Button variant="accent" size="sm" onClick={() => send()}>
          <FiSend aria-hidden="true" />
          {told ? "Send again" : "Send"}
        </Button>
      </div>

      <div aria-live="polite">
        <Steps
          steps={LAYERS.map(([name, text], i) => {
            const isPast = Boolean(told) && passed > i && i < told.steps.length;
            const step = isPast && told.steps[i];
            return {
              name,
              text: step ? (
                <>
                  {step.text}
                  {step.code && <code>{step.code}</code>}
                </>
              ) : (
                text
              ),
              isPast,
              isStop: isPast && stop > 0 && i === 1,
            };
          })}
        />
        <p className={cn("verdict", isDone && "is-shown", stop && "is-refused")}>
          {isDone && (
            <>
              <b>{told.code}</b> {told.reply}
            </>
          )}
        </p>
      </div>
      <p className="room__aside">Send the same one four times within a minute, and it gets marked as well.</p>
    </Room>
  );
}

export default JavaRoom;
