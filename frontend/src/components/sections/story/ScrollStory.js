import React, { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "../../../lib/cn";
import { createFrameLoop } from "../../../lib/frameLoop";
import { nextFrame } from "../../../lib/frames";
import { RETRY_MS, TRIES } from "../../../lib/retry";
import { easeSharpness, pixelRatioFor, restoreSharpness } from "../../../lib/sharpness";
import { shownTheme, watchTheme } from "../../../lib/theme";
import { createTextWarmer, warmFonts } from "../../../lib/warmText";
import { whenQuiet, whenStill } from "../../../lib/whenQuiet";
import { useMediaQuery, usePrefersReducedMotion } from "../../../hooks/useMediaQuery";
import { mix } from "./motion";
import { Kicker } from "./Kicker";
import "./story.css";

/** Words above the picture instead of beside it. The same query is in story.css. */
const STACKED = "(max-aspect-ratio: 6/5)";
/** Beside the words, a picture is drawn for a stage of at least this size and then made smaller. */
const SMALLEST = [1060, 600];
/** How quickly the picture catches up with the scrollbar, per second. */
const FOLLOW = 7;
/** Scrolling has stopped once it has been still for this long. */
const STILL_MS = 300;
/** Pictures drawn ahead, from start to end, before the visitor arrives. */
const REHEARSED = 28;
/** Closer than this many screens it happens while scrolling, too. */
const REHEARSE_WITHIN = 0.7;
/** How long the closing words stay, in screens. The same number is in story.css. */
const CLOSING_SCREENS = 1.1;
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
 *   create(canvas, { stage }) returns, or resolves to
 *     resize(w, h, ratio, stacked)    comes first
 *     warmUp()                        optional, resolves once it can draw smoothly
 *     draw(progress, dt, time, pointer)   pointer is [x, y] on the stage, or null;
 *                                     without `dt` it may leave work for later
 *     isMoving()                      optional, true while something moves by itself
 *     refreshTheme()
 *     dispose()
 *
 * With reduced motion every step is shown as plain text, or, with
 * `stillPicture`, the first step beside the picture at rest.
 *
 * @param {object} props
 * @param {string} props.label name of the scene for screen readers
 * @param {{ at: number, title: string, text: React.ReactNode }[]} props.steps
 *   `at` is where the step begins, in fractions of the scroll distance
 * @param {string} [props.section] part of the page it is in, said on every step
 * @param {string} [props.name] what is being shown, said beside it
 * @param {() => Promise<Function>} props.load must keep its identity between renders
 * @param {"h2" | "h3" | "h4"} [props.heading]
 * @param {boolean} [props.isShort] less scrolling from start to end
 * @param {boolean} [props.isLong] more of it
 * @param {string} [props.meta] a few words after the name on the first step
 * @param {React.ReactNode} [props.lead] below the text of the first step
 * @param {React.ReactNode} [props.closing] a last step, once the picture has finished
 * @param {boolean} [props.isUnder] the scene after this one slides over it
 * @param {boolean} [props.isOver] this one slides over the scene before it
 */
export function ScrollStory({
  label,
  steps,
  load,
  heading: Heading = "h3",
  stillPicture = false,
  section,
  name,
  isShort = false,
  isLong = false,
  meta,
  lead,
  closing,
  isUnder = false,
  isOver = false,
  children,
}) {
  const ref = useRef(null);
  const stageRef = useRef(null);
  const pictureRef = useRef(null);
  const canvasRef = useRef(null);
  const [step, setStep] = useState(0);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const reduceMotion = usePrefersReducedMotion();
  const canHover = useMediaQuery("(hover: hover) and (pointer: fine)");
  const isStill = reduceMotion || failed;
  const hasPicture = !isStill || (stillPicture && !failed);
  const hasClosing = Boolean(closing);
  /** Where each part begins, in pixels scrolled past the top. */
  const measure = useCallback(() => {
    const { top, height } = ref.current.getBoundingClientRect();
    const screen = window.innerHeight;
    const covered = isUnder ? stageRef.current.clientHeight : 0;
    const end = height - screen - covered;
    const run = end - (hasClosing ? CLOSING_SCREENS * screen : 0);
    return { passed: -top, run, end, screen };
  }, [isUnder, hasClosing]);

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

  // Reading the code takes a moment too, so that happens while the page is quiet.
  useEffect(() => {
    if (!hasPicture) return undefined;
    const takeBack = [whenQuiet(load), whenQuiet(warmFonts)];
    return () => takeBack.forEach((stop) => stop());
  }, [hasPicture, load]);

  useEffect(() => {
    if (!near || !hasPicture) return undefined;
    const stage = stageRef.current;
    let cancelled = false;
    let cleanup = () => {};
    let retry = 0;

    const phone = window.matchMedia("(max-width: 720px)").matches;
    /** How large the stage is, and how much smaller than drawn the picture is shown. */
    const readSize = () => {
      const [w, h] = [stage.clientWidth, stage.clientHeight];
      const isStacked = window.matchMedia(STACKED).matches;
      const fit = isStacked ? 1 : Math.min(1, w / SMALLEST[0], h / SMALLEST[1]);
      return [w, h, pixelRatioFor(w, h, phone), isStacked, fit];
    };
    const resizeScene = (scene, [w, h, ratio, isStacked, fit]) => {
      const { style } = pictureRef.current;
      stage.dataset.fit = fit;
      style.width = fit < 1 ? `${100 / fit}%` : "";
      style.height = fit < 1 ? `${100 / fit}%` : "";
      style.transform = fit < 1 ? `scale(${fit})` : "";
      scene.resize(w / fit, h / fit, ratio * fit, isStacked);
    };
    /** Whether the visitor is that many screens away, or closer. */
    const isWithin = (screens) => {
      const { top, bottom } = stage.getBoundingClientRect();
      const screen = window.innerHeight;
      return bottom > -screens * screen && top < screen * (1 + screens);
    };

    const start = async (tries = TRIES) => {
      // A canvas keeps the state of its last scene, so each scene gets its own.
      const canvas = document.createElement("canvas");
      let scene;
      let size = [];
      let theme;
      // One thing in each frame: all of it together would hold up the page.
      try {
        const create = await load();
        await nextFrame();
        if (cancelled) return;
        theme = shownTheme();
        scene = await create(canvas, { stage });
        await nextFrame();
        size = readSize();
        if (!cancelled) resizeScene(scene, size);
        await nextFrame();
        if (!cancelled) await scene.warmUp?.();
        if (!cancelled) {
          canvas.style.opacity = 0;
          canvasRef.current.append(canvas);
        }
        // What is drawn for the first time takes longer: letters in a new size,
        // for one. So all of it is drawn once while it cannot be seen.
        const isOver = () => cancelled || isWithin(0);
        const texts = createTextWarmer(canvas);
        for (let i = isStill ? REHEARSED : 0; i <= REHEARSED && !isOver(); i += 1) {
          texts.draw(() => scene.draw(1 - i / REHEARSED, 0, 0, null));
          await texts.settle(isOver);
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

      let wanted = 0;
      let progress = 0;
      let time = 0;
      let shown = 0;
      let ratio = size[2];
      let stageTop = 0;
      let mouse = null;
      let livelyUntil = 0;
      let isClosing = false;
      let isCovered = false;
      let isVisible = false;

      const draw = (dt) => {
        time += dt * 1000;
        progress += (wanted - progress) * (1 - Math.exp(-dt * FOLLOW));
        if (Math.abs(wanted - progress) < 1e-4) progress = wanted;
        const current = isClosing
          ? steps.length
          : Math.max(0, steps.filter(({ at }) => progress >= at).length - 1);
        if (current !== shown) {
          shown = current;
          setStep(current);
        }
        const fit = size[4];
        scene.draw(progress, dt, time, mouse && [mouse[0] / fit, (mouse[1] - stageTop) / fit]);
        // The next scene is sliding over it: no need to keep drawing this one.
        if (isCovered && progress === wanted) loop.setRunning(false);
      };
      const fit = () => {
        const next = readSize();
        if (next.some((value, i) => value !== size[i])) {
          size = next;
          [, , ratio] = next;
          resizeScene(scene, next);
        }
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
        const { passed, run, end, screen } = measure();
        stageTop = stage.getBoundingClientRect().top;
        wanted = isStill ? 0 : Math.min(1, Math.max(0, passed / run));
        isClosing = hasClosing && !isStill && passed > run + 0.12 * screen;
        isCovered = isUnder && passed > end + 0.1 * screen;
        if (!isCovered) loop.setRunning(isVisible && !isStill);
      };
      onScroll();
      progress = wanted;
      draw(0);
      canvas.style.opacity = "";
      let isFirst = true;
      const resizer = new ResizeObserver(() => {
        onScroll();
        // It always reports once at the start.
        if (isFirst && size[0] === stage.clientWidth && size[1] === stage.clientHeight) isFirst = false;
        else fit();
      });
      resizer.observe(stage);
      const watcher = new IntersectionObserver(([entry]) => {
        isVisible = entry.isIntersecting;
        loop.setRunning(isVisible && !isStill && !isCovered);
      });
      watcher.observe(stage);
      const unwatchTheme = watchTheme(stage, () => {
        scene.refreshTheme();
        draw(0);
      }, theme);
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
      clearTimeout(retry);
      cleanup();
    };
  }, [near, hasPicture, isStill, canHover, load, steps, measure, hasClosing, isUnder]);

  /** Keyboard focus in words that are not showing brings the page to them. */
  const onFocusIn = (index) => {
    if (isStill || step === index) return;
    const { passed, run, end } = measure();
    const to = index === steps.length ? mix(run, end, 0.5) : (steps[index].at + 0.02) * run;
    window.scrollTo({ top: window.scrollY - passed + to, behavior: "smooth" });
  };

  const visibleSteps = isStill && hasPicture ? steps.slice(0, 1) : steps;

  return (
    <div
      ref={ref}
      className={cn(
        "story",
        isShort && "story--short",
        isLong && "story--long",
        hasClosing && "story--closing",
        isUnder && "story--under",
        isOver && "story--over",
        isStill && (hasPicture ? "story--picture" : "story--still"),
        hasClosing && !isStill && step === steps.length && "is-closing"
      )}
      role="group"
      aria-label={label}
    >
      <div ref={stageRef} className="story__stage">
        {/* The pictures and the labels on them, which get smaller together. */}
        <div ref={pictureRef} className="story__picture">
          {hasPicture && <div ref={canvasRef} className="story__canvas" aria-hidden="true" />}
          {!isStill && children}
        </div>
        <div className="story__steps">
          {visibleSteps.map(({ title, text }, index) => (
            <div
              key={title}
              className={cn(
                "story__step",
                index === 0 && lead && "story__step--lead",
                (isStill || step === index) && "is-on"
              )}
              onFocus={() => onFocusIn(index)}
            >
              {section && (index === 0 || !isStill) && (
                <Kicker
                  section={section}
                  name={name}
                  meta={index === 0 ? meta : undefined}
                  isRepeated={index > 0}
                />
              )}
              <Heading className="story__title">{title}</Heading>
              <p className="story__text">{text}</p>
              {index === 0 && lead}
            </div>
          ))}
          {hasClosing && (
            <div
              className={cn(
                "story__step story__step--closing",
                (isStill || step === steps.length) && "is-on"
              )}
              onFocus={() => onFocusIn(steps.length)}
            >
              {closing}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ScrollStory;
