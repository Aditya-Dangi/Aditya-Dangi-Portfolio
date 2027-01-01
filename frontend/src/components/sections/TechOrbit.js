import React, { memo, useCallback, useEffect, useRef } from "react";
import { cn } from "../../lib/cn";
import { createFrameLoop } from "../../lib/frameLoop";
import { watchTheme } from "../../lib/theme";
import { FallbackSkillIcon, skillIcons } from "../../config/skillIcons";
import { TECH_NAMES, TECHNOLOGIES } from "../../data/techStack";
import { useMediaQuery, usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { createOrbitScene } from "./orbit/orbitScene";

/** Long enough to move from a technology to one of those around it. */
const LET_GO_MS = 260;
/** A press that moves further than this turns the system instead of opening something. */
const DRAG_PX = 6;
/** How far beside an icon still counts, in pixels. */
const SPARE = { mouse: 6, touch: 12 };

/** A button for each technology. They never change, so they are not drawn again with the rest. */
const Keys = memo(function Keys({ buttons, hold, onOpen }) {
  return (
    <div className="techorbit__keys">
      {TECH_NAMES.map((name) => {
        const { levelLabel, category: group } = TECHNOLOGIES[name];
        const Icon = skillIcons[name] ?? FallbackSkillIcon;
        return (
          <button
            key={name}
            ref={(element) => {
              buttons.current[name] = element;
            }}
            type="button"
            // Not onFocus: the dialog hands focus back to this when it
            // closes, and that must not count as pointing at it again.
            onKeyUp={(event) => {
              if (event.key === "Tab") hold(name);
            }}
            onBlur={() => hold(null)}
            onClick={(event) => {
              event.stopPropagation();
              onOpen(name);
            }}
            aria-label={`${name} — ${levelLabel} · ${group}`}
          >
            <Icon aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
});

/**
 * The technologies as a planetary system in 3D. The current category gathers
 * on the main ring, and light travels between technologies that are used
 * together. Highlighting one brings its related technologies to it.
 *
 * `orbit/orbitScene.js` draws it. The buttons inside are for the keyboard and
 * for screen readers; they are also where the scene gets the icons. The data is
 * the same as in `TechGrid` (`data/techStack.js`, `config/skillIcons.js`).
 *
 * @param {object} props
 * @param {string | null} props.category the one to bring together, or null for all alike
 * @param {string | null} props.highlighted technology to highlight, owned by `Skills`
 * @param {(name: string | null) => void} props.onHover
 * @param {(name: string) => void} props.onOpen
 */
export function TechOrbit({ category, highlighted, onHover, onOpen }) {
  const reduceMotion = usePrefersReducedMotion();
  const canHover = useMediaQuery("(hover: hover) and (pointer: fine)");
  const stageRef = useRef(null);
  const backRef = useRef(null);
  const frontRef = useRef(null);
  const hubRef = useRef(null);
  const buttons = useRef({});
  const scene = useRef(null);
  /** The one the pointer or the keyboard is on, here and not in the list. */
  const heldHere = useRef(null);
  const letGo = useRef(0);
  const drag = useRef(null);

  // What the scene has to show, for when it is made anew.
  const wanted = useRef({});
  wanted.current = { category, highlighted };

  useEffect(() => {
    const stage = stageRef.current;
    const made = createOrbitScene({
      stage,
      back: backRef.current,
      front: frontRef.current,
      hub: hubRef.current,
      isStill: reduceMotion,
      onReady: () => {
        if (reduceMotion && scene.current === made) made.draw(0);
      },
      items: TECH_NAMES.map((name) => ({
        name,
        button: buttons.current[name],
        category: TECHNOLOGIES[name].category,
        level: TECHNOLOGIES[name].level,
        related: TECHNOLOGIES[name].related ?? [],
      })),
    });
    scene.current = made;
    made.setCategory(wanted.current.category);
    made.choose(wanted.current.highlighted);

    const loop = createFrameLoop({ draw: made.draw, isLively: made.isLively });
    const resizer = new ResizeObserver(() => {
      made.resize(Math.min(window.devicePixelRatio || 1, 2));
      if (reduceMotion) made.draw(0);
    });
    resizer.observe(stage);
    const watcher = new IntersectionObserver(
      ([entry]) => loop.setRunning(entry.isIntersecting && !reduceMotion),
      { threshold: 0.15 }
    );
    watcher.observe(stage);
    const unwatchTheme = watchTheme(stage, () => {
      made.refreshTheme();
      if (reduceMotion) made.draw(0);
    });
    return () => {
      scene.current = null;
      loop.setRunning(false);
      resizer.disconnect();
      watcher.disconnect();
      unwatchTheme();
    };
  }, [reduceMotion]);

  useEffect(() => {
    scene.current?.setCategory(category);
    if (reduceMotion) scene.current?.draw(0);
  }, [category, reduceMotion]);

  useEffect(() => {
    scene.current?.choose(highlighted, heldHere.current === highlighted);
    if (reduceMotion) scene.current?.draw(0);
  }, [highlighted, reduceMotion]);

  useEffect(() => () => clearTimeout(letGo.current), []);

  const hold = useCallback(
    (name) => {
      clearTimeout(letGo.current);
      letGo.current = 0;
      if (name === heldHere.current && name === wanted.current.highlighted) return;
      heldHere.current = name;
      onHover(name);
    },
    [onHover]
  );
  const technologyAt = (event) => {
    const { left, top } = stageRef.current.getBoundingClientRect();
    const spare = event.pointerType === "touch" ? SPARE.touch : SPARE.mouse;
    return scene.current?.nodeAt(event.clientX - left, event.clientY - top, spare) ?? null;
  };
  /** Lets go a moment after the pointer has left, so it can reach a related one. */
  const pointAt = (name) => {
    if (name) hold(name);
    else if (heldHere.current && !letGo.current) {
      letGo.current = setTimeout(() => hold(null), LET_GO_MS);
    }
  };

  /* --- turning it by hand. A finger that moves up or down scrolls the page:
     see touch-action in sections.css --- */
  const onPointerDown = (event) => {
    if (reduceMotion || !event.isPrimary || event.button !== 0) return;
    drag.current = { x: event.clientX, from: event.clientX, at: event.timeStamp, moved: false };
  };
  const onPointerMove = (event) => {
    const isMouse = event.pointerType === "mouse";
    if (isMouse && !drag.current?.moved) pointAt(technologyAt(event));
    if (reduceMotion) return;
    const { left, top, width } = stageRef.current.getBoundingClientRect();
    if (isMouse) {
      scene.current?.lookAt([(event.clientX - left) / width - 0.5, (event.clientY - top) / width - 0.5]);
    }
    const held = drag.current;
    if (!held) return;
    if (!event.buttons) {
      drag.current = null;
      return;
    }
    if (!held.moved && Math.abs(event.clientX - held.from) > DRAG_PX) {
      held.moved = true;
      stageRef.current.setPointerCapture(event.pointerId);
      hold(null);
    }
    if (held.moved) {
      scene.current?.push((event.clientX - held.x) / width, (event.timeStamp - held.at) / 1000);
    }
    held.x = event.clientX;
    held.at = event.timeStamp;
  };
  const onPointerLeave = () => {
    scene.current?.lookAt(null);
    // Leaving always lets go, whatever happened between two technologies.
    hold(null);
  };

  const count = category
    ? TECH_NAMES.filter((name) => TECHNOLOGIES[name].category === category).length
    : TECH_NAMES.length;

  return (
    <div className="techorbit">
      <div
        ref={stageRef}
        className={cn(
          "techorbit__stage",
          !reduceMotion && "is-loose",
          highlighted && heldHere.current && "is-pointing"
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        // The browser has taken over, to scroll the page.
        onPointerCancel={() => {
          drag.current = null;
        }}
        // The click that ends a turn must not open anything.
        onClickCapture={(event) => {
          if (drag.current?.moved) event.stopPropagation();
          drag.current = null;
        }}
        onClick={(event) => {
          const name = technologyAt(event.nativeEvent);
          if (name) onOpen(name);
        }}
      >
        <canvas ref={backRef} className="techorbit__space" aria-hidden="true" />
        <div ref={hubRef} className="techorbit__hub" aria-hidden="true">
          <span key={category ?? "all"} className="techorbit__hub-text">
            <span className="techorbit__hub-count">{count}</span>
            <span className="techorbit__hub-label">{category ?? "Technologies"}</span>
          </span>
        </div>
        <canvas ref={frontRef} className="techorbit__space techorbit__space--front" aria-hidden="true" />

        <Keys buttons={buttons} hold={hold} onOpen={onOpen} />
      </div>

      <div className="techorbit__caption" aria-live="polite">
        {highlighted ? (
          <p key={highlighted} className="techorbit__caption-text">
            <strong>{highlighted}</strong> — {TECHNOLOGIES[highlighted].focus}
          </p>
        ) : (
          <p className="techorbit__caption-hint">
            {canHover
              ? "Point at a technology to see what it connects to, or drag to turn it."
              : "Swipe to turn it, or tap one to open it."}
          </p>
        )}
      </div>
    </div>
  );
}

export default TechOrbit;
