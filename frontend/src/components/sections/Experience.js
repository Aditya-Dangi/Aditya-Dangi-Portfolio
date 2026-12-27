import React from "react";
import { experience } from "../../data/portfolio";
import { Reveal } from "../ui";
import { TradeStory } from "./TradeStory";

/** The role in a few words, then its results as a scene driven by scrolling. */
export function Experience() {
  return (
    <section id="experience" aria-labelledby="experience-title">
      {experience.map((job, index) => (
        <React.Fragment key={job.company}>
          <div className="section job">
            {index === 0 && (
              <Reveal direction="up">
                <h2 id="experience-title" className="section__title">
                  Experience
                </h2>
                <p className="section__description">
                  Banking workflows, maintainable frontend architecture, API integration, and
                  release ownership.
                </p>
              </Reveal>
            )}
            <Reveal className="job__header" direction="up">
              <h3 className="job__company">{job.company}</h3>
              <p className="job__role">{job.role}</p>
              <p className="job__meta">
                {job.period}
                <br />
                {job.location}
              </p>
              <p className="job__context">{job.context}</p>
            </Reveal>
          </div>
          <TradeStory company={job.company} impact={job.impact} />
        </React.Fragment>
      ))}
    </section>
  );
}

export default Experience;
