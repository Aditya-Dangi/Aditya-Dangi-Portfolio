import React, { memo, useRef } from "react";
import {
  motion,
  useAnimationFrame,
  useInView,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from "framer-motion";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { RINGS } from "../../data/techStack";

const NAMES = RINGS[0].items;

/** Speeds are in percent of the track per second. */
const DRIFT = 4;
const PUSH = 9;

/**
 * The core stack as one oversized line that drifts on its own and is pushed
 * along by scrolling: faster scrolling moves and slants it more, and
 * scrolling back up reverses it. Decorative — the names are all in the grid
 * below, so assistive tech skips this copy.
 */
export const StackMarquee = memo(function StackMarquee() {
  const ref = useRef(null);
  const reduceMotion = usePrefersReducedMotion();
  const inView = useInView(ref);
  const { scrollY } = useScroll();
  const velocity = useSpring(useVelocity(scrollY), { damping: 50, stiffness: 300 });
  const skewX = useTransform(velocity, [-2500, 2500], [7, -7]);
  const offset = useMotionValue(0);
  const speed = useRef(DRIFT);
  // One copy is a third of the track, so wrapping there is seamless.
  const x = useTransform(offset, (value) => `${value}%`);

  useAnimationFrame((_, delta) => {
    if (!inView || reduceMotion) return;
    const seconds = Math.min(delta, 50) / 1000;
    const push = Math.max(-2.5, Math.min(2.5, velocity.get() / 900));
    const wanted = DRIFT * (push < -0.05 ? -1 : 1) + push * PUSH;
    // Eased, so changing direction swings round instead of snapping.
    speed.current += (wanted - speed.current) * (1 - Math.exp(-seconds * 6));
    const next = offset.get() - speed.current * seconds;
    const span = 100 / 3;
    offset.set((((next % span) - span) % span));
  });

  return (
    <div className="stack-marquee" ref={ref} aria-hidden="true">
      <motion.div className="stack-marquee__track" style={{ x, skewX }}>
        {[0, 1, 2].map((copy) => (
          <span className="stack-marquee__copy" key={copy}>
            {NAMES.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </span>
        ))}
      </motion.div>
    </div>
  );
});

export default StackMarquee;
