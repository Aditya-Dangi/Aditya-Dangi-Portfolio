import React from "react";
import { ScrollStory } from "./story/ScrollStory";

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
        <span className="story__hover"> Point at one to see what it is.</span>
      </>
    ),
  },
];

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
      <p className="story__label" data-tip aria-hidden="true">
        <b />
        <span />
      </p>
    </ScrollStory>
  );
}

export default WordleStory;
