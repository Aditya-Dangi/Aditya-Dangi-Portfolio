import { createFrameLoop } from "../../../lib/frameLoop";
import { clamp, ramp } from "../story/motion";
import { FLIGHT_S, OPEN_S, createPaperPlane } from "./paperPlane";

/** After the sheet lies open: it drops into the envelope, then the words appear. */
const SETTLE = [OPEN_S, OPEN_S + 0.5];
const WORDS = [OPEN_S + 0.2, OPEN_S + 0.9];
const END_S = WORDS[1];

/** How quickly the plane catches up with the scrollbar, per second. */
const FOLLOW = 7;
/** A jump to the letter still shows the plane coming in, this many seconds long. */
const SHORTEST_S = 1.5;
/** Somebody is already at the form: bring the letter at once. */
const HURRY_S = 0.4;

/** In screens: how long before the section holds still the plane sets off... */
const EARLY = 0.35;
/** ...and how long the open letter stays before the page moves on. */
const REST = 0.12;
/** Scrolling this far away from an empty letter lets it go again. */
const LET_GO_PX = 40;

const FIELDS = "input, textarea, button";

/** Free space kept above a section that is scrolled to; see lib/scroll.js. */
const GAP_PX = 16;

/**
 * The letter comes and goes with the scrollbar. The section holds still while
 * a paper plane flies in, unfolds and drops into the envelope; scrolling up
 * runs all of it backwards.
 *
 * `data-arrival` on the mail says where it is: "flying" while the letter is
 * still a plane, "settling" while it drops, and gone once it is simply there.
 * A letter somebody has started stays open wherever they scroll.
 *
 * @param {object} options
 * @param {HTMLElement} options.track the section and the scrolling it holds still for
 * @param {HTMLElement} options.mail
 * @param {HTMLElement} options.scene the form inside it
 * @param {HTMLElement} options.paper
 * @param {HTMLElement} options.envelope
 * @returns {() => void} stop, and leave the letter open
 */
