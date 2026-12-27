import React from "react";
import { ScrollStory } from "./story/ScrollStory";

const steps = [
  {
    at: 0,
    title: "Problems solved",
    text: "On LeetCode and Code 360, with a 100-day streak. Keep scrolling and the dots solve three more.",
  },
  {
    at: 0.28,
    title: "Sorting",
    text: "The columns swap places until they are in order.",
  },
  {
    at: 0.575,
    title: "Trees",
    text: (
      <>
        Every dot hangs from one closer to the middle.
        <span className="story__hover"> Point at any dot to see its way back to the root.</span>
      </>
    ),
  },
  {
    at: 0.785,
    title: "Shortest path",
    text: (
      <>
        The search spreads out from the start until it finds the end.
        <span className="story__hover"> Point at any dot to see its route.</span>
      </>
    ),
  },
];

const load = () => import("./story/dotsScene").then((module) => module.createDotsScene);

/** The solved problems: dots that count to 500+, and then solve three of their own. */
export function DotsStory() {
  return (
    <ScrollStory
      label="More than 500 solved problems"
      heading="h2"
      steps={steps}
      load={load}
      stillPicture
      isLong
    >
      <p className="story__label story__label--note" data-note aria-hidden="true" />
    </ScrollStory>
  );
}

export default DotsStory;
