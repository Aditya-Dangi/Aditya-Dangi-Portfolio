/**
 * Twenty-two exercises, and the small figure that shows them. An exercise is
 * two poses; the figure goes back and forth between them. Only the hips, hands
 * and feet are given: elbows and knees follow, so arms and legs keep their
 * length. One unit is roughly a metre, the floor is at 0 and up is positive.
 *
 * Seen from the side the figure looks to the right. Seen from the front, the
 * left half mirrors the right one.
 */

const TORSO = 0.52;
const UPPER_ARM = 0.3;
const FOREARM = 0.27;
const THIGH = 0.44;
const SHIN = 0.44;
const HEAD = 0.125;

/** Standing: the hips, and the feet below them. */
const STAND = { hip: [0, 0.929], foot: [0, 0.05] };
const FRONT = { hip: [0, 0.929], foot: [0.12, 0.05] };
/** What is in view: the middle, and the size around it. */
const TALL = [0, 1.02, 1.75, 2.2];

export const EXERCISES = [
  {
    name: "Dumbbell shoulder press",
    part: "Shoulders",
    target: "Delts",
    tool: "Dumbbell",
    front: true,
    from: { ...FRONT, hand: [0.38, 1.5] },
    to: { ...FRONT, hand: [0.25, 1.97] },
  },
  {
    name: "Barbell squat",
    part: "Upper legs",
    target: "Glutes",
    tool: "Barbell",
    rest: true,
    elbow: 1,
    from: { ...STAND, lean: 0.06 },
    to: { ...STAND, hip: [-0.32, 0.5], lean: 0.72 },
  },
  {
    name: "Pull-up",
    part: "Back",
    target: "Lats",
    tool: "Body weight",
    front: true,
    bar: 2.02,
    view: [0, 1.15, 1.8, 2.35],
    from: { hip: [0, 0.95], hand: [0.38, 2.02], foot: [0.1, 0.073] },
    to: { hip: [0, 1.29], hand: [0.38, 2.02], foot: [0.1, 0.413] },
  },
  {
    name: "Push-up",
    part: "Chest",
    target: "Pectorals",
    tool: "Body weight",
    view: [-0.18, 0.42, 1.95, 1.5],
    from: { hip: [-0.07, 0.44], lean: 1.23, hand: [0.4, 0.04], foot: [-0.9, 0.13], toe: [0.03, -0.1] },
    to: { hip: [-0.03, 0.22], lean: 1.45, hand: [0.4, 0.04], foot: [-0.9, 0.13], toe: [0.03, -0.1] },
    elbow: -1,
  },
  {
    name: "Dumbbell lateral raise",
    part: "Shoulders",
    target: "Delts",
    tool: "Dumbbell",
    front: true,
    from: { ...FRONT, hand: [0.32, 0.9] },
    via: { hand: [0.62, 1.02] },
    to: { ...FRONT, hand: [0.79, 1.49] },
  },
  {
    name: "Dumbbell curl",
    part: "Upper arms",
    target: "Biceps",
    tool: "Dumbbell",
    from: { ...STAND, hand: [0.1, 0.9] },
    via: { hand: [0.29, 1.08] },
    to: { ...STAND, hand: [0.2, 1.34] },
  },
  {
    name: "Jumping jack",
    part: "Cardio",
    target: "Cardiovascular system",
    tool: "Body weight",
    front: true,
    from: { ...FRONT, hand: [0.32, 0.9] },
    via: { hip: [0, 0.91], hand: [0.79, 1.42] },
    to: { hip: [0, 0.865], hand: [0.32, 1.96], foot: [0.42, 0.05] },
  },
  {
    name: "Barbell military press",
    part: "Shoulders",
    target: "Delts",
    tool: "Barbell",
    front: true,
    from: { ...FRONT, hand: [0.36, 1.45] },
    to: { ...FRONT, hand: [0.34, 1.97] },
  },
  {
    name: "Crunch",
    part: "Waist",
    target: "Abs",
    tool: "Body weight",
    view: [0, 0.4, 1.7, 1.4],
    behindHead: true,
    from: { hip: [0.05, 0.12], lean: -1.5, foot: [0.52, 0.05] },
    to: { hip: [0.05, 0.12], lean: -0.72, foot: [0.52, 0.05] },
    elbow: -1,
  },
  {
    name: "Barbell deadlift",
    part: "Upper legs",
    target: "Glutes",
    tool: "Barbell",
    from: { ...STAND, hip: [-0.28, 0.66], lean: 1, hand: [0.17, 0.37] },
    to: { ...STAND, lean: 0, hand: [0.09, 0.835] },
  },
  {
    name: "Dumbbell front raise",
    part: "Shoulders",
    target: "Delts",
    tool: "Dumbbell",
    from: { ...STAND, hand: [0.1, 0.89] },
    via: { hand: [0.4, 0.99] },
    to: { ...STAND, hand: [0.565, 1.44] },
  },
  {
    name: "Bent-over row",
    part: "Back",
    target: "Upper back",
    tool: "Barbell",
    from: { ...STAND, hip: [-0.2, 0.87], lean: 1, hand: [0.24, 0.6] },
    to: { ...STAND, hip: [-0.2, 0.87], lean: 0.95, hand: [0.12, 0.9] },
    elbow: -1,
  },
  {
    name: "Kettlebell swing",
    part: "Upper legs",
    target: "Glutes",
    tool: "Kettlebell",
    from: { ...STAND, hip: [-0.27, 0.72], lean: 1, hand: [-0.06, 0.52] },
    via: { hand: [0.5, 0.8] },
    to: { ...STAND, lean: -0.06, hand: [0.53, 1.42] },
  },
  {
    name: "Jump rope",
    part: "Cardio",
    target: "Cardiovascular system",
    tool: "Rope",
    front: true,
    from: { hip: [0, 0.915], hand: [0.46, 1.02], foot: [0.08, 0.05] },
    to: { hip: [0, 1.045], hand: [0.46, 1.08], foot: [0.08, 0.17] },
  },
  {
    name: "Barbell upright row",
    part: "Shoulders",
    target: "Delts",
    tool: "Barbell",
    front: true,
    from: { ...FRONT, hand: [0.13, 0.9] },
    to: { ...FRONT, hand: [0.13, 1.33] },
    elbow: -1,
  },
  {
    name: "Bench press",
    part: "Chest",
    target: "Pectorals",
    tool: "Barbell",
    bench: true,
    view: [-0.02, 0.66, 1.7, 1.55],
    from: { hip: [-0.2, 0.57], lean: 1.571, hand: [0.32, 1.13], foot: [-0.62, 0.05], toe: [-0.13, -0.01] },
    to: { hip: [-0.2, 0.57], lean: 1.571, hand: [0.26, 0.76], foot: [-0.62, 0.05], toe: [-0.13, -0.01] },
    elbow: 1,
    knee: -1,
  },
  {
    name: "Dumbbell lunge",
    part: "Upper legs",
    target: "Glutes",
    tool: "Dumbbell",
    from: { ...STAND, hand: [0, 0.83], farFoot: [-0.06, 0.05] },
    to: { hip: [0, 0.6], hand: [0, 0.505], foot: [0.4, 0.05], farFoot: [-0.46, 0.13] },
  },
  {
    name: "Leg raise",
    part: "Waist",
    target: "Abs",
    tool: "Body weight",
    view: [0.08, 0.5, 1.8, 1.4],
    from: { hip: [0, 0.12], lean: -1.5, hand: [0.09, 0.05], foot: [0.87, 0.14], toe: [0.02, 0.13] },
    via: { foot: [0.66, 0.72] },
    to: { hip: [0, 0.12], lean: -1.5, hand: [0.09, 0.05], foot: [0.1, 0.98], toe: [-0.13, 0.03] },
  },
  {
    name: "Kettlebell press",
    part: "Shoulders",
    target: "Delts",
    tool: "Kettlebell",
    front: true,
    from: { ...FRONT, hand: [0.36, 1.45], farHand: [0.32, 0.9] },
    to: { ...FRONT, hand: [0.26, 1.96], farHand: [0.32, 0.9] },
  },
  {
    name: "Triceps kickback",
    part: "Upper arms",
    target: "Triceps",
    tool: "Dumbbell",
    from: { ...STAND, hip: [-0.18, 0.87], lean: 1.1, hand: [0.06, 0.78] },
    via: { hand: [-0.09, 0.83] },
    to: { ...STAND, hip: [-0.18, 0.87], lean: 1.1, hand: [-0.24, 0.98] },
    elbow: -1,
  },
  {
    name: "Calf raise",
    part: "Lower legs",
    target: "Calves",
    tool: "Body weight",
    from: { ...STAND, hand: [0.03, 0.83] },
    to: { hip: [0.05, 1.05], hand: [0.08, 0.95], foot: [0.03, 0.18], toe: [0.12, -0.13] },
  },
  {
    name: "Mountain climber",
    part: "Cardio",
    target: "Cardiovascular system",
    tool: "Body weight",
    view: [-0.18, 0.42, 1.95, 1.5],
    from: { hip: [-0.08, 0.45], lean: 1.2, hand: [0.44, 0.06], foot: [-0.9, 0.13], farFoot: [0.08, 0.13], toe: [0.03, -0.1] },
    to: { hip: [-0.08, 0.45], lean: 1.2, hand: [0.44, 0.06], foot: [0.08, 0.13], farFoot: [-0.9, 0.13], toe: [0.03, -0.1] },
  },
];

