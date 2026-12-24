import { useEffect, useState } from "react";

/**
 * Report which section is currently "active" for navigation highlighting.
 *
 * Uses IntersectionObserver against a band near the top of the viewport
 * instead of scroll-position maths, so it stays accurate with variable
 * section heights and costs nothing while the page is idle.
 *
 * @param {string[]} sectionIds ids in document order
 * @param {number} [offset] pixels from the top to treat as the reading line
 * @returns {string} the active section id
 */
export function useScrollSpy(sectionIds, offset = 96) {
  const [activeId, setActiveId] = useState(sectionIds[0] ?? "");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;

    const visible = new Map();

    // The ends of the page are special: the first section may not have crossed
    // the band yet, and the last one can be too short to ever reach it.
    // Otherwise the first section (in document order) in the band wins.
    const update = () => {
      const root = document.documentElement;
      const atTop = window.scrollY < 8;
      const atBottom = window.scrollY + window.innerHeight >= root.scrollHeight - 8;

      let next = sectionIds.find((id) => visible.get(id));
      if (atTop) next = sectionIds[0];
      else if (atBottom) next = sectionIds[sectionIds.length - 1];
      if (next) setActiveId(next);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          visible.set(entry.target.id, entry.isIntersecting);
        });
        update();
      },
      {
        // A thin band just under the header: a section is "active" the moment
        // its content reaches the reading line.
        rootMargin: `-${offset}px 0px -68% 0px`,
        threshold: 0,
      }
    );

    const nodes = sectionIds
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    nodes.forEach((node) => observer.observe(node));

    window.addEventListener("scroll", update, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, [sectionIds, offset]);

  return activeId;
}

export default useScrollSpy;
