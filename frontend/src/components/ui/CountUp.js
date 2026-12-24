import React, { useEffect, useRef } from "react";
import { animate } from "framer-motion";
import { useInView } from "../../hooks/useInView";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";

const NUMBER = /\d[\d,]*/g;

/** Text of `value` at a moment of the count: only its last number moves. */
function textAt(value, progress) {
  const numbers = [...value.matchAll(NUMBER)];
  const last = numbers[numbers.length - 1];
  if (!last) return value;
  const read = (match) => Number(match[0].replace(/,/g, ""));
  // "8 → 15" counts on from the 8; a lone number counts from zero.
  const from = numbers.length > 1 ? read(numbers[numbers.length - 2]) : 0;
  const current = Math.round(from + (read(last) - from) * progress);
  const digits = last[0].includes(",") ? current.toLocaleString("en-US") : String(current);
  return value.slice(0, last.index) + digits + value.slice(last.index + last[0].length);
}

/**
 * A figure that counts up the first time it scrolls into view. The finished
 * text holds the space, so nothing shifts, and is what screen readers get.
 *
 * @param {object} props
 * @param {string} props.value e.g. "50+", "2,500" or "8 → 15"
 */
export function CountUp({ value, className }) {
  const countRef = useRef(null);
  const reduceMotion = usePrefersReducedMotion();
  const [ref, inView] = useInView({ rootMargin: "0px 0px -18% 0px", threshold: 0.4 });

  useEffect(() => {
    const show = (progress) => {
      countRef.current.textContent = textAt(value, progress);
    };
    if (reduceMotion) {
      show(1);
      return undefined;
    }
    show(0);
    if (!inView) return undefined;
    const count = animate(0, 1, { duration: 1.6, ease: [0.16, 0.7, 0.3, 1], onUpdate: show });
    return () => count.stop();
  }, [value, inView, reduceMotion]);

  return (
    <span ref={ref} className={className}>
      <span className="count-up">
        <span className="count-up__final">{value}</span>
        <span ref={countRef} className="count-up__now" aria-hidden="true" />
      </span>
    </span>
  );
}

export default CountUp;
