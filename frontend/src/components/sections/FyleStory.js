import React from "react";
import { ScrollStory } from "./story/ScrollStory";

const steps = [
  {
    at: 0,
    title: "Websites for small businesses",
    text: (
      <>
        A drawer full of examples, with a finished website in every folder.
        <span className="story__hover"> Point at a folder to raise it.</span>
      </>
    ),
  },
  {
    at: 0.285,
    title: "One line is enough",
    text: "It picks out the kind of business, the city and the opening time, and makes the website.",
  },
  {
    at: 0.525,
    title: "Then change anything",
    text: (
      <>
        Colours, type, layout, mood and every word on the page.
        <span className="story__hover"> Point at an option to try it.</span>
      </>
    ),
  },
  {
    at: 0.765,
    title: "See it on a phone",
    text: "The same website rearranges itself for a small screen.",
  },
  {
    at: 0.895,
    title: "Take it with you",
    text: "The website downloads as one HTML file. It is free, and there is no account to make.",
  },
];

const load = () =>
  import("./story/fyleScene").then((module) => {
    module.loadFaces();
    return module.createFyleScene;
  });

/** The website maker: from a drawer of examples to a page of your own. */
export function FyleStory(project) {
  return (
    <ScrollStory
      {...project}
      label="How one line becomes a website"
      heading="h4"
      steps={steps}
      load={load}
    />
  );
}

export default FyleStory;
