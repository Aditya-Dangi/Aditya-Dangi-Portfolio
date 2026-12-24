import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "../../lib/cn";
import { FallbackSkillIcon, skillIcons } from "../../config/skillIcons";
import { RINGS, TECHNOLOGIES } from "../../data/techStack";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";

/**
 * Ring radius as a percentage of the stage's inline size (`cqi`), one entry
 * per ring in `RINGS` — a missing one would put two rings on the same circle.
 * Nodes of neighbouring rings often pass at the same angle, so a gap has to
 * fit half a node, half a hovered one (12% larger) and its glow: about 6cqi
 * for the 5.2cqi node in sections.css. The outermost
 * value also needs enough margin to 50 (the stage edge) to clear the node's
 * radius, or it gets clipped by the stage's `overflow: hidden`.
 */
const RADIUS_PERCENT = [11.2, 18.2, 25.3, 32.3, 39.4, 46.4];

/** Slow, alternating per-ring rotation so the orbit visibly moves. */
const RING_DURATION_S = [46, 58, 70, 82, 94, 106];

/** Golden angle stagger keeps each ring's first item from lining up in a spoke. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function ringNodes(ring, ringIndex) {
  const count = ring.items.length;
  const angleOffset = ringIndex * GOLDEN_ANGLE - Math.PI / 2;
  const radius = RADIUS_PERCENT[ringIndex] ?? RADIUS_PERCENT[RADIUS_PERCENT.length - 1];
  return ring.items.map((name, index) => {
    const angle = angleOffset + (2 * Math.PI * index) / count;
    return {
      name,
      left: 50 + radius * Math.cos(angle),
      top: 50 + radius * Math.sin(angle),
    };
  });
}

const NODE_MOTION = {
  hidden: { opacity: 0, scale: 0.5 },
  visible: (delay) => ({
    opacity: 1,
    scale: 1,
    transition: { delay, duration: 0.3, ease: "easeOut" },
  }),
};

/**
 * Concentric-ring "tech orbit" — a decorative, at-a-glance visualization of
 * the same registry `TechGrid` renders as a searchable grid. Reads `RINGS`/
 * `TECHNOLOGIES` (`data/techStack.js`) and `skillIcons`
 * (`config/skillIcons.js`) directly, so it stays in sync with the grid with
 * no duplicated data.
 *
 * Highlighting a node pauses the whole orbit's rotation and draws connector
 * lines to its `related` nodes, using their actual rendered positions — so the
 * lines line up regardless of where rotation happened to stop.
 *
 * @param {object} props
 * @param {string | null} props.highlighted technology to highlight, owned by `Skills`
 * @param {(name: string | null) => void} props.onHover
 * @param {(name: string) => void} props.onOpen
 */
