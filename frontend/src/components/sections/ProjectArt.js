import React from "react";
import fraud from "../../assets/art-fraud.webp";
import fitness from "../../assets/art-fitness.webp";
import games from "../../assets/art-games.webp";
import wordle from "../../assets/art-wordle.webp";
import agency from "../../assets/art-agency.webp";

/** Bundled artwork, keyed by the name stored in the data layer. */
const artwork = { fraud, fitness, games, wordle, agency };

/**
 * A designed product shot in the project's own colours: its website redrawn
 * around the features that matter. Always square and never cropped.
 *
 * @param {object} props
 * @param {{art: string, artAlt: string}} props.project
 */
export function ProjectArt({ project }) {
  return (
    <div className="project-art">
      <img
        src={artwork[project.art]}
        alt={project.artAlt}
        width="1600"
        height="1600"
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}

export default ProjectArt;
