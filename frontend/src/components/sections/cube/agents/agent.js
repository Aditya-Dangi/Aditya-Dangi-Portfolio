import { experience, flagship, projects } from "../../../../data/portfolio";
import { LINES } from "../meaning/search";

/**
 * A small agent with three tools. They work on what this site says, for real.
 * Which of them comes next is decided by a few rules here, where a real agent
 * leaves that to a language model.
 */
const [SEARCH, CALCULATE, READ] = [0, 1, 2];
export const TOOLS = [
  ["search_site", "Finds the lines on this site that are closest in meaning."],
  ["calculate", "Works out a sum. Models are bad at those."],
  ["read_page", "Reads everything this site says about one thing."],
];
/** Below this, the nearest line is no answer. */
const CLOSE_ENOUGH = 0.3;
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const PAGES = [flagship, ...projects];

/** Plus, minus, times, divided by, and brackets. */
export function calculate(text) {
  const parts = text.match(/\d+(?:\.\d+)?|[-+*/()]/g) ?? [];
  let at = 0;
  const value = () => {
    const part = parts[at];
    at += 1;
    if (part === "-") return -value();
    if (part !== "(") return Number(part);
    const inside = sum();
    at += 1;
    return inside;
  };
  const product = () => {
    let total = value();
    while (parts[at] === "*" || parts[at] === "/") {
      at += 1;
      total = parts[at - 1] === "*" ? total * value() : total / value();
    }
    return total;
  };
  const sum = () => {
    let total = product();
    while (parts[at] === "+" || parts[at] === "-") {
      at += 1;
      total = parts[at - 1] === "+" ? total + product() : total - product();
    }
    return total;
  };
  const total = sum();
  return at === parts.length && Number.isFinite(total) ? Math.round(total * 1000) / 1000 : null;
}

const count = (number, one) => `${number} ${one}${number === 1 ? "" : "s"}`;
const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const short = (text, most) => (text.length > most ? `${text.slice(0, most).replace(/\s+\S*$/, "")}…` : text);

function howLong(today) {
  const [job] = experience;
  const [, month, year] = job.period.match(/([A-Z][a-z]{2}) (\d{4})/);
  const sum = `(${today.getFullYear()} - ${year}) * 12 + (${today.getMonth() + 1} - ${MONTHS.indexOf(month) + 1})`;
  const months = calculate(sum);
  const years = Math.floor(months / 12);
  return {
    isDone: true,
    answer: `${list([years && count(years, "year"), months % 12 && count(months % 12, "month")].filter(Boolean)) || "Less than a month"} at ${job.company}, since ${month} ${year}.`,
    calls: [
      { tool: READ, why: "When did the job start? The page on experience has to say.", input: { page: "experience" }, result: `${job.role}, ${job.company}, ${job.period}` },
      { tool: CALCULATE, why: "From then until today, in months.", input: { expression: sum }, result: String(months) },
    ],
  };
}

function builtWith(name) {
  const using = PAGES.filter(({ stack }) => stack.some((part) => part.toLowerCase().split(" ")[0] === name.toLowerCase()));
  const sum = `${using.length} / ${PAGES.length} * 100`;
  const share = calculate(sum);
  return {
    isDone: true,
    answer: `${list(using.map(({ title }) => title))}. That is ${using.length} of ${PAGES.length}, or ${Math.round(share)}%.`,
    calls: [
      { tool: READ, why: "I need the list of projects, with what each one is built with.", input: { page: "projects" }, result: `${PAGES.length} projects, ${using.length} of them with ${name}` },
      { tool: CALCULATE, why: "How much of the whole is that?", input: { expression: sum }, result: String(share) },
    ],
  };
}

function lookUp(text, search) {
  const found = search.ask(text);
  const call = { tool: SEARCH, why: "I don't know that. I'll look for it on the site.", input: { query: text } };
  if (!found || found.scores[found.order[0]] < CLOSE_ENOUGH) {
    return {
      isDone: false,
      answer: "I can't do that. This site has nothing on it, and none of my tools can help.",
      calls: [{ ...call, result: found ? `Nothing close. The best match has ${found.scores[found.order[0]].toFixed(2)}.` : "No word I know" }],
    };
  }
  const best = LINES[found.order[0]];
  call.result = `${best.place}, ${found.scores[found.order[0]].toFixed(2)}: “${short(best.text, 90)}”`;
  const page = PAGES.find(({ title }) => title === best.place);
  if (!page) return { isDone: true, answer: best.text, calls: [call] };
  return {
    isDone: true,
    answer: `That is ${page.title}. It is built with ${list(page.stack)}.`,
    calls: [call, { tool: READ, why: `That sounds like ${page.title}. I'll read its page.`, input: { page: page.title }, result: `${page.stack.length} technologies, ${page.facts.length} notes` }],
  };
}

const STACK = [...new Set(PAGES.flatMap(({ stack }) => stack.map((part) => part.split(" ")[0])))].filter((name) => name.length > 3 && name !== "GitHub");

export const TASKS = ["How long is the experience so far?", "Which projects run in Docker?", "Something that corrects my squats", "Book me a flight to Goa"];

/** @returns {{isDone: boolean, answer: string, calls: {tool: number, why: string, input: object, result: string}[]}} */
export function work(text, search, today = new Date()) {
  const sum = text.replace(/^\s*(what is|calculate|how much is)\b/i, "").replace(/[?=]/g, "").replace(/×/g, "*").trim();
  if (/\d\s*[-+*/]\s*[\d(]/.test(sum) && /^[\d\s.+\-*/()]+$/.test(sum) && calculate(sum) !== null) {
    return { isDone: true, answer: `That makes ${calculate(sum)}.`, calls: [{ tool: CALCULATE, why: "A sum. I have a tool for that.", input: { expression: sum }, result: String(calculate(sum)) }] };
  }
  if (/\b(how long|how many (years|months)|years of)\b/i.test(text) && /\b(experience|work|worked|working|job|newgen)\b/i.test(text)) return howLong(today);
  const name = STACK.find((part) => new RegExp(`\\b${part.replace(/[.+]/g, "\\$&")}\\b`, "i").test(text));
  if (name && /\b(which|what|projects?|how many)\b/i.test(text)) return builtWith(name);
  return lookUp(text, search);
}
