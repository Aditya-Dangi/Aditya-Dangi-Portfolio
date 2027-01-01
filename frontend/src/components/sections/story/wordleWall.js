import { clamp } from "./motion";
import { MODES } from "./wordleModes";

/**
 * The cards with the game modes, on the page behind the canvas.
 */

/** How long the tiles of a picture take to turn over, one after the other. */
const PLAY_MS = 900;
/** @param {HTMLElement} stage holds the cards ([data-modes]) */
export function createWall(stage) {
  const wall = stage.querySelector("[data-modes]");
  const cards = [...wall.children].map((element) => ({
    element,
    /** Where it is on the stage, in pixels. */
    now: { left: 0, top: 0, width: 1, height: 1 },
    /** The picture: its left top corner and size, in pixels. */
    picture: { left: 0, top: 0, size: 1 },
    since: -PLAY_MS,
    rise: 0,
    drawn: "",
  }));
  let area = { x: 0, y: 0, w: 1, h: 1 };
  let isStacked = false;
  let active = -1;
  let isMoving = false;

  const place = () => {
    const gap = isStacked ? 8 : Math.round(clamp(area.w / 80, 8, 14));
    const columns = isStacked ? 3 : 5;
    const rows = 15 / columns;
    const width = (area.w - gap * (columns - 1)) / columns;
    const height = (area.h - gap * (rows - 1)) / rows;
    let cell = 0;
    cards.forEach((card, mode) => {
      const wide = MODES[mode].isWide ? 2 : 1;
      card.now = {
        left: area.x + (cell % columns) * (width + gap),
        top: area.y + Math.floor(cell / columns) * (height + gap),
        width: width * wide + gap * (wide - 1),
        height,
      };
      cell += wide;
    });
  };

  const isOver = ([left, top, width, height], [x, y]) =>
    x > left && x < left + width && y > top && y < top + height;

  const draw = (card, mode, entered, pointer) => {
    const { now, element } = card;
    const { style } = element;
    const { width, height } = now;
    const isAcross = width > 170 && width > height * 1.5;
    const pad = clamp(Math.min(width, height) * 0.08, 7, 24);
    const words = isAcross ? 0 : width > 170 && height > 190 ? 74 : clamp(height * 0.24, 22, 40);
    const largest = isAcross ? width * 0.36 : width - pad * 2;
    const size = Math.min(largest, height - pad * 2 - words - (words ? pad * 0.5 : 0));
    card.picture = { left: now.left + pad, top: now.top + (isAcross ? (height - size) / 2 : pad), size };
    const isActive = mode === active;
    const glow = card.rise < 0.01 ? 0 : card.rise.toFixed(2);
    const drawn = [now.left, now.top, width, height, entered.toFixed(3), glow].join();
    if (drawn !== card.drawn) {
      card.drawn = drawn;
      style.opacity = entered;
      style.width = `${width}px`;
      style.height = `${height}px`;
      style.transform = `translate(${now.left}px, ${now.top + (1 - entered) * 40}px)`;
      style.setProperty("--pad", `${pad}px`);
      style.setProperty("--beside", isAcross ? `${pad * 1.8 + size}px` : `${pad}px`);
      element.classList.toggle("is-across", isAcross);
      element.classList.toggle("has-rule", isAcross ? width > 210 && height > 95 : words === 74);
      style.setProperty("--glow", glow);
    }
    if (isActive && pointer) {
      style.setProperty("--x", `${(pointer[0] - now.left).toFixed(0)}px`);
      style.setProperty("--y", `${(pointer[1] - now.top).toFixed(0)}px`);
    }
  };

  return {
    cards,
    isMoving: () => isMoving,
    /** The card under the pointer, or -1. */
    active: () => active,
    /** @param {{ x: number, y: number, w: number, h: number }} room for the cards */
    resize(room, stacked) {
      isStacked = stacked;
      area = room;
      place();
    },
    /**
     * @param {object} state
     * @param {(mode: number) => number} state.entered how far each card has come in, 0 to 1
     * @param {boolean} state.isOpen whether it can be pointed at
     */
    update({ entered, isOpen, pointer, dt, time }) {
      const isInside =
        isOpen && pointer && isOver([area.x, area.y - 12, area.w, area.h + 24], pointer);
      const under = isInside
        ? cards.findIndex(
            ({ now }) => isOver([now.left, now.top, now.width, now.height], pointer)
          )
        : -1;
      if (under >= 0 && under !== active) cards[under].since = time;
      active = under;

      const follow = 1 - Math.exp(-dt * 9);
      isMoving = false;
      cards.forEach((card, mode) => {
        const lift = (mode === active ? 1 : 0) - card.rise;
        card.rise += lift * follow;
        if (Math.abs(lift) > 0.01) isMoving = true;
        if (time - card.since < PLAY_MS) isMoving = true;
        draw(card, mode, entered(mode), pointer);
      });
    },
    /** How far a tile has turned over since its picture began to play, from 0 to 1. */
    turnOf: ({ since }, order, time) => clamp((time - since - order * 45) / 480),
  };
}
