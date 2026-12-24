import React, { useEffect, useRef, useState } from "react";
import { FiArrowDown, FiArrowUp, FiArrowUpRight, FiFileText } from "react-icons/fi";
import logo from "../../assets/docamend.svg";
import { flagship } from "../../data/portfolio";
import { cn } from "../../lib/cn";
import { useMediaQuery, usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import "./docamend/docamend.css";

/** Where each step begins, in fractions of the scene's scroll distance. */
const STARTS = [0, 0.14, 0.32, 0.53, 0.7, 0.87];
const NAMES = ["Docamend", "Ask", "Search", "Proof", "Compare", "How it is built"];
const RENT_QUESTION = "How much is my rent, and when is it due?";
const COMPARE_QUESTION = "How much more will I pay each month?";

const stepAt = (progress) => STARTS.filter((start) => progress >= start).length - 1;

/**
 * Docamend's place at the top of the projects: a scene the visitor drives by
 * scrolling. It pins to the screen while loose pages become a document, the
 * document gets searched, and the answer is tied to the line that proves it.
 * It keeps Docamend's own colours in every theme.
 */
export function DocamendShowcase() {
  const ref = useRef(null);
  const canvasRef = useRef(null);
  const typedRef = useRef(null);
  const threadRefs = useRef({});
  const pillRefs = useRef({});
  const [step, setStep] = useState(0);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const reduceMotion = usePrefersReducedMotion();
  const canHover = useMediaQuery("(hover: hover) and (pointer: fine)");
  const isStill = reduceMotion || failed;

  // The 3D code is only worth loading once the visitor is on their way here.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "120% 0px" }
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
    // A canvas keeps the state of its last scene, so each scene gets its own.
    const canvas = document.createElement("canvas");
    let cleanup = () => {};
    let typed = "";

    // Written straight to the DOM: this runs on every frame.
    const onLayout = ({ progress, threads, drawn }) => {
      setStep(stepAt(progress));

      const count = Math.round(((progress - 0.15) / 0.12) * RENT_QUESTION.length);
      const text = RENT_QUESTION.slice(0, Math.max(0, count));
      if (text !== typed) typedRef.current.textContent = text;
      typed = text;

      const bounds = stage.getBoundingClientRect();
      Object.entries(threadRefs.current).forEach(([id, path]) => {
        const amount = drawn[id];
        if (!path) return;
        path.style.opacity = amount > 0.001 ? 1 : 0;
        if (amount <= 0.001) return;
        const [toX, toY] = threads[id === "proof" ? "new" : id];
        let [fromX, fromY] = threads.oldEnd;
        let isBeside = true;
        // The change itself is tied old to new; the rest starts at the answer.
        if (id !== "new") {
          const pill = pillRefs.current[id].getBoundingClientRect();
          isBeside = toX > pill.right - bounds.left;
          fromX = (isBeside ? pill.right : pill.left + pill.width / 2) - bounds.left;
          // With the page above the text, start over the heading, not across it.
          const above = pillRefs.current[id].closest(".docamend__step").getBoundingClientRect().top - 10;
          fromY = (isBeside ? pill.top + pill.height / 2 : above) - bounds.top;
        }
        const bend = isBeside ? (toX - fromX) * 0.5 : 0;
        const rise = isBeside ? 0 : (toY - fromY) * 0.5;
        path.setAttribute(
          "d",
          `M${fromX} ${fromY}C${fromX + bend} ${fromY + rise} ${toX - bend} ${toY - rise} ${toX} ${toY}`
        );
        path.style.strokeDashoffset = 1 - amount;
      });
    };

    const start = async () => {
      try {
        const { createDocamendScene } = await import("./docamend/scene");
        if (cancelled) return;
        scene = createDocamendScene(canvas, {
          stage,
          light: window.matchMedia("(max-width: 720px)").matches,
          onLayout,
        });
        await scene.warmUp();
      } catch {
        // No WebGL, or the chunk failed to load: show the steps as plain text.
        if (!cancelled) setFailed(true);
        return;
      }
      // Left while it was getting ready.
      if (cancelled) {
        scene.dispose();
        return;
      }

      canvasRef.current.append(canvas);

      const onScroll = () => {
        const { top, bottom, height } = host.getBoundingClientRect();
        const screen = window.innerHeight;
        scene.setProgress(-top / (height - screen));
        // The panel opens to the full width as it arrives and closes as it leaves.
        const open = Math.min(1, Math.max(0, Math.min(screen - top, bottom) / screen));
        host.style.setProperty("--open", open.toFixed(3));
      };
      const resizer = new ResizeObserver(() => {
        scene.resize(stage.clientWidth, stage.clientHeight);
        onScroll();
      });
      resizer.observe(stage);
      const watcher = new IntersectionObserver(([entry]) => scene.setRunning(entry.isIntersecting));
      watcher.observe(stage);
      const theme = new MutationObserver(() => scene.refreshTheme());
      theme.observe(document.documentElement, { attributeFilter: ["data-theme"] });
      window.addEventListener("scroll", onScroll, { passive: true });

      const onMove = (event) =>
        scene.setLean(
          (event.clientX / window.innerWidth) * 2 - 1,
          (event.clientY / window.innerHeight) * 2 - 1
        );
      if (canHover) stage.addEventListener("pointermove", onMove, { passive: true });

      cleanup = () => {
        resizer.disconnect();
        watcher.disconnect();
        theme.disconnect();
        window.removeEventListener("scroll", onScroll);
        stage.removeEventListener("pointermove", onMove);
        scene.dispose();
        canvas.remove();
      };
    };
    start();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [near, isStill, canHover]);

  const goTo = (index) => {
    const { top, height } = ref.current.getBoundingClientRect();
    const end = STARTS[index + 1] ?? 1.04;
    // The first step is at rest at its start; the others near their end.
    const progress = index === 0 ? 0 : STARTS[index] + (end - STARTS[index]) * 0.75;
    window.scrollTo({
      top: window.scrollY + top + progress * (height - window.innerHeight),
      behavior: "smooth",
    });
  };

  const setPill = (id) => (node) => {
    pillRefs.current[id] = node;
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
      style={{ "--open": 0 }}
    >
      <div className="docamend__stage">
        {!isStill && (
          <>
            <div ref={canvasRef} className="docamend__canvas" aria-hidden="true" />
            <svg className="docamend__threads" aria-hidden="true">
              {["proof", "old", "new"].map((id) => (
                <path
                  key={id}
                  ref={(node) => {
                    threadRefs.current[id] = node;
                  }}
                  className={`docamend__thread docamend__thread--${id}`}
                  pathLength="1"
                />
              ))}
            </svg>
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
              <span className="docamend__send" aria-hidden="true">
                <FiArrowUp />
              </span>
            </div>
          </div>

          <div {...panel(2)}>
            <h4>It finds the right page</h4>
            <p>
              Docamend searches the document by meaning and by keyword, so the model reads the
              passages that matter instead of guessing.
            </p>
          </div>

          <div {...panel(3)}>
            <h4>The answer shows its proof</h4>
            <p>Quotes are looked up in the document itself. One click opens the exact line.</p>
            <div className="docamend__answer">
              <p className="docamend__question">{RENT_QUESTION}</p>
              <p>₹19,800 a month, due on or before the 1st.</p>
              <span ref={setPill("proof")} className="docamend__pill docamend__pill--proof">
                Clause 4, page 1
              </span>
            </div>
          </div>

          <div {...panel(4)}>
            <h4>It catches what changed</h4>
            <p>Give it last year&rsquo;s version too, and it marks every changed clause on both.</p>
            <div className="docamend__answer">
              <p className="docamend__question">{COMPARE_QUESTION}</p>
              <p>₹4,300 more. Rent rises by ₹1,800, and a ₹2,500 maintenance charge is new.</p>
              <span ref={setPill("old")} className="docamend__pill docamend__pill--old">
                Old, clause 4
              </span>
              <span className="docamend__pill docamend__pill--new">
                New, clause 4
              </span>
            </div>
          </div>

          <div {...panel(5, "docamend__step--end")}>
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
            {NAMES.map((name, index) => (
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
