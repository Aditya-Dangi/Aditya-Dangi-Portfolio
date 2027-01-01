import React, { memo, useEffect, useMemo, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FallbackSkillIcon, skillIcons } from "../../config/skillIcons";
import { CATEGORIES, CATEGORY_INFO, TECHNOLOGIES } from "../../data/techStack";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { Card } from "../ui";
import { RatingDots } from "./RatingDots";

/**
 * Every technology, grouped by its `category` — read entirely from
 * `TECHNOLOGIES`/`CATEGORIES` (`data/techStack.js`), so a technology added to
 * that registry (with an icon in `config/skillIcons.js`) shows up here with
 * no component changes.
 */
function groupByCategory() {
  return CATEGORIES.map((category) => ({
    category,
    info: CATEGORY_INFO[category],
    items: Object.keys(TECHNOLOGIES).filter((name) => TECHNOLOGIES[name].category === category),
  }));
}

const CARD_MOTION = {
  hidden: { opacity: 0, scale: 0.92 },
  visible: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.92 },
};

const REDUCED_MOTION_TRANSITION = { duration: 0 };

function TechCard({ name, reduceMotion, onHover, onOpen }) {
  const entry = TECHNOLOGIES[name];
  const Icon = skillIcons[name] ?? FallbackSkillIcon;

  return (
    <motion.div
      layout={!reduceMotion}
      variants={CARD_MOTION}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      exit="exit"
      transition={reduceMotion ? REDUCED_MOTION_TRANSITION : { duration: 0.2, ease: "easeOut" }}
      className="techgrid-card-slot"
    >
      <Card
        as="button"
        type="button"
        padding="none"
        className="techgrid-card"
        data-tech={name}
        // Touch fires enter without a matching leave; it only opens the dialog.
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") onHover(name);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch") onHover(null);
        }}
        // Not onFocus: closing the dialog returns focus here, which would leave
        // the rest of the grid dimmed.
        onKeyUp={(event) => {
          if (event.key === "Tab") onHover(name);
        }}
        onBlur={() => onHover(null)}
        onClick={() => onOpen(name)}
      >
        <span className="techgrid-card__icon" aria-hidden="true">
          <Icon />
        </span>
        <span className="techgrid-card__name">{name}</span>
        <span className="techgrid-card__rating">
          <span className="sr-only">Rating {entry.levelLabel}</span>
          <RatingDots rating={entry.level} />
        </span>
      </Card>
    </motion.div>
  );
}

/**
 * Technology list by category, filtered by the search above it. Highlighting
 * is shared with `TechOrbit` through the parent `Skills` section, so hovering
 * a card here lights up the same technology in the orbit, and the reverse.
 *
 * @param {object} props
 * @param {string} [props.query] search text
 * @param {string | null} props.highlighted
 * @param {(name: string | null) => void} props.onHover
 * @param {(name: string) => void} props.onOpen
 */
export const TechGrid = memo(function TechGrid({ query = "", highlighted, onHover, onOpen }) {
  const reduceMotion = usePrefersReducedMotion();
  const debouncedQuery = useDebouncedValue(query, 150);

  const groups = useMemo(groupByCategory, []);

  const filtered = useMemo(() => {
    const trimmed = debouncedQuery.trim().toLowerCase();
    if (!trimmed) return groups;
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter((name) => name.toLowerCase().includes(trimmed)),
      }))
      .filter((group) => group.items.length > 0);
  }, [groups, debouncedQuery]);

  // Only classes change when a technology is pointed at. Drawing the list again
  // for it would measure every card, in the middle of a scroll.
  const ref = useRef(null);
  useEffect(() => {
    const related = TECHNOLOGIES[highlighted]?.related ?? [];
    ref.current.querySelectorAll("[data-tech]").forEach(({ classList, dataset: { tech } }) => {
      const [isHovered, isRelated] = [tech === highlighted, related.includes(tech)];
      classList.toggle("is-hovered", isHovered);
      classList.toggle("is-related", isRelated);
      classList.toggle("is-dimmed", !!highlighted && !isHovered && !isRelated);
    });
  }, [highlighted, filtered]);

  const list = useMemo(
    () => (
      <AnimatePresence>
        {filtered.map(({ category, info, items }) => (
          <motion.section
            key={category}
            layout={!reduceMotion}
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduceMotion ? REDUCED_MOTION_TRANSITION : undefined}
            className="techgrid__category"
            data-category={category}
            aria-label={`${category} technologies`}
          >
            <div className="techgrid__category-heading">
              <h3>{category}</h3>
              <p>{info}</p>
            </div>

            <div className="techgrid__grid">
              <AnimatePresence>
                {items.map((name) => (
                  <TechCard
                    key={name}
                    name={name}
                    reduceMotion={reduceMotion}
                    onHover={onHover}
                    onOpen={onOpen}
                  />
                ))}
              </AnimatePresence>
            </div>
          </motion.section>
        ))}
      </AnimatePresence>
    ),
    [filtered, reduceMotion, onHover, onOpen]
  );

  return (
    <div ref={ref} className="techgrid">
      <div className="techgrid__categories">
        {list}
        {filtered.length === 0 && (
          <p className="techgrid__empty">No technologies match “{query}”.</p>
        )}
      </div>
    </div>
  );
});

export default TechGrid;
