# Aditya Singh Dangi — Portfolio

A personal portfolio site built with React, showcasing projects, experience, and skills through a set of custom interactive components rather than off-the-shelf UI libraries.

**Live:** https://adityadangi-portfolio.netlify.app/

<img width="1919" height="958" alt="image" src="https://github.com/user-attachments/assets/e8810d8b-4b7f-42e8-9d75-3a7e529bb86b" />

## Features

- **Tech Orbit** — a concentric-ring visualization of the tech stack, built from scratch (no charting library). Shares its highlight with the skills list beside it, so hovering either lights up both. Hovering a node pauses the rotation and draws live SVG connector lines to related technologies, computed from actual rendered DOM positions. Fully keyboard accessible and respects `prefers-reduced-motion`.
- **Live GitHub data** — a profile card and per-project stats pulled from the GitHub REST API (repo count, language, last push). Fails silently on rate-limits or offline instead of showing a broken loading state.
- **Command palette** — `Cmd/Ctrl+K` opens a searchable palette for navigation, project links, contact links, and theme switching — everything reachable by clicking is reachable from the keyboard.
- **Unfolding cube** — the ASD logo as a 3D cube whose sides fold flat like a box and become a machine that sorts trades. Every label is a button that lifts its part and says what it does; clicking the cube folds or unfolds it. Built with three.js from code, with no model files, in the colours of the current theme. The 3D code loads after the page, runs at a lower frame rate while idle, pauses off screen, and holds still under `prefers-reduced-motion`.
- **Docamend showcase** — my biggest project opens the Projects section in a scene driven by scrolling: loose pages gather into a document, a scan runs through it, and the answer is tied to the exact line that proves it. Bending pages are drawn with a custom three.js shader in one draw call. Every step is also plain, readable text.
- **Contact letter** — the contact form is a letter in an open envelope. Sending folds it, seals it, and flies it off; if it fails, it unfolds with everything still written. Messages go through Netlify Forms, which needs form detection and an email notification switched on in the Netlify dashboard.
- **Kinetic name** — each letter the cursor touches turns over like a small cube and shows its accent-coloured side. Letters turn in place, so the name never changes size.
- **Project deck** — cards pin and stack as you scroll, each with a product shot designed in that project's own colours.
- **Scroll-lit text** — the About statement lights up word by word from one CSS custom property, with no re-renders.
- **Six themes** — each recolours the hero illustration too, and switching wipes in from the click using the View Transitions API.

## Tech Stack

- React 18 (Create React App)
- Framer Motion — animation
- React Router — routing
- GitHub REST API — live profile/repo data
- three.js — hero scene
- SVG — tech orbit

## Project Structure
frontend/src/
├── components/
│ ├── sections/ # Hero, Projects, Experience, Skills, TechOrbit, Achievements, Contact...
│ ├── layout/ # AppShell, TopBar, CommandPalette, ThemeToggle...
│ └── ui/ # Card, Dialog, Badge, Reveal, Tooltip... (shared primitives)
├── hooks/ # useScrollFill, useGithubUser, useHotkeys, useMagnetic...
├── lib/ # github.js, scroll.js, theme.js, letters.js
├── data/ # portfolio.js, techStack.js
└── theme/ # ThemeProvider

## Getting Start
git clone https://github.com/Aditya-Dangi/Aditya-Dangi-Portfolio.git
cd Aditya-Dangi-Portfolio/frontend
npm install
npm start
Runs at http://localhost:3000.

Available Scripts
Run from the frontend/ directory:

npm start — start the dev server
npm run build — production build
npm test — run tests
Contact
Email: adityasinghdangi9899@gmail.com
LinkedIn: aditya-singh-dangi
GitHub: @Aditya-Dangi
