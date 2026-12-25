import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  applyTheme,
  getSystemTheme,
  readStoredPreference,
  storePreference,
  WIPE_MS,
} from "../lib/theme";

/**
 * @typedef {object} ThemeContextValue
 * @property {import("../lib/theme").ThemePreference} preference  what the user chose
 * @property {import("../lib/theme").ResolvedTheme} theme         what is actually rendered
 * @property {(next: import("../lib/theme").ThemePreference) => void} setPreference
 */

const ThemeContext = createContext(/** @type {ThemeContextValue | null} */ (null));

/**
 * Owns theme preference, system detection, persistence and the theme change effect.
 * The initial value is read synchronously so the first paint already matches
 * the pre-paint boot script and nothing flashes.
 */
export function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(readStoredPreference);
  const [systemTheme, setSystemTheme] = useState(getSystemTheme);
  const origin = useRef(/** @type {[number, number] | null} */ (null));
  const wipe = useRef(/** @type {ViewTransition | null} */ (null));

  const theme = preference === "system" ? systemTheme : preference;

  // Follow the OS while the preference is "system".
  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (event) => setSystemTheme(event.matches ? "light" : "dark");

    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  // Remember where the visitor last pressed, so a theme change can open out
  // from the control that caused it.
  useEffect(() => {
    const onPointerDown = (event) => {
      origin.current = [event.clientX, event.clientY];
    };
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  // Paint the theme. Where the View Transitions API exists the new palette
  // wipes in as a growing circle; elsewhere colours cross-fade.
  useEffect(() => {
    const root = document.documentElement;

    // Already painted by the boot script (or a re-run of this effect).
    if (root.getAttribute("data-theme") === theme) {
      applyTheme(theme);
      return undefined;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      applyTheme(theme);
      return undefined;
    }

    if (document.startViewTransition) {
      const [x, y] = origin.current ?? [window.innerWidth, 0];
      const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );
      const transition = document.startViewTransition(() => {
        root.classList.add("theme-wipe");
        applyTheme(theme);
      });
      wipe.current = transition;
      transition.finished
        .catch(() => {})
        .then(() => {
          // A newer change may already be wiping in.
          if (wipe.current === transition) root.classList.remove("theme-wipe");
        });
      transition.ready
        .then(() => {
          root.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${radius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: WIPE_MS,
              easing: "cubic-bezier(0.65, 0, 0.35, 1)",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        })
        // Skipped (hidden tab, or another change landed first): the theme
        // itself has still been applied, only the wipe is lost.
        .catch(() => {});
      return undefined;
    }

    root.classList.add("theme-transition");
    applyTheme(theme);
    const timer = window.setTimeout(() => {
      root.classList.remove("theme-transition");
    }, 260);
    return () => {
      window.clearTimeout(timer);
      root.classList.remove("theme-transition");
    };
  }, [theme]);

  const setPreference = useCallback((next) => {
    setPreferenceState(next);
    storePreference(next);
  }, []);

  const value = useMemo(
    () => ({ preference, theme, setPreference }),
    [preference, theme, setPreference]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** @returns {ThemeContextValue} */
export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used inside a <ThemeProvider>");
  }
  return context;
}

export default ThemeProvider;