const mix = (a, b, t) => a + (b - a) * t;
const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

/** From a to b, past the point it is at halfway. */
const past = (a, middle, b, t) =>
  [0, 1].map((i) => {
    const pull = 2 * middle[i] - (a[i] + b[i]) / 2;
    return a[i] * (1 - t) ** 2 + 2 * pull * t * (1 - t) + b[i] * t * t;
  });

/** The joint between two bones from `a` towards `b`, and where the second one ends. */
function bend(a, b, first, second, side) {
  let dx = b[0] - a[0];
  let dy = b[1] - a[1];
  const far = Math.hypot(dx, dy) || 1e-6;
  dx /= far;
  dy /= far;
  const reach = Math.min(Math.max(far, Math.abs(first - second) + 0.01), first + second - 0.001);
  const along = (reach * reach + first * first - second * second) / (2 * reach);
  const out = Math.sqrt(Math.max(0, first * first - along * along)) * side;
  return [
    [a[0] + dx * along - dy * out, a[1] + dy * along + dx * out],
    [a[0] + dx * reach, a[1] + dy * reach],
  ];
}

/** Where a hand is, for drawing the way it goes. */
export function handAt({ from, via, to }, t) {
  return via?.hand ? past(from.hand, via.hand, to.hand, t) : blend(from.hand, to.hand, t);
}

