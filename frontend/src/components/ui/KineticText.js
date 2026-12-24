import React, { useEffect, useRef } from "react";
import { cn } from "../../lib/cn";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";

/**
 * Display text whose letters turn over like small cubes as the pointer passes,
 * showing an accent-coloured side on the way round. Each letter turns in its
 * own place, so the text keeps its size, and a turn that has started always
 * finishes, wherever the pointer goes.
 *
 * Decorative letters are hidden from assistive tech; the caller labels the
 * heading itself.
 *
 * @param {object} props
 * @param {string} props.text
 */
export function KineticText({ text, className }) {
  const ref = useRef(null);
  const reduceMotion = usePrefersReducedMotion();

  useEffect(() => {
    const root = ref.current;
    const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduceMotion || !canHover) return undefined;

    let last = null;

    const onOver = (event) => {
      const letter = event.target.closest("[data-letter]");
      if (!letter || letter === last) return;
      const word = [...letter.parentNode.children];
      const to = word.indexOf(letter);
      const from = word.indexOf(last);
      last = letter;
      // A fast pointer jumps over letters; the ones in between turn as well.
      const passed = from < 0 ? [letter] : word.slice(Math.min(from + 1, to), Math.max(from, to + 1));
      passed.forEach((each) => each.firstChild.classList.add("is-turning"));
    };
    const onLeave = () => {
      last = null;
    };
    const onEnd = (event) => event.target.classList.remove("is-turning");

    root.addEventListener("pointerover", onOver);
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("animationend", onEnd);

    return () => {
      root.removeEventListener("pointerover", onOver);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("animationend", onEnd);
    };
  }, [reduceMotion]);

  let position = 0;

  return (
    <span ref={ref} className={cn("kinetic", className)} aria-hidden="true">
      {text.split(" ").map((word, wordIndex) => (
        <span className="kinetic__word" key={`${word}-${wordIndex}`}>
          {[...word].map((letter, index) => (
            <span
              className="kinetic__letter"
              key={index}
              style={{ "--letter-index": position++ }}
              data-letter
            >
              <span className="kinetic__cube" data-face={letter}>
                {letter}
              </span>
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

export default KineticText;
