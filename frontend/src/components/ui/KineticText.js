import React, { useEffect, useRef } from "react";
import { cn } from "../../lib/cn";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";

const REST = { stretch: 100, weight: 680 };

/**
 * Display text whose letters respond to the pointer through the variable
 * font's width and weight axes. Width is redistributed rather than added —
 * letters near the pointer widen by what the others give up — so the line
 * keeps its length and never reflows the layout around it.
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

    const letters = [...root.querySelectorAll("[data-letter]")];
    const amounts = letters.map(() => 0);
    let targets = letters.map(() => 0);
    let centers = [];
    let widths = letters.map(() => 1);
    let frame = 0;

    // Measured once per approach, at rest: reading live positions while the
    // letters are changing width would feed the effect back into itself.
    const measure = () => {
      const boxes = letters.map((letter) => letter.getBoundingClientRect());
      centers = boxes.map((box) => [box.left + box.width / 2, box.top + box.height / 2]);
      widths = boxes.map((box) => box.width);
    };

    const tick = () => {
      let moving = false;
      // Weighted by letter width, so an "m" gives and takes more than an "i".
      const total = widths.reduce((sum, width) => sum + width, 0);
      const mean =
        amounts.reduce((sum, value, index) => sum + value * widths[index], 0) / total;
      letters.forEach((letter, index) => {
        amounts[index] += (targets[index] - amounts[index]) * 0.14;
        if (Math.abs(targets[index] - amounts[index]) > 0.002) moving = true;
        const shift = amounts[index] - mean;
        const stretch = Math.min(Math.max(REST.stretch + shift * 38, 62), 125);
        const weight = Math.min(Math.max(REST.weight + shift * 220, 480), 800);
        letter.style.fontVariationSettings = `"wdth" ${stretch.toFixed(1)}, "wght" ${weight.toFixed(0)}`;
      });
      frame = moving ? requestAnimationFrame(tick) : 0;
    };
    const run = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const onEnter = () => {
      if (!frame) measure();
    };
    const onMove = (event) => {
      if (!centers.length) measure();
      const reach = root.offsetHeight * 1.5;
      targets = centers.map(([x, y]) => {
        const distance = Math.hypot(event.clientX - x, (event.clientY - y) * 0.7) / reach;
        return Math.exp(-distance * distance);
      });
      run();
    };
    const onLeave = () => {
      targets = letters.map(() => 0);
      run();
    };
    const forget = () => {
      centers = [];
    };

    root.addEventListener("pointerenter", onEnter);
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", forget);
    window.addEventListener("scroll", forget, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("pointerenter", onEnter);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", forget);
      window.removeEventListener("scroll", forget);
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
              {letter}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

export default KineticText;
