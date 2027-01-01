import React from "react";
import { ScrollStory } from "./story/ScrollStory";

const steps = [
  {
    at: 0,
    title: "Your move",
    text: "Tic-Tac-Toe is one of twenty games to play alone, with friends, or against an AI.",
  },
  {
    at: 0.135,
    title: "Twenty games, one page",
    text: (
      <>
        Nearly all of them come with an AI of their own, and it thinks in your browser.
        <span className="story__hover"> Point at a game to play its poster.</span>
      </>
    ),
  },
  {
    at: 0.3,
    title: "Stuck? It knows the way",
    text: "In Water Sort the solver works out the whole puzzle, then shows you only the next pour.",
  },
  {
    at: 0.445,
    title: "Each AI plays its own way",
    text: "Chess reads several moves ahead, Minesweeper works out the odds, and Snake plans its route.",
  },
  {
    at: 0.835,
    title: "Play with your real hand",
    text: "Stone Paper Scissors reads your throw from the camera, while the AI learns your habits.",
  },
];

const load = () => import("./story/gamesScene").then((module) => module.createGamesScene);

/** Games 4 Fun: from one board to all twenty games, and into nine of them. */
export function GamesStory(project) {
  return (
    <ScrollStory
      {...project}
      label="What is in Games 4 Fun"
      heading="h4"
      steps={steps}
      load={load}
      isLong
    />
  );
}

export default GamesStory;
