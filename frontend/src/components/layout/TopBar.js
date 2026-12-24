import React, { memo } from "react";
import { motion, useScroll } from "framer-motion";
import { FiMenu, FiSearch } from "react-icons/fi";
import { cn } from "../../lib/cn";
import { LETTERS } from "../../lib/letters";
import { scrollToSection } from "../../lib/scroll";
import { sections } from "../../config/navigation";
import { profile } from "../../data/portfolio";
import { Button, IconButton, Kbd } from "../ui";
import { ThemeToggle } from "./ThemeToggle";

/** ASD on the three faces of an isometric cube; matches public/favicon.svg. */
function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 64 64" aria-hidden="true">
      <g className="brand__face brand__face--a">
        <path d="M7 18L32 32.400V61L7 46.600Z" />
        <path
          className="brand__letter"
          transform="matrix(0.416 0.24 0 0.4 9.500 23.500)"
          d={LETTERS.A}
        />
      </g>
      <g className="brand__face brand__face--s">
        <path d="M32 3.600L57 18L32 32.400L7 18Z" />
        <path
          className="brand__letter"
          transform="matrix(0.36 0.208 -0.36 0.208 33.800 8.200)"
          d={LETTERS.S}
        />
      </g>
      <g className="brand__face brand__face--d">
        <path d="M57 18L32 32.400V61L57 46.600Z" />
        <path
          className="brand__letter"
          transform="matrix(0.416 -0.24 0 0.4 35 34.500)"
          d={LETTERS.D}
        />
      </g>
    </svg>
  );
}

/**
 * Sticky application bar: brand, section nav, command palette trigger, theme
 * control and the mobile menu. The reading-progress line is a motion value,
 * so scrolling never re-renders the bar.
 *
 * @param {object} props
 * @param {string} props.activeId
 * @param {() => void} props.onOpenPalette
 * @param {() => void} props.onOpenDrawer
 */
export const TopBar = memo(function TopBar({ activeId, onOpenPalette, onOpenDrawer }) {
  const { scrollYProgress } = useScroll();

  const goTo = (id) => (event) => {
    event.preventDefault();
    scrollToSection(id);
  };

  return (
    <header className="topbar">
      <motion.div
        className="topbar__progress"
        style={{ scaleX: scrollYProgress }}
        aria-hidden="true"
      />

      <div className="topbar__inner">
        <a className="brand" href="#overview" onClick={goTo("overview")}>
          <BrandMark />
          <span className="brand__name">{profile.name}</span>
        </a>

        <nav className="topnav" aria-label="Primary">
          {sections.slice(1).map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className={cn("topnav__link", section.id === activeId && "is-active")}
              aria-current={section.id === activeId ? "true" : undefined}
              onClick={goTo(section.id)}
            >
              {section.label}
            </a>
          ))}
        </nav>

        <div className="topbar__actions">
          <button
            type="button"
            className="search-trigger"
            onClick={onOpenPalette}
            aria-label="Open command palette"
          >
            <FiSearch aria-hidden="true" />
            <span className="search-trigger__keys" aria-hidden="true">
              <Kbd>Ctrl</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>

          <ThemeToggle />

          <Button
            as="a"
            variant="primary"
            size="sm"
            className="topbar__resume"
            href={profile.resume}
            target="_blank"
            rel="noreferrer"
          >
            Resume
          </Button>

          <IconButton
            className="drawer-trigger"
            aria-label="Open navigation menu"
            onClick={onOpenDrawer}
          >
            <FiMenu />
          </IconButton>
        </div>
      </div>
    </header>
  );
});

export default TopBar;
