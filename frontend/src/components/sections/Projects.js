import React, { useLayoutEffect, useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { FiArrowUpRight, FiGithub } from "react-icons/fi";
import { projects } from "../../data/portfolio";
import { useMediaQuery, usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { Button, Reveal } from "../ui";
import { AgencyStory } from "./AgencyStory";
import { DocamendShowcase } from "./DocamendShowcase";
import { FitnessStory } from "./FitnessStory";
import { FraudStory } from "./FraudStory";
import { GamesStory } from "./GamesStory";
import { ProjectArt } from "./ProjectArt";
import { RepoStats } from "./RepoStats";
import { WordleStory } from "./WordleStory";

/** The scene that leads up to each project, by the project's artwork. */
const stories = {
  fraud: FraudStory,
  fitness: FitnessStory,
  games: GamesStory,
  wordle: WordleStory,
  agency: AgencyStory,
};

/**
 * Docamend first, in a scene of its own that spans the whole page. Every other
 * project is a scene followed by its card. Where a whole card fits on the
 * screen it stays put and shrinks back slightly, while the next scene slides
 * over it.
 */
export function Projects() {
  const FirstStory = stories[projects[0].art];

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

      <FirstStory />

      <div className="builds">
        {projects.map((project, index) => (
          <Build key={project.title} project={project} NextStory={stories[projects[index + 1]?.art]} />
        ))}
      </div>
    </section>
  );
}

/** A project's card, and the scene of the next project that slides over it. */
function Build({ project, NextStory }) {
  const slotRef = useRef(null);
  const nextRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: nextRef,
    offset: ["start end", "start start"],
  });
  const reduceMotion = usePrefersReducedMotion();
  // The same width as in sections.css.
  const isCovered = useMediaQuery("(min-width: 1024px)") && Boolean(NextStory);

  // CSS can't pin an element relative to its own height, so publish it.
  useLayoutEffect(() => {
    const slot = slotRef.current;
    const observer = new ResizeObserver(() => {
      slot.style.setProperty("--card-height", `${slot.offsetHeight}px`);
    });
    observer.observe(slot);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="build">
      <div ref={slotRef} className="build__slot">
        <ProjectCard
          project={project}
          progress={scrollYProgress}
          shrink={isCovered && !reduceMotion}
        />
      </div>
      <div ref={nextRef} className="build__next">
        {NextStory && <NextStory />}
      </div>
    </div>
  );
}

function ProjectCard({ project, progress, shrink }) {
  const scale = useTransform(progress, [0, 1], [1, 0.93]);
  const live = project.links.find((link) => link.label === "Live Demo");
  const github = project.links.find((link) => link.label === "GitHub");

  return (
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
  );
}

export default Projects;
