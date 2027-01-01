import { BoxGeometry, DynamicDrawUsage, Group, InstancedMesh, Mesh, Object3D } from "three";
import { createBreather, nextFrame } from "../../../../lib/frames";
import { BEAM, LEG, WALL_BEHIND, buildBeam, buildLeg, buildWall, printLeg } from "../answersPart";
import { clamp, drop, ease, mix, smooth, spring } from "../motion";
import { createPlay, outlineAt } from "../room/play";
import { createStage } from "../room/stage";
import { createStrips } from "../room/strips";
import { SHEET, drawPage } from "../documents/pageText";

/**
 * The inside of the cube's "Answers out" part. The pages of a document hang in
 * the arch, the sentences of an answer lie in front of it, and from each of
 * them there is a way to the line that proves it.
 *
 * Units: the part in the cube, UNIT times as large.
 */
const { PI } = Math;
const UNIT = 4;
const PLATFORM = [14, 0.34, 9];
const [WIDE, TALL] = SHEET;
/** How large the pages are in the arch, and the one that is brought forward. */
const SMALL = 0.415;
const LARGE = 0.74;
const PAGE_X = [-3.25, 0, 3.25];
const ARCH_Z = -2.9;
const FRONT = [1.4, 0.35, -0.35];
/** The sheet the answer is printed on, before it is cut into sentences. */
export const ANSWER_SHEET = [9, 3.4];
const MOST_SENTENCES = 4;
const SENTENCE_Z = [1.3, 1.15];
const SENTENCE_X = -2.15;
const LEAN = 0.62;
const BEADS = 30;
const MOST_LINES = 5;

/** Following a sentence, in seconds. */
const WAY = [0.05, 0.75];
const COME = [0.35, 1.05];
const MARK = [0.95, 1.5];
const END = 1.7;

