import { useCallback, useEffect, useRef, useState } from "react";
import { nextFrame } from "../../../../lib/frames";
import { shownTheme, watchTheme } from "../../../../lib/theme";
import { useMediaQuery, usePrefersReducedMotion } from "../../../../hooks/useMediaQuery";

const LEAVE_MS = 240;
/** Scrolling this far means moving on. */
const SCROLL_PX = 70;
/** How far beside a thing still counts as on it, in pixels. */
const SPARE = { mouse: 5, touch: 22 };
/** Things also move under a pointer that holds still. */
const LOOK_MS = 100;

/** Written straight to the DOM: this runs on every frame. */
export const putAt = (element, [x, y]) => {
  if (element) element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
};

/** The same for a `.room__tip`, which is up to 17rem wide and stays on the screen. */
export const putTipAt = (element, [x, y]) => {
  if (element) element.style.transform = `translate(clamp(9rem, ${x.toFixed(1)}px, 100vw - 9rem), ${y.toFixed(1)}px)`;
};

/** Parts of the page with more elements than this are divided further. */
const PART_SIZE = 90;
const partsOf = (element) =>
  element.getElementsByTagName("*").length <= PART_SIZE || !element.children.length ? [element] : [...element.children].flatMap(partsOf);
const behind = new Set();
let latest = 0;

/**
 * Takes the page behind a room out of reach of the keyboard, or brings it
 * back. One part in each frame: for the whole page at once, the browser would
 * need several.
 */
async function setBehind(isBehind) {
  latest += 1;
  const own = latest;
  for (const part of isBehind ? partsOf(document.getElementById("root")) : [...behind]) {
    await nextFrame();
    if (own !== latest) return;
    part.inert = isBehind;
    if (isBehind) behind.add(part);
    else behind.delete(part);
  }
}

/**
 * Everything the rooms of the cube have in common: getting ready out of sight,
 * taking over from the cube, pointing and turning, and the ways out.
 *
 * @param {object} options
 * @param {boolean} options.isOpen
 * @param {() => object | null} options.locate the part as the cube shows it now, null without a cube
 * @param {() => void} options.onReady the room shows the part itself, so the cube can hide it
 * @param {() => void} options.onClosed
 * @param {(canvas: HTMLCanvasElement, options: object) => Promise<object>} options.create
 * @param {(layout: object, hovered: number) => void} options.onLayout on every frame
 * @param {(scene: object, x: number, y: number, spare: number) => number} options.find what is there, or -1
 * @param {(found: number) => void} [options.onPress]
 * @param {React.RefObject<HTMLElement>} [options.focusRef] what gets the focus where there is a keyboard
 */
