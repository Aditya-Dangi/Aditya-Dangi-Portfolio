import React, { useCallback, useState } from "react";
import { FiSearch } from "react-icons/fi";
import { Dialog } from "../ui";
import { Section } from "./Section";
import { StackMarquee } from "./StackMarquee";
import { TechGrid } from "./TechGrid";
import { TechDetailContent } from "./TechDetailContent";
import { TechOrbit } from "./TechOrbit";

/**
 * Technology stack — an orbital overview pinned beside a searchable,
 * category-organized grid. Both read the same registry
 * (`data/techStack.js` / `config/skillIcons.js`), so nothing is duplicated
 * between the orbit and the grid.
 *
 * The highlight lives here rather than in either of them, so pointing at a
 * technology in one lights it up in both, and there is a single detail dialog.
 */
export function Skills() {
  const [query, setQuery] = useState("");
  const [hovered, setHovered] = useState(null);
  const [openName, setOpenName] = useState(null);
  const closeDialog = useCallback(() => setOpenName(null), []);

  // A live hover wins; otherwise whatever the dialog is showing.
  const highlight = {
    highlighted: hovered ?? openName,
    onHover: setHovered,
    onOpen: setOpenName,
  };

  return (
    <>
      <StackMarquee />
      <Section
        id="skills"
        title="Skills"
        description="Hover a technology to see what it connects to, or open it to see how I've used it."
      >
        <div className="skills">
          <div className="skills__orbit">
            <TechOrbit {...highlight} />
          </div>
          <div className="skills__list">
            <label className="techsearch">
              <FiSearch aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search technologies"
                aria-label="Search technologies"
              />
            </label>
            <TechGrid query={query} {...highlight} />
          </div>
        </div>

        <Dialog open={!!openName} onClose={closeDialog} title={openName} size="md">
          {openName && (
            <TechDetailContent name={openName} onSelectRelated={setOpenName} />
          )}
        </Dialog>
      </Section>
    </>
  );
}

export default Skills;
