import React, { useCallback, useEffect, useRef, useState } from "react";
import { FiArrowUpRight, FiBox, FiMaximize2, FiPlay } from "react-icons/fi";
import { cn } from "../../lib/cn";
import { startAutoScroll } from "../../lib/autoScroll";
import { rehearse } from "../../lib/rehearse";
import { shownTheme, watchTheme } from "../../lib/theme";
import { useMediaQuery, usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { Button } from "../ui";
import { FIRST_VIEW, PARTS, VIEWS, labelOf } from "./cube/parts";

/** Loads a room, and lets it do what should be done before it is first drawn. */
const load = async (name, module) => {
  const room = await module;
  await room.prepare?.();
  return room[name];
};
/** Parts that can be opened, and what is inside. */
const ROOMS = {
  pages: () => load("DocumentsRoom", import("./cube/DocumentsRoom")),
  vectors: () => load("MeaningRoom", import("./cube/MeaningRoom")),
  machine: () => load("JavaRoom", import("./cube/JavaRoom")),
  security: () => load("SecurityRoom", import("./cube/SecurityRoom")),
  dropped: () => load("HeldBackRoom", import("./cube/HeldBackRoom")),
  answers: () => load("AnswersRoom", import("./cube/AnswersRoom")),
  ui: () => load("AngularRoom", import("./cube/AngularRoom")),
  agents: () => load("AgentsRoom", import("./cube/AgentsRoom")),
};

/** Space kept for a label, closed and opened, so none runs off the stage. */
const LABEL_WIDTH = 200;
/** How far a label may reach out of the cube's own space on the left. */
const LABEL_OVERLAP = 77;
const CARD_WIDTH = 236;
const LABEL_HEIGHT = 66;
const CARD_HEIGHT = 110;
/** Parts bob by less than this; their labels hold still so the text stays sharp. */
const SLACK = 5;

/** `held`, moved only as far as it takes to be within SLACK of `wanted`. */
const follow = (held, wanted) => Math.min(wanted + SLACK, Math.max(wanted - SLACK, held));

/** Pointing at a part this long is taken as interest. */
const PREPARE_MS = 350;
const FIRST_OPEN_MS = 1500;
const STAY_OPEN_MS = 24000;
const STAY_CLOSED_MS = 2600;

/**
 * The logo as a cube that unfolds into an AI that reads documents. The 3D code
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
  const [view, setView] = useState(FIRST_VIEW);
  const [visible, setVisible] = useState(false);
  /** The part someone may go into, or is in: its id, `isOpen`, and `Inside`, the component once it is here. */
  const [room, setRoom] = useState(null);
  const [isCovered, setIsCovered] = useState(false);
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
    let theme;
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
        const isRight = align === "right";
        const limit = isRight ? Infinity : width - room;
        // What is said about the whole cube stands to the left of it.
        const least = isRight ? LABEL_WIDTH - LABEL_OVERLAP : 0;
        const toX = onPixel(Math.max(least, Math.min(held[id][0] + offset[0] * scale, limit)), stage.left);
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
        theme = shownTheme();
        scene = await createCubeScene(canvas, {
          still: reduceMotion,
          light: window.matchMedia("(max-width: 720px)").matches,
          onLayout,
        });
        await scene.warmUp();
        await rehearse();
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
      const unwatchTheme = watchTheme(stage, scene.refreshTheme, theme);
      cleanup = () => {
        resizer.disconnect();
        unwatchTheme();
        scene.dispose();
        canvas.remove();
        sceneRef.current = null;
        // The next scene has to be started, so it must become ready anew.
        setStatus("loading");
        // And a room has nothing left to go back into.
        setRoom(null);
        setIsCovered(false);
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
    if (isReady) sceneRef.current?.setRunning(visible && !reduceMotion && !isCovered);
  }, [isReady, visible, reduceMotion, isCovered]);
  useEffect(() => {
    sceneRef.current?.setOpen(open);
  }, [isReady, open]);
  useEffect(() => {
    sceneRef.current?.setActive(active);
  }, [isReady, active]);
  useEffect(() => {
    sceneRef.current?.setView(view);
  }, [isReady, view]);

  // Folds and unfolds by itself until someone takes over, and never under a
  // pointer that is reading a label.
  useEffect(() => {
    if (!isReady || !isAuto || !visible || active || room?.isOpen || reduceMotion) return undefined;
    const isFirst = !ref.current.dataset.opened;
    const wait = open ? STAY_OPEN_MS : isFirst ? FIRST_OPEN_MS : STAY_CLOSED_MS;
    const timer = setTimeout(() => {
      ref.current.dataset.opened = "true";
      setOpen(!open);
    }, wait);
    return () => clearTimeout(timer);
  }, [isReady, isAuto, visible, active, open, room?.isOpen, reduceMotion]);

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

  /* --- going into a part --- */
  const enter = (id) => {
    // A room takes its part over from the cube, so the cube has to be there.
    if (!isReady || room?.isOpen) return;
    setIsAuto(false);
    sceneRef.current?.pull(id);
    setRoom((now) => ({ ...(now?.id === id && now), id, isOpen: true }));
  };
  // Its room gets ready while someone reads the label, so it opens at once.
  useEffect(() => {
    if (!isReady || !ROOMS[active]) return undefined;
    const timer = setTimeout(() => setRoom((now) => (now?.isOpen || now?.id === active ? now : { id: active })), PREPARE_MS);
    return () => clearTimeout(timer);
  }, [isReady, active]);
  const roomId = room?.id;
  useEffect(() => {
    if (!roomId) return undefined;
    let cancelled = false;
    ROOMS[roomId]().then(
      (Inside) => {
        if (!cancelled) setRoom((now) => now && { ...now, Inside });
      },
      () => {
        if (cancelled) return;
        sceneRef.current?.pull(null);
        setRoom(null);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [roomId]);
  // Nobody went in, and the cube is out of sight.
  useEffect(() => {
    if (!visible) setRoom((now) => (now?.isOpen ? now : null));
  }, [visible]);
  /** On the screen, not on the canvas. Null once the cube has gone. */
  const locate = useCallback(() => {
    if (!sceneRef.current) return null;
    const { left, top } = canvasRef.current.getBoundingClientRect();
    const place = sceneRef.current.locate(roomId);
    return { ...place, x: place.x + left, y: place.y + top };
  }, [roomId]);
  const onRoomReady = useCallback(() => {
    sceneRef.current?.setGone(roomId);
    setActive(null);
    setIsCovered(true);
  }, [roomId]);
  const onRoomClosed = useCallback(() => {
    sceneRef.current?.setGone(null);
    sceneRef.current?.pull(null);
    setIsCovered(false);
    setRoom(null);
    // The labels are not shown on a phone.
    const label = labelRefs.current[roomId];
    const back = label?.offsetParent ? label : ref.current?.querySelector(".cube__toggle");
    // The page comes back in pieces. This one is needed first.
    const part = back?.closest("[inert]");
    if (part) part.inert = false;
    back?.focus({ preventScroll: true });
    setActive(null);
  }, [roomId]);

  const toggle = () => {
    setIsAuto(false);
    setActive(null);
    setOpen((value) => !value);
  };

  const pick = (id) => {
    setIsAuto(false);
    setActive(null);
    setView(id);
    setOpen(true);
  };

  const hitTest = (event) => {
    const bounds = canvasRef.current.getBoundingClientRect();
    return sceneRef.current?.hitTest(event.clientX - bounds.left, event.clientY - bounds.top) ?? null;
  };

  const onPointerMove = (event) => {
    if (event.pointerType !== "mouse") return;
    const hit = hitTest(event);
    canvasRef.current.style.cursor = hit === "cube" || ROOMS[hit] ? "pointer" : "";
    // It has to be here by the time it is clicked.
    if (ROOMS[hit] && hit !== active) ROOMS[hit]().catch(() => {});
    setActive(hit === "cube" ? null : hit);
  };

  const onClick = (event) => {
    const hit = hitTest(event);
    if (hit === "cube") toggle();
    // The first tap says what it is, the second goes in.
    else if (ROOMS[hit] && (canHover || hit === active)) enter(hit);
    else setActive(hit);
  };

  const onPointerLeave = (event) => {
    // A finger "leaves" as it lifts; keep what was tapped on show.
    if (event.pointerType !== "mouse") return;
    sceneRef.current?.clearPeek();
    setActive(null);
  };

  const current = PARTS.find((part) => part.id === active);
  const about = VIEWS.find(({ id }) => id === view);

  return (
    <div
      ref={ref}
      className={cn("cube", isReady && "is-ready", open && "is-open")}
      role="group"
      aria-label="The ASD logo as a cube that unfolds into an AI that reads documents and proves its answers"
    >
      <div className="cube__stage" onPointerLeave={onPointerLeave}>
        <div
          ref={canvasRef}
          className="cube__canvas"
          aria-hidden="true"
          onPointerMove={onPointerMove}
          onClick={onClick}
        />

        {status === "failed" && <CubeDrawing />}

        <svg className="cube__lines" aria-hidden="true">
          {PARTS.map((part) => (
            <g
              key={part.id}
              ref={(node) => {
                lineRefs.current[part.id] = node;
              }}
              className={cn(part.id === active && "is-active", labelOf(part, view).isOff && "is-off")}
            >
              <path />
              <circle r="3" />
            </g>
          ))}
        </svg>

        {PARTS.map((part) => {
          const { id, title, text, align } = part;
          const { kind, isProject, step, hint, isOff } = labelOf(part, view);
          return (
            <button
              key={id}
              ref={(node) => {
                labelRefs.current[id] = node;
              }}
              type="button"
              className={cn(
                "cube__label",
                `cube__label--${align}`,
                isProject && "is-project",
                isOff && "is-off",
                id === active && "is-active"
              )}
              tabIndex={open ? undefined : -1}
              aria-hidden={open ? undefined : true}
              onPointerEnter={() => {
                ROOMS[id]?.().catch(() => {});
                setActive(id);
              }}
              onFocus={() => setActive(id)}
              onBlur={() => setActive(null)}
              onClick={() => (ROOMS[id] ? enter(id) : setActive(id))}
            >
              <span className="cube__card">
                <span className="cube__kind">{kind}</span>
                <strong>
                  {step && <span className="cube__step">{step}</span>}
                  {title}
                  {ROOMS[id] && <FiMaximize2 className="cube__enter" aria-hidden="true" />}
                </strong>
                <span className="cube__hint">{hint}</span>
                <span className="cube__more">
                  <span className="cube__clip">
                    <span className="cube__text">{text}</span>
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="cube__footer">
        {current && (
          <p className={cn("cube__caption", labelOf(current, view).isProject && "is-project")} aria-hidden="true">
            <span className="cube__kind">
              {labelOf(current, view).kind}
              {labelOf(current, view).step && `, step ${labelOf(current, view).step}`}
            </span>
            <strong>{current.title}</strong> {current.text}
          </p>
        )}
        <p className={cn("cube__about", `is-${about.kind?.toLowerCase() ?? "both"}`)} aria-live="polite">
          {about.kind && <span className="cube__kind">{about.kind}</span>}
          <strong>{about.title}</strong> <span>{about.text}</span>{" "}
          <span className="cube__tap">{open ? "Tap any part to see what it does." : "Tap the cube to open it."}</span>{" "}
          {about.link?.href && (
            <a href={about.link.href} target="_blank" rel="noreferrer">
              {about.link.label}
              <FiArrowUpRight aria-hidden="true" />
            </a>
          )}
        </p>
        <div className="cube__views" role="group" aria-label="What the cube shows in colour">
          {VIEWS.map(({ id, name }) => (
            <button key={id} type="button" className={cn(id === view && "is-on")} aria-pressed={id === view} onClick={() => pick(id)}>
              {name}
            </button>
          ))}
        </div>
        {ROOMS[active] && (
          <Button variant="accent" size="sm" className="cube__inside" onClick={() => enter(active)}>
            <FiMaximize2 aria-hidden="true" />
            Go inside
          </Button>
        )}
        {isReady && (
          <Button variant="secondary" size="sm" className="cube__toggle" onClick={toggle}>
            <FiBox aria-hidden="true" />
            <span className="cube__fold">{open ? "Fold the cube" : "Open the cube"}</span>
          </Button>
        )}
        {!reduceMotion && !ROOMS[active] && (
          <Button variant="ghost" size="sm" className="cube__play" onClick={startAutoScroll}>
            <FiPlay aria-hidden="true" />
            Auto-scroll
          </Button>
        )}
      </div>

      {room?.Inside && <room.Inside isOpen={Boolean(room.isOpen)} locate={locate} onReady={onRoomReady} onClosed={onRoomClosed} />}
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
