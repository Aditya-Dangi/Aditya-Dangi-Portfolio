import React from "react";
import {
  FiCheck,
  FiCopy,
  FiGithub,
  FiLinkedin,
  FiMapPin,
  FiPhone,
} from "react-icons/fi";
import { profile } from "../../data/portfolio";
import { useClipboard } from "../../hooks/useClipboard";
import { Button, Tooltip, useToast } from "../ui";
import { GithubProfileCard } from "./GithubProfileCard";
import { LetterForm } from "./contact/LetterForm";

const socials = [
  { label: "GitHub", href: profile.github, icon: FiGithub },
  { label: "LinkedIn", href: profile.linkedin, icon: FiLinkedin },
  {
    label: "Delhi, India",
    href: "https://www.google.com/maps/place/Delhi,+India",
    icon: FiMapPin,
  },
];

/** Closing panel: other ways to reach me on the left, a letter to write on the right. */
export function Contact() {
  const { copied, copy } = useClipboard();
  const { toast } = useToast();

  const copyEmail = async () => {
    const ok = await copy(profile.email);
    toast(
      ok
        ? { title: "Email copied", description: profile.email, tone: "success" }
        : {
            title: "Could not copy",
            description: "Your browser blocked clipboard access.",
            tone: "error",
          }
    );
  };

  return (
    <div className="contact-track">
      <section className="contact" id="contact" aria-labelledby="contact-title">
        <div className="contact__inner">
          <div className="contact__intro">
            <h2 id="contact-title" className="contact__title">
              Write me a letter
            </h2>
            <p className="contact__copy">
              I am open to software engineering opportunities where I can contribute
              to secure, scalable products and keep growing around strong engineering
              teams. Fill in the letter, press send, and it goes to my inbox.
            </p>

            <div className="contact__email">
              <a href={`mailto:${profile.email}`}>
                {/* Break after the @ on narrow screens instead of mid-word. */}
                {profile.email.split("@")[0]}@<wbr />
                {profile.email.split("@")[1]}
              </a>
              <Tooltip label={copied ? "Copied" : "Copy email address"}>
                <Button
                  variant="secondary"
                  size="md"
                  iconOnly
                  onClick={copyEmail}
                  aria-label="Copy email address"
                >
                  {copied ? <FiCheck /> : <FiCopy />}
                </Button>
              </Tooltip>
            </div>

            <div className="contact__footer">
              <ul className="contact__links">
                <li>
                  <a href={`tel:${profile.phone.replace(/\s/g, "")}`}>
                    <FiPhone aria-hidden="true" />
                    {profile.phone}
                  </a>
                </li>
                {socials.map(({ label, href, icon: Icon }) => (
                  <li key={label}>
                    <a href={href} target="_blank" rel="noreferrer">
                      <Icon aria-hidden="true" />
                      {label}
                    </a>
                  </li>
                ))}
              </ul>

              <GithubProfileCard profileUrl={profile.github} />
            </div>
          </div>

          <LetterForm />
        </div>
      </section>
    </div>
  );
}

export default Contact;
