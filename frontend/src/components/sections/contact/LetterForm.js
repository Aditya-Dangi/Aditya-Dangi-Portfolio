import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate } from "framer-motion";
import { FiSend } from "react-icons/fi";
import { profile } from "../../../data/portfolio";
import { usePrefersReducedMotion } from "../../../hooks/useMediaQuery";
import { sendMessage } from "../../../lib/sendMessage";
import { Button } from "../../ui";
import { arriveWithScroll } from "./arrival";
import "./letter.css";

const TOPICS = ["a job", "a project", "something else"];
const EMPTY = { name: "", topic: TOPICS[0], message: "", email: "", trap: "" };

/** How long letter.css takes to seal the letter in, and to take it out again. */
const SEAL_MS = 2350;
const UNSEAL_MS = 1700;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function findErrors({ name, message, email }) {
  const errors = {};
  if (!name.trim()) errors.name = "Please add your name.";
  if (!message.trim()) errors.message = "Please write a message.";
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
    errors.email = "Please add an email address I can reply to.";
  }
  return errors;
}

/** The same letter for the visitor's own email app, if sending fails. */
function mailtoFor({ name, topic, message, email }) {
  const subject = encodeURIComponent(`About ${topic}`);
  const body = encodeURIComponent(`${message}\n\n${name}\n${email}`);
  return `mailto:${profile.email}?subject=${subject}&body=${body}`;
}

/**
 * The contact form as a letter in an open envelope. It comes in as a
 * paper plane that follows the scrollbar; see arrival.js. Sending folds the letter
 * in three, seals it and flies it away; if it cannot be sent it unfolds again
 * with everything still written on it.
 *
 * `stage` runs writing → folding → sent, or folding → unfolding → writing.
 * letter.css does the folding from it; only the flight is drawn from here.
 */
