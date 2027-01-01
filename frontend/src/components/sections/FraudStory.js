import React from "react";
import { ScrollStory } from "./story/ScrollStory";

const steps = [
  {
    at: 0,
    title: "Credit cards that catch fraud",
    text: "A demo bank with its own cards, monthly statements and reviewers. No payment is taken on trust.",
  },
  {
    at: 0.12,
    title: "Every payment is checked",
    text: "Food, a cab, music. Then ₹84,000 in Singapore, on the same day.",
  },
  {
    at: 0.333,
    title: "Gemini explains the risk",
    text: "It rates the payment in four levels, says why, and suggests what to do.",
  },
  {
    at: 0.483,
    title: "A person decides",
    text: "The AI never blocks a card by itself. A reviewer rejects the payment, and that blocks the card.",
  },
  {
    at: 0.598,
    title: "Try to get one past it",
    text: (
      <>
        The server runs these three rules in this order, and the first one that catches it decides.
        <span className="story__hover"> Point at the amount, a country or a number to change it.</span>
      </>
    ),
  },
  {
    at: 0.752,
    title: "Ask about your money",
    text: (
      <>
        The assistant answers from your own account. It can read, but it can never pay, block or change anything.
        <span className="story__hover"> Point at a question to ask it.</span>
      </>
    ),
  },
];

const load = () => import("./story/bankScene").then((module) => module.createBankScene);

/** AI Bank, told by one card and the payment that gets it blocked. */
export function FraudStory(project) {
  return (
    <ScrollStory
      {...project}
      label="How AI Bank catches a fraud"
      heading="h4"
      steps={steps}
      load={load}
      isLong
    />
  );
}

export default FraudStory;
