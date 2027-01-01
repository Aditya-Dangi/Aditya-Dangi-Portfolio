import React, { useEffect, useRef, useState } from "react";
import { FiRotateCcw, FiSend } from "react-icons/fi";
import { cn } from "../../../lib/cn";
import { Button } from "../../ui";
import { Choice, Names, Room, Steps, Tip } from "./room/Room";
import { putAt, putTipAt, useRoom } from "./room/useRoom";
import { createSecurityScene } from "./security/scene";
import { PEOPLE, REQUESTS, ROLES, check, createServer, partsOf, rankOf } from "./security/check";
import "./security/security.css";

const GATES = [
  ["Signature", "Did the server sign this token, and is it still valid?"],
  ["Account", "Is there such an account, and what is its role?"],
  ["Role", "May this role do what it asks for?"],
];
/** What is said about each thing in the scene, in the order the scene has them. */
const SPOTS = [
  ["Signature", "HMAC-SHA256 over the first two parts of the token. Change one letter and it no longer fits."],
  ["Account", "The role is read from the database on every request, never from the token. A role that is taken away is gone at once."],
  ["Role", "Each endpoint says which role it needs. A super admin may do all that an admin may."],
  ["Database", "It has the last word on who someone is."],
  ["Vault", "What was asked for. It only opens after all three checks."],
];
const NO_ACCOUNT = "NONE";

/**
 * The inside of "Security": the checks of AI Bank, and ways to try to get past
 * them.
 *
 * @param {object} props
 * @param {boolean} props.isOpen
 * @param {() => object} props.locate the part as the cube shows it now
 * @param {() => void} props.onReady the room shows the part itself, so the cube can hide it
 * @param {() => void} props.onClosed
 */
