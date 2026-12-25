import React, { useLayoutEffect, useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { FiArrowUpRight, FiGithub } from "react-icons/fi";
import { projects } from "../../data/portfolio";
import { useMediaQuery, usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { Button, Reveal } from "../ui";
import { DocamendShowcase } from "./DocamendShowcase";
import { FraudStory } from "./FraudStory";
import { ProjectArt } from "./ProjectArt";
import { RepoStats } from "./RepoStats";

/**
 * Docamend first, in a scene of its own that spans the whole page, then the
 * other projects as a deck, led in by a scene about the first of them. Every
 * card pins below the header, and the ones already read shrink back slightly
 * as the next slides over them. A card taller than the screen pins by its
 * bottom edge instead, so all of it is read before it is covered. On phones and
 * upright tablets no card fits, so there they follow one another.
 */
export function Projects() {
  const deckRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: deckRef,
    offset: ["start start", "end end"],
  });
  const reduceMotion = usePrefersReducedMotion();
  // The same width as in sections.css.
  const isStacked = useMediaQuery("(min-width: 1024px)");

  // CSS can't pin an element relative to its own height, so publish it.
  useLayoutEffect(() => {
    const slots = [...deckRef.current.children];
    const observer = new ResizeObserver(() => {
      slots.forEach((slot) => {
        slot.style.setProperty("--card-height", `${slot.offsetHeight}px`);
      });
    });
    slots.forEach((slot) => observer.observe(slot));
    return () => observer.disconnect();
  }, []);

  return (
    <section id="projects" aria-labelledby="projects-title">
      <div className="section projects__intro">
        <Reveal direction="up">
          <h2 id="projects-title" className="section__title">
            Projects
          </h2>
          <p className="section__description">
            Six builds, starting with the biggest. Four of them are live, so you can try them
            yourself.
          </p>
        </Reveal>
      </div>

      <DocamendShowcase />

      <div className="section projects__lead">
        <Reveal direction="up">
          <h3 className="projects__more">More projects</h3>
        </Reveal>
      </div>

      <FraudStory />

      <div className="section projects__deck">
        <ol className="deck" ref={deckRef}>
          {projects.map((project, index) => (
            <ProjectCard
              key={project.title}
              project={project}
              index={index}
              total={projects.length}
              progress={scrollYProgress}
              shrink={isStacked && !reduceMotion}
            />
          ))}
        </ol>
      </div>
    </section>
  );
}

function ProjectCard({ project, index, total, progress, shrink }) {
  const scale = useTransform(
    progress,
    [index / total, 1],
    [1, 1 - (total - 1 - index) * 0.035]
  );
  const live = project.links.find((link) => link.label === "Live Demo");
  const github = project.links.find((link) => link.label === "GitHub");

  return (
    <li className="deck__slot" style={{ "--deck-index": index }}>
      <motion.article className="project" style={shrink ? { scale } : undefined}>
        <div className="project__body">
          <p className="project__meta">
            {project.type}, {project.year}
          </p>
          <h3 className="project__title">{project.title}</h3>
          <p className="project__description">{project.description}</p>

          <ul className="project__outcomes">
            {project.outcomes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>

          <p className="project__stack">{project.stack.join(", ")}</p>

          <div className="project__actions">
            {live && (
              <Button
                as="a"
                variant="accent"
                href={live.href}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${project.title} live`}
              >
                Open live
                <FiArrowUpRight aria-hidden="true" />
              </Button>
            )}
            {github && (
              <Button
                as="a"
                variant="secondary"
                href={github.href}
                target="_blank"
                rel="noreferrer"
                aria-label={`${project.title} source on GitHub`}
              >
                <FiGithub aria-hidden="true" />
                Source
              </Button>
            )}
            {github && <RepoStats repoUrl={github.href} />}
          </div>
        </div>

        {live ? (
          <a
            className="project__preview"
            href={live.href}
            target="_blank"
            rel="noreferrer"
            tabIndex={-1}
            aria-hidden="true"
          >
            <ProjectArt project={project} />
          </a>
        ) : (
          <div className="project__preview">
            <ProjectArt project={project} />
          </div>
        )}
      </motion.article>
    </li>
  );
}

export default Projects;
