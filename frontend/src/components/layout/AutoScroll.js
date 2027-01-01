import React, { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { FiPause, FiPlay } from "react-icons/fi";
import { cn } from "../../lib/cn";
import { createAutoScroll } from "../../lib/autoScroll";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";

/** Its name shows until this much of a screen has been scrolled. */
const NAMED_FOR = 0.4;
/** From here on the page is over, and only the way back up is left. */
const END = 0.985;
/** Scenes that leave room for the button in their corner. */
const ROOMY = ".story, .docamend";
/** The top and the bottom edge of the screen. */
const EDGES = ["0px 0px -99% 0px", "-99% 0px 0px 0px"];
/** Each press on the speed goes on to the next of these. */
const SPEEDS = [1, 1.5, 2, 0.5];

/**
 * Plays the page: scrolls down it at a steady pace until somebody takes over.
 * While it plays, the speed can be changed beside the pause button.
 * It shares its corner with `BackToTop`. There is nothing to play with reduced
 * motion, so it is not there.
 */
export function AutoScroll() {
  const { scrollY, scrollYProgress } = useScroll();
  const reduceMotion = usePrefersReducedMotion();
  const [isPlaying, setPlaying] = useState(false);
  const [isNamed, setNamed] = useState(true);
  const [isOver, setOver] = useState(false);
  const [isOverScene, setOverScene] = useState(false);
  const [speed, setSpeed] = useState(SPEEDS[0]);
  const ref = useRef(null);
  const auto = useRef(null);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const made = createAutoScroll({ onChange: setPlaying, getControls: () => ref.current });
    auto.current = made;
    return () => made.stop();
  }, [reduceMotion]);

  // On small screens the button would cover text, but not where a scene fills the screen.
  useEffect(() => {
    if (reduceMotion) return undefined;
    const scenes = document.querySelectorAll(ROOMY);
    const reached = EDGES.map(() => new Set());
    const observers = EDGES.map((rootMargin, i) => {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach(({ target, isIntersecting }) =>
            reached[i][isIntersecting ? "add" : "delete"](target)
          );
          setOverScene([...reached[0]].some((scene) => reached[1].has(scene)));
        },
        { rootMargin }
      );
      scenes.forEach((scene) => observer.observe(scene));
      return observer;
    });
    return () => observers.forEach((observer) => observer.disconnect());
  }, [reduceMotion]);

  useEffect(() => auto.current?.setSpeed(speed), [speed, reduceMotion]);

  useMotionValueEvent(scrollY, "change", (y) => setNamed(y < window.innerHeight * NAMED_FOR));
  useMotionValueEvent(scrollYProgress, "change", (value) => setOver(value > END));

  if (reduceMotion) return null;
  const isHidden = isOver && !isPlaying;

  return (
    <div
      ref={ref}
      className={cn(
        "auto-scroll",
        isPlaying && "is-playing",
        isNamed && !isPlaying && "is-named",
        isHidden && "is-hidden",
        !isPlaying && !isOverScene && "is-over-text"
      )}
      role="group"
      aria-label="Auto-scroll"
    >
      <button
        type="button"
        className="auto-scroll__speed"
        onClick={() => setSpeed((now) => SPEEDS[(SPEEDS.indexOf(now) + 1) % SPEEDS.length])}
        aria-label={`Speed ${speed}×. Change speed`}
      >
        {speed}×
      </button>
      <button
        type="button"
        className="auto-scroll__toggle"
        onClick={() => (isPlaying ? auto.current?.stop() : auto.current?.start())}
        aria-label={isPlaying ? "Pause auto-scroll" : "Auto-scroll through the page"}
      >
        <span className="auto-scroll__name" aria-hidden="true">
          <span>Auto-scroll</span>
        </span>
        <span className="auto-scroll__icon" aria-hidden="true">
          <svg viewBox="0 0 34 34" className="back-to-top__ring">
            <circle className="back-to-top__track" cx="17" cy="17" r="15" />
            <motion.circle
              className="back-to-top__value"
              cx="17"
              cy="17"
              r="15"
              style={{ pathLength: scrollYProgress }}
            />
          </svg>
          {isPlaying ? <FiPause /> : <FiPlay className="auto-scroll__play" />}
        </span>
      </button>
    </div>
  );
}

export default AutoScroll;
