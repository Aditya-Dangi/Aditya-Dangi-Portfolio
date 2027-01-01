import { createEase, isIn, middle } from "./flat";
import { clamp, ramp } from "./motion";

/**
 * The last part of the AI Bank story: questions about the account, each
 * answered from the records beside it. Scrolling asks them one after another,
 * and pointing at one asks it right away.
 */

/** What the assistant is given. The last one is the monthly bill. */
const RECORDS = [
  ["Swiggy", "₹560"],
  ["Uber", "₹310"],
  ["Apple, Singapore", "₹84,000"],
  ["Spotify", "₹119"],
  ["Flipkart", "₹2,450"],
  ["Due 25 January", "₹12,300"],
];
const BILL = 5;

const ASKS = [
  {
    name: "What is due",
    question: "What do I owe and when?",
    answer: "₹12,300 is due on 25 January. The least you can pay is ₹615.",
    record: BILL,
  },
  {
    name: "Why flagged",
    question: "Why was my Apple payment flagged?",
    answer: "It was ₹84,000, and anything of ₹50,000 or more goes to a reviewer, who rejected it.",
    record: 2,
  },
  {
    name: "Pay the bill",
    question: "Can you pay the bill for me?",
    answer: "I can only read your account. You can pay it yourself on the Payments page.",
    record: -1,
  },
];

const ENTER = [0, 0.15];
const FIRST = 0.15;
const EACH = 0.27;
/** Seconds for an answer that was asked for with the pointer. */
const ANSWER_SECONDS = 1.3;