export function SecurityRoom({ isOpen, locate, onReady, onClosed }) {
  const nameRefs = useRef([]);
  const tipRef = useRef(null);
  const tagRef = useRef(null);
  const server = useRef(null);
  /** Signing takes a moment, and only the last choice counts. */
  const turn = useRef(0);
  const [asked, setAsked] = useState({ person: 0, request: 0, saved: PEOPLE[0].role });
  const [token, setToken] = useState(null);
  const [fits, setFits] = useState(true);
  const [outcome, setOutcome] = useState(null);
  const [passed, setPassed] = useState(0);
  const [isMissing, setIsMissing] = useState(false);

  const room = useRoom({
    isOpen,
    locate,
    onReady,
    onClosed,
    create: (canvas, options) => createSecurityScene(canvas, { ...options, onStep: setPassed }),
    onLayout({ names, head }, hovered) {
      names.forEach((name, i) => putAt(nameRefs.current[i], name));
      putAt(tagRef.current, head);
      if (hovered >= 0) putTipAt(tipRef.current, names[hovered]);
    },
    find: (scene, x, y, spare) => scene.spotAt(x, y, spare),
  });
  const { scene, hovered, canHover, failed } = room;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ready = await createServer();
        const first = await ready.issue(PEOPLE[0]);
        if (cancelled) return;
        server.current = ready;
        setToken(first);
      } catch {
        // Without https the browser has no way to sign.
        if (!cancelled) setIsMissing(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Sends what is asked for now, with what has just changed. */
  const send = async (change = {}, newToken = async () => token) => {
    if (!server.current) return;
    turn.current += 1;
    const mine = turn.current;
    const now = { ...asked, ...change };
    setAsked(now);
    const carried = await newToken(server.current);
    const isFitting = await server.current.fits(carried);
    if (mine !== turn.current) return;
    const saved = now.saved === NO_ACCOUNT ? null : now.saved;
    const request = REQUESTS[now.request];
    const next = check({ token: carried, fits: isFitting, saved, request });
    setToken(carried);
    setFits(isFitting);
    setOutcome(next);
    setPassed(scene.current ? 0 : 4);
    scene.current?.send({
      stop: next.stop,
      has: saved ? rankOf(saved) : 0,
      needs: request.needs,
      reply: now.request,
      isForged: !isFitting,
    });
  };
  const pickPerson = (person) => send({ person, saved: PEOPLE[person].role }, (ready) => ready.issue(PEOPLE[person]));
  const change = async (payload) => {
    turn.current += 1;
    const mine = turn.current;
    const next = { ...token, payload };
    setToken(next);
    setOutcome(null);
    setPassed(0);
    const isFitting = await server.current.fits(next);
    if (mine !== turn.current) return;
    setFits(isFitting);
    scene.current?.wait({ isForged: !isFitting, needs: REQUESTS[asked.request].needs });
  };

  const person = PEOPLE[asked.person];
  const isHighest = person.role === "SUPER_ADMIN";
  const forge = () =>
    send({}, async (ready) => {
      const real = await ready.issue(person);
      const payload = isHighest
        ? real.payload.replace(person.email, "someone@example.com")
        : real.payload.replace(`"${person.role}"`, '"SUPER_ADMIN"');
      return { ...real, payload };
    });

  const isDone = outcome && passed >= (outcome.stop || 4);
  const parts = token && partsOf(token);

  return (
    <Room
      room={room}
      id="security"
      title="Security"
      intro="AI Bank checks every request like this. Choose who asks and for what. Then try to get past it."
      help={
        failed
          ? "This browser cannot draw the gates, but the checks work."
          : canHover
            ? "Point at a gate to see what it does, drag to turn the scene."
            : "Tap a gate to see what it does, swipe to turn the scene."
      }
      className="room--security"
      marks={
        <>
          <Names names={SPOTS.map(([name]) => name)} numbered={GATES.length} refs={nameRefs} isHidden={(i) => i === hovered} />
          <span ref={tagRef} className={cn("room__code", outcome?.stop && "is-refused")} hidden={!isDone}>
            <span>{outcome?.code}</span>
          </span>
          <Tip tipRef={tipRef} about={SPOTS[hovered]} />
        </>
      }
    >
      <Choice label="Who asks" options={PEOPLE.map(({ name }) => name)} picked={asked.person} onPick={pickPerson} />
      <Choice label="For what" options={REQUESTS.map(({ name }) => name)} picked={asked.request} onPick={(request) => send({ request })} />
      <div className="request">
        <code>{REQUESTS[asked.request].call}</code>
        <Button variant="accent" size="sm" onClick={() => send()} disabled={!token}>
          <FiSend aria-hidden="true" />
          {outcome ? "Send again" : "Send"}
        </Button>
      </div>

      <div aria-live="polite">
        <Steps
          steps={GATES.map(([name, question], i) => {
            const isPast = outcome && passed > i && i < outcome.steps.length;
            return { name, text: isPast ? outcome.steps[i] : question, isPast, isStop: isPast && outcome.stop === i + 1 };
          })}
        />
        <p className={cn("verdict", isDone && "is-shown", outcome?.stop && "is-refused")}>
          {isDone && (
            <>
              <b>{outcome.code}</b> {outcome.message}
            </>
          )}
        </p>
      </div>

      {isMissing ? (
        <p className="room__intro">This browser only signs tokens over https, so the checks are off here.</p>
      ) : (
        token && (
          <section className="cheat" aria-label="Try to cheat">
            <h3>Try to cheat</h3>
            <p className="jwt" aria-hidden="true">
              {parts.map((part, i) => (
                <span key={i}>{part}</span>
              ))}
            </p>
            <label className="payload">
              <span>
                What the token says. Change any letter.
                <em className={cn(!fits && "is-broken")}>{fits ? "Signature fits" : "Signature no longer fits"}</em>
              </span>
              <textarea
                rows={2}
                value={token.payload}
                spellCheck="false"
                autoCapitalize="off"
                autoComplete="off"
                maxLength={220}
                onChange={(event) => change(event.target.value.replace(/\n/g, ""))}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  send();
                }}
              />
            </label>
            <div className="room__chips">
              <button type="button" onClick={forge}>
                {isHighest ? "Change the name" : "Raise the role"}
              </button>
              <button type="button" onClick={() => send({}, (ready) => ready.issue(person, true))}>
                Use an old one
              </button>
              <button type="button" onClick={() => send({}, (ready) => ready.issue(person))}>
                <FiRotateCcw aria-hidden="true" />
                Sign in again
              </button>
            </div>
            <Choice
              label="Role in the database"
              options={[...Object.values(ROLES), "No account"]}
              picked={[...Object.keys(ROLES), NO_ACCOUNT].indexOf(asked.saved)}
              onPick={(i) => send({ saved: [...Object.keys(ROLES), NO_ACCOUNT][i] })}
            />
          </section>
        )
      )}
    </Room>
  );
}

export default SecurityRoom;
