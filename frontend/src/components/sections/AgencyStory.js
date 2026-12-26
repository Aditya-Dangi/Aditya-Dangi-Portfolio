import React from "react";
import { cn } from "../../lib/cn";
import { ScrollStory } from "./story/ScrollStory";
import "./story/agency.css";

const steps = [
  {
    at: 0,
    kicker: "Fyle Digital Agency",
    title: "It started as a plain template",
    text: "A landing page for an agency, with everything in place and nothing designed.",
  },
  {
    at: 0.22,
    title: "Then every part was rebuilt",
    text: (
      <>
        A glass navigation bar, a new hero and cards that react to you.
        <span className="story__hover"> Point at a layer to lift it.</span>
      </>
    ),
  },
  {
    at: 0.62,
    title: "Put back together",
    text: "All of its motion is plain CSS. There is no animation library to download.",
  },
  {
    at: 0.78,
    title: "And it fits a phone",
    text: "The layout adapts, and it holds still for people who turn motion off.",
  },
];

const load = () => import("./story/agencyScene").then((module) => module.createAgencyScene);

const services = ["Web development", "High performance", "Better strategy"];

/** One layer of the page: its outline, and the finished design drawn over it. */
function Layer({ name, className, wire, children }) {
  return (
    <div className={cn("layer", className)}>
      <div className="layer__sheet">
        <div className="layer__wire">{wire}</div>
        <div className="layer__real">{children}</div>
        <span className="layer__name">{name}</span>
      </div>
    </div>
  );
}

const Bars = ({ sizes }) =>
  sizes.map(([width, height], i) => (
    // eslint-disable-next-line react/no-array-index-key
    <i key={i} style={{ width: `${width}%`, height: `${height}em` }} />
  ));

function Arch() {
  return (
    <svg viewBox="0 0 100 120" preserveAspectRatio="xMidYMin slice">
      <path className="arch__sky" d="M0 120V50a50 50 0 0 1 100 0v70z" />
      <circle className="arch__sun" cx="68" cy="37" r="20" />
      <path className="arch__hill" d="M0 78c18-14 36-13 52 0s32 10 48-2v44H0z" />
      <path className="arch__near" d="M0 99c22-13 42-10 58 0s28 9 42 3v18H0z" />
      <path className="arch__door" d="M22 120V70a15 15 0 0 1 30 0v50z" />
      <path className="arch__light" d="M29 120V73a8 8 0 0 1 16 0v47z" />
    </svg>
  );
}

/** The agency landing page, from wireframe to finished design. */
export function AgencyStory(project) {
  return (
    <ScrollStory
      {...project}
      label="How the Fyle landing page was rebuilt"
      heading="h4"
      steps={steps}
      load={load}
      isShort
    >
      <div className="agency" aria-hidden="true">
        <div className="agency__page" data-page>
          <Layer name="Page" className="layer--page" wire={<b />}>
            <b>
              <span>
                <i />
                <i />
                <i />
              </span>
            </b>
          </Layer>
          <Layer
            name="Navigation"
            className="layer--nav"
            wire={<Bars sizes={[[12, 1], [8, 0.5], [8, 0.5], [8, 0.5], [13, 1.3]]} />}
          >
            <strong>Fyle.</strong>
            <span>Services</span>
            <span>Projects</span>
            <span>Growth</span>
            <em>Contact us</em>
          </Layer>
          <Layer
            name="Hero text"
            className="layer--text"
            wire={<Bars sizes={[[36, 0.6], [92, 1.5], [100, 1.5], [70, 1.5], [44, 1.9]]} />}
          >
            <small>Award winning</small>
            <strong>
              Digital
              <br />
              Marketing
              <br />
              Agency
            </strong>
            <em>Contact us</em>
          </Layer>
          <Layer
            name="Hero picture"
            className="layer--art"
            wire={
              <svg viewBox="0 0 100 120" preserveAspectRatio="xMidYMin slice">
                <path d="M1 119V51a49 49 0 0 1 98 0v68zM1 119L99 24M1 24l98 95" />
              </svg>
            }
          >
            <Arch />
          </Layer>
          <Layer name="Services" className="layer--cards" wire={services.map((name) => <b key={name} />)}>
            {services.map((name) => (
              <b key={name}>
                <i />
                {name}
              </b>
            ))}
          </Layer>
        </div>
        <div className="agency__phone" data-phone>
          <div className="agency__bar">
            <strong>Fyle.</strong>
            <i />
          </div>
          <small>Award winning</small>
          <strong className="agency__title">
            Digital
            <br />
            Marketing
            <br />
            Agency
          </strong>
          <em>Contact us</em>
          <Arch />
        </div>
      </div>
    </ScrollStory>
  );
}

export default AgencyStory;
