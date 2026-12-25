import React from "react";
import { ScrollStory } from "./story/ScrollStory";

const steps = [
  {
    at: 0,
    title: "500+ problems solved",
    text: "On LeetCode and Code 360, with a 100-day streak. Here is one dot for each of the first 500.",
  },
  {
    at: 0.2,
    title: "Sorting",
    text: "The columns swap places until they are in order.",
  },
  {
    at: 0.53,
    title: "Trees",
    text: (
      <>
        Every dot hangs from one closer to the middle.
        <span className="story__hover"> Point at any dot to see its way back to the root.</span>
      </>
    ),
  },
  {
    at: 0.76,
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

/** The 500 solved problems as 500 dots, which then solve three of their own. */
export function DotsStory() {
  return (
    <ScrollStory
      label="500 solved problems, one dot each"
      heading="h2"
      steps={steps}
      load={load}
      stillPicture
    >
      <p className="story__label story__label--note" data-note aria-hidden="true" />
    </ScrollStory>
  );
}

export default DotsStory;