export function TechOrbit({ highlighted, onHover, onOpen }) {
  const reduceMotion = usePrefersReducedMotion();
  const [links, setLinks] = useState([]);

  const stageRef = useRef(null);
  const nodeRefs = useRef({});

  const rings = useMemo(
    () => RINGS.map((ring, index) => ({ ...ring, nodes: ringNodes(ring, index) })),
    []
  );

  const relatedSet = useMemo(() => {
    if (!highlighted) return null;
    return new Set(TECHNOLOGIES[highlighted]?.related ?? []);
  }, [highlighted]);

  useLayoutEffect(() => {
    if (!highlighted) {
      setLinks([]);
      return;
    }

    const stage = stageRef.current;
    const originEl = nodeRefs.current[highlighted];
    if (!stage || !originEl) return;

    const stageRect = stage.getBoundingClientRect();
    const point = (el) => {
      const rect = el.getBoundingClientRect();
      return {
        x: ((rect.left + rect.width / 2 - stageRect.left) / stageRect.width) * 100,
        y: ((rect.top + rect.height / 2 - stageRect.top) / stageRect.height) * 100,
      };
    };

    const origin = point(originEl);
    const related = TECHNOLOGIES[highlighted]?.related ?? [];
    const nextLinks = related
      .map((name) => nodeRefs.current[name])
      .filter(Boolean)
      .map((el) => ({ origin, target: point(el) }));

    setLinks(nextLinks);
  }, [highlighted]);

  let globalIndex = 0;

  return (
    <div className="techorbit">
      <div
        className={cn("techorbit__stage", highlighted && "is-paused")}
        ref={stageRef}
        /* Safety net: per-node onPointerLeave can miss a clean handoff (a fast
           pointer exit past a node's small hit area, or the node shifting out
           from under a stationary cursor when rotation resumes) and leave
           the highlight stuck. Clearing here too guarantees it resets whenever the
           pointer actually leaves the stage, regardless of what happened
           between nodes. */
        onPointerLeave={() => onHover(null)}
      >
        <div className="techorbit__hub" aria-hidden="true">
          <span className="techorbit__hub-count">{Object.keys(TECHNOLOGIES).length}</span>
          <span className="techorbit__hub-label">Technologies</span>
        </div>

        {rings.map((ring, ringIndex) => (
          <div
            key={ring.id}
            className="techorbit__ring-track"
            style={{ "--techorbit-radius": `${RADIUS_PERCENT[ringIndex]}` }}
            aria-hidden="true"
          />
        ))}

        {links.length > 0 && (
          <svg className="techorbit__links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {links.map((link, index) => (
              <line
                key={index}
                x1={link.origin.x}
                y1={link.origin.y}
                x2={link.target.x}
                y2={link.target.y}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
        )}

        {rings.map((ring, ringIndex) => {
          const duration = RING_DURATION_S[ringIndex] ?? RING_DURATION_S[RING_DURATION_S.length - 1];
          const groupDirection = ringIndex % 2 === 0 ? "normal" : "reverse";
          const iconDirection = groupDirection === "normal" ? "reverse" : "normal";

          return (
            <div
              key={ring.id}
              className={cn("techorbit__ring-group", !reduceMotion && "is-spinning")}
              style={!reduceMotion ? { animationDuration: `${duration}s`, animationDirection: groupDirection } : undefined}
            >
              {ring.nodes.map((node) => {
                const delayIndex = globalIndex++;
                const entry = TECHNOLOGIES[node.name];
                const Icon = skillIcons[node.name] ?? FallbackSkillIcon;
                const isActive = highlighted === node.name;
                const isRelated = !!relatedSet?.has(node.name);
                const isDimmed = !!relatedSet && !isActive && !isRelated;

                return (
                  <motion.button
                    key={node.name}
                    ref={(el) => {
                      nodeRefs.current[node.name] = el;
                    }}
                    type="button"
                    custom={reduceMotion ? 0 : delayIndex * 0.015}
                    variants={NODE_MOTION}
                    initial={reduceMotion ? false : "hidden"}
                    animate="visible"
                    whileHover={reduceMotion ? undefined : { scale: 1.12 }}
                    whileFocus={reduceMotion ? undefined : { scale: 1.12 }}
                    whileTap={reduceMotion ? undefined : { scale: 0.95 }}
                    className={cn(
                      "techorbit__node",
                      isActive && "is-hovered",
                      isRelated && "is-related",
                      isDimmed && "is-dimmed"
                    )}
                    /* x/y (not a CSS `transform` class) because framer-motion owns the whole
                       `transform` property once it animates `scale` — a stylesheet
                       `transform: translate(-50%, -50%)` gets silently overwritten
                       otherwise, leaving every node off-center by half its own size. */
                    style={{ left: `${node.left}cqi`, top: `${node.top}cqi`, x: "-50%", y: "-50%" }}
                    /* Touch's pointerenter/leave firing is unreliable (often no
                       leave event at all once the finger lifts), so touch skips
                       the live-hover preview entirely and relies only on
                       onClick opening the dialog below. Mouse keeps the normal
                       hover preview. */
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") onHover(node.name);
                    }}
                    onPointerLeave={(event) => {
                      if (event.pointerType !== "touch") onHover(null);
                    }}
                    /* Keyboard preview. Not onFocus: the dialog hands focus back
                       to this node when it closes, and that must not count as
                       hovering it again. */
                    onKeyUp={(event) => {
                      if (event.key === "Tab") onHover(node.name);
                    }}
                    onBlur={() => onHover(null)}
                    onClick={() => onOpen(node.name)}
                    aria-label={`${node.name} — ${entry.levelLabel} · ${entry.category}`}
                  >
                    <span
                      className={cn("techorbit__node-icon", !reduceMotion && "is-spinning")}
                      style={!reduceMotion ? { animationDuration: `${duration}s`, animationDirection: iconDirection } : undefined}
                      aria-hidden="true"
                    >
                      <Icon />
                    </span>
                    <span className="techorbit__node-label sr-only">{node.name}</span>
                  </motion.button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/*
        Deliberately not `AnimatePresence` — an exit animation that stalls
        (rapid hovers across 27 nodes, a backgrounded tab) leaves the old
        caption mounted and blocks the new one, so the text goes stale while
        the rest of the orbit updates. A keyed plain node + CSS animation
        always settles on the current technology.
      */}
      <div className="techorbit__caption" aria-live="polite">
        {highlighted ? (
          <p key={highlighted} className="techorbit__caption-text">
            <strong>{highlighted}</strong> — {TECHNOLOGIES[highlighted].focus}
          </p>
        ) : (
          <p className="techorbit__caption-hint">
            Select a technology to see how it connects.
          </p>
        )}
      </div>
    </div>
  );
}

export default TechOrbit;
