import React from "react";
import { ScrollStory } from "./story/ScrollStory";

/** When each result begins, and what can be done with the picture there. */
const parts = [
  { at: 0 },
  { at: 0.15, hint: "Move over the screen to compare the two." },
  { at: 0.318, hint: "Point at a column to add it or take it out." },
  { at: 0.502, hint: "Point at a status to see its trades." },
  { at: 0.645 },
  { at: 0.85, hint: "Point at a screen to bring it to the front." },
];

const load = () => import("./story/tradeScene").then((module) => module.createTradeScene);

/** Keeps the steps the same between renders, as the scene needs. */
const stepsOf = new WeakMap();
const toSteps = (impact) => {
  if (!stepsOf.has(impact)) {
    stepsOf.set(
      impact,
      impact.map(({ figure, unit, text }, i) => ({
        at: parts[i].at,
        title: `${figure} ${unit}`,
        text: (
          <>
            {text}
            {parts[i].hint && <span className="story__hover"> {parts[i].hint}</span>}
          </>
        ),
      }))
    );
  }
  return stepsOf.get(impact);
};

/**
 * What came out of a job, as things that happen to one dashboard.
 *
 * @param {{ company: string, impact: { figure: string, unit: string, text: string }[] }} props
 */
export function TradeStory({ company, impact }) {
  return (
    <ScrollStory
      label={`Results at ${company}`}
      heading="h4"
      section="Experience"
      name={company}
      steps={toSteps(impact)}
      load={load}
      isLong
    />
  );
}

export default TradeStory;
