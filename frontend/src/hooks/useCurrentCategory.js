import { useEffect, useState } from "react";
import { useMediaQuery, usePrefersReducedMotion } from "./useMediaQuery";

/** How long each category stays where the list cannot be seen beside the orbit. */
const TURN_MS = 4200;
/** A category is the current one once its heading is above this share of the screen. */
const LINE = 0.42;

/**
 * The category the visitor is reading. Where the list scrolls past the orbit it
 * is the one in view; on small screens, where they are below each other, the
 * categories take turns while the orbit is on the screen.
 *
 * @param {React.RefObject<HTMLElement>} ref holds the orbit and the list
 * @param {string[]} categories
 * @returns {string | null} null before the first one is reached
 */
export function useCurrentCategory(ref, categories) {
  const [current, setCurrent] = useState(null);
  const reduceMotion = usePrefersReducedMotion();
  // The same width as in sections.css.
  const isBeside = useMediaQuery("(min-width: 1024px)");

  useEffect(() => {
    if (reduceMotion && !isBeside) {
      setCurrent(null);
      return undefined;
    }
    let timer = 0;
    let frame = 0;
    const read = () => {
      frame = 0;
      const line = window.innerHeight * LINE;
      const passed = [...ref.current.querySelectorAll("[data-category]")].filter(
        (section) => section.getBoundingClientRect().top < line
      );
      setCurrent(passed.at(-1)?.dataset.category ?? null);
    };
    const onScroll = () => {
      frame = frame || requestAnimationFrame(read);
    };
    const start = () => {
      if (isBeside) {
        read();
        window.addEventListener("scroll", onScroll, { passive: true });
        return;
      }
      timer = setInterval(() => {
        setCurrent((now) => categories[(categories.indexOf(now) + 1) % categories.length]);
      }, TURN_MS);
    };
    const stop = () => {
      clearInterval(timer);
      cancelAnimationFrame(frame);
      frame = 0;
      window.removeEventListener("scroll", onScroll);
    };
    const watcher = new IntersectionObserver(([entry]) => {
      stop();
      if (entry.isIntersecting) start();
    });
    watcher.observe(ref.current);
    return () => {
      stop();
      watcher.disconnect();
    };
  }, [ref, categories, isBeside, reduceMotion]);

  return current;
}
