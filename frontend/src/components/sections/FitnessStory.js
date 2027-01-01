import React from "react";
import { ScrollStory } from "./story/ScrollStory";

const steps = [
  {
    at: 0,
    title: "Touch a muscle. Train it.",
    text: (
      <>
        The body is drawn by the app itself, without a 3D library.
        <span className="story__hover"> Point at a muscle to see how many exercises it has.</span>
      </>
    ),
  },
  {
    at: 0.205,
    title: "942 exercises",
    text: (
      <>
        The same body performs almost 800 of them, so you see the movement before you try it.
        <span className="story__hover"> Point at one to watch it.</span>
      </>
    ),
  },
  {
    at: 0.465,
    title: "It counts your reps",
    text: "The form coach follows your joints through the camera and counts a squat once your thighs are level.",
  },
  {
    at: 0.745,
    title: "Say what you want",
    text: (
      <>
        One line becomes a week of training that you can put on your calendar.
        <span className="story__hover"> Point at a day to see it.</span>
      </>
    ),
  },
];

const load = () => import("./story/bodyScene").then((module) => module.createBodyScene);

/** FitApp, told by the body it is built around. */
export function FitnessStory(project) {
  return (
    <ScrollStory
      {...project}
      label="How FitApp trains a body"
      heading="h4"
      steps={steps}
      load={load}
      isLong
    />
  );
}

export default FitnessStory;
