import React from "react";
import { ScrollStory } from "./story/ScrollStory";

const steps = [
  {
    at: 0,
    kicker: "Credit card fraud detection",
    title: "Every payment gets checked",
    text: (
      <>
        Each one passes through a set of rules.
        <span className="story__hover"> Point at a card to see its payment.</span>
      </>
    ),
  },
  {
    at: 0.22,
    title: "One looks wrong",
    text: "The rules look at the amount, the place and how fast payments arrive.",
  },
  {
    at: 0.5,
    title: "Gemini rates the risk",
    text: "Four levels, with a reason and a suggestion for the reviewer.",
  },
  {
    at: 0.76,
    title: "Rejected, so the card is blocked",
    text: "When a reviewer rejects the payment, its card locks by itself. The others carry on.",
  },
];

const reasons = [
  ["₹84,000", "far above the usual"],
  ["Two countries", "within an hour"],
  ["Six payments", "in three minutes"],
];

const load = () => import("./story/cardsScene").then((module) => module.createCardsScene);

/** The fraud detection project, shown as cards going through a scanner. */
export function FraudStory(project) {
  return (
    <ScrollStory
      {...project}
      label="How the fraud detection project works"
      heading="h4"
      steps={steps}
      load={load}
    >
      <div aria-hidden="true">
        <svg className="story__lines">
          {reasons.map(([title]) => (
            <line key={title} />
          ))}
        </svg>
        {reasons.map(([title, text]) => (
          <p key={title} className="story__label" data-reason>
            <b>{title}</b>
            {text}
          </p>
        ))}
        <div className="story__scale" data-scale>
          {["Low", "Medium", "High", "Critical"].map((level) => (
            <span key={level}>{level}</span>
          ))}
        </div>
        <p className="story__label" data-tip>
          <b />
          <span />
          <i />
        </p>
      </div>
    </ScrollStory>
  );
}

export default FraudStory;
