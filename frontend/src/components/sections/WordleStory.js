import React from "react";
import { ScrollStory } from "./story/ScrollStory";
import { MODES } from "./story/wordleModes";
import "./story/wordle.css";

const steps = [
  {
    at: 0,
    kicker: "Wordle",
    title: "Find the hidden word",
    text: "Rebuilt from plain JavaScript in Angular. It runs in the browser, with no server behind it.",
  },
  {
    at: 0.22,
    title: "Every guess is a clue",
    text: "Full colour is the right letter in the right place. Half colour belongs somewhere else in the word.",
  },
  {
    at: 0.53,
    title: "Solved in three",
    text: "Wins earn points, levels, streaks and achievements, all saved in your browser.",
  },
  {
    at: 0.78,
    title: "13 ways to play",
    text: (
      <>
        Race a clock, solve four boards at once, or let the game guess your word.
        <span className="story__hover"> Point at one to play it.</span>
      </>
    ),
  },
];

/** The parts of a picture that are not tiles. They lie behind the tiles. */
const art = {
  calendar: (
    <>
      <rect className="modes__line" x="-43" y="-46" width="86" height="95" rx="5" />
      <path className="modes__fill" d="M-43-29v-12a5 5 0 0 1 5-5h76a5 5 0 0 1 5 5v12z" />
      <path className="modes__ink" d="M-22-50v9M22-50v9" />
      <text className="modes__today" y="-34.6">
        TODAY
      </text>
    </>
  ),
  ring: (
    <>
      <circle className="modes__track" r="47.5" />
      <circle className="modes__time" r="47.5" pathLength="100" transform="rotate(-90)" />
    </>
  ),
  clock: <text className="modes__clock" y="-27" data-clock />,
  switches: [-36, -12, 12, 36].map((y) => (
    <g key={y} transform={`translate(0 ${y})`}>
      <path className="modes__name" d="M-43 0h34" />
      <rect className="modes__track" x="8.5" y="-9.5" width="38" height="19" rx="4" />
    </g>
  )),
};

const load = () => import("./story/wordleScene").then((module) => module.createWordleScene);

/** The Wordle project, as a wall of letters that plays a game. */
export function WordleStory(project) {
  return (
    <ScrollStory
      {...project}
      label="How the Wordle project plays"
      heading="h4"
      steps={steps}
      load={load}
      isShort
    >
      <ol className="modes" data-modes>
        {MODES.map(({ name, rule, art: picture }) => (
          <li key={name} className="modes__card">
            {picture && (
              <svg viewBox="-50 -50 100 100" aria-hidden="true">
                {art[picture]}
              </svg>
            )}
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