export function useRoom(options) {
  const { isOpen, focusRef } = options;
  const ref = useRef(null);
  const stageRef = useRef(null);
  const panelRef = useRef(null);
  const scene = useRef(null);
  const canvasRef = useRef(null);
  const drag = useRef(null);
  const hoveredRef = useRef(-1);
  /** Where a mouse is, on the screen. */
  const mouse = useRef(null);
  const [phase, setPhase] = useState("opening");
  const [hovered, setHovered] = useState(-1);
  const [failed, setFailed] = useState(false);
  const [isMade, setIsMade] = useState(false);
  const reduceMotion = usePrefersReducedMotion();
  const canHover = useMediaQuery("(hover: hover) and (pointer: fine)");
  /** Its words come a frame after its title, as setting them all takes longer than one. */
  const [isFull, setIsFull] = useState(false);
  const calls = useRef(options);
  calls.current = options;

  useEffect(() => {
    let cancelled = false;
    nextFrame().then(() => !cancelled && setIsFull(true));
    return () => {
      cancelled = true;
    };
  }, []);

  /* --- leaving: back into the cube, or straight on when the page moves --- */
  const leave = useCallback((isQuick) => {
    setPhase((now) => {
      if (now === "closing" || now === "leaving") return now;
      const place = calls.current.locate();
      if (!isQuick && now === "open" && scene.current && place) {
        scene.current.close(place);
        return "closing";
      }
      setTimeout(() => calls.current.onClosed(), LEAVE_MS);
      return "leaving";
    });
  }, []);

  /* --- pointing at things --- */
  const point = useCallback((found) => {
    if (found === hoveredRef.current) return;
    hoveredRef.current = found;
    setHovered(found);
    scene.current?.setHovered(found);
  }, []);
  const under = useCallback(({ clientX, clientY, pointerType }) => {
    if (!scene.current) return -1;
    const { left, top } = stageRef.current.getBoundingClientRect();
    return calls.current.find(scene.current, clientX - left, clientY - top, SPARE[pointerType] ?? SPARE.mouse);
  }, []);

  /* --- getting ready --- */
  useEffect(() => {
    const host = stageRef.current;
    const canvas = document.createElement("canvas");
    canvasRef.current = canvas;
    let made;
    let isWarming = false;
    let lastLook = 0;
    let unwatchTheme = () => {};
    let cancelled = false;

    const measure = () => {
      const [w, h] = [host.clientWidth, host.clientHeight];
      // It is told once more when the room has left the page.
      if (!w) return;
      const box = host.getBoundingClientRect();
      const panel = panelRef.current.getBoundingClientRect();
      const isBeside = panel.left - box.left + panel.width < w * 0.7;
      const area = isBeside
        ? [panel.right - box.left + 16, 16, w - (panel.right - box.left) - 40, h - 32]
        : [8, 24, w - 16, panel.top - box.top - 32];
      made?.resize(w, h, area);
    };
    const resizer = new ResizeObserver(measure);

    (async () => {
      try {
        // What brought it here shows first.
        await nextFrame();
        await nextFrame();
        if (cancelled) return;
        const theme = shownTheme();
        const ready = await calls.current.create(canvas, {
          light: window.matchMedia("(max-width: 720px)").matches,
          still: reduceMotion,
          onLayout: (layout) => {
            const now = performance.now();
            if (mouse.current && layout.opened === 1 && !drag.current && now - lastLook > LOOK_MS) {
              lastLook = now;
              point(under(mouse.current));
            }
            if (layout.opened >= 0.7) calls.current.onLayout(layout, hoveredRef.current);
          },
          onClosed: () => calls.current.onClosed(),
        });
        if (cancelled) {
          ready.dispose();
          return;
        }
        made = ready;
        measure();
        isWarming = true;
        try {
          await made.warmUp();
        } finally {
          isWarming = false;
          if (cancelled) made.dispose();
        }
        if (cancelled) return;
        scene.current = made;
        resizer.observe(host);
        unwatchTheme = watchTheme(host, made.refreshTheme, theme);
      } catch {
        // What the room does needs no graphics.
        if (cancelled) return;
        setFailed(true);
      }
      setIsMade(true);
    })();
    return () => {
      cancelled = true;
      resizer.disconnect();
      unwatchTheme();
      // Its shaders cannot be thrown away while they are being compiled.
      if (!isWarming) made?.dispose();
      canvas.remove();
      scene.current = null;
    };
  }, [reduceMotion, point, under]);

  /* --- taking over from the cube, once the part has come out of it --- */
  useEffect(() => {
    if (!isOpen || !isMade) return undefined;
    let frame = 0;
    const start = () => {
      const place = calls.current.locate();
      // The cube has gone, and this room is about to.
      if (!place) return;
      if (scene.current && !place.isOut) {
        frame = requestAnimationFrame(start);
        return;
      }
      if (scene.current) {
        scene.current.open(place);
        scene.current.setRunning(!reduceMotion);
        stageRef.current.append(canvasRef.current);
      }
      calls.current.onReady();
      setPhase((now) => (now === "opening" ? "open" : now));
    };
    start();
    return () => cancelAnimationFrame(frame);
  }, [isOpen, isMade, reduceMotion]);

  /* --- the page behind stays where it is, and out of reach of the keyboard --- */
  useEffect(() => {
    if (!isOpen) return undefined;
    const from = window.scrollY;
    setBehind(true);
    const onScroll = () => {
      if (Math.abs(window.scrollY - from) > SCROLL_PX) leave(true);
    };
    const onKey = (event) => {
      if (event.key === "Escape") leave(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      setBehind(false);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, leave]);

  useEffect(() => {
    // On a touch screen this would throw the keyboard up.
    if (phase === "open") ((canHover && focusRef?.current) || ref.current).focus({ preventScroll: true });
  }, [phase, canHover, focusRef]);

  /* --- dragging to turn the whole --- */
  const stageProps = {
    onPointerDown(event) {
      if (!event.isPrimary || event.button !== 0) return;
      drag.current = { x: event.clientX, from: event.clientX, moved: false };
    },
    onPointerMove(event) {
      const { clientX, clientY, pointerType } = event;
      if (pointerType !== "touch") mouse.current = { clientX, clientY, pointerType };
      const held = drag.current;
      if (!held) {
        if (event.pointerType !== "touch" && phase === "open") point(under(event));
        return;
      }
      if (!held.moved && Math.abs(event.clientX - held.from) > 5) {
        held.moved = true;
        stageRef.current.setPointerCapture(event.pointerId);
        point(-1);
      }
      if (held.moved) scene.current?.turnBy((held.x - event.clientX) * 0.006);
      held.x = event.clientX;
    },
    onPointerUp(event) {
      const held = drag.current;
      drag.current = null;
      if (!held || held.moved || phase !== "open") return;
      const found = under(event);
      // The first tap says what it is, a mouse has done that already.
      if (event.pointerType === "touch" && found !== hoveredRef.current) point(found);
      else if (found >= 0) calls.current.onPress?.(found);
    },
    onPointerCancel() {
      drag.current = null;
    },
    onPointerLeave() {
      mouse.current = null;
      if (canHover) point(-1);
    },
  };

  return { ref, stageRef, panelRef, stageProps, scene, isOpen, isFull, phase, hovered, point, leave, failed, canHover, reduceMotion };
}
