/** The movements from FitApp that are shown here, as key positions of its body. */

import { HIP_HALF, HIP_HEIGHT } from './figure';
const NEUTRAL = {
    drop: 0,
    shift: 0,
    across: 0,
    lean: 0.02,
    tilt: 0,
    curl: 0,
    bend: 0,
    twist: 0,
    head: 0.45,
    nod: [0, 0],
    shrug: 0,
    hand: [0.1, -0.5, 0.05],
    handL: [0.1, -0.5, 0.05],
    elbow: [0.35, 0, -1],
    elbowL: [0.35, 0, -1],
    held: [0.2, 1, 0.3],
    heldL: [0.2, 1, 0.3],
    grip: 0,
    neutral: 0,
    foot: [0.13, 0.08, 0],
    footL: [0.13, 0.08, 0],
    toe: 0,
    toeL: 0,
    knee: [0.25, 0, 1],
    kneeL: [0.25, 0, 1],
    flare: 1,
    heel: 0,
    stride: 0,
    wrist: 0,
};
/** A position described by how it differs from another. */
function from(base, { y, stance, ...changes }) {
    const pose = { ...base, ...changes };
    if (y !== undefined)
        pose.drop = HIP_HEIGHT - y;
    if (stance !== undefined)
        pose.foot = [stance, 0.08, 0];
    if (changes.hand && !changes.handL)
        pose.handL = changes.hand;
    if (changes.elbow && !changes.elbowL)
        pose.elbowL = changes.elbow;
    if (changes.held) {
        if (!changes.heldL)
            pose.heldL = changes.held;
        if (changes.grip === undefined && base.grip === 0)
            pose.grip = 1;
    }
    if ((changes.foot || stance !== undefined) && !changes.footL)
        pose.footL = pose.foot;
    if (changes.toe !== undefined && changes.toeL === undefined)
        pose.toeL = changes.toe;
    if (changes.knee && !changes.kneeL)
        pose.kneeL = changes.knee;
    return pose;
}
const pose = (changes) => from(NEUTRAL, changes);
// --- Starting positions ---------------------------------------------------------
const QUARTER = Math.PI / 2;
/** On the back, head towards -z. */
const supine = pose({
    y: 0.115,
    lean: -QUARTER,
    head: 0.06,
    flare: 0,
    foot: [0.1, 0.07, 0.86],
    toe: -1.35,
    knee: [0.1, 1, 0],
    hand: [0.1, -0.5, -0.04],
    elbow: [1, 0, 0.1],
});
const BENCH_TOP = 0.42;
const onBench = from(supine, {
    y: BENCH_TOP + 0.115,
    foot: [0.24, 0.08, 0.42],
    toe: 0.05,
    knee: [0.3, 1, 0.3],
});
const seated = pose({
    y: BENCH_TOP + 0.11,
    lean: -0.04,
    flare: 0,
    foot: [0.17, 0.08, 0.42],
    knee: [0.2, 1, 0.8],
});
/** A straight body from the toes (or raised feet) to shoulders at a height. */
function plank(shoulderY, footY = 0.19, footZ = -0.8, changes = {}) {
    const angle = Math.asin((shoulderY - footY) / 1.335);
    const reach = 0.845;
    return pose({
        y: footY + reach * Math.sin(angle),
        shift: footZ + reach * Math.cos(angle),
        lean: QUARTER - angle,
        head: 0.16,
        flare: 0,
        foot: [0.09, footY, footZ],
        toe: 1.2,
        knee: [0, -1, 0.2],
        elbow: [0.8, -0.7, -0.6],
        grip: 1,
        ...changes,
    });
}
const hanging = pose({
    y: 1.11,
    shift: -0.03,
    lean: -0.03,
    head: 0.3,
    flare: 0,
    foot: [0.07, 0.27, -0.06],
    toe: 0.7,
    held: [0.27, 2.09, 0],
    elbow: [1, 0, 0.2],
});
// --- Furniture --------------------------------------------------------------------
const bench = (z = -0.35, half = 0.6) => [
    { at: [0, BENCH_TOP - 0.045, z], size: [0.14, 0.045, half] },
    { at: [0, 0.17, z - half + 0.14], size: [0.12, 0.17, 0.025] },
    { at: [0, 0.17, z + half - 0.14], size: [0.12, 0.17, 0.025] },
];
const SEAT = [
    { at: [0, BENCH_TOP - 0.05, -0.02], size: [0.19, 0.045, 0.19] },
    { at: [0, 0.17, -0.02], size: [0.05, 0.17, 0.05] },
];
/** A backrest behind a seated body that leans back by an angle. */
const backrest = (lean, half = 0.36) => {
    const along = 0.4;
    return {
        at: [
            0,
            BENCH_TOP + 0.11 + along * Math.cos(lean) - 0.15 * Math.sin(lean),
            -along * Math.sin(lean) - 0.15 * Math.cos(lean),
        ],
        size: [0.15, half, 0.035],
        pitch: -lean,
    };
};
const PULL_UP_BAR = [
    { at: [0, 2.145, 0], size: [0.62, 0.016, 0.016] },
    { at: [0.62, 1.07, 0], size: [0.025, 1.07, 0.025] },
    { at: [-0.62, 1.07, 0], size: [0.025, 1.07, 0.025] },
];
const box = (height, z, half = 0.2) => ({
    at: [0, height / 2, z],
    size: [0.27, height / 2, half],
});
// --- Movements --------------------------------------------------------------------
const backRack = { hand: [0.13, -0.02, -0.07], elbow: [0.4, -1, -0.5] };
const goblet = { hand: [-0.14, -0.13, 0.19], elbow: [0.3, -1, 0.1] };
const overhead = { hand: [0.09, 0.52, 0.03], elbow: [1, 0, 0.2] };
const sides = { hand: [0.08, -0.52, 0.02], elbow: [0.2, 0, -1], neutral: 1 };
const squatDown = { stance: 0.2, drop: 0.42, shift: -0.2, lean: 0.62 };
const uprightSquat = { stance: 0.21, drop: 0.46, shift: -0.12, lean: 0.36 };
const lungeDown = {
    y: 0.5,
    shift: -0.05,
    lean: 0.08,
    flare: 0,
    foot: [0.11, 0.08, 0.36],
    footL: [0.11, 0.17, -0.42],
    toe: 0,
    toeL: 1.0,
    knee: [0.05, 0, 1],
};
const splitStand = { ...lungeDown, y: 0.83 };
const movement = (keys, seconds, options = {}) => ({
    keys,
    seconds,
    ...options,
});
const SIDE_VIEW = 1.15;
export const MOVES = {
    idle: movement([NEUTRAL, pose({ lean: 0.045, hand: [0.115, -0.495, 0.06] })], 5),
    squat: movement([pose({ stance: 0.2, ...backRack }), pose({ ...squatDown, ...backRack })], 3.4, { yaw: 0.7 }),
    'goblet-squat': movement([pose({ stance: 0.21, ...goblet }), pose({ ...uprightSquat, ...goblet })], 3.4, { hold: 'together', yaw: 0.6 }),
    lunge: movement([pose({ stance: 0.11, ...sides }), pose({ ...lungeDown, ...sides })], 3, { yaw: SIDE_VIEW }),
    'bulgarian-split-squat': movement([pose({ ...splitStand, y: 0.86, footL: [0.1, 0.5, -0.5], toeL: 1.5, ...sides }), pose({ ...lungeDown, y: 0.55, lean: 0.25, footL: [0.1, 0.5, -0.55], toeL: 1.5, ...sides })], 3.2, { props: [box(0.42, -0.58, 0.16)], yaw: SIDE_VIEW }),
    hinge: movement([pose({ stance: 0.15, hand: [0.05, -0.51, 0.09], elbow: [0.3, 0, -1] }), pose({ stance: 0.15, drop: 0.1, shift: -0.22, lean: 1.15, hand: [0.05, -0.24, 0.46], elbow: [0.6, 0, -1] })], 3.6, { yaw: SIDE_VIEW }),
    deadlift: movement([pose({ stance: 0.14, drop: 0.36, shift: -0.27, lean: 1.0, hand: [0.06, -0.3, 0.43], elbow: [0.4, 0, -1] }), pose({ stance: 0.14, hand: [0.06, -0.51, 0.1], elbow: [0.4, 0, -1] })], 3.4, { yaw: 1.05 }),
    'bench-press': movement([from(onBench, { hand: [0.12, 0.02, 0.52], elbow: [1, -0.5, -0.2] }), from(onBench, { hand: [0.13, -0.09, 0.13], elbow: [1, -0.5, -1] })], 3.2, { props: bench(), yaw: 1.05 }),
    'incline-press': movement([from(seated, { lean: -0.8, head: 0.2, foot: [0.24, 0.08, 0.42], hand: [0.09, 0.12, 0.5], elbow: [1, -0.6, 0] }), from(seated, { lean: -0.8, head: 0.2, foot: [0.24, 0.08, 0.42], hand: [0.13, -0.04, 0.14], elbow: [1, -0.8, -0.8] })], 3.2, { props: [...SEAT, backrest(0.8, 0.42)], yaw: 1.0 }),
    'push-up': movement([plank(0.63, 0.19, -0.8, { held: [0.25, 0.1, 0.47] }), plank(0.22, 0.19, -0.8, { held: [0.25, 0.1, 0.47] })], 2.6, { yaw: SIDE_VIEW }),
    'one-arm-row': movement([pose({ y: 0.78, shift: -0.25, lean: 1.3, head: 0.2, foot: [0.18, 0.08, -0.32], footL: [0.12, 0.47, -0.52], toeL: 1.5, flare: 0, knee: [0.1, 0, 1], kneeL: [0, -1, 1], neutral: 1, hand: [0.02, -0.1, 0.5], handL: [0.02, 0.02, 0.52], elbow: [0.2, -0.4, -1] }), pose({ y: 0.78, shift: -0.25, lean: 1.3, head: 0.2, foot: [0.18, 0.08, -0.32], footL: [0.12, 0.47, -0.52], toeL: 1.5, flare: 0, knee: [0.1, 0, 1], kneeL: [0, -1, 1], neutral: 1, hand: [0.06, -0.24, 0.05], handL: [0.02, 0.02, 0.52], elbow: [0.2, -0.3, -1] })], 2.8, { hold: 'right', props: bench(0.0, 0.55), yaw: -0.95 }),
    'chest-supported-row': movement([pose({ y: 0.7, shift: -0.2, lean: 0.9, head: 0.2, flare: 0, foot: [0.2, 0.17, -0.62], toe: 0.9, neutral: 1, hand: [0.02, -0.3, 0.42], elbow: [0.5, -0.3, -1] }), pose({ y: 0.7, shift: -0.2, lean: 0.9, head: 0.2, flare: 0, foot: [0.2, 0.17, -0.62], toe: 0.9, neutral: 1, hand: [0.1, -0.24, 0.02], elbow: [0.4, -0.2, -1] })], 2.8, { props: [{ at: [0, 0.8, 0.13], size: [0.14, 0.42, 0.035], pitch: 0.9 }, { at: [0, 0.36, 0.15], size: [0.03, 0.36, 0.03] }], yaw: 1.2 }),
    'pull-up': movement([hanging, from(hanging, { y: 1.42, lean: -0.16, shift: -0.1, foot: [0.07, 0.6, -0.2], elbow: [0.8, -1, -0.2] })], 3, { props: PULL_UP_BAR, yaw: 3.5 }),
    press: movement([pose({ stance: 0.15, hand: [0.09, 0.02, 0.17], elbow: [0.5, -1, 0.15] }), pose({ stance: 0.15, ...overhead })], 3, { yaw: 0.4 }),
    'seated-press': movement([from(seated, { hand: [0.14, 0.05, 0.08], elbow: [1, -1, 0] }), from(seated, overhead)], 3, { props: [...SEAT, backrest(0.04)], yaw: 0.5 }),
    'lateral-raise': movement([pose(sides), pose({ hand: [0.5, 0.0, 0.08], elbow: [0.2, -0.3, -1], neutral: 1 })], 2.8, { arc: true, yaw: 0.35 }),
    curl: movement([pose({ hand: [0.06, -0.5, 0.1], elbow: [0.1, -0.3, -1] }), pose({ hand: [0.05, -0.06, 0.22], elbow: [0.1, -1, -0.35] })], 2.8, { yaw: 0.7 }),
    plank: movement([plank(0.36, 0.19, -0.8, { held: [0.17, 0.05, 0.71], elbow: [0.1, -1, -0.8] }), plank(0.375, 0.19, -0.8, { held: [0.17, 0.05, 0.71], elbow: [0.1, -1, -0.8] })], 4, { yaw: SIDE_VIEW }),
};
/** Blends every number of two poses. */
export function blendPose(a, b, t) {
    if (t <= 0)
        return a;
    if (t >= 1)
        return b;
    const result = {};
    for (const key of Object.keys(a)) {
        const x = a[key];
        const y = b[key];
        result[key] =
            typeof x === 'number'
                ? x + (y - x) * t
                : x.map((value, i) => value + (y[i] - value) * t);
    }
    return result;
}
/** Pose of a move at a phase between 0 (start) and 1 (end of the working half). */
export function poseAt(move, phase) {
    const { keys, arc } = MOVES[move];
    const at = Math.min(1, Math.max(0, phase)) * (keys.length - 1);
    const index = Math.min(keys.length - 2, Math.floor(at));
    const [a, b] = [keys[index], keys[index + 1]];
    const pose = blendPose(a, b, at - index);
    return arc ? swing(pose, a, b, at - index) : pose;
}
/** Keeps each limb as long as its two positions make it, instead of cutting the corner. */
function swing(pose, a, b, t) {
    const round = (key, centre) => {
        const reach = (p) => p[key].map((value, i) => value - centre(p)[i]);
        const length = Math.hypot(...reach(a)) * (1 - t) + Math.hypot(...reach(b)) * t;
        const now = reach(pose);
        const size = length / (Math.hypot(...now) || 1);
        return now.map((value, i) => centre(pose)[i] + value * size);
    };
    const shoulder = () => [0, 0, 0];
    const hip = (p) => [HIP_HALF, HIP_HEIGHT - p.drop, p.shift];
    return {
        ...pose,
        hand: round('hand', shoulder),
        handL: round('handL', shoulder),
        foot: a.foot === b.foot ? pose.foot : round('foot', hip),
        footL: a.footL === b.footL ? pose.footL : round('footL', hip),
    };
}
