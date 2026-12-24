import React from "react";
import { strengths } from "../../data/portfolio";
import { useScrollFill } from "../../hooks/useScrollFill";
import { Reveal } from "../ui";

const STATEMENT =
  "I build product surfaces and backend workflows that hold up in enterprise environments: clean API contracts, readable UI architecture, secure access control, and steady delivery through testing and release cycles.";

/**
 * A statement that lights up word by word as it is read. The hook writes one
 * `--fill` value to the paragraph per frame and each word works out its own
 * opacity from it in CSS, so scrolling never re-renders anything.
 */
export function About() {
  const ref = useScrollFill({ line: 0.78 });
  const words = STATEMENT.split(" ");

  return (
    <section className="section about" id="about" aria-labelledby="about-title">
      <h2 id="about-title" className="sr-only">
        About
      </h2>

      <p
        ref={ref}
        className="statement"
        style={{ "--words": words.length }}
        aria-label={STATEMENT}
      >
        {words.map((word, index) => (
          <span
            key={`${word}-${index}`}
            className="statement__word"
            style={{ "--word": index }}
            aria-hidden="true"
          >
            {word}{" "}
          </span>
        ))}
      </p>

      <ul className="strengths">
        {strengths.map((item, index) => (
          <li key={item}>
            <Reveal direction="up" delay={index * 90}>
              <p>{item}</p>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default About;
