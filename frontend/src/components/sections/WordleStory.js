import React from "react";
import { ScrollStory } from "./story/ScrollStory";
import { MODES } from "./story/wordleModes";
import { REVIEW_TURNS, SCORES } from "./story/wordleReview";
import "./story/wordle.css";

const steps = [
  {
    at: 0,
    title: "Find the hidden word",
    text: "Rebuilt from plain JavaScript in Angular. It runs in the browser, with no server behind it.",
  },
  {
    at: 0.145,
    title: "Every guess is a clue",
    text: "Full colour is the right letter in the right place. Half colour belongs somewhere else in the word.",
  },
  {
    at: 0.345,
    title: "Solved in three",
    text: "Wins earn points, levels, streaks and achievements, all saved in your browser.",
  },
  {
    at: 0.46,
    title: "14 ways to play",
    text: (
      <>
        Race the AI or a clock, solve four boards at once, or let the AI guess your word.
        <span className="story__hover"> Point at a card to play it.</span>
      </>
    ),
  },
  {
    at: 0.625,
    title: "Then it reviews your game",
    text: (
      <>
        How many words each guess ruled out, which guess was better, and how much was luck.
        <span className="story__hover"> Point at a guess to go back to it.</span>
      </>
    ),
  },
];

const load = () => import("./story/wordleScene").then((module) => module.createWordleScene);

/** The Wordle project: a wall of letters, a game, all the modes, and the review. */
export function WordleStory(project) {
  return (
    <ScrollStory
      {...project}
      label="How the Wordle project plays"
      heading="h4"
      steps={steps}
      load={load}
      isLong
    >
      <div className="review" data-review aria-hidden="true">
        <p className="review__count">
          <b data-count />
          <span data-unit />
        </p>
        <div className="review__scores">
          {SCORES.map(([name]) => (
            <p key={name}>
              <b data-score /> {name}
            </p>
          ))}
        </div>
        <ol className="review__turns">
          {REVIEW_TURNS.map(({ cut, skill, better }) => (
            <li key={cut} data-turn>
              <span>{cut}</span>
              <span>
                Skill <b>{skill}</b>
              </span>
              <span>{better}</span>
            </li>
          ))}
        </ol>
      </div>
      <ol className="modes" data-modes>
        {MODES.map(({ name, rule }) => (
          <li key={name} className="modes__card">
            <b>{name}</b>
            <span>{rule}</span>
          </li>
        ))}
      </ol>
      <p className="story__label" data-tip aria-hidden="true">
        <b />
        <span />
      </p>
    </ScrollStory>
  );
}

export default WordleStory;