/** @param {ReturnType<import("./flat").createPen>} pen */
export function createAssistant(pen) {
  const { c, colors } = pen;
  const focus = RECORDS.map(() => createEase(11));
  const fades = RECORDS.map(() => createEase(11));
  let box = null;
  let parts = null;
  /** The question that was pointed at, and how far its answer has come. */
  let pointed = -1;
  let told = 0;
  let isTelling = false;

  const layout = (panel) => {
    box = panel;
    const [x, y, w, h] = panel;
    const isTall = pen.size.isStacked;
    const pad = isTall ? 14 : 30;
    const text = isTall ? clamp(h * 0.041, 11, 13) : clamp(h * 0.03, 14, 19);
    const chip = isTall ? 34 : clamp(h * 0.085, 36, 48);
    const gap = 8;
    const bottom = y + h - pad - chip;
    const across = (w - pad * 2 - gap * 2) / 3;
    const chips = ASKS.map((_, i) => [x + pad + i * (across + gap), bottom, across, chip]);
    // Records beside the talk, or above it on a phone.
    const side = isTall ? w - pad * 2 : w * 0.37;
    const listTop = y + pad;
    const room = bottom - pad - listTop;
    const row = isTall ? Math.min(27, (room * 0.46) / 6, (room - 132) / 6) : room / 6;
    const records = RECORDS.map((_, i) => [x + pad, listTop + i * row, side, row]);
    const talk = isTall
      ? [x + pad, listTop + row * 6 + 12, side, room - row * 6 - 12]
      : [x + pad * 2 + side, listTop, w - pad * 3 - side, room];
    parts = { pad, text, chips, records, talk };
  };

  const drawRecord = (i, line) => {
    const { records, text } = parts;
    const [x, y, w, h] = records[i];
    const on = focus[i].value;
    const middleY = y + h / 2;
    const pad = text * 0.8;
    pen.fill([x, y + 2, w, h - 4], 8, pen.tone(0.09 + on * 0.03));
    if (on > 0.01) {
      pen.withAlpha(on, () => pen.stroke([x, y + 2, w, h - 4], 8, line, 2));
    }
    const [name, amount] = RECORDS[i];
    const size = Math.min(text * 0.95, h * 0.5);
    pen.withAlpha(1 - fades[i].value * 0.55, () => {
      pen.write(name, x + pad, middleY, size, colors.ink, { weight: i === BILL ? 650 : 500, most: w * 0.6 });
      pen.write(amount, x + w - pad, middleY, size, colors.ink, { weight: 700, align: "right" });
    });
  };

  const drawTalk = ({ question, answer }, come, told01, line, onLine) => {
    const { talk, text } = parts;
    const [x, y, w, h] = talk;
    const isTall = pen.size.isStacked;
    const pad = text * 0.95;
    const high = text * 1.45;
    const bubble = (words, size, most) => {
      const lines = pen.wrap(words, size, 500, most - pad * 2);
      const wide = Math.max(...lines.map((words) => pen.widthOf(words, size, 500))) + pad * 2 + 2;
      return { lines, wide, tall: lines.length * size * 1.45 + pad * 1.3 };
    };
    const asked = bubble(question, text, w * 0.86);
    const size = isTall ? text * 1.08 : text * 1.3;
    const reply = bubble(answer, size, w * (isTall ? 0.96 : 0.92));
    const gap = isTall ? text * 0.9 : 22;
    const top = y + Math.max(0, (h - asked.tall - gap - reply.tall) / 2);

    pen.withAlpha(come, () => {
      const at = [x + w - asked.wide, top + (1 - come) * 24, asked.wide, asked.tall];
      pen.fill(at, [14, 14, 4, 14], line);
      asked.lines.forEach((words, i) =>
        pen.write(words, at[0] + pad, at[1] + pad * 0.65 + (i + 0.5) * high, text, onLine, { weight: 600 })
      );
    });
    pen.withAlpha(clamp(told01 * 12), () => {
      const at = [x, top + asked.tall + gap, reply.wide, reply.tall];
      pen.fill(at, [14, 14, 14, 4], pen.tone(0.13));
      let left = Math.round(told01 * answer.length);
      reply.lines.forEach((words, i) => {
        if (left > 0) {
          pen.write(words.slice(0, left), x + pad, at[1] + pad * 0.65 + (i + 0.5) * size * 1.45, size, colors.ink);
        }
        left -= words.length + 1;
      });
    });
  };

  return {
    layout,
    /**
     * @param {number} q from 0 to 1 over this part of the scroll
     * @param {{ line: number[], paper: number[] }} note its colours
     */
    draw(q, dt, pointer, { line, paper }) {
      const enter = ramp(q, ...ENTER);
      isTelling = false;
      if (enter <= 0) {
        pointed = -1;
        return;
      }
      const scrolled = clamp(Math.floor((q - FIRST) / EACH), 0, ASKS.length - 1);
      const share = clamp((q - FIRST - scrolled * EACH) / EACH);

      const over = enter === 1 ? parts.chips.findIndex((chip) => isIn(chip, pointer)) : -1;
      if (!isIn(box, pointer)) pointed = -1;
      else if (over >= 0 && over !== pointed) {
        pointed = over;
        told = 0;
      }
      if (pointed >= 0) {
        told = Math.min(1, told + dt / ANSWER_SECONDS);
        isTelling = told < 1;
      }
      const isPointed = pointed >= 0;
      const now = isPointed ? pointed : scrolled;
      const come = isPointed ? ramp(told, 0, 0.18) : ramp(share, 0, 0.14);
      const answered = isPointed ? clamp((told - 0.2) / 0.8) : clamp((share - 0.16) / 0.5);

      const { record } = ASKS[now];
      const isFound = come > 0.5 && record >= 0;
      RECORDS.forEach((_, i) => {
        focus[i].to(isFound && i === record ? 1 : 0, dt);
        fades[i].to(isFound && i !== record ? 1 : 0, dt);
      });

      c.save();
      c.translate(0, (1 - enter) * 80);
      pen.withAlpha(enter, () => {
        pen.shadow(box, 18, 24);
        pen.fill(box, 18, pen.tone(0.05));
        pen.stroke(box, 18, pen.tone(0.18));
        RECORDS.forEach((_, i) => drawRecord(i, line));
        if (q > FIRST) drawTalk(ASKS[now], come, answered, line, paper);
        parts.chips.forEach((chip, i) => {
          const isOn = i === now && q > FIRST;
          pen.fill(chip, 10, isOn ? pen.tone(0.2) : pen.tone(0.09));
          pen.stroke(chip, 10, isOn ? line : pen.tone(0.2), isOn ? 1.8 : 1);
          pen.write(ASKS[i].name, ...middle(chip), parts.text * 0.95, colors.ink, { weight: 600, align: "center" });
        });
      });
      c.restore();
    },
    isMoving: () => isTelling || [...focus, ...fades].some((ease) => ease.isMoving()),
  };
}
