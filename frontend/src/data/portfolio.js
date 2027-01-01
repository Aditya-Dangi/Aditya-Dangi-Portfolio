export const profile = {
  name: "Aditya Singh Dangi",
  role: "Software Engineer",
  location: "Delhi, India",
  email: "adityasinghdangi9899@gmail.com",
  phone: "+91 8178900995",
  github: "https://github.com/Aditya-Dangi",
  linkedin: "https://www.linkedin.com/in/aditya-singh-dangi-1b38a2235",
  /** Printed from resume/resume.html by resume/make-pdf.js. */
  resume: `${process.env.PUBLIC_URL}/Aditya-Singh-Dangi-Resume.pdf`,
  resumeDownloadName: "Aditya-Singh-Dangi-Resume.pdf",
  headline:
    "Software engineer. I build banking platforms, and AI that proves its answers.",
  summary:
    "At Newgen I lead the Angular frontend of a trade-settlement platform used by a bank. On my own I designed, built and run Docamend, an AI that answers questions about long documents and checks every quote against the page. For fun, I write game AIs and 3D graphics from scratch.",
};

export const strengths = [
  "Ships production-ready frontend and backend features across regulated enterprise workflows.",
  "Understands secure API design, authentication, authorization, and data-heavy dashboards.",
  "Comfortable collaborating with client stakeholders, QA, and Agile delivery teams through UAT and deployments.",
  "Builds AI features where they help the product, and uses AI tools to write, test, and migrate code, reviewing the output before it ships.",
];

export const experience = [
  {
    company: "Newgen Software",
    role: "Software Engineer",
    location: "Delhi, India",
    period: "Feb 2025 - Present",
    context:
      "Building a trade-settlement platform for one of Newgen's banking clients. The screens below are drawn for this page, with made-up data. They are not the real product.",
    impact: [
      {
        figure: "10",
        unit: "releases",
        text: "Led the Angular frontend across 10 production releases, for operations teams in three regions.",
      },
      {
        figure: "8 → 15",
        unit: "Angular versions",
        text: "Migrated legacy modules from Angular 8 to Angular 15, resolving compatibility issues across Angular DataTables, jsPDF, TypeScript, and other legacy dependencies.",
      },
      {
        figure: "50+",
        unit: "REST endpoints",
        text: "Built 50+ Java/Spring Boot REST endpoints, including a configurable Excel-export API with 200+ selectable columns, a scheduler fix, and validation logic.",
      },
      {
        figure: "50+",
        unit: "clients",
        text: "Built dashboard features that 50+ clients use: business-day ageing, advanced filters, and trade search by status.",
      },
      {
        figure: "10,000",
        unit: "trade records",
        text: "Replaced manual row selection across up to 10,000 trade records with an automated Excel-upload workflow that matches trade IDs to database records and auto-generates reports.",
      },
      {
        figure: "3",
        unit: "environments",
        text: "Worked with the client on requirements and production issues, and took each release through testing, client approval (UAT), and production in Agile sprints.",
      },
    ],
  },
];

/** The project that gets its own scene at the top of the Projects section. */
export const flagship = {
  title: "Docamend",
  label: "My biggest project, live at docamend.com",
  href: "https://docamend.com/",
  pitch:
    "Ask a long document a question. Get the answer, and the exact line on the page that proves it.",
  stack: ["Angular", "Spring Boot 4", "Java 25", "PostgreSQL", "pgvector", "RAG", "LLM APIs", "Docker"],
  facts: [
    {
      name: "Angular and TypeScript",
      text: "The site, the workspace, and the document viewer that marks each quote on its page.",
    },
    {
      name: "Spring Boot 4 on Java 25",
      text: "Sign-in, usage credits, document reading with OCR, and answers streamed as they are written.",
    },
    {
      name: "PostgreSQL, pgvector and LLM APIs",
      text: "Search by meaning and by keyword, then an answer whose quotes are checked against the document.",
    },
    {
      name: "Docker, nginx and Cloudflare",
      text: "Runs on a server I set up, with more than 500 test files run by GitHub Actions.",
    },
  ],
};

