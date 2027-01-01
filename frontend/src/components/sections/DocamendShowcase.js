import React, { useEffect, useRef, useState } from "react";
import {
  FiArrowDown,
  FiArrowUp,
  FiArrowUpRight,
  FiCheck,
  FiCheckCircle,
  FiFileText,
  FiX,
} from "react-icons/fi";
import logo from "../../assets/docamend.svg";
import { flagship } from "../../data/portfolio";
import { cn } from "../../lib/cn";
import { nextFrame } from "../../lib/frames";
import { RETRY_MS, TRIES } from "../../lib/retry";
import { shownTheme, watchTheme } from "../../lib/theme";
import { whenQuiet, whenStill } from "../../lib/whenQuiet";
import { useMediaQuery, usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { BEAT, CHANGES, CLAIMS, MARK, MATCH, SEND, STEPS, TYPE } from "./docamend/timeline";
import { Kicker } from "./story/Kicker";
import "./docamend/docamend.css";

const RENT_QUESTION = "How much is my rent, and when is it due?";
const COMPARE_QUESTION = "How much more will I pay each month?";
const CHANGED = [
  { name: "Rent", from: "₹18,000", to: "₹19,800" },
  { name: "Deposit back in", from: "30 days", to: "60 days" },
  { name: "Notice", from: "One month", to: "Two months" },
  { name: "Maintenance", to: "₹2,500, new" },
];
const CLAIMED = [
  { text: "The deposit comes back in 30 days.", isTrue: false },
  { text: "Structural repairs are the Owner’s job.", isTrue: true },
  { text: "Notice is two months.", isTrue: true },
];
/** The closest passages, best first, as the scene brings them forward. */
const MATCHES = ["Rent", "Maintenance", "Security deposit"];
const THREADS = [
  ...MATCHES.map((_, i) => ({ id: `match${i}`, kind: "match" })),
  { id: "proof", kind: "proof" },
  ...[0, 1, 2].map((i) => ({ id: `change${i}`, kind: "change" })),
  ...CLAIMED.map(({ isTrue }, i) => ({ id: `claim${i}`, kind: isTrue ? "new" : "old" })),
];

const load = () => import("./docamend/scene");
/** Pictures drawn ahead, from start to end, before the visitor arrives. */
const REHEARSED = 28;
/** Closer than this many screens it happens while scrolling, too. */
const REHEARSE_WITHIN = 0.7;

const stepAt = (progress) => STEPS.filter(({ from }) => progress >= from).length - 1;

/** What is said word for word as the visitor scrolls, starting at `from`. */
function Spoken({ children, from }) {
  return children.split(" ").map((word, i) => (
    <React.Fragment key={i}>
      <span data-at={(from + i * 0.0022).toFixed(4)}>{word}</span>{" "}
    </React.Fragment>
  ));
}

/**
 * Docamend's place at the top of the projects: a scene the visitor drives by
 * scrolling. It pins to the screen while loose pages become a document, the
 * question flies into it, and the answer is tied to the line that proves it.
 */
export function DocamendShowcase() {
  const ref = useRef(null);
  const canvasRef = useRef(null);
  const typedRef = useRef(null);
  const threadRefs = useRef({});
  const cardRefs = useRef({});
  const tagRefs = useRef([]);
  const sendRef = useRef(null);
  const [step, setStep] = useState(0);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const reduceMotion = usePrefersReducedMotion();
  const canHover = useMediaQuery("(hover: hover) and (pointer: fine)");
  const isStill = reduceMotion || failed;

  useEffect(() => (isStill ? undefined : whenQuiet(load)), [isStill]);

  // The picture is only worth making once the visitor is on their way here.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "220% 0px" }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!near || isStill) return undefined;
    const host = ref.current;
    const stage = canvasRef.current.parentElement;
    let scene;
    let cancelled = false;
    let retry = 0;
    let cleanup = () => {};
    let typed = "";
    // What appears at its own moment within a step, in the order it does.
    const timed = [...stage.querySelectorAll("[data-at]")]
      .map((element) => ({ element, at: Number(element.dataset.at) }))
      .sort((a, b) => a.at - b.at);
    let appeared = 0;

    // Written straight to the DOM: this runs on every frame.
    const onLayout = ({ progress, threads, tags }) => {
      setStep(stepAt(progress));
      while (appeared < timed.length && timed[appeared].at <= progress) {
        timed[appeared].element.classList.add("is-shown");
        appeared += 1;
      }
      while (appeared > 0 && timed[appeared - 1].at > progress) {
        appeared -= 1;
        timed[appeared].element.classList.remove("is-shown");
      }

      // Sent, the question leaves the box and flies into the picture.
      const isSent = progress > SEND;
      const share = (progress - TYPE[0]) / (TYPE[1] - TYPE[0]);
      const count = isSent ? 0 : Math.round(share * RENT_QUESTION.length);
      const text = RENT_QUESTION.slice(0, Math.max(0, count));
      if (text !== typed) typedRef.current.textContent = text;
      typed = text;
      sendRef.current.classList.toggle("is-sent", isSent);

      tagRefs.current.forEach((tag, i) => {
        tag.style.opacity = tags[i] ? tags[i][2] : 0;
        if (tags[i]) tag.style.transform = `translate(${tags[i][0]}px, ${tags[i][1] - 4}px) translateY(-100%)`;
      });
      Object.entries(threadRefs.current).forEach(([id, path]) => {
        const thread = threads[id];
        if (!path) return;
        if (!thread) {
          path.style.opacity = 0;
          return;
        }
        const [toX, toY] = thread.to;
        let [fromX, fromY] = thread.from ?? [0, 0];
        let isBeside = !id.startsWith("match");
        if (!thread.from) {
          const bounds = stage.getBoundingClientRect();
          const card = cardRefs.current[id].getBoundingClientRect();
          const above = cardRefs.current[id].closest(".docamend__step").getBoundingClientRect().top - 10;
          isBeside = toX > card.right - bounds.left && toY > above - bounds.top;
          fromX = (isBeside ? card.right : card.left + card.width / 2) - bounds.left;
          // With the page above the text, start over the heading, not across it.
          fromY = (isBeside ? card.top + card.height / 2 : above) - bounds.top;
        }
        // From below, these lines would run across the page's text.
        path.style.opacity = isBeside || !/^(claim|proof)/.test(id) ? 1 : 0;
        const bend = isBeside ? (toX - fromX) * 0.5 : 0;
        const rise = isBeside ? 0 : (toY - fromY) * 0.5;
        path.setAttribute(
          "d",
          `M${fromX} ${fromY}C${fromX + bend} ${fromY + rise} ${toX - bend} ${toY - rise} ${toX} ${toY}`
        );
        path.style.strokeDashoffset = 1 - thread.amount;
      });
    };
    const findSend = () => {
      const bounds = stage.getBoundingClientRect();
      const { left, top, width, height } = sendRef.current.getBoundingClientRect();
      return [left + width / 2 - bounds.left, top + height / 2 - bounds.top];
    };

    /** Whether the visitor is that many screens away, or closer. */
    const isWithin = (screens) => {
      const { top, bottom } = stage.getBoundingClientRect();
      const screen = window.innerHeight;
      return bottom > -screens * screen && top < screen * (1 + screens);
    };
    let theme;
    const start = async (tries = TRIES) => {
      // A canvas keeps the state of its last scene, so each scene gets its own.
      const canvas = document.createElement("canvas");
      try {
        const { createDocamendScene } = await load();
        await nextFrame();
        if (cancelled) return;
        theme = shownTheme();
        scene = await createDocamendScene(canvas, {
          stage,
          light: window.matchMedia("(max-width: 720px)").matches,
          findSend,
          onLayout,
        });
        await scene.warmUp();
        if (!cancelled) scene.resize(stage.clientWidth, stage.clientHeight, true);
        await nextFrame();
        if (!cancelled) {
          canvas.style.opacity = 0;
          canvasRef.current.append(canvas);
        }
        // All of it is drawn once before it can be seen: the first time takes longer.
        for (let i = 0; i <= REHEARSED && !cancelled && !isWithin(0); i += 1) {
          scene.rehearse(1 - i / REHEARSED);
          await whenStill(() => isWithin(REHEARSE_WITHIN));
        }
      } catch {
        canvas.remove();
        if (cancelled) return;
        // The graphics card may be busy, or the network gone for a moment.
        if (tries > 1) {
          retry = setTimeout(start, RETRY_MS, tries - 1);
          return;
        }
        // No WebGL, or the chunk failed to load: show the steps as plain text.
        setFailed(true);
        return;
      }
      // Left while it was getting ready.
      if (cancelled) {
        scene.dispose();
        canvas.remove();
        return;
      }

      let passed = 0;
      const onScroll = () => {
        const { top, bottom, height } = host.getBoundingClientRect();
        const screen = window.innerHeight;
        passed = -top / (height - screen);
        scene.setProgress(passed);
        // The panel opens to the full width as it arrives and closes as it leaves.
        const open = Math.min(1, Math.max(0, Math.min(screen - top, bottom) / screen));
        const left = 1 - open;
        // On the stage itself: a property for all of it would style all of it again.
        stage.style.clipPath =
          left > 0 ? `inset(0 ${(left * 5).toFixed(2)}vw round ${(left * 40).toFixed(1)}px)` : "none";
      };
      const resizer = new ResizeObserver(() => {
        scene.resize(stage.clientWidth, stage.clientHeight);
        onScroll();
      });
      resizer.observe(stage);
      onScroll();
      scene.rehearse(passed);
      canvas.style.opacity = "";
      const watcher = new IntersectionObserver(([entry]) => scene.setRunning(entry.isIntersecting));
      watcher.observe(stage);
      const unwatchTheme = watchTheme(stage, scene.refreshTheme, theme);
      window.addEventListener("scroll", onScroll, { passive: true });

      const onMove = (event) =>
        scene.setLean(
          (event.clientX / window.innerWidth) * 2 - 1,
          (event.clientY / window.innerHeight) * 2 - 1
        );
      const onLeave = () => scene.setLean(0, 0, false);
      if (canHover) {
        stage.addEventListener("pointermove", onMove, { passive: true });
        stage.addEventListener("pointerleave", onLeave);
      }

      cleanup = () => {
        resizer.disconnect();
        watcher.disconnect();
        unwatchTheme();
        window.removeEventListener("scroll", onScroll);
        stage.removeEventListener("pointermove", onMove);
        stage.removeEventListener("pointerleave", onLeave);
        scene.dispose();
        canvas.remove();
        stage.style.clipPath = "";
      };
    };
    start();

    return () => {
      cancelled = true;
      clearTimeout(retry);
      cleanup();
    };
  }, [near, isStill, canHover]);

  const goTo = (index) => {
    const { top, height } = ref.current.getBoundingClientRect();
    window.scrollTo({
      top: window.scrollY + top + STEPS[index].rest * (height - window.innerHeight),
      behavior: "smooth",
    });
  };

  const setCard = (id) => (node) => {
    cardRefs.current[id] = node;
  };
  const panel = (index, className) => ({
    className: cn("docamend__step", className, (isStill || step === index) && "is-active"),
    // Every step stays readable to screen readers; the page follows their focus.
    onFocus: () => {
      if (!isStill && step !== index) goTo(index);
    },
  });

  return (
    <article
      ref={ref}
      className={cn("docamend", isStill && "docamend--still")}
      aria-labelledby="docamend-title"
    >
      <div className="docamend__stage">
        {!isStill && (
          <>
            <div ref={canvasRef} className="docamend__canvas" aria-hidden="true" />
            <svg className="docamend__threads" aria-hidden="true">
              {THREADS.map(({ id, kind }) => (
                <path
                  key={id}
                  ref={(node) => {
                    threadRefs.current[id] = node;
                  }}
                  className={`docamend__thread docamend__thread--${kind}`}
                  pathLength="1"
                />
              ))}
            </svg>
            {MATCHES.map((name, i) => (
              <p
                key={name}
                ref={(node) => {
                  if (node) tagRefs.current[i] = node;
                }}
                className="docamend__tag"
                aria-hidden="true"
              >
                <b>{i + 1}</b>
                {name}
              </p>
            ))}
          </>
        )}

        <div className="docamend__steps">
          <div {...panel(0, "docamend__step--title")}>
            <p className="docamend__live">
              <span aria-hidden="true" />
              {flagship.label}
            </p>
            <h3 id="docamend-title" className="docamend__name">
              <img src={logo} alt="" width="512" height="512" />
              {flagship.title}
            </h3>
            <p className="docamend__pitch">{flagship.pitch}</p>
            <div className="docamend__actions">
              <VisitLink />
              {!isStill && (
                <button type="button" className="docamend__button" onClick={() => goTo(1)}>
                  See how it works
                  <FiArrowDown aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div {...panel(1)}>
            <Kicker section="Projects" name={flagship.title} isRepeated />
            <h4>Ask in plain words</h4>
            <p>Give it a contract, a policy or a scan. Then ask, the way you would ask a person.</p>
            <div className="docamend__prompt">
              <p className="docamend__file">
                <FiFileText aria-hidden="true" />
                Rent agreement 2026.pdf
              </p>
              <p className="docamend__typed">
                <span className="sr-only">{RENT_QUESTION}</span>
                <span ref={typedRef} aria-hidden="true">
                  {isStill ? RENT_QUESTION : ""}
                </span>
                <i aria-hidden="true" />
              </p>
              <div className="docamend__tools" aria-hidden="true">
                {["Fast", "Quality", "Max"].map((mode) => (
                  <span key={mode} className={cn(mode === "Quality" && "is-picked")}>
                    {mode}
                  </span>
                ))}
                <span ref={sendRef} className="docamend__send">
                  <FiArrowUp />
                </span>
              </div>
            </div>
          </div>

          <div {...panel(2)}>
            <Kicker section="Projects" name={flagship.title} isRepeated />
            <h4>It finds the right passage</h4>
            <p>
              Every passage has a place by what it means. Docamend looks near your question, and for
              its exact words too, so the model reads what matters instead of guessing.
            </p>
            <ul className="docamend__ways">
              <li data-at={(MATCH[0] - 0.026).toFixed(4)}>By meaning</li>
              <li data-at={(MATCH[0] - 0.004).toFixed(4)}>By keyword</li>
            </ul>
          </div>

          <div {...panel(3)}>
            <Kicker section="Projects" name={flagship.title} isRepeated />
            <h4>The answer shows its proof</h4>
            <p>Quotes are looked up in the document itself. One click opens the exact line.</p>
            <div className="docamend__answer">
              <p className="docamend__question">{RENT_QUESTION}</p>
              <p>
                <Spoken from={MARK[0] - 0.012}>₹19,800 a month, due on or before the 1st.</Spoken>
              </p>
              <p className="docamend__sources">
                <span ref={setCard("proof")} className="docamend__pill" data-at={MARK[1]}>
                  <b>1</b>
                  Clause 4, page 1
                </span>
                <span className="docamend__checked" data-at={(MARK[1] + 0.012).toFixed(4)}>
                  <FiCheckCircle aria-hidden="true" />
                  Matches word for word
                </span>
              </p>
            </div>
          </div>

          <div {...panel(4)}>
            <Kicker section="Projects" name={flagship.title} isRepeated />
            <h4>It catches what changed</h4>
            <p>Give it last year&rsquo;s version too, and it marks every changed clause on both.</p>
            <div className="docamend__answer">
              <p className="docamend__question">{COMPARE_QUESTION}</p>
              <p>₹4,300 more.</p>
              <dl className="docamend__changes">
                {CHANGED.map(({ name, from, to }, i) => (
                  <div key={name} data-at={(CHANGES[i] + BEAT * 0.5).toFixed(4)}>
                    <dt>{name}</dt>
                    <dd>
                      {from && (
                        <>
                          <del>{from}</del>{" "}
                        </>
                      )}
                      <ins>{to}</ins>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <div {...panel(5)}>
            <Kicker section="Projects" name={flagship.title} isRepeated />
            <h4>It checks what others say</h4>
            <p>Paste a claim about the document. Each one is held against the text.</p>
            <ul className="docamend__claims">
              {CLAIMED.map(({ text, isTrue }, i) => (
                <li key={text} ref={setCard(`claim${i}`)}>
                  {text}
                  <span
                    className={cn("docamend__verdict", !isTrue && "is-false")}
                    data-at={(CLAIMS[i] + BEAT * 0.6).toFixed(4)}
                  >
                    {isTrue ? <FiCheck aria-hidden="true" /> : <FiX aria-hidden="true" />}
                    {isTrue ? "Supported" : "Contradicted"}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div {...panel(6, "docamend__step--end")}>
            <Kicker section="Projects" name={flagship.title} isRepeated />
            <h4>Built from the first line to the live server</h4>
            <dl className="docamend__facts">
              {flagship.facts.map(({ name, text }) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
            <div className="docamend__actions">
              <VisitLink />
            </div>
          </div>
        </div>

        {!isStill && (
          <ol className="docamend__rail" aria-label="Steps of the Docamend tour">
            {STEPS.map(({ name }, index) => (
              <li key={name}>
                <button
                  type="button"
                  className={cn(step === index && "is-active")}
                  aria-label={name}
                  aria-current={step === index ? "step" : undefined}
                  onClick={() => goTo(index)}
                />
              </li>
            ))}
          </ol>
        )}
      </div>
    </article>
  );
}

function VisitLink() {
  return (
    <a
      className="docamend__button docamend__button--primary"
      href={flagship.href}
      target="_blank"
      rel="noreferrer"
    >
      Open docamend.com
      <FiArrowUpRight aria-hidden="true" />
    </a>
  );
}

export default DocamendShowcase;
