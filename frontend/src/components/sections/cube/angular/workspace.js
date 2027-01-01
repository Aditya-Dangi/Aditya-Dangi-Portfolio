import { boxesOf, layoutPage } from "../documents/pageText";
import { SAMPLE } from "../documents/sample";
import { checkQuote } from "../quotes/check";
import { computed, signal, view } from "./signals";

/**
 * A small copy of Docamend's workspace, with the signals it has there under
 * the same names. The document and the answers are made up.
 */
const ASKED = [
  {
    question: "How much notice do I give?",
    answer: "60 days, in writing. The flat has to be clean and empty.",
    quotes: [
      [2, "The tenant must give 60 days notice in writing before leaving the flat."],
      [2, "On the last day the flat is handed back clean, empty and with all of its keys."],
    ],
  },
  {
    question: "Who pays for repairs?",
    answer: "You pay the small ones, up to 75 euros. The landlord pays for the heating, the pipes and the windows.",
    quotes: [
      [1, "Small repairs of up to 75 euros are paid by the tenant."],
      [1, "The landlord pays for repairs to the heating, the water pipes and the windows."],
    ],
  },
  {
    question: "When is the deposit paid back?",
    answer: "Within 30 days after you return the keys.",
    quotes: [
      [0, "Before moving in, the tenant pays a deposit of 1,800 euros."],
      [0, "It is paid back within 30 days after the keys are returned, unless something in the flat is broken."],
    ],
  },
];
/** The page in the viewer is narrower than paper, and goes on below. */
const PAPER = [3.5, 14];

export const SIGNALS = ["asking", "pendingPoints", "timeline", "sourceCount", "activeSourceKey", "targetPage", "targetRects", "navigatorOpen"];
export const COMPONENTS = [
  ["Workspace", "Holds the signals, and shows the question while it is being answered."],
  ["Sources", "Every quote so far. Click it for the next one."],
  ["PDF viewer", "Goes to the page it is given and marks the lines. Click it to clear them."],
  ["Answer card", "One answer with its quotes. Click it to show the next quote."],
];

/** When something happens while an answer is on its way, in seconds. */
const WAITS = [0, 1.2, 1.1, 1.1];

export function createWorkspace() {
  const layouts = SAMPLE.map((blocks) => layoutPage(blocks, PAPER, 0.92));
  const lines = layouts.map(({ lines: its }) => its);
  const entryOf = ({ question, answer, quotes }, i) => ({
    question,
    answer,
    sources: quotes.map(([cited, text], k) => {
      const { page, at } = checkQuote(text, cited, lines);
      return { key: `${i}:${k}`, text, page, rects: boxesOf(layouts[page], at) };
    }),
  });

  const asking = signal(false);
  const pendingPoints = signal([]);
  const timeline = signal([entryOf(ASKED[0], 0)]);
  const activeSourceKey = signal(null);
  const targetPage = signal(null);
  const targetRects = signal(null);
  const navigatorOpen = signal(true);
  const sourceCount = computed(() => timeline().reduce((sum, { sources }) => sum + sources.length, 0));
  const all = [asking, pendingPoints, timeline, sourceCount, activeSourceKey, targetPage, targetRects, navigatorOpen];

  const pending = { question: "" };
  let lastPage = 1;
  const views = [
    view(() => ({ question: asking() ? pending.question : "", points: pendingPoints() })),
    view(() => (navigatorOpen() ? { count: sourceCount(), groups: timeline(), active: activeSourceKey() } : null)),
    view(() => {
      // Without a target it stays where it is.
      const page = targetPage() ?? lastPage;
      lastPage = page;
      return { page, rects: targetRects(), layout: layouts[page - 1], hasThumbnails: !navigatorOpen() };
    }),
    view(() => ({ entry: timeline()[timeline().length - 1], isBusy: asking() })),
  ];
  const shown = views.map(({ render }) => render());
  let asked = 1;

  /** Does something, and draws only what that has made out of date. */
  const act = (change) => {
    const before = all.map((read) => read());
    change();
    const changed = all.flatMap((read, i) => (Object.is(read(), before[i]) ? [] : [i]));
    const drawn = views.flatMap(({ isStale }, i) => (isStale ? [i] : []));
    drawn.forEach((i) => (shown[i] = views[i].render()));
    return { changed, drawn };
  };
  const step = (wait, change) => ({ wait, act: () => act(change) });
  const sources = () => timeline().flatMap((entry) => entry.sources);
  const show = (source) => {
    activeSourceKey.set(source.key);
    targetPage.set(source.page + 1);
    targetRects.set(source.rects);
  };
  const nextOf = (list) => list[(list.findIndex(({ key }) => key === activeSourceKey()) + 1) % list.length];

  return {
    /** What each component shows, as it was last drawn. */
    shown,
    get isAsking() {
      return asking();
    },
    get isOpen() {
      return navigatorOpen();
    },
    /** What each signal holds, as short as it can be said. */
    values: () => [
      String(asking()),
      `[${pendingPoints().length}]`,
      `[${timeline().length}]`,
      String(sourceCount()),
      activeSourceKey() ? `"${activeSourceKey()}"` : "null",
      String(targetPage()),
      targetRects() ? `[${targetRects().length}]` : "null",
      String(navigatorOpen()),
    ],
    /* Each of these gives the steps it takes. */
    ask() {
      const index = asked % ASKED.length;
      const entry = entryOf(ASKED[index], asked);
      asked += 1;
      return [
        step(WAITS[0], () => {
          pending.question = entry.question;
          asking.set(true);
        }),
        ...entry.sources.map((source, i) => step(WAITS[i + 1], () => pendingPoints.set([...pendingPoints(), source]))),
        step(WAITS[3], () => {
          timeline.set([...timeline(), entry].slice(-3));
          pendingPoints.set([]);
          asking.set(false);
        }),
      ];
    },
    nextQuote: () => [step(0, () => show(nextOf(timeline()[timeline().length - 1].sources)))],
    nextSource: () => [step(0, () => show(nextOf(sources())))],
    clear: () => [
      step(0, () => {
        activeSourceKey.set(null);
        targetPage.set(null);
        targetRects.set(null);
      }),
    ],
    toggleSources: () => [step(0, () => navigatorOpen.set(!navigatorOpen()))],
  };
}
/** Which components read which signals, for the lines between them. */
export const READS = [[0, 1], [7, 3, 2, 4], [5, 6, 7], [2, 0]];
