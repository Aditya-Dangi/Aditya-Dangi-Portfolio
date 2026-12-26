export const profile = {
  name: "Aditya Singh Dangi",
  role: "Software Engineer",
  location: "Delhi, India",
  email: "adityasinghdangi9899@gmail.com",
  phone: "+91 8178900995",
  github: "https://github.com/Aditya-Dangi",
  linkedin: "https://www.linkedin.com/in/aditya-singh-dangi-1b38a2235",
  resume:
    "https://drive.google.com/file/d/1FEBv4VRGO84RNBQdaIGChYYsVh7ZUEXc/view?usp=sharing",
  resumeDownload:
    "https://drive.google.com/uc?export=download&id=1FEBv4VRGO84RNBQdaIGChYYsVh7ZUEXc",
  resumeDownloadName: "Aditya-Singh-Dangi-Resume.pdf",
  headline:
    "Software engineer building secure enterprise software and AI features.",
  summary:
    "I work across Java, Spring Boot, Angular, REST APIs, and SQL to ship banking workflows, modernize legacy systems, and build full-stack products with clean architecture. I also build with LLM APIs, RAG, and agents.",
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
      "Working for Newgen's client CitiBank on CoPad, its enterprise trade-settlement platform.",
    impact: [
      {
        figure: "10",
        unit: "releases",
        text: "Led Angular frontend development for CoPad, shipping features across 10 production releases for EMEA, APAC, and NAM operations teams.",
      },
      {
        figure: "8 → 15",
        unit: "Angular versions",
        text: "Migrated legacy modules from Angular 8 to Angular 15, resolving compatibility issues across Angular DataTables, jsPDF, TypeScript, and other legacy dependencies.",
      },
      {
        figure: "20+",
        unit: "REST endpoints",
        text: "Built 20+ Java/Spring Boot REST endpoints for CoPad, including a configurable Excel-export API with 20+ selectable columns, a scheduler fix, and validation logic.",
      },
      {
        figure: "50+",
        unit: "CitiBank users",
        text: "Delivered settlement dashboard features — business-day ageing, advanced filtering, and trade search — used by 50+ CitiBank users to track failed, partially settled, and pending trades.",
      },
      {
        figure: "2,500",
        unit: "trade records",
        text: "Replaced manual row selection across up to 2,500 trade records with an automated Excel-upload workflow that matches trade IDs to database records and auto-generates reports.",
      },
      {
        figure: "3",
        unit: "environments",
        text: "Partnered with CitiBank stakeholders on requirements and production issue triage, validating releases through UAT across three environments (IST, UAT, Production) in Scrum-based Agile sprints.",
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
    title: "AI-Powered Credit Card Fraud Detection System",
    year: "2026",
    type: "Full-stack platform",
    stack: ["Spring Boot", "Angular", "PostgreSQL", "Docker", "Gemini AI"],
    story: "fraud",
    facts: [
      {
        name: "Spring Boot and PostgreSQL",
        text: "Scoring, alerts, card blocking and admin work are kept in separate layers.",
      },
      {
        name: "Spring Security and JWT",
        text: "Three levels of access, and four stages of approval to become an admin.",
      },
      {
        name: "Docker and Swagger",
        text: "Runs in containers, with documented APIs and email notifications.",
      },
    ],
    links: [
      {
        label: "GitHub",
        href: "https://github.com/Aditya-Dangi/AI-Credit_Card-Fraud_Detection",
      },
    ],
  },
  {
    title: "FitApp",
    year: "2025",
    type: "Angular application",
    stack: ["Angular 15", "RxJS", "RapidAPI", "TypeScript", "Netlify CI"],
    story: "fitness",
    facts: [
      {
        name: "Angular 15 and RxJS",
        text: "Standalone components, lazy-loaded pages, and search that filters as you go.",
      },
      {
        name: "RapidAPI",
        text: "Exercises come from ExerciseDB and the videos from YouTube Search.",
      },
      {
        name: "Accessible",
        text: "Works with the keyboard and screen readers, on phones and in dark mode.",
      },
    ],
    links: [
      {
        label: "GitHub",
        href: "https://github.com/Aditya-Dangi/Fitness-Web-App",
      },
    ],
  },
  {
    title: "Games 4 Fun",
    year: "2024",
    type: "Angular application",
    stack: ["Angular", "Signals", "RxJS", "GitHub Actions"],
    story: "games",
    facts: [
      {
        name: "Angular and Signals",
        text: "Grew from three plain HTML games to seven, with RxJS for the timers.",
      },
      {
        name: "A Sudoku generator",
        text: "It makes the puzzles and checks the answers.",
      },
      {
        name: "GitHub Actions",
        text: "Each release goes out to Netlify and GitHub Pages by itself.",
      },
    ],
    links: [
      { label: "Live Demo", href: "https://aditya-dangi.github.io/Games/" },
      { label: "GitHub", href: "https://github.com/aditya-dangi/Games" },
    ],
  },
  {
    title: "Wordle",
    year: "2024",
    type: "Angular application",
    stack: ["Angular", "Signals", "CSS 3D", "localStorage"],
    story: "wordle",
    facts: [
      {
        name: "Angular and Signals",
        text: "Moved over from plain JavaScript to standalone components.",
      },
      {
        name: "CSS 3D",
        text: "Cards that tilt towards the pointer and a turning word, without WebGL.",
      },
      {
        name: "No server",
        text: "Progress stays in the browser. Five themes, and a colour-blind mode.",
      },
    ],
    links: [
      { label: "Live Demo", href: "https://aditya-dangi.github.io/Wordle-Clone/" },
      { label: "GitHub", href: "https://github.com/aditya-dangi/Wordle-Clone" },
    ],
  },
  {
    title: "Fyle Digital Agency",
    year: "2024",
    type: "Deployed frontend",
    stack: ["HTML5", "CSS3", "JavaScript", "jQuery", "Swiper.js"],
    story: "agency",
    facts: [
      {
        name: "HTML, CSS and JavaScript",
        text: "With jQuery, and Swiper.js for the carousel of services.",
      },
      {
        name: "Motion in plain CSS",
        text: "Sections and grids appear one after the other as you scroll.",
      },
      {
        name: "Every screen size",
        text: "Built for phones first, and it handles touch as well as a mouse.",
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
