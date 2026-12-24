import React from "react";
import { experience } from "../../data/portfolio";
import { CountUp, Reveal } from "../ui";
import { Section } from "./Section";

/**
 * Each role is a ledger: the figure that matters on the left, what it stands
 * for on the right. The role itself stays pinned beside the entries.
 */
export function Experience() {
  return (
    <Section
      id="experience"
      title="Experience"
      description="Banking workflows, maintainable frontend architecture, API integration, and release ownership."
    >
      {experience.map((job) => (
        <article className="job" key={job.company}>
          <header className="job__header">
            <h3 className="job__company">{job.company}</h3>
            <p className="job__role">{job.role}</p>
            <p className="job__meta">
              {job.period}
              <br />
              {job.location}
            </p>
            <p className="job__context">{job.context}</p>
          </header>

          <ul className="ledger">
            {job.impact.map((entry) => (
              <li key={entry.text}>
                <Reveal direction="fade" className="ledger__row">
                  <p className="ledger__figure">
                    <CountUp className="ledger__value" value={entry.figure} />
                    <span className="ledger__unit">{entry.unit}</span>
                  </p>
                  <p className="ledger__text">{entry.text}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </Section>
  );
}

export default Experience;