/**
 * Draws the figure at a moment of its exercise.
 *
 * @param {CanvasRenderingContext2D} c
 * @param {object} exercise
 * @param {number} phase in repetitions
 * @param {{ x: number, y: number, w: number, h: number }} box where it goes, in pixels
 * @param {{ ink: string, far: string, accent: string, tool: string, line: string, ground: string }} colors
 * @param {boolean} [showWay] also draws the way the hands go
 */
export function drawExercise(c, exercise, phase, box, colors, showWay) {
  const { from, via, to, front, part, tool, elbow = front ? 1 : -1, knee = 1 } = exercise;
  const t = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
  const [midX, midY, wide, high] = exercise.view ?? TALL;
  const scale = Math.min(box.w / wide, box.h / high);
  const X = (x) => box.x + box.w / 2 + (x - midX) * scale;
  const Y = (y) => box.y + box.h / 2 - (y - midY) * scale;

  const at = (name) => {
    if (!from[name]) return null;
    return via?.[name] ? past(from[name], via[name], to[name], t) : blend(from[name], to[name], t);
  };
  const stroke = (points, width, color) => {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))));
    c.lineWidth = width * scale;
    c.strokeStyle = color;
    c.stroke();
  };
  const disc = ([x, y], r, color) => {
    c.beginPath();
    c.arc(X(x), Y(y), r * scale, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };
  const block = ([x, y], w, h, r, color) => {
    c.beginPath();
    c.roundRect(X(x - w / 2), Y(y + h / 2), w * scale, h * scale, r * scale);
    c.fillStyle = color;
    c.fill();
  };
  const lit = (...parts) => (part === "Cardio" || parts.includes(part) ? colors.accent : colors.ink);

  c.lineCap = "round";
  c.lineJoin = "round";
  stroke([[midX - wide * 0.46, -0.02], [midX + wide * 0.46, -0.02]], 0.012, colors.line);

  const hip = at("hip");
  const lean = mix(from.lean ?? 0, to.lean ?? 0, t);
  const up = [Math.sin(lean), Math.cos(lean)];
  const neck = [hip[0] + up[0] * TORSO, hip[1] + up[1] * TORSO];
  const nod = lean * 0.94;
  const head = [neck[0] + Math.sin(nod) * 0.26, neck[1] + Math.cos(nod) * 0.26];

  if (showWay && from.hand) {
    c.setLineDash([0.001, 0.075 * scale]);
    (front && !from.farHand ? [1, -1] : [1]).forEach((side) =>
      stroke(
        Array.from({ length: 13 }, (_, i) => handAt(exercise, i / 12)).map(([x, y]) => [
          x * side + (front ? side * 0.27 : 0.18),
          y,
        ]),
        0.032,
        colors.accent
      )
    );
    c.setLineDash([]);
  }

  /** What the hands hold. */
  const hold = (hand, direction) => {
    if (tool === "Dumbbell" && front) {
      stroke([[hand[0] - 0.1, hand[1]], [hand[0] + 0.1, hand[1]]], 0.035, colors.tool);
      block([hand[0] - 0.1, hand[1]], 0.07, 0.17, 0.02, colors.tool);
      block([hand[0] + 0.1, hand[1]], 0.07, 0.17, 0.02, colors.tool);
    } else if (tool === "Dumbbell") {
      disc(hand, 0.1, colors.tool);
      disc(hand, 0.03, colors.ground);
    } else if (tool === "Kettlebell") {
      const middle = [hand[0] + direction[0] * 0.17, hand[1] + direction[1] * 0.17];
      stroke([hand, middle], 0.09, colors.tool);
      disc(middle, 0.12, colors.tool);
    }
  };
  const plate = (middle) => {
    disc(middle, 0.22, colors.tool);
    disc(middle, 0.165, colors.ground);
    disc(middle, 0.135, colors.tool);
    disc(middle, 0.03, colors.ground);
  };

  if (front) {
    const height = hip[1] + TORSO;
    if (exercise.bar) {
      stroke([[-0.72, exercise.bar], [0.72, exercise.bar]], 0.045, colors.tool);
      [-0.72, 0.72].forEach((x) => stroke([[x, 0], [x, exercise.bar]], 0.045, colors.line));
    }
    if (tool === "Rope") {
      const turn = Math.cos(phase * Math.PI * 2);
      const hand = at("hand");
      const low = mix(hand[1], turn > 0 ? 0.0 : 2.2, Math.abs(turn));
      c.beginPath();
      c.moveTo(X(-hand[0]), Y(hand[1]));
      c.bezierCurveTo(X(-0.8), Y(mix(hand[1], low, 1.33)), X(0.8), Y(mix(hand[1], low, 1.33)), X(hand[0]), Y(hand[1]));
      c.lineWidth = 0.028 * scale;
      c.strokeStyle = colors.tool;
      c.stroke();
    }
    [1, -1].forEach((side) => {
      const foot = at("foot");
      const [joint, end] = bend([0.095, hip[1]], foot, THIGH, SHIN, 1);
      const flip = ([x, y]) => [x * side, y];
      stroke([flip(joint), flip(end)], 0.125, lit("Lower legs"));
      stroke([flip([0.095, hip[1]]), flip(joint)], 0.15, lit("Upper legs"));
    });
    // The body: broad shoulders, narrow waist.
    const half = (from_, to_, color) => {
      const width = (k) => mix(0.075, 0.15, k);
      const level = (k) => mix(hip[1] + 0.04, height - 0.03, k);
      c.beginPath();
      c.moveTo(X(-width(from_)), Y(level(from_)));
      c.lineTo(X(width(from_)), Y(level(from_)));
      c.lineTo(X(width(to_)), Y(level(to_)));
      c.lineTo(X(-width(to_)), Y(level(to_)));
      c.closePath();
      c.fillStyle = color;
      c.strokeStyle = color;
      c.lineWidth = 0.12 * scale;
      c.fill();
      c.stroke();
    };
    half(0, 0.5, lit("Waist"));
    half(0.55, 1, lit("Chest", "Back"));
    disc([0, height + 0.26], HEAD, lit());

    const hands = [at("hand"), at("farHand") ?? at("hand")];
    [1, -1].forEach((side, i) => {
      const flip = ([x, y]) => [x * side, y];
      const shoulder = [0.225, height - 0.02];
      const [joint, end] = bend(shoulder, hands[i], UPPER_ARM, FOREARM, -elbow);
      if (!i || !from.farHand) hold(flip(end), i || end[1] < height - 0.3 ? [0, -1] : [0.75, -0.35]);
      stroke([flip(shoulder), flip(joint)], 0.155, colors.ground);
      stroke([flip(joint), flip(end)], 0.095, lit());
      stroke([flip(shoulder), flip(joint)], 0.105, lit("Upper arms"));
      if (part === "Shoulders" && (!i || !from.farHand)) {
        stroke([flip(shoulder), flip(blend(shoulder, joint, 0.42))], 0.13, colors.accent);
      }
    });
    if (tool === "Barbell") {
      const y = hands[0][1];
      stroke([[-0.82, y], [0.82, y]], 0.035, colors.tool);
      [-1, 1].forEach((side) => {
        block([side * 0.68, y], 0.07, 0.42, 0.025, colors.tool);
        block([side * 0.76, y], 0.055, 0.28, 0.02, colors.tool);
      });
    }
    return;
  }

  // From the side: what is further away first.
  const leg = (foot, color, thighColor) => {
    const [joint, end] = bend(hip, foot, THIGH, SHIN, knee);
    const toe = blend(from.toe ?? [0.15, -0.01], to.toe ?? [0.15, -0.01], t);
    stroke([end, [end[0] + toe[0], end[1] + toe[1]]], 0.09, color);
    stroke([joint, end], 0.125, color);
    stroke([hip, joint], 0.16, thighColor);
  };
  const farFoot = at("farFoot");
  if (farFoot) leg(farFoot, colors.far, colors.far);
  if (exercise.bench) {
    stroke([[-0.24, 0.42], [0.62, 0.42]], 0.07, colors.tool);
    [-0.12, 0.5].forEach((x) => stroke([[x, 0.4], [x, 0.01]], 0.045, colors.tool));
  }

  const shoulder = [neck[0] - up[0] * 0.05, neck[1] - up[1] * 0.05];
  let target = at("hand");
  if (exercise.rest) target = [shoulder[0] + 0.02, shoulder[1] + 0.05];
  if (exercise.behindHead) target = [head[0] + up[1] * 0.04, head[1] - up[0] * 0.04];
  const [joint, hand] = bend(shoulder, target, UPPER_ARM, FOREARM, elbow);
  if (tool === "Barbell") plate(exercise.rest ? [neck[0] - 0.05, neck[1] + 0.03] : hand);

  leg(at("foot"), lit("Lower legs"), lit("Upper legs"));
  const point = (k) => [hip[0] + up[0] * TORSO * k, hip[1] + up[1] * TORSO * k];
  stroke([point(0.02), point(0.5)], 0.21, lit("Waist"));
  stroke([point(0.62), point(0.88)], 0.22, lit("Chest", "Back"));
  disc(head, HEAD, lit());

  const reach = Math.hypot(hand[0] - joint[0], hand[1] - joint[1]) || 1;
  const direction = [(hand[0] - joint[0]) / reach, (hand[1] - joint[1]) / reach];
  // A gap around the arm, so it stands out from the body.
  stroke([shoulder, joint, hand], 0.15, colors.ground);
  hold(hand, direction);
  stroke([joint, hand], 0.095, lit());
  stroke([shoulder, joint], 0.105, lit("Upper arms"));
  if (part === "Shoulders") stroke([shoulder, blend(shoulder, joint, 0.42)], 0.13, colors.accent);
}
