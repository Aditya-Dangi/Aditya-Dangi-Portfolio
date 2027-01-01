import React, { useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { FiArrowUp } from "react-icons/fi";
import { cn } from "../../lib/cn";
import { scrollToSection } from "../../lib/scroll";
import { Tooltip } from "../ui";

/** Scrolled up by this much, somebody is on their way back. */
const UP_PX = 60;
/** The end of the page, as in `AutoScroll`. */
const END = 0.985;

/**
 * Appears once the visitor is past the first screen. The circular track is a
 * live readout of reading progress, so the control doubles as a position
 * indicator instead of being a bare arrow. Progress is a motion value; only
 * crossing the visibility threshold re-renders.
 *
 * On small screens it takes turns with `AutoScroll` in the same corner: this one
 * shows on the way up and at the end of the page.
 */
export function BackToTop() {
  const { scrollY, scrollYProgress } = useScroll();
  const [visible, setVisible] = useState(false);
  const [isOver, setOver] = useState(false);
  const [isGoingUp, setGoingUp] = useState(false);
  const lowest = useRef(0);

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    setVisible(value > 0.06);
    setOver(value > END);
  });
  useMotionValueEvent(scrollY, "change", (y) => {
    if (y > scrollY.getPrevious()) lowest.current = y;
    setGoingUp(lowest.current - y > UP_PX);
  });

  return (
    <Tooltip label="Back to top" placement="left">
      <button
        type="button"
        className={cn("back-to-top", visible && "is-visible", (isGoingUp || isOver) && "is-wanted")}
        onClick={() => scrollToSection("overview")}
        aria-label="Back to top"
        tabIndex={visible ? 0 : -1}
        aria-hidden={!visible}
      >
        <svg viewBox="0 0 34 34" aria-hidden="true" className="back-to-top__ring">
          <circle className="back-to-top__track" cx="17" cy="17" r="15" />
          <motion.circle
            className="back-to-top__value"
            cx="17"
            cy="17"
            r="15"
            style={{ pathLength: scrollYProgress }}
          />
        </svg>
        <FiArrowUp aria-hidden="true" />
      </button>
    </Tooltip>
  );
}

export default BackToTop;