export const projects = [
  {
    title: "AI Bank",
    year: "2026",
    type: "Full-stack platform",
    stack: ["Angular 21", "Spring Boot", "Java 21", "PostgreSQL", "Gemini AI", "Docker"],
    story: "fraud",
    facts: [
      {
        name: "Spring Boot and PostgreSQL",
        text: "Checks each payment by amount, country and speed, and keeps the cards, alerts and reviews.",
      },
      {
        name: "Gemini",
        text: "Explains each flagged payment to the reviewer, and answers questions about your own spending.",
      },
      {
        name: "Angular 21",
        text: "Card requests, monthly statements, payment reminders, and the screens the reviewers work in.",
      },
      {
        name: "Security and Docker",
        text: "JWT sign-in with three roles. It runs in containers, and no real money is involved.",
      },
    ],
    links: [
      { label: "Live Demo", href: "https://aibank-fraud.onrender.com/" },
      { label: "GitHub", href: "https://github.com/Aditya-Dangi/AI-Credit_Card-Fraud_Detection" },
    ],
  },
  {
    title: "FitApp",
    year: "rebuilt in 2026",
    type: "Angular application",
    stack: ["Angular 15", "TypeScript", "WebGL", "MediaPipe", "Netlify"],
    story: "fitness",
    facts: [
      {
        name: "WebGL, written by hand",
        text: "The body, its muscles and the equipment are built and moved in code, with no 3D library.",
      },
      {
        name: "A form coach",
        text: "Counts reps for 20 exercises through the camera. The video never leaves the device.",
      },
      {
        name: "Search by meaning",
        text: "Say it in your own words. A small language model in the browser finds the exercises.",
      },
      {
        name: "A plan and a calendar",
        text: "Drag the training days around, then export them to the calendar on your phone.",
      },
    ],
    links: [
      { label: "Live Demo", href: "https://fitness-exercises-web-app.netlify.app/" },
      { label: "GitHub", href: "https://github.com/Aditya-Dangi/Fitness-Web-App" },
    ],
  },
  {
    title: "Games 4 Fun",
    year: "rebuilt in 2026",
    type: "Angular application",
    stack: ["Angular 21", "Signals", "TypeScript", "GitHub Actions"],
    story: "games",
    facts: [
      {
        name: "An AI for almost every game",
        text: "Search, logic and probability, all worked out in the browser with nothing sent anywhere.",
      },
      {
        name: "Angular and Signals",
        text: "Twenty games share one design, one set of scores and one search.",
      },
      {
        name: "Alone or together",
        text: "Play a friend, or team up two against two.",
      },
    ],
    links: [
      { label: "Live Demo", href: "https://aditya-dangi.github.io/Games/" },
      { label: "GitHub", href: "https://github.com/aditya-dangi/Games" },
    ],
  },
  {
    title: "Wordle",
    year: "rebuilt in 2026",
    type: "Angular application",
    stack: ["Angular 21", "Signals", "Web Workers", "localStorage"],
    story: "wordle",
    facts: [
      {
        name: "A solver in a Web Worker",
        text: "It weighs up thousands of words without holding up the page, and can coach you as you play.",
      },
      {
        name: "A review after each game",
        text: "It goes through your guesses and tells you how much was skill and how much was luck.",
      },
      {
        name: "No server",
        text: "Levels, streaks, missions and achievements are all kept in your browser.",
      },
    ],
    links: [
      { label: "Live Demo", href: "https://aditya-dangi.github.io/Wordle-Clone/" },
      { label: "GitHub", href: "https://github.com/aditya-dangi/Wordle-Clone" },
    ],
  },
  {
    title: "Site Drafts",
    year: "rebuilt in 2026",
    type: "Website maker",
    stack: ["HTML5", "CSS3", "JavaScript", "Transformers.js", "Netlify"],
    story: "fyle",
    facts: [
      {
        name: "HTML, CSS and JavaScript",
        text: "No framework and no build step, from the drawer of folders to the page you download.",
      },
      {
        name: "AI that runs in the browser",
        text: "An optional small language model works out the kind of business. The line never leaves the device.",
      },
      {
        name: "An editor with undo and redo",
        text: "Rewrite any words, add a photo, reorder the sections, and see it at desktop, tablet and phone sizes.",
      },
    ],
    links: [
      { label: "Live Demo", href: "https://fyle-assignment-project.netlify.app" },
      { label: "GitHub", href: "https://github.com/Aditya-Dangi/Fyle-Assignment-Project" },
    ],
  },
];

export const achievements = [
  "Smart India Hackathon 2023: built the frontend of a bus tracking application.",
  "Solved 500+ DSA problems across LeetCode and Code 360, including 150+ medium-level problems and a 100-day streak.",
  "Completed Full Stack Web Development and Java Data Structures & Algorithms certifications on Udemy.",
  "Bachelor of Technology in Information Technology from Bhagwan Parshuram Institute of Technology, CGPA 8.75/10.",
];
