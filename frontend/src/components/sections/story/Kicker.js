import React from "react";
import "./story.css";

/**
 * Says which part of the page this is, and what is being shown. The heading of
 * the section has long scrolled away in the middle of a scene.
 *
 * @param {object} props
 * @param {string} props.section
 * @param {string} props.name
 * @param {string} [props.meta] a few words more about it
 * @param {boolean} [props.isRepeated] screen readers have heard it before
 */
export function Kicker({ section, name, meta, isRepeated }) {
  return (
    <p className="story__kicker" aria-hidden={isRepeated || undefined}>
      {section} <span className="story__name">{name}</span>
      {meta && (
        <>
          {" "}
          <span className="story__meta">{meta}</span>
        </>
      )}
    </p>
  );
}

export default Kicker;
