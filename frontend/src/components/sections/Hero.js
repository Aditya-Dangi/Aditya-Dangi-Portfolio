import React from "react";
import { FiArrowUpRight, FiDownload, FiMail } from "react-icons/fi";
import { profile } from "../../data/portfolio";
import { goToLetter } from "../../lib/goToLetter";
import { Button, KineticText, Magnetic } from "../ui";
import { HeroCube } from "./HeroCube";

/** Landing screen: who this is on the left, the stack as a machine beside it. */
export function Hero() {
  return (
    <section className="hero" id="overview" aria-labelledby="overview-title">
      <div className="hero__content">
        <h1 id="overview-title" className="hero__name" aria-label={profile.name}>
          <KineticText text={profile.name} />
        </h1>

        <div className="hero__details">
          <p className="hero__headline">{profile.headline}</p>

          <p className="hero__summary">{profile.summary}</p>

          <div className="hero__actions">
            <Magnetic strength={0.3}>
              <Button as="a" variant="accent" size="lg" href="#contact" onClick={goToLetter}>
                <FiMail aria-hidden="true" />
                Contact me
              </Button>
            </Magnetic>
            <Button
              as="a"
              variant="secondary"
              size="lg"
              href={profile.resume}
              target="_blank"
              rel="noreferrer"
            >
              View resume
              <FiArrowUpRight aria-hidden="true" />
            </Button>
            <Button
              as="a"
              variant="ghost"
              size="lg"
              href={profile.resumeDownload}
              download={profile.resumeDownloadName}
              type="application/pdf"
            >
              <FiDownload aria-hidden="true" />
              Download PDF
            </Button>
          </div>
        </div>
      </div>

      <HeroCube />
    </section>
  );
}

export default Hero;
