import React from "react";
import { FiArrowUpRight, FiGithub } from "react-icons/fi";
import { projects } from "../../data/portfolio";
import { Button, Reveal } from "../ui";
import { DocamendShowcase } from "./DocamendShowcase";
import { FitnessStory } from "./FitnessStory";
import { FraudStory } from "./FraudStory";
import { FyleStory } from "./FyleStory";
import { GamesStory } from "./GamesStory";
import { Kicker } from "./story/Kicker";
import { RepoStats } from "./RepoStats";
import { WordleStory } from "./WordleStory";

/** The scene of each project, by the name in the data. */
const stories = {
  fraud: FraudStory,
  fitness: FitnessStory,
  games: GamesStory,
  wordle: WordleStory,
  fyle: FyleStory,
};

/**
 * One scene per project, Docamend's first. A scene opens with the project's
 * links and ends with how it was built; then the next one slides over it.
 */
export function Projects() {
  return (
    <section id="projects" aria-labelledby="projects-title">
      <div className="section projects__intro">
        <Reveal direction="up">
          <h2 id="projects-title" className="section__title">
            Projects
          </h2>
          <p className="section__description">
            Six builds, starting with the biggest. All of them are live, so you can try them yourself.
          </p>
        </Reveal>
      </div>

      <DocamendShowcase />

      {projects.map((project, index) => {
        const Story = stories[project.story];
        return (
          <Story
            key={project.title}
            section="Projects"
            name={project.title}
            meta={`${project.type}, ${project.year}`}
            lead={<ProjectLinks project={project} />}
            closing={<ProjectDetails project={project} />}
            isOver={index > 0}
            isUnder={index < projects.length - 1}
          />
        );
      })}
    </section>
  );
}

function ProjectLinks({ project }) {
  const live = project.links.find((link) => link.label === "Live Demo");
  const github = project.links.find((link) => link.label === "GitHub");

  return (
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
    </div>
  );
}

function ProjectDetails({ project }) {
  const github = project.links.find((link) => link.label === "GitHub");

  return (
    <>
      <Kicker section="Projects" name={project.title} />
      <h4 className="story__title">How it is built</h4>
      <dl className="project__facts">
        {project.facts.map(({ name, text }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <p className="project__stack">{project.stack.join(", ")}</p>
      <ProjectLinks project={project} />
      {github && <RepoStats repoUrl={github.href} />}
    </>
  );
}

export default Projects;
