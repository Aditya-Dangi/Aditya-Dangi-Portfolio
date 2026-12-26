import React from "react";
import { ScrollStory } from "./story/ScrollStory";

const steps = [
  {
    at: 0,
    kicker: "Games 4 Fun",
    title: "Tic-Tac-Toe",
    text: "One of seven games, all rebuilt in Angular. Keep scrolling and its board becomes the next one.",
  },
  {
    at: 0.205,
    title: "Sudoku",
    text: (
      <>
        Every puzzle is generated, so no two games are the same.
        <span className="story__hover"> Point at a square to see what it has to agree with.</span>
      </>
    ),
  },
  {
    at: 0.43,
    title: "Memory Matcher",
    text: (
      <>
        Find the pairs before your friend does.
        <span className="story__hover"> Point at a card to turn it over.</span>
      </>
    ),
  },
  {
    at: 0.65,
    title: "Snake & Ladder",
    text: "The ladders and snakes stand on the same squares as in the game.",
  },
];

const load = () => import("./story/gamesScene").then((module) => module.createGamesScene);

/** The games project: one set of tiles that plays four of its games. */
export function GamesStory(project) {
  return (
    <ScrollStory
      {...project}
      label="Four of the seven games"
      heading="h4"
      steps={steps}
      load={load}
      isShort
    />
  );
}

export default GamesStory;
