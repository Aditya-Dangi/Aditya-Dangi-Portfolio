import React, { useEffect, useRef, useState } from "react";
import { FiBox } from "react-icons/fi";
import { cn } from "../../lib/cn";
import { useMediaQuery, usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { Button } from "../ui";

/**
 * `offset` is where the label sits from the point it marks, in px at full
 * size; `align` is the side of the line its text is on.
 */
const PARTS = [
  {
    id: "machine",
    title: "Java and Spring Boot",
    hint: "the matching",
    text: "Services and REST APIs that check every trade against the database.",
    offset: [-30, -96],
    align: "right",
  },
  {
    id: "sql",
    title: "SQL",
    hint: "PostgreSQL, MySQL",
    text: "The records each trade is matched against.",
    offset: [-52, -34],
    align: "right",
  },
  {
    id: "trades",
    title: "Trades arrive",
    hint: "out of order",
    text: "Up to 2,500 records at a time, in no particular order.",
    offset: [2, 92],
    align: "left",
  },
  {
    id: "ui",
    title: "Angular",
    hint: "settlement dashboard",
    text: "Where people search, filter and follow each trade.",
    offset: [16, 70],
    align: "left",
  },
  {
    id: "security",
    title: "Security",
    hint: "JWT and roles",
    text: "Sign-in and role checks in front of every request.",
    offset: [50, 80],
    align: "left",
  },
  {
    id: "flagged",
    title: "Flagged",
    hint: "held for review",
    text: "Trades that do not match wait here for a person.",
    offset: [36, 40],
    align: "left",
  },
  {
    id: "ai",
    title: "AI",
    hint: "LLM APIs, RAG, agents",
    text: "Work with language models, separate from the trade system.",
    offset: [8, 44],
    align: "left",
  },
  {
    id: "settled",
    title: "Settled",
    hint: "in order",
    text: "Matched, sorted and ready to report.",
    offset: [-12, -80],
    align: "right",
  },
];

/** Space kept for a label, closed and opened, so none runs off the stage. */
const LABEL_WIDTH = 150;
const CARD_WIDTH = 236;
const LABEL_HEIGHT = 50;
const CARD_HEIGHT = 94;
/** Parts bob by less than this; their labels hold still so the text stays sharp. */
const SLACK = 5;

/** `held`, moved only as far as it takes to be within SLACK of `wanted`. */
const follow = (held, wanted) => Math.min(wanted + SLACK, Math.max(wanted - SLACK, held));

const FIRST_OPEN_MS = 1500;
const STAY_OPEN_MS = 24000;
const STAY_CLOSED_MS = 2600;

/**
 * The logo as a cube that unfolds into a trade-sorting machine. The 3D code
 * loads after the page has painted; this component owns the labels, which are
 * real buttons laid over the canvas.
 */
export function HeroCube() {
  const ref = useRef(null);
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const labelRefs = useRef({});
  const lineRefs = useRef({});
  const [status, setStatus] = useState("loading");
  const [open, setOpen] = useState(false);
  const [isAuto, setIsAuto] = useState(true);
  const [active, setActive] = useState(null);
  const [visible, setVisible] = useState(false);
  const reduceMotion = usePrefersReducedMotion();
  const canHover = useMediaQuery("(hover: hover) and (pointer: fine)");

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const host = ref.current;
    let scene;
    let cancelled = false;
    // A canvas keeps the state of its last scene, so each scene gets its own.
    const canvas = document.createElement("canvas");
    let cleanup = () => {};
    const header = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--header-h")
    );
    let lastLabels;
    const lastPlace = {};
    const held = {};
    const shownAt = {};
    let lastLayout = 0;

    // Written straight to the DOM: this runs on every frame.
    const onLayout = ({ shown, unit, width, points, lifts }) => {
      // Read before anything is written, while the layout is still current.
      const stage = canvasRef.current.getBoundingClientRect();
      const covered = Math.max(0, header - stage.top);
      // Text is only sharp on whole pixels of the screen, and the stage may sit between two.
      const onPixel = (value, start) => Math.round(value + start) - start;
      // It glides there, so a label neither jumps by pixels nor rests between two.
      const now = performance.now();
      const pace = reduceMotion || now - lastLayout > 100 ? 1 : 1 - Math.exp((lastLayout - now) / 70);
      lastLayout = now;
      const glide = (from, to) => {
        const next = from === undefined ? to : from + (to - from) * pace;
        return Math.abs(to - next) < 0.04 ? to : next;
      };
      // Setting it restyles every label, so only while it changes.
      const labels = shown.toFixed(3);
      if (labels !== lastLabels) host.style.setProperty("--labels", labels);
      lastLabels = labels;
      if (!shown) return;
      const scale = Math.min(1.25, Math.max(0.7, unit / 73));
      PARTS.forEach(({ id, offset, align }) => {
        const [x, y] = points[id];
        const [heldX, heldY] = (!reduceMotion && held[id]) || points[id];
        held[id] = [follow(heldX, x), follow(heldY, y)];
        const room = LABEL_WIDTH + (CARD_WIDTH - LABEL_WIDTH) * lifts[id];
        const limit = align === "right" ? Infinity : width - room;
        const toX = onPixel(Math.min(held[id][0] + offset[0] * scale, limit), stage.left);
        // An opened card also keeps clear of the page header above it.
        const half = (LABEL_HEIGHT + (CARD_HEIGHT - LABEL_HEIGHT) * lifts[id]) / 2;
        const top = half + (covered + 6) * lifts[id];
        const toY = onPixel(
          Math.max(top, Math.min(held[id][1] + offset[1] * scale, stage.height - half)),
          stage.top
        );
        const endX = glide(shownAt[id]?.[0], toX);
        const endY = glide(shownAt[id]?.[1], toY);
        shownAt[id] = [endX, endY];
        const label = labelRefs.current[id];
        const line = lineRefs.current[id];
        if (!label || !line) return;
        const place = [x, y, endX, endY].map((value) => value.toFixed(2)).join(" ");
        if (place === lastPlace[id]) return;
        lastPlace[id] = place;
        label.style.transform = `translate(${endX.toFixed(3)}px, ${endY.toFixed(3)}px)`;
        line.firstChild.setAttribute("d", `M${x.toFixed(1)} ${y.toFixed(1)}L${endX.toFixed(1)} ${endY.toFixed(1)}`);
        line.lastChild.setAttribute("cx", x.toFixed(1));
        line.lastChild.setAttribute("cy", y.toFixed(1));
      });
    };

    const start = async () => {
      try {
        const [{ createCubeScene }] = await Promise.all([
          import("./cube/scene"),
          document.fonts?.load("700 32px Archivo"),
        ]);
        if (cancelled) return;
        scene = createCubeScene(canvas, {
          still: reduceMotion,
          light: window.matchMedia("(max-width: 720px)").matches,
          onLayout,
        });
        await scene.warmUp();
      } catch {
        // No WebGL, or the chunk failed to load: keep the drawn logo.
        if (!cancelled) setStatus("failed");
        return;
      }
      // Left while it was getting ready.
      if (cancelled) {
        scene.dispose();
        return;
      }
      sceneRef.current = scene;
      canvasRef.current.append(canvas);
      const stage = canvasRef.current.parentElement;
      const resizer = new ResizeObserver(() => {
        if (stage.clientWidth) scene.resize(stage.clientWidth, stage.clientHeight);
      });
      resizer.observe(stage);
      const theme = new MutationObserver(() => scene.refreshTheme());
      theme.observe(document.documentElement, { attributeFilter: ["data-theme"] });
      cleanup = () => {
        resizer.disconnect();
        theme.disconnect();
        scene.dispose();
        canvas.remove();
        sceneRef.current = null;
        // The next scene has to be started, so it must become ready anew.
        setStatus("loading");
      };
      setOpen(reduceMotion);
      setStatus("ready");
    };

    // Let the name and buttons paint before the 3D code competes for time.
    const idle = window.requestIdleCallback ?? ((callback) => setTimeout(callback, 300));
    const cancelIdle = window.cancelIdleCallback ?? clearTimeout;
    const handle = idle(start, { timeout: 1500 });

    return () => {
      cancelled = true;
      cancelIdle(handle);
      cleanup();
    };
  }, [reduceMotion]);

  const isReady = status === "ready";

  useEffect(() => {
    if (isReady) sceneRef.current?.setRunning(visible && !reduceMotion);
  }, [isReady, visible, reduceMotion]);
  useEffect(() => {
    sceneRef.current?.setOpen(open);
  }, [isReady, open]);
  useEffect(() => {
    sceneRef.current?.setActive(active);
  }, [isReady, active]);

  // Folds and unfolds by itself until someone takes over, and never under a
  // pointer that is reading a label.
  useEffect(() => {
    if (!isReady || !isAuto || !visible || active || reduceMotion) return undefined;
    const isFirst = !ref.current.dataset.opened;
    const wait = open ? STAY_OPEN_MS : isFirst ? FIRST_OPEN_MS : STAY_CLOSED_MS;
    const timer = setTimeout(() => {
      ref.current.dataset.opened = "true";
      setOpen(!open);
    }, wait);
    return () => clearTimeout(timer);
  }, [isReady, isAuto, visible, active, open, reduceMotion]);

  // The whole scene leans a little toward the pointer.
  useEffect(() => {
    if (!isReady || !canHover || reduceMotion) return undefined;
    const hero = ref.current.closest(".hero");
    const onMove = (event) => {
      const bounds = hero.getBoundingClientRect();
      sceneRef.current?.setLean(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        ((event.clientY - bounds.top) / bounds.height) * 2 - 1
      );
    };
    const onLeave = () => sceneRef.current?.setLean(0, 0);
    hero.addEventListener("pointermove", onMove, { passive: true });
    hero.addEventListener("pointerleave", onLeave);
    return () => {
      hero.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerleave", onLeave);
    };
  }, [isReady, canHover, reduceMotion]);

  const toggle = () => {
    setIsAuto(false);
    setActive(null);
    setOpen((value) => !value);
  };

  const hitTest = (event) => {
    const bounds = canvasRef.current.getBoundingClientRect();
    return sceneRef.current?.hitTest(event.clientX - bounds.left, event.clientY - bounds.top) ?? null;
  };

  const onPointerMove = (event) => {
    if (event.pointerType !== "mouse") return;
    const hit = hitTest(event);
    canvasRef.current.style.cursor = hit === "cube" ? "pointer" : "";
    setActive(hit === "cube" ? null : hit);
  };

  const onClick = (event) => {
    const hit = hitTest(event);
    if (hit === "cube") toggle();
    else setActive(hit);
  };

  const onPointerLeave = (event) => {
    // A finger "leaves" as it lifts; keep what was tapped on show.
    if (event.pointerType !== "mouse") return;
    sceneRef.current?.clearPeek();
    setActive(null);
  };

  const current = PARTS.find((part) => part.id === active);

  return (
    <div
      ref={ref}
      className={cn("cube", isReady && "is-ready", open && "is-open")}
      role="group"
      aria-label="The ASD logo as a cube that unfolds into a machine sorting trades"
      onPointerLeave={onPointerLeave}
    >
      <div className="cube__stage">
        <div
          ref={canvasRef}
          className="cube__canvas"
          aria-hidden="true"
          onPointerMove={onPointerMove}
          onClick={onClick}
        />

        {status === "failed" && <CubeDrawing />}

        <svg className="cube__lines" aria-hidden="true">
          {PARTS.map(({ id }) => (
            <g
              key={id}
              ref={(node) => {
                lineRefs.current[id] = node;
              }}
              className={cn(id === active && "is-active")}
            >
              <path />
              <circle r="3" />
            </g>
          ))}
        </svg>

        {PARTS.map(({ id, title, hint, text, align }) => (
          <button
            key={id}
            ref={(node) => {
              labelRefs.current[id] = node;
            }}
            type="button"
            className={cn("cube__label", `cube__label--${align}`, id === active && "is-active")}
            tabIndex={open ? undefined : -1}
            aria-hidden={open ? undefined : true}
            onPointerEnter={() => setActive(id)}
            onFocus={() => setActive(id)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(id)}
          >
            <span className="cube__card">
              <strong>{title}</strong>
              <span className="cube__hint">{hint}</span>
              <span className="cube__more">
                <span className="cube__clip">
                  <span className="cube__text">{text}</span>
                </span>
              </span>
            </span>
          </button>
        ))}
      </div>

      <div className="cube__footer">
        <p className="cube__caption" aria-hidden="true">
          {current ? (
            <>
              <strong>{current.title}</strong> {current.text}
            </>
          ) : (
            `Tap ${open ? "any part to see what it does" : "the cube to open it"}.`
          )}
        </p>
        {isReady && (
          <Button variant="secondary" size="sm" className="cube__toggle" onClick={toggle}>
            <FiBox aria-hidden="true" />
            {open ? "Fold the cube" : "Open the cube"}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Stand-in for browsers that cannot draw the 3D scene. */
function CubeDrawing() {
  return (
    <svg className="cube__drawing" viewBox="0 0 64 64" aria-hidden="true">
      <path fill="var(--text-primary)" d="M7 18L32 32.4V61L7 46.6Z" />
      <path fill="var(--accent)" d="M32 3.6L57 18L32 32.4L7 18Z" />
      <path fill="var(--text-tertiary)" d="M57 18L32 32.4V61L57 46.6Z" />
    </svg>
  );
}

export default HeroCube;
