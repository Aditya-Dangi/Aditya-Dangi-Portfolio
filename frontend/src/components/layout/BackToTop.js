import React, { useState } from "react";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { FiArrowUp } from "react-icons/fi";
import { cn } from "../../lib/cn";
import { scrollToSection } from "../../lib/scroll";
import { Tooltip } from "../ui";

/**
 * Appears once the visitor is past the first screen. The circular track is a
 * live readout of reading progress, so the control doubles as a position
 * indicator instead of being a bare arrow. Progress is a motion value; only
 * crossing the visibility threshold re-renders.
 */
export function BackToTop() {
  const { scrollYProgress } = useScroll();
  const [visible, setVisible] = useState(false);

  useMotionValueEvent(scrollYProgress, "change", (value) => setVisible(value > 0.06));

  return (
    <Tooltip label="Back to top" placement="left">
      <button
        type="button"
        className={cn("back-to-top", visible && "is-visible")}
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
