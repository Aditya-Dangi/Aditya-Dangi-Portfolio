import { scrollToSection } from "./scroll";

/** Take someone to the contact letter, ready to type where a keyboard is likely. */
export function goToLetter(event) {
  event?.preventDefault();
  scrollToSection("letter");
  // Focusing a field on a touch screen would throw its keyboard up.
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  const focusName = () => document.getElementById("letter-name")?.focus({ preventScroll: true });
  if ("onscrollend" in window) window.addEventListener("scrollend", focusName, { once: true });
  else setTimeout(focusName, 900);
}

export default goToLetter;
