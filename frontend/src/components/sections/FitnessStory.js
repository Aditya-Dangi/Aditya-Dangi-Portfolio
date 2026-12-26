import React from "react";
import { ScrollStory } from "./story/ScrollStory";

const steps = [
  {
    at: 0,
    kicker: "FitApp",
    title: "Start with a muscle",
    text: "An app for finding exercises, rebuilt from React in Angular.",
  },
  {
    at: 0.18,
    title: "Pick what to train",
    text: (
      <>
        The exercises are sorted by body part, so you only see the ones you need.
        <span className="story__hover"> Point at a body part to pick it.</span>
      </>
    ),
  },
  {
    at: 0.5,
    title: "Open one",
    text: "Each exercise shows its target muscle, the equipment and similar ones to try.",
  },
  {
    at: 0.76,
    title: "Then get to work",
    text: "Related YouTube videos show how it is done.",
  },
];

const load = () => import("./story/exerciseScene").then((module) => module.createExerciseScene);

/** The fitness project, as a wall of small figures that do the exercises. */
export function FitnessStory(project) {
  return (
    <ScrollStory
      {...project}
      label="How FitApp finds exercises"
      heading="h4"
      steps={steps}
      load={load}
      isShort
    />
  );
}

export default FitnessStory;