export function arriveWithScroll({ track, mail, scene, paper, envelope }) {
  const section = mail.closest(".contact");
  const canvas = document.createElement("canvas");
  canvas.className = "contact__plane";
  canvas.setAttribute("aria-hidden", "true");
  section.append(canvas);
  const plane = createPaperPlane(canvas, section);

  // Links to the section or the letter lead to where the letter is open.
  const places = ["contact", "letter"].map((id) => {
    const place = document.createElement("span");
    place.className = "contact-track__place";
    place.dataset.place = id;
    track.append(place);
    return place;
  });

  const isTouch = !window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  let ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
  let start = 0;
  let end = 1;
  let wanted = 0;
  let progress = 0;
  let clock = 0;
  let isNear = false;
  let focusedAt = null;

  /** Position inside the section, whatever the letter is doing at the moment. */
  const measure = () => {
    let x = paper.offsetLeft;
    let y = paper.offsetTop;
    for (let node = paper.offsetParent; node && node !== section; node = node.offsetParent) {
      x += node.offsetLeft;
      y += node.offsetTop;
    }
    const tuck = envelope.offsetTop + envelope.offsetHeight - paper.offsetTop - paper.offsetHeight;
    // The sheet opens standing on the edge of the envelope.
    const raise = envelope.offsetHeight - tuck;
    return { x, y: y - raise, w: paper.offsetWidth, h: paper.offsetHeight, raise };
  };

  const layOut = () => {
    const sheet = measure();
    const screen = window.innerHeight;
    const height = section.offsetHeight;
    const run = track.offsetHeight - height;
    const header = parseInt(getComputedStyle(track).getPropertyValue("--header-h"), 10) || 64;
    // Held where the whole sheet fits below the header, or else at its bottom.
    const pin = Math.min(header, Math.max(screen - height, header + 12 - sheet.y));
    track.style.setProperty("--pin", `${pin}px`);
    mail.style.setProperty("--raise", `${-sheet.raise}px`);
    start = -pin - EARLY * screen;
    end = -pin + run - REST * screen;

    const open = end + (REST * screen) / 2 + header + GAP_PX;
    // On a phone the section starts well above the letter, and so do its links.
    places[0].style.top = `${height < screen * 1.35 ? open : 0}px`;
    places[1].style.top = `${open}px`;
    if (isNear) plane.resize(section.clientWidth, height, ratio, sheet, screen - pin);
  };

  const isStarted = () =>
    mail.dataset.stage !== "writing" ||
    ["name", "message", "email"].some((name) => scene.elements[name]?.value);

  const show = () => {
    const time = progress * END_S;
    const state = time < OPEN_S ? "flying" : time < END_S ? "settling" : "";
    if (state) mail.dataset.arrival = state;
    else delete mail.dataset.arrival;
    if (state === "settling") {
      mail.style.setProperty("--settle", ramp(time, ...SETTLE).toFixed(4));
      mail.style.setProperty("--words", clamp((time - WORDS[0]) / (WORDS[1] - WORDS[0])).toFixed(4));
    }
    if (state === "flying" && time > 0 && isNear) plane.draw(time, clock);
    else plane.clear();
  };

  const loop = createFrameLoop({
    draw: (dt) => {
      clock += dt;
      const step = (wanted - progress) * (1 - Math.exp(-dt * FOLLOW));
      const most = dt / (focusedAt === null ? SHORTEST_S : HURRY_S);
      progress += clamp(step, -most, most);
      if (Math.abs(wanted - progress) < 5e-4) progress = wanted;
      show();
      // In the air it keeps swaying; anywhere else there is nothing left to move.
      const isInAir = progress > 0 && progress * END_S < FLIGHT_S;
      if (progress === wanted && !isInAir) loop.setRunning(false);
    },
    isLively: () => progress !== wanted,
    onStrain: () => {
      if (ratio === 1) return;
      ratio = 1;
      layOut();
    },
  });

  const follow = () => {
    const passed = -track.getBoundingClientRect().top;
    const there = clamp((passed - start) / (end - start));
    if (focusedAt !== null && !isTouch && focusedAt - window.scrollY > LET_GO_PX) focusedAt = null;
    wanted = focusedAt !== null || isStarted() ? 1 : there;
    if (!isNear) {
      // Nobody is looking: no need to play it.
      progress = wanted;
      show();
    }
    loop.setRunning(isNear && (loop.running || progress !== wanted));
  };

  const onFocusIn = (event) => {
    if (!event.target.matches(FIELDS)) return;
    focusedAt = window.scrollY;
    follow();
  };
  const onFocusOut = (event) => {
    if (scene.contains(event.relatedTarget)) return;
    focusedAt = null;
  };

  const watcher = new IntersectionObserver(
    ([entry]) => {
      isNear = entry.isIntersecting;
      if (isNear) layOut();
      else plane.release();
      follow();
    },
    { rootMargin: "60% 0px" }
  );
  const refit = () => {
    layOut();
    follow();
    show();
  };
  const resizer = new ResizeObserver(refit);

  layOut();
  follow();
  watcher.observe(track);
  resizer.observe(section);
  resizer.observe(track);
  window.addEventListener("resize", refit);
  window.addEventListener("scroll", follow, { passive: true });
  scene.addEventListener("focusin", onFocusIn);
  scene.addEventListener("focusout", onFocusOut);

  return () => {
    loop.setRunning(false);
    watcher.disconnect();
    resizer.disconnect();
    window.removeEventListener("resize", refit);
    window.removeEventListener("scroll", follow);
    scene.removeEventListener("focusin", onFocusIn);
    scene.removeEventListener("focusout", onFocusOut);
    canvas.remove();
    places.forEach((place) => place.remove());
    delete mail.dataset.arrival;
    track.style.removeProperty("--pin");
  };
}