export function LetterForm() {
  const mailRef = useRef(null);
  const sceneRef = useRef(null);
  const paperRef = useRef(null);
  const envelopeRef = useRef(null);
  const foldRefs = useRef([]);
  const trailRef = useRef(null);
  const sentRef = useRef(null);
  const alertRef = useRef(null);
  const mounted = useRef(true);
  const flight = useRef(null);
  const reduceMotion = usePrefersReducedMotion();
  const [letter, setLetter] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState("writing");
  const [receipt, setReceipt] = useState(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      flight.current?.stop();
    };
  }, []);

  useLayoutEffect(() => {
    const track = mailRef.current.closest(".contact-track");
    if (reduceMotion || !track) return undefined;
    return arriveWithScroll({
      track,
      mail: mailRef.current,
      scene: sceneRef.current,
      paper: paperRef.current,
      envelope: envelopeRef.current,
    });
  }, [reduceMotion]);

  useEffect(() => {
    if (stage === "sent") sentRef.current.focus({ preventScroll: true });
  }, [stage]);
  useEffect(() => {
    if (failed) alertRef.current.focus({ preventScroll: true });
  }, [failed]);

  const write = (event) => {
    const { name, value } = event.target;
    setLetter((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors(({ [name]: _, ...rest }) => rest);
  };

  /** Copy the written page onto the three panels that fold. */
  const prepareFold = () => {
    const paper = paperRef.current;
    const envelope = envelopeRef.current;
    const third = paper.offsetHeight / 3;
    const fit = Math.min(1, (envelope.offsetHeight * 0.86) / third);
    const drop = envelope.offsetTop + envelope.offsetHeight * 0.53 - (paper.offsetTop + third * 1.5);
    const { style } = sceneRef.current;
    style.setProperty("--third", `${third}px`);
    style.setProperty("--fit", fit);
    style.setProperty("--drop", `${drop}px`);
    foldRefs.current.forEach((panel) => {
      const copy = paper.cloneNode(true);
      copy.removeAttribute("id");
      copy.querySelectorAll("[id], [name]").forEach((node) => {
        node.removeAttribute("id");
        node.removeAttribute("name");
      });
      panel.replaceChildren(copy);
    });
  };

  /** Up, once around, and off the right side of the page. */
  const fly = () => {
    const mail = mailRef.current;
    const envelope = envelopeRef.current;
    const [w, h] = [mail.clientWidth, mail.clientHeight];
    const x0 = w / 2;
    const y0 = envelope.offsetTop + envelope.offsetHeight / 2;
    const outX = document.documentElement.clientWidth - mail.getBoundingClientRect().left + w * 0.3;
    const at = (x, y) => `${(x0 + x * w).toFixed(1)} ${(y0 + y * h).toFixed(1)}`;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute(
      "d",
      `M${at(0, 0)}C${at(-0.3, 0.02)} ${at(-0.44, -0.3)} ${at(-0.16, -0.42)}` +
        `S${at(0.3, -0.24)} ${at(0.1, -0.16)}S${at(-0.14, -0.62)} ${outX.toFixed(1)} ${(y0 - h * 0.74).toFixed(1)}`
    );
    const length = path.getTotalLength();
    const steps = 160;
    const points = Array.from({ length: steps + 1 }, (_, index) =>
      path.getPointAtLength((length * index) / steps)
    );
    const { style } = sceneRef.current;
    style.transformOrigin = `${x0}px ${y0}px`;
    flight.current = animate(0, 1, {
      duration: 2.1,
      ease: [0.45, 0, 0.7, 0.9],
      onUpdate: (t) => {
        const exact = t * steps;
        const index = Math.min(steps - 1, Math.floor(exact));
        const [from, to] = [points[index], points[index + 1]];
        const x = from.x + (to.x - from.x) * (exact - index);
        const y = from.y + (to.y - from.y) * (exact - index);
        const lean = clamp(((to.x - from.x) * steps) / length, -1, 1) * 16;
        const scale = 1 - 0.7 * (1 - (1 - clamp(t / 0.45, 0, 1)) ** 2);
        style.transform = `translate(${x - x0}px, ${y - y0}px) rotate(${lean}deg) scale(${scale})`;
        trailRef.current?.setAttribute(
          "points",
          points.slice(0, index + 1).map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ")
        );
      },
    });
    return flight.current;
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    if (stage !== "writing") return;
    const found = findErrors(letter);
    setErrors(found);
    setFailed(false);
    const first = ["name", "message", "email"].find((field) => found[field]);
    if (first) {
      document.getElementById(`letter-${first}`).focus();
      return;
    }

    if (!reduceMotion) prepareFold();
    setStage("folding");
    const [result] = await Promise.all([
      sendMessage(letter).catch(() => null),
      reduceMotion ? null : wait(SEAL_MS),
    ]);
    if (!mounted.current) return;

    if (!result) {
      if (!reduceMotion) {
        setStage("unfolding");
        await wait(UNSEAL_MS);
        if (!mounted.current) return;
      }
      setStage("writing");
      setFailed(true);
      return;
    }
    if (!reduceMotion) await fly();
    if (!mounted.current) return;
    setReceipt({ ...result, name: letter.name.trim(), email: letter.email.trim() });
    setStage("sent");
  };

  const writeAnother = () => {
    sceneRef.current.style.transform = "";
    trailRef.current.setAttribute("points", "");
    setLetter((current) => ({ ...current, message: "" }));
    setStage("writing");
  };

  const describe = (field) =>
    errors[field] ? { "aria-invalid": true, "aria-describedby": `letter-${field}-error` } : {};
  const errorFor = (field) =>
    errors[field] && (
      <span className="letter__error" id={`letter-${field}-error`}>
        {errors[field]}
      </span>
    );

  return (
    <div
      id="letter"
      className="mail"
      data-stage={stage}
      ref={mailRef}
    >
      <svg className="mail__trail" aria-hidden="true">
        <polyline ref={trailRef} />
      </svg>

      <form className="mail__scene" ref={sceneRef} onSubmit={onSubmit} noValidate aria-label="Write to me">
        <div className="mail__back" aria-hidden="true" />
        <div className="mail__flap" aria-hidden="true" />

        <div className="letter" ref={paperRef}>
          <p className="letter__greeting">Hi Aditya,</p>

          <div className="letter__line">
            <label htmlFor="letter-name">My name is</label>{" "}
            <input
              id="letter-name"
              name="name"
              autoComplete="name"
              placeholder="your name"
              maxLength={80}
              value={letter.name}
              onChange={write}
              {...describe("name")}
            />
            {errorFor("name")}
          </div>

          <fieldset className="letter__line letter__topics">
            <legend>I’m writing about</legend>
            {TOPICS.map((topic) => (
              <label key={topic} className="letter__topic">
                <input
                  type="radio"
                  name="topic"
                  value={topic}
                  checked={letter.topic === topic}
                  onChange={write}
                />
                <span>{topic}</span>
              </label>
            ))}
          </fieldset>

          <div className="letter__message">
            <label className="sr-only" htmlFor="letter-message">
              Your message
            </label>
            <textarea
              id="letter-message"
              name="message"
              rows={5}
              placeholder="Tell me a little about it."
              maxLength={4000}
              value={letter.message}
              onChange={write}
              {...describe("message")}
            />
            {errorFor("message")}
          </div>

          <div className="letter__line">
            <label htmlFor="letter-email">You can reply to me at</label>{" "}
            <input
              id="letter-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              maxLength={160}
              value={letter.email}
              onChange={write}
              {...describe("email")}
            />
            {errorFor("email")}
          </div>

          {failed && (
            <p className="letter__failed" role="alert" tabIndex={-1} ref={alertRef}>
              That did not send, but your letter is still here. Try again, or{" "}
              <a href={mailtoFor(letter)}>send it from your email app</a>.
            </p>
          )}

          {/* Only bots fill this in. */}
          <input
            className="letter__trap"
            name="trap"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={letter.trap}
            onChange={write}
          />
        </div>

        <div className="fold" aria-hidden="true">
          {["middle", "bottom", "top"].map((part, index) => (
            <div key={part} className={`fold__panel fold__panel--${part}`}>
              <div
                className="fold__copy"
                ref={(node) => {
                  foldRefs.current[index] = node;
                }}
              />
            </div>
          ))}
        </div>

        <div className="mail__pocket" ref={envelopeRef}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path className="mail__side" d="M0 0L50 34L100 0V100H0Z" />
            <path className="mail__bottom" d="M0 100L46 37Q50 32 54 37L100 100Z" />
          </svg>
          <Button type="submit" size="lg" className="mail__send">
            <FiSend aria-hidden="true" />
            Send letter
          </Button>
        </div>

        <div className="mail__seal" aria-hidden="true">
          <img src={`${process.env.PUBLIC_URL}/favicon.svg`} alt="" width="40" height="40" />
        </div>
      </form>

      <div className="mail__sent" aria-live="polite">
        {stage === "sent" && (
          <>
            <h3 tabIndex={-1} ref={sentRef}>
              {receipt.isTest ? "Test letter, not sent" : "Your letter is on its way"}
            </h3>
            <p>
              {receipt.isTest
                ? "This is the local copy of the site, so nothing left this computer."
                : `Thanks, ${receipt.name}. I’ll reply to ${receipt.email}.`}
            </p>
            <Button variant="secondary" size="lg" onClick={writeAnother}>
              Write another
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export default LetterForm;
