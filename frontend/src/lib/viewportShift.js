/** Smaller differences than this are rounding, not a shift. */
const LEAST_PX = 2;
const TYPES = "input, textarea, select, [contenteditable]";

/**
 * Safari on iOS 26 can keep the page shifted after its keyboard has closed:
 * everything fixed or sticky then sits too high, by up to the height of the
 * keyboard (WebKit bug 297779). It does report by how much, so `--view-shift`
 * carries that to the styles, which move those parts back. It is 0 wherever
 * the browser gets it right.
 *
 * @returns {() => void} stops watching
 */
export function watchViewportShift() {
  const view = window.visualViewport;
  if (!view) return () => {};
  const root = document.documentElement;
  let shift = 0;
  let frame = 0;

  const read = () => {
    frame = 0;
    // Nothing to put right, so nothing below has to be looked up.
    if (!shift && view.offsetTop < LEAST_PX) return;
    // While typing, or zoomed in with two fingers, a shift is as it should be.
    if (document.activeElement?.matches(TYPES)) return;
    const isZoomed = Math.abs(view.scale - 1) > 0.01;
    // Pulled past an end of the page, the view moves for a moment as well.
    const isPulled =
      window.scrollY <= 0 || window.scrollY + window.innerHeight >= root.scrollHeight - 1;
    if (isPulled && !isZoomed && view.offsetTop >= LEAST_PX) return;
    const next = isZoomed || view.offsetTop < LEAST_PX ? 0 : Math.round(view.offsetTop);
    if (next === shift) return;
    shift = next;
    if (shift) root.style.setProperty("--view-shift", `${shift}px`);
    else root.style.removeProperty("--view-shift");
  };
  const queue = () => {
    frame = frame || requestAnimationFrame(read);
  };

  view.addEventListener("resize", queue);
  view.addEventListener("scroll", queue);
  window.addEventListener("scroll", queue, { passive: true });
  document.addEventListener("focusout", queue);
  return () => {
    cancelAnimationFrame(frame);
    view.removeEventListener("resize", queue);
    view.removeEventListener("scroll", queue);
    window.removeEventListener("scroll", queue);
    document.removeEventListener("focusout", queue);
    root.style.removeProperty("--view-shift");
  };
}
