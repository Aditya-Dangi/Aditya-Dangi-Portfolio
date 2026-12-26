import React, { useEffect, useRef, useState } from "react";
import { cn } from "../../../lib/cn";
import { createFrameLoop } from "../../../lib/frameLoop";
import { easeSharpness, pixelRatioFor, restoreSharpness } from "../../../lib/sharpness";
import { watchTheme } from "../../../lib/theme";
import { useMediaQuery, usePrefersReducedMotion } from "../../../hooks/useMediaQuery";
import "./story.css";

/** Words above the picture instead of beside it. The same query is in story.css. */
const STACKED = "(max-width: 759px), (max-aspect-ratio: 1/1)";
/** How quickly the picture catches up with the scrollbar, per second. */
const FOLLOW = 7;
/** Scrolling has stopped once it has been still for this long. */
const STILL_MS = 300;
/**
 * Pictures are loaded within the first distance and taken down again beyond
 * the second, so only the few around the visitor use memory.
 */
const LOAD_WITHIN = "300% 0px";
const KEEP_WITHIN = "450% 0px";

/**
 * A picture that pins to the screen and is driven by scrolling, with a few
 * words for each part of it. The picture itself comes from `load`:
 *
 *   create(canvas, { stage }) returns
 *     warmUp()                        optional, resolves once it can draw smoothly
 *     resize(w, h, ratio, stacked)
 *     draw(progress, dt, time, pointer)   pointer is [x, y] on the stage, or null
 *     isMoving()                      optional, true while something moves by itself
 *     refreshTheme()
 *     dispose()
 *
 * With reduced motion every step is shown as plain text, or, with
 * `stillPicture`, the first step beside the picture at rest.
 *
 * @param {object} props
 * @param {string} props.label name of the scene for screen readers
 * @param {{ at: number, title: string, text: React.ReactNode, kicker?: string }[]} props.steps
 *   `at` is where the step begins, in fractions of the scroll distance
 * @param {() => Promise<Function>} props.load must keep its identity between renders
 * @param {"h2" | "h3" | "h4"} [props.heading]
 * @param {boolean} [props.isShort] less scrolling from start to end
 */
