import { flagship, projects } from "../../../data/portfolio";

const bank = projects.find(({ title }) => title === "AI Bank");

/**
 * What can be picked under the cube. It starts with the first project, so the
 * cube says right away what it shows.
 */
export const FIRST_VIEW = "docamend";
export const VIEWS = [
  {
    id: "all",
    name: "Everything",
    title: "One project and its tools",
    text: "In colour is Docamend, a project of mine, in four steps. In grey is what I build with.",
  },
  {
    id: "docamend",
    name: "Docamend",
    kind: "Project",
    title: "Docamend",
    text: "My AI that reads documents and proves its answers. Follow 1\u00a0to\u00a04.",
    link: { label: "docamend.com", href: flagship.href },
  },
  {
    id: "bank",
    name: "AI Bank",
    kind: "Project",
    title: "AI Bank",
    text: "My bank that looks for fraud. Every payment goes through 1\u00a0and\u00a02.",
    link: { label: "Open AI Bank", href: bank?.links?.[0]?.href },
  },
  {
    id: "technologies",
    name: "Technologies",
    kind: "Technology",
    title: "What I build with",
    text: "Each label says where I used it.",
  },
];
const linkOf = (id) => VIEWS.find((view) => view.id === id).link;

/** Steps of Docamend, in the order a document takes them. */
const STEPS = ["pages", "vectors", "dropped", "answers"];

/**
 * `offset` is where the label sits from the point it marks, in px at full
 * size; `align` is the side of the line its text is on. Technologies have
 * `uses`, and `shownWith` for what they are shown with inside.
 */
export const PARTS = [
  {
    id: "machine",
    title: "Java and Spring Boot",
    uses: "used in Docamend and AI Bank",
    shownWith: { name: "AI Bank", link: linkOf("bank") },
    bank: { step: 2, hint: "takes the payment" },
    text: "Every request goes through its layers. Go inside and follow a payment down and back.",
    offset: [-30, -96],
    align: "right",
  },
  {
    id: "vectors",
    title: "Vector search",
    hint: "PostgreSQL, pgvector",
    text: "Pages are stored by meaning, so a question finds its closest matches. Go inside to try it.",
    offset: [-52, -34],
    align: "right",
  },
  {
    id: "pages",
    title: "Documents in",
    hint: "PDFs and scans",
    text: "Pages are read and cut into passages. Go inside and give it one of your own.",
    offset: [-36, 92],
    align: "left",
  },
  {
    id: "ui",
    title: "Angular",
    uses: "used in Docamend and FitApp",
    shownWith: { name: "Docamend", link: linkOf("docamend") },
    text: "A screen made of parts that change on their own. Go inside and take it apart.",
    offset: [16, 70],
    align: "left",
  },
  {
    id: "security",
    title: "Security",
    uses: "used in Docamend and AI Bank",
    shownWith: { name: "AI Bank", link: linkOf("bank") },
    bank: { step: 1, hint: "checks who asks" },
    text: "Sign-in and role checks in front of every request. Go inside and try to get past them.",
    offset: [50, 88],
    align: "left",
  },
  {
    id: "dropped",
    title: "Held back",
    hint: "no quote, no answer",
    text: "What the document does not back up is not shown. Go inside and change a word.",
    offset: [36, 50],
    align: "left",
  },
  {
    id: "agents",
    title: "AI agents",
    uses: "a demo on this site",
    shownWith: { name: "this site" },
    text: "A model that works through a task with tools. Go inside and give it one.",
    offset: [8, 30],
    align: "left",
  },
  {
    id: "answers",
    title: "Answers out",
    hint: "with proof",
    text: "Each one carries the line that proves it. Go inside and follow one.",
    offset: [-12, -80],
    align: "right",
  },
];

/** What the label of a part says while something is picked. */
export function labelOf(part, view) {
  if (view === "bank" && part.bank) return { kind: "Project AI Bank", isProject: true, ...part.bank };
  const step = STEPS.indexOf(part.id) + 1;
  const isOff = (view === "bank" && !part.bank) || (view === "technologies" && step > 0) || (view === "docamend" && part.id === "agents");
  return step ? { kind: "Project Docamend", isProject: true, step, hint: part.hint, isOff } : { kind: "Technology", hint: part.uses, isOff };
}

/** The same for inside of it: where this is from, and where to see the whole. */
export function tagOf(id) {
  const part = PARTS.find((one) => one.id === id);
  const step = STEPS.indexOf(id) + 1;
  return step
    ? { text: `Project Docamend, step ${step} of ${STEPS.length}`, step, steps: STEPS.length, link: linkOf("docamend") }
    : { text: `Technology, shown with ${part.shownWith.name}`, link: part.shownWith.link };
}