export async function createAnswersScene(canvas, { pages, light = false, still = false, onLayout, onFound, onClosed }) {
  const stage = await createStage(canvas, {
    unit: UNIT,
    floor: 0,
    fit: [16.8, 14.6],
    middle: 0.6,
    turnLimit: 0.6,
    light,
    still,
    onClosed,
  });
  const { kit, root, at: now, stir, redrawIfIdle, toScreen } = stage;
  const { Part } = kit;
  const breathe = createBreather();

  /* ---- the part as it is in the cube ------------------------------------- */
  const shell = new Group();
  shell.scale.setScalar(UNIT);
  root.add(shell);
  const legs = [-LEG.x, LEG.x].map((x) => {
    const leg = new Part(shell, x);
    buildLeg(leg, x, 0);
    if (x > 0) printLeg(leg, 0.12);
    return leg.done().group;
  });
  const beam = new Part(shell, 0, LEG.h);
  buildBeam(beam, 0);
  beam.done();
  await breathe();
  const wall = new Part(shell, 0, 0, WALL_BEHIND.z);
  buildWall(wall, 0);
  wall.done();
  await breathe();

  const platform = new Part(root, 0, -PLATFORM[1], 0);
  platform.slab("raised", ...PLATFORM, 0.5, 0, 0, 0);
  const lines = platform.decal("floor", PLATFORM[0], PLATFORM[2], 0, PLATFORM[1], 0, (c, w, h, css) => {
    c.strokeStyle = css.dim;
    c.lineWidth = 0.045;
    c.beginPath();
    c.roundRect(0.35, 0.35, w - 0.7, h - 0.7, 0.4);
    c.stroke();
  }, 60);
  platform.done();
  await breathe();

  await nextFrame();

  /* ---- the pages ---------------------------------------------------------- */
  const papers = [];
  for (const layout of pages) {
    const holder = new Group();
    root.add(holder);
    const map = kit.texture(WIDE, TALL, (c, w, h, css) => drawPage(c, [w, h], css, layout), light ? 70 : 105);
    const [sheet] = createStrips(kit, holder, { count: 1, map, thick: 0.16 });
    sheet.show(0, 0, 1, 1);
    sheet.group.scale.set(WIDE, TALL, 1);
    papers.push({ holder, near: 0 });
    await nextFrame();
  }
  const marks = Array.from({ length: MOST_LINES }, () => {
    const mark = new Mesh(new BoxGeometry(1, 1, 0.05).translate(0.5, 0, 0), kit.accentMaterial({ transparent: true, opacity: 0.42, depthWrite: false }));
    root.add(mark);
    return mark;
  });

  /* ---- the answer --------------------------------------------------------- */
  let printed = { layout: { lines: [], shrink: 1 }, sentences: [] };
  const answerMap = kit.texture(...ANSWER_SHEET, (c, w, h, css) => drawPage(c, [w, h], css, printed.layout), light ? 80 : 120);
  const answer = new Group();
  root.add(answer);
  const tablets = createStrips(kit, answer, { count: MOST_SENTENCES, map: answerMap, thick: 0.16 });
  const flags = tablets.map(() => {
    const flag = new Mesh(new BoxGeometry(0.14, 1, 0.2), kit.accentMaterial());
    answer.add(flag);
    return flag;
  });
  /** The way from a sentence to its proof. */
  const beads = new InstancedMesh(new BoxGeometry(0.11, 0.11, 0.11), kit.accentMaterial(), BEADS);
  beads.instanceMatrix.setUsage(DynamicDrawUsage);
  beads.frustumCulled = false;
  root.add(beads);

  await nextFrame();

  /* ---- state -------------------------------------------------------------- */
  const show = createPlay({ stage, still, first: { isEmpty: true, sentences: [], layout: printed.layout }, endOf: (run) => (run.isEmpty ? 0 : 1.4) });
  const follow = createPlay({
    stage,
    still,
    first: { isEmpty: true },
    endOf: (run) => (run.isEmpty ? 0 : END),
    marksOf: (run) => (run.isEmpty ? [] : [MARK[0] + 0.2]),
    onMark: () => onFound?.(),
  });
  let hovered = -1;
  const lifts = tablets.map(() => 0);
  let outlines = [];
  let tops = [];
  let proof = [0, 0];
  const dummy = new Object3D();

  const placeArch = (opened) => {
    const back = ease(0.1, 0.55, opened);
    shell.position.z = ARCH_Z * back + (BEAM[2] * UNIT * 0.1) * back;
    legs.forEach((leg, i) => (leg.position.x = (i ? 1 : -1) * mix(LEG.x, LEG.x + 0.04, back)));
    beam.group.position.y = LEG.h + Math.sin(ease(0.08, 0.6, opened) * PI) * 0.22;
    wall.group.position.z = mix(WALL_BEHIND.z, -0.2, back);
    wall.group.scale.set(mix(1, 1.24, back), mix(1, 1.18, back), 1);
    const grown = drop(0.12, 0.46, opened);
    platform.group.visible = opened > 0.12;
    platform.group.scale.set(mix(0.3, 1, grown), 1, mix(0.1, 1, grown));
    lines.material.opacity = smooth(0.4, 0.7, opened);
  };

  const placePages = (dt, opened) => {
    const { run, t, fade } = follow;
    const glide = still ? 1 : 1 - Math.exp(-dt * 7);
    papers.forEach((paper, i) => {
      const { holder } = paper;
      const fall = drop(0.5 + i * 0.05, 0.8 + i * 0.05, opened);
      holder.visible = fall > 0.01;
      const isWanted = run.page === i && t > COME[0] && now.wanted;
      paper.near = still ? Number(isWanted) : mix(paper.near, isWanted ? 1 : 0, glide);
      const near = smooth(0, 1, paper.near);
      const size = mix(SMALL, LARGE, near);
      holder.scale.setScalar(size * smooth(0, 0.2, fall));
      holder.position.set(
        mix(PAGE_X[i], FRONT[0], near),
        mix(0.45 + (1 - fall) * 4, FRONT[1], near) + Math.sin(near * PI) * 0.5,
        mix(ARCH_Z + 0.35, FRONT[2], near)
      );
    });
    const paper = papers[run.page];
    marks.forEach((mark, i) => {
      const line = run.lines?.[i];
      const step = (MARK[1] - MARK[0]) / (run.lines?.length || 1);
      const shown = line ? ease(MARK[0] + i * step, MARK[0] + (i + 1) * step, t) * smooth(0.5, 1, fade) : 0;
      mark.visible = shown > 0.005 && opened > 0.5;
      if (!mark.visible) return;
      const size = paper.holder.scale.x;
      const at = paper.holder.position;
      mark.position.set(at.x + (line.x - WIDE / 2 - 0.05) * size, at.y + (TALL - line.y - line.h / 2) * size, at.z + 0.12 * size);
      mark.scale.set((line.w + 0.1) * size * shown, line.h * 0.92 * size, size);
    });
    if (run.lines) {
      const at = paper.holder.position;
      const line = run.lines[0];
      const size = paper.holder.scale.x;
      proof = toScreen(at.x - (WIDE / 2 + 0.95) * size, at.y + (TALL - line.y - line.h) * size, at.z);
    }
  };

  const placeAnswer = (dt, opened) => {
    const { run, t, fade } = show;
    const there = smooth(0.86, 0.96, opened) * fade;
    const glide = still ? 1 : 1 - Math.exp(-dt * 12);
    answer.visible = there > 0.01 && !run.isEmpty;
    outlines = [];
    tops = [];
    tablets.forEach(({ group }, i) => {
      const sentence = run.sentences[i];
      const flag = flags[i];
      group.visible = Boolean(sentence);
      flag.visible = group.visible;
      if (!sentence) return;
      const tall = sentence.bottom - sentence.top;
      const comes = spring(clamp((t - i * 0.14) / 0.8)) * smooth(i * 0.14, i * 0.14 + 0.1, t);
      const isOn = follow.run.sentence === i && !follow.run.isEmpty;
      lifts[i] = mix(lifts[i], i === hovered || isOn ? 1 : 0, glide);
      // They lie leaning back, one in front of the other.
      const z = SENTENCE_Z[0] + i * SENTENCE_Z[1];
      const x = SENTENCE_X;
      group.position.set(x, 0.08 + lifts[i] * 0.22 + (1 - comes) * 2, z);
      group.rotation.set(-LEAN - 0.35, 0, 0);
      group.scale.set(ANSWER_SHEET[0] * there, tall * there, 1);
      flag.position.set(x - ANSWER_SHEET[0] / 2 - 0.16, group.position.y + (tall / 2) * Math.cos(LEAN + 0.35), z - (tall / 2) * Math.sin(LEAN + 0.35));
      flag.rotation.copy(group.rotation);
      flag.scale.set(1, tall * there * (0.15 + 0.85 * lifts[i]), 1);
      const [up, away] = [Math.cos(LEAN + 0.35) * tall, Math.sin(LEAN + 0.35) * tall];
      const half = ANSWER_SHEET[0] / 2;
      outlines.push([toScreen(x - half, 0.16, z), toScreen(x + half, 0.16, z), toScreen(x + half, 0.16 + up, z - away), toScreen(x - half, 0.16 + up, z - away)]);
      tops.push(toScreen(x, 0.3 + up, z - away));
    });
  };

  const placeWay = (opened) => {
    const { run, t, fade } = follow;
    const head = run.isEmpty ? 0 : ease(WAY[0], WAY[1], t);
    beads.visible = head > 0.01 && opened > 0.9 && answer.visible;
    if (!beads.visible) return;
    const from = [SENTENCE_X + ANSWER_SHEET[0] / 2 + 0.1, 0.45, SENTENCE_Z[0] + run.sentence * SENTENCE_Z[1] - 0.2];
    const paper = papers[run.page].holder;
    const line = run.lines[0];
    const size = paper.scale.x;
    const to = [
      paper.position.x + (line.x + line.w - WIDE / 2 + 0.15) * size,
      paper.position.y + (TALL - line.y - line.h / 2) * size,
      paper.position.z + 0.2,
    ];
    const over = [Math.max(from[0], to[0]) + 1.5, Math.max(from[1], to[1]) * 0.55 + 0.6, mix(from[2], to[2], 0.35) + 1.1];
    for (let i = 0; i < BEADS; i += 1) {
      const s = i / (BEADS - 1);
      const [a, b, c] = [(1 - s) ** 2, 2 * s * (1 - s), s * s];
      dummy.position.set(...[0, 1, 2].map((k) => from[k] * a + over[k] * b + to[k] * c));
      // A pulse keeps going along it.
      const pulse = still ? 0 : Math.max(0, 1 - Math.abs(((now.clock * 0.6) % 1.3) - s) * 9);
      dummy.scale.setScalar(Math.max(0.001, smooth(s - 0.06, s + 0.02, head * 1.06) * fade * (0.75 + pulse * 0.9)));
      dummy.updateMatrix();
      beads.setMatrixAt(i, dummy.matrix);
    }
    beads.instanceMatrix.needsUpdate = true;
  };

  return stage.run(
    {
      update(dt) {
        const isOpen = now.opened > 0.9 || still;
        show.tick(dt, isOpen);
        follow.tick(dt, isOpen && !show.run.isEmpty);
        if (show.run !== printed && !show.run.isEmpty) {
          printed = show.run;
          kit.redraw(answerMap);
          printed.sentences.forEach(({ top, bottom }, i) => tablets[i].show(0, top / ANSWER_SHEET[1], 1, bottom / ANSWER_SHEET[1]));
        }
        placeArch(now.opened);
        placePages(dt, now.opened);
        placeAnswer(dt, now.opened);
        placeWay(now.opened);
      },
      rehearseAt: 0.95,
      rehearse: () => [answer, beads, ...marks, ...flags, ...tablets.map(({ group }) => group)].forEach((part) => (part.visible = true)),
      onLayout: () =>
        onLayout?.({
          opened: now.opened,
          names: papers.map(({ holder }) => toScreen(holder.position.x, holder.position.y + TALL * holder.scale.x + 0.15, holder.position.z)),
          tops,
          proof,
        }),
    },
    {
      /** @param {{layout: object, sentences: {top: number, bottom: number}[]}} run */
      answer(run) {
        show.begin(run);
        follow.begin({ isEmpty: true });
      },
      /** @param {{sentence: number, page: number, lines: {x: number, y: number, w: number, h: number}[]}} run */
      follow: (run) => follow.begin(run),
      setHovered(i) {
        hovered = i;
        stir();
        redrawIfIdle();
      },
      sentenceAt: (x, y, spare) => outlineAt(outlines, x, y, spare),
    }
  );
}