export function ScrollStory({
  label,
  steps,
  load,
  heading: Heading = "h3",
  stillPicture = false,
  isShort = false,
  children,
}) {
  const ref = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const [step, setStep] = useState(0);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const reduceMotion = usePrefersReducedMotion();
  const canHover = useMediaQuery("(hover: hover) and (pointer: fine)");
  const isStill = reduceMotion || failed;
  const hasPicture = !isStill || (stillPicture && !failed);

  // The drawing code is only worth loading once the visitor is on their way.
  // Getting it ready can hold up the page for a moment, so that happens while
  // they are not scrolling, or at the latest when they are almost here.
  useEffect(() => {
    let timer = 0;
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setNear(true), STILL_MS);
    };
    const stopWaiting = () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", wait);
    };
    const coming = new IntersectionObserver(
      ([entry]) => {
        stopWaiting();
        if (!entry.isIntersecting) return;
        wait();
        window.addEventListener("scroll", wait, { passive: true });
      },
      { rootMargin: LOAD_WITHIN }
    );
    const here = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), {
      rootMargin: "120% 0px",
    });
    const gone = new IntersectionObserver(([entry]) => !entry.isIntersecting && setNear(false), {
      rootMargin: KEEP_WITHIN,
    });
    if (near) gone.observe(ref.current);
    else {
      coming.observe(ref.current);
      here.observe(ref.current);
    }
    return () => {
      stopWaiting();
      coming.disconnect();
      here.disconnect();
      gone.disconnect();
    };
  }, [near]);

  useEffect(() => {
    if (!near || !hasPicture) return undefined;
    const host = ref.current;
    const stage = stageRef.current;
    // A canvas keeps the state of its last scene, so each scene gets its own.
    const canvas = document.createElement("canvas");
    let cancelled = false;
    let cleanup = () => {};

    const start = async () => {
      let scene;
      try {
        const create = await load();
        if (cancelled) return;
        scene = create(canvas, { stage });
        await scene.warmUp?.();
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

      const phone = window.matchMedia("(max-width: 720px)").matches;
      let wanted = 0;
      let progress = 0;
      let time = 0;
      let shown = 0;
      let ratio = 0;
      let stageTop = 0;
      let mouse = null;
      let livelyUntil = 0;

      const draw = (dt) => {
        time += dt * 1000;
        progress += (wanted - progress) * (1 - Math.exp(-dt * FOLLOW));
        if (Math.abs(wanted - progress) < 1e-4) progress = wanted;
        const current = Math.max(0, steps.filter(({ at }) => progress >= at).length - 1);
        if (current !== shown) {
          shown = current;
          setStep(current);
        }
        scene.draw(progress, dt, time, mouse && [mouse[0], mouse[1] - stageTop]);
      };
      const fit = () => {
        const w = stage.clientWidth;
        const h = stage.clientHeight;
        ratio = pixelRatioFor(w, h, phone);
        scene.resize(w, h, ratio, window.matchMedia(STACKED).matches);
        draw(0);
      };
      /** Sharpness is shared, so another scene may have changed it. */
      const refit = () => {
        if (pixelRatioFor(stage.clientWidth, stage.clientHeight, phone) !== ratio) fit();
      };
      const loop = createFrameLoop({
        draw,
        isLively: (now) =>
          progress !== wanted || now < livelyUntil || Boolean(scene.isMoving?.()),
        onStrain: () => {
          easeSharpness();
          refit();
        },
        onFine: (ms) => {
          restoreSharpness(ms);
          refit();
        },
      });

      const onScroll = () => {
        const { top, height } = host.getBoundingClientRect();
        stageTop = stage.getBoundingClientRect().top;
        wanted = isStill ? 0 : Math.min(1, Math.max(0, -top / (height - window.innerHeight)));
      };
      onScroll();
      progress = wanted;
      const resizer = new ResizeObserver(() => {
        onScroll();
        fit();
      });
      resizer.observe(stage);
      const watcher = new IntersectionObserver(([entry]) =>
        loop.setRunning(entry.isIntersecting && !isStill)
      );
      watcher.observe(stage);
      const unwatchTheme = watchTheme(stage, () => {
        scene.refreshTheme();
        draw(0);
      });
      window.addEventListener("scroll", onScroll, { passive: true });

      const onMove = (event) => {
        mouse = [event.clientX, event.clientY];
        livelyUntil = performance.now() + 900;
      };
      const onLeave = () => {
        mouse = null;
      };
      if (canHover && !isStill) {
        stage.addEventListener("pointermove", onMove, { passive: true });
        stage.addEventListener("pointerleave", onLeave);
      }

      cleanup = () => {
        loop.setRunning(false);
        resizer.disconnect();
        watcher.disconnect();
        unwatchTheme();
        window.removeEventListener("scroll", onScroll);
        stage.removeEventListener("pointermove", onMove);
        stage.removeEventListener("pointerleave", onLeave);
        scene.dispose();
        canvas.remove();
      };
    };
    start();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [near, hasPicture, isStill, canHover, load, steps]);

  const visibleSteps = isStill && hasPicture ? steps.slice(0, 1) : steps;

  return (
    <div
      ref={ref}
      className={cn("story", isShort && "story--short", isStill && (hasPicture ? "story--picture" : "story--still"))}
      role="group"
      aria-label={label}
    >
      <div ref={stageRef} className="story__stage">
        {hasPicture && <div ref={canvasRef} className="story__canvas" aria-hidden="true" />}
        <div className="story__steps">
          {visibleSteps.map(({ title, text, kicker }, index) => (
            <div key={title} className={cn("story__step", (isStill || step === index) && "is-on")}>
              {kicker && <p className="story__kicker">{kicker}</p>}
              <Heading className="story__title">{title}</Heading>
              <p className="story__text">{text}</p>
            </div>
          ))}
        </div>
        {!isStill && children}
      </div>
    </div>
  );
}

export default ScrollStory;
