/**
 * The body from FitApp, brought over as it is: a mesh built from a few profiles,
 * posed from joints and split into muscles.
 */

import { createBreather } from "../../../../lib/frames";

/** Floats per vertex: position, normal, primary level, secondary level. */
export const STRIDE = 8;
export const REGIONS = [
    '',
    'abductors',
    'abs',
    'adductors',
    'biceps',
    'calves',
    'delts',
    'forearms',
    'glutes',
    'hamstrings',
    'lats',
    'levator scapulae',
    'pectorals',
    'quads',
    'serratus anterior',
    'spine',
    'traps',
    'triceps',
    'upper back',
];
export const THIGH = 0.43;
export const SHIN = 0.42;
export const UPPER_ARM = 0.285;
export const FOREARM = 0.25;
export const ANKLE = 0.08;
export const HIP_HALF = 0.092;
export const HIP_HEIGHT = ANKLE + THIGH + SHIN - 0.004;
const SHOULDER_UP = 0.49;
const SHOULDER_HALF = 0.19;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
export const unit = (a) => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
export const reject = (a, axis) => sub(a, scale(axis, dot(a, axis)));
/** Gaussian bump centred on a station and an angle, mirrored across the body. */
const bump = (t, angle, atT, atAngle, widthT, widthAngle) => {
    const a = Math.abs(angle);
    return Math.exp(-(((t - atT) / widthT) ** 2) - ((a - atAngle) / widthAngle) ** 2);
};
/** Middle joint of a two-bone chain bending towards `pole`. */
function solveJoint(from, to, a, b, pole) {
    const span = sub(to, from);
    const distance = Math.min(Math.hypot(...span), (a + b) * 0.998);
    const axis = unit(span);
    const along = (a * a - b * b + distance * distance) / (2 * distance);
    const height = Math.sqrt(Math.max(0, a * a - along * along));
    const bend = unit(reject(pole, axis));
    return {
        mid: add(from, add(scale(axis, along), scale(bend, height))),
        end: add(from, scale(axis, distance)),
    };
}
function sample(stations, t) {
    let i = 0;
    while (i < stations.length - 2 && t > stations[i + 1][0])
        i++;
    const p0 = stations[Math.max(0, i - 1)];
    const p1 = stations[i];
    const p2 = stations[i + 1];
    const p3 = stations[Math.min(stations.length - 1, i + 2)];
    const span = p2[0] - p1[0];
    const u = Math.min(1, Math.max(0, (t - p1[0]) / span));
    const curve = (k) => {
        const m1 = ((p2[k] - p0[k]) / (p2[0] - p0[0] || 1)) * span;
        const m2 = ((p3[k] - p1[k]) / (p3[0] - p1[0] || 1)) * span;
        const u2 = u * u;
        const u3 = u2 * u;
        const value = (2 * u3 - 3 * u2 + 1) * p1[k] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2[k] + (u3 - u2) * m2;
        return Math.max(0.002, value);
    };
    return [curve(1), curve(2), curve(3)];
}
// --- Body definition ----------------------------------------------------------
const BONE = {
    torso: 0,
    head: 1,
    thigh: 2,
    shin: 4,
    foot: 6,
    upperArm: 8,
    forearm: 10,
    hand: 12,
    bar: 14,
    dumbbell: 15,
    bell: 17,
    handle: 19,
    cable: 21,
    post: 23,
    ball: 25,
    disc: 26,
    box: 27,
};
/** Most pieces of furniture any movement needs. */
const BOXES = 5;
const TORSO = [
    [-0.115, 0.02, 0.02, 0.03],
    [-0.095, 0.09, 0.066, 0.078],
    [-0.045, 0.158, 0.09, 0.112],
    [0.03, 0.168, 0.097, 0.112],
    [0.1, 0.15, 0.098, 0.09],
    [0.18, 0.13, 0.096, 0.08],
    [0.26, 0.138, 0.1, 0.088],
    [0.34, 0.158, 0.108, 0.104],
    [0.42, 0.176, 0.112, 0.112],
    [0.48, 0.176, 0.098, 0.104],
    [0.525, 0.14, 0.076, 0.086],
    [0.56, 0.082, 0.058, 0.07],
    [0.6, 0.056, 0.055, 0.06],
    [0.69, 0.052, 0.056, 0.054],
];
const HEAD = [
    [0, 0.012, 0.02, 0.012],
    [0.08, 0.034, 0.062, 0.044],
    [0.25, 0.055, 0.086, 0.078],
    [0.5, 0.074, 0.092, 0.098],
    [0.72, 0.076, 0.088, 0.1],
    [0.9, 0.052, 0.058, 0.072],
    [1, 0.008, 0.01, 0.012],
];
const THIGH_STATIONS = [
    [-0.16, 0.03, 0.03, 0.04],
    [-0.06, 0.072, 0.078, 0.08],
    [0.1, 0.09, 0.096, 0.096],
    [0.35, 0.083, 0.094, 0.09],
    [0.65, 0.066, 0.074, 0.068],
    [0.88, 0.053, 0.058, 0.052],
    [1, 0.05, 0.057, 0.048],
    [1.05, 0.036, 0.04, 0.034],
];
const SHIN_STATIONS = [
    [-0.05, 0.036, 0.042, 0.036],
    [0.04, 0.05, 0.054, 0.05],
    [0.28, 0.054, 0.044, 0.074],
    [0.5, 0.045, 0.039, 0.058],
    [0.78, 0.032, 0.033, 0.036],
    [0.96, 0.032, 0.034, 0.034],
    [1.06, 0.03, 0.03, 0.034],
];
const FOOT = [
    [0, 0.014, 0.016, 0.014],
    [0.1, 0.031, 0.046, 0.034],
    [0.35, 0.036, 0.05, 0.036],
    [0.6, 0.043, 0.026, 0.034],
    [0.85, 0.043, 0.006, 0.034],
    [1, 0.018, 0.0, 0.026],
];
const UPPER_ARM_STATIONS = [
    [-0.2, 0.014, 0.014, 0.014],
    [-0.12, 0.046, 0.046, 0.046],
    [0.03, 0.064, 0.064, 0.062],
    [0.25, 0.056, 0.058, 0.057],
    [0.5, 0.046, 0.055, 0.053],
    [0.8, 0.038, 0.042, 0.042],
    [1, 0.036, 0.037, 0.038],
    [1.06, 0.026, 0.027, 0.028],
];
const FOREARM_STATIONS = [
    [-0.05, 0.026, 0.026, 0.026],
    [0.08, 0.04, 0.039, 0.04],
    [0.25, 0.044, 0.04, 0.042],
    [0.6, 0.033, 0.03, 0.03],
    [0.92, 0.026, 0.021, 0.021],
    [1.05, 0.024, 0.019, 0.019],
];
const HAND = [
    [0, 0.022, 0.018, 0.018],
    [0.35, 0.04, 0.028, 0.028],
    [0.75, 0.038, 0.032, 0.03],
    [1, 0.012, 0.012, 0.012],
];
/** Rounded patch test, used to give muscles curved edges. */
const within = (y, a, y0, a0, ry, ra) => Math.abs((y - y0) / ry) ** 2.6 + Math.abs((a - a0) / ra) ** 2.6 < 1;
function torsoRegion(y, angle) {
    const a = Math.abs(angle);
    const fromSpine = Math.PI - a;
    if (y > 0.585)
        return 'levator scapulae';
    if (a < 1.45) {
        if (y < 0.5 && within(y, a, 0.42 - (a - 0.6) * -0.03, 0.62, 0.082, 0.6))
            return 'pectorals';
        const absHalf = y < 0.12 ? 0.3 + (y + 0.05) * 1.6 : 0.58;
        if (y > -0.05 && y < 0.325 - a * 0.05 && a < absHalf)
            return 'abs';
        if (y > 0.16 + a * 0.06 && y < 0.335 && a > 0.68)
            return 'serratus anterior';
        return '';
    }
    if (within(y, a, -0.03, 2.55, 0.088, 0.68))
        return 'glutes';
    // Trapezius: a kite from the neck and shoulders down to mid back.
    if (y > 0.49 || (y > 0.26 && fromSpine < (y - 0.26) * 2.6))
        return 'traps';
    if (y > 0.36 && fromSpine < 1.15)
        return 'upper back';
    // Latissimus: wide under the arm, narrowing towards the lower spine.
    if (y > 0.12 && y < 0.45 && a > 2.35 - (y - 0.12) * 3.2 && fromSpine > 0.34)
        return 'lats';
    if (y > 0.05 && y <= 0.36 && fromSpine < 0.38)
        return 'spine';
    return '';
}
const torsoBulge = (y, angle) => 0.022 * bump(y, angle, 0.415, 0.56, 0.055, 0.42) -
    0.008 * bump(y, angle, 0.42, 0, 0.06, 0.16) +
    0.03 * bump(y, angle, -0.035, 2.62, 0.06, 0.42) -
    0.014 * bump(y, angle, -0.04, Math.PI, 0.06, 0.18) +
    0.014 * bump(y, angle, 0.34, 1.95, 0.08, 0.4) +
    0.01 * bump(y, angle, 0.44, 2.6, 0.05, 0.3) -
    0.01 * bump(y, angle, 0.22, Math.PI, 0.16, 0.2) +
    0.005 * bump(y, angle, 0.27, 0.24, 0.03, 0.16) +
    0.005 * bump(y, angle, 0.19, 0.24, 0.03, 0.16) +
    0.005 * bump(y, angle, 0.11, 0.24, 0.03, 0.16);
function thighRegion(t, angle) {
    const a = Math.abs(angle);
    if (a > 1.9 && t < 0.02 + (a - 1.9) * 0.08)
        return 'glutes';
    if (t > 0.95 - a * 0.06)
        return '';
    if (a > 2.05)
        return 'hamstrings';
    if (angle < -0.75 && t < 0.62 + (angle + 0.75) * 0.12)
        return 'adductors';
    if (angle > 1.0 && t < 0.24 + (angle - 1.0) * 0.25)
        return 'abductors';
    return a < 1.7 ? 'quads' : 'hamstrings';
}
function limbTubes(side) {
    const offset = side > 0 ? 0 : 1;
    return [
        {
            bone: BONE.thigh + offset,
            side,
            stations: THIGH_STATIONS,
            rings: 34,
            segments: 28,
            region: thighRegion,
            bulge: (t, a) => 0.007 * Math.exp(-(((t - 0.42) / 0.22) ** 2) - ((a - 0.5) / 0.5) ** 2) +
                0.01 * Math.exp(-(((t - 0.76) / 0.1) ** 2) - ((a + 0.75) / 0.4) ** 2) +
                0.006 * Math.exp(-(((t - 0.72) / 0.1) ** 2) - ((a - 0.8) / 0.4) ** 2),
        },
        {
            bone: BONE.shin + offset,
            side,
            stations: SHIN_STATIONS,
            rings: 32,
            segments: 24,
            region: (t, a) => (Math.abs(a) > 1.3 && t > 0.04 && t < 0.5 + (Math.abs(a) - 1.3) * 0.12 ? 'calves' : ''),
            bulge: (t, a) => 0.007 * bump(t, a, 0.26, 2.55, 0.14, 0.4),
        },
        { bone: BONE.foot + offset, side, stations: FOOT, rings: 18, segments: 18, region: () => '' },
        {
            bone: BONE.upperArm + offset,
            side,
            stations: UPPER_ARM_STATIONS,
            rings: 28,
            segments: 24,
            region: (t, a) => {
                if (t < 0.26 + 0.2 * Math.max(0, Math.sin(a)))
                    return 'delts';
                if (t > 0.92)
                    return '';
                return Math.abs(a) < 1.35 ? 'biceps' : 'triceps';
            },
            bulge: (t, a) => 0.006 * bump(t, a, 0.58, 0, 0.16, 0.6) + 0.006 * bump(t, a, 0.48, 2.6, 0.16, 0.6),
        },
        {
            bone: BONE.forearm + offset,
            side,
            stations: FOREARM_STATIONS,
            rings: 22,
            segments: 20,
            region: t => (t > 0.02 && t < 0.86 ? 'forearms' : ''),
        },
        { bone: BONE.hand + offset, side, stations: HAND, rings: 10, segments: 16, region: () => '' },
    ];
}
const TUBES = [
    {
        bone: BONE.torso,
        side: 1,
        stations: TORSO,
        rings: 62,
        segments: 52,
        region: torsoRegion,
        bulge: torsoBulge,
    },
    { bone: BONE.head, side: 1, stations: HEAD, rings: 24, segments: 30, region: () => '' },
    ...limbTubes(1),
    ...limbTubes(-1),
];
const BAR_PROFILE = [
    [-0.74, 0.0],
    [-0.74, 0.014],
    [-0.63, 0.014],
    [-0.63, 0.13],
    [-0.605, 0.14],
    [-0.58, 0.13],
    [-0.58, 0.185],
    [-0.55, 0.195],
    [-0.52, 0.185],
    [-0.52, 0.02],
    [-0.5, 0.02],
    [-0.5, 0.011],
    [0.5, 0.011],
    [0.5, 0.02],
    [0.52, 0.02],
    [0.52, 0.185],
    [0.55, 0.195],
    [0.58, 0.185],
    [0.58, 0.13],
    [0.605, 0.14],
    [0.63, 0.13],
    [0.63, 0.014],
    [0.74, 0.014],
    [0.74, 0.0],
];
const DUMBBELL_PROFILE = [
    [-0.125, 0.0],
    [-0.125, 0.04],
    [-0.115, 0.05],
    [-0.07, 0.05],
    [-0.06, 0.04],
    [-0.06, 0.014],
    [0.06, 0.014],
    [0.06, 0.04],
    [0.07, 0.05],
    [0.115, 0.05],
    [0.125, 0.04],
    [0.125, 0.0],
];
const BELL_PROFILE = Array.from({ length: 11 }, (_, i) => {
    const angle = (i / 10) * Math.PI;
    return [-Math.cos(angle) * 0.1, Math.sin(angle) * 0.1];
});
const HANDLE_PROFILE = [
    [-0.062, 0.0],
    [-0.062, 0.016],
    [0.062, 0.016],
    [0.062, 0.0],
];
const CABLE_PROFILE = [
    [0, 0.006],
    [0.5, 0.006],
    [1, 0.006],
];
/** A cylinder from -1 to 1 with a radius of 1: plates and foam rollers. */
const DISC_PROFILE = [
    [-1, 0.0],
    [-1, 0.9],
    [-0.85, 1],
    [0, 1],
    [0.85, 1],
    [1, 0.9],
    [1, 0.0],
];
/** Rounded block from -1 to 1 on each axis, scaled per piece of furniture. */
const BLOCK_PROFILE = [
    [-1, 0.0],
    [-1, 0.94],
    [-0.985, 1],
    [-0.5, 1],
    [0, 1],
    [0.5, 1],
    [0.985, 1],
    [1, 0.94],
    [1, 0.0],
];
/** Equipment meshes: bone slot, profile and whether the section is a block. */
const EQUIPMENT = [
    { bone: BONE.bar, profile: BAR_PROFILE },
    { bone: BONE.dumbbell, profile: DUMBBELL_PROFILE },
    { bone: BONE.dumbbell + 1, profile: DUMBBELL_PROFILE },
    { bone: BONE.bell, profile: BELL_PROFILE },
    { bone: BONE.bell + 1, profile: BELL_PROFILE },
    { bone: BONE.handle, profile: HANDLE_PROFILE },
    { bone: BONE.handle + 1, profile: HANDLE_PROFILE },
    { bone: BONE.cable, profile: CABLE_PROFILE },
    { bone: BONE.cable + 1, profile: CABLE_PROFILE },
    { bone: BONE.post, profile: BLOCK_PROFILE, block: true },
    { bone: BONE.post + 1, profile: BLOCK_PROFILE, block: true },
    { bone: BONE.ball, profile: BELL_PROFILE },
    { bone: BONE.disc, profile: DISC_PROFILE },
    ...Array.from({ length: BOXES }, (_, i) => ({
        bone: BONE.box + i,
        profile: BLOCK_PROFILE,
        block: true,
    })),
];
const ROUND_SEGMENTS = 20;
/** Equipment that is not in use collapses to a point. */
const HIDDEN = {
    origin: [0, 0, 0],
    axis: [1, 0, 0],
    front: [0, 0, 1],
    out: [0, 1, 0],
    length: 0,
    wide: 0,
    deep: 0,
};
/** Samples of the spine, from below the pelvis to the top of the neck. */
const SPINE_FROM = -0.115;
const SPINE_TO = 0.69;
const SPINE_STEPS = 24;
const mix3 = (a, b, t) => add(scale(a, 1 - t), scale(b, t));
function blendFrame(a, b, t) {
    const u = unit(mix3(a.u, b.u, t));
    const r = unit(reject(mix3(a.r, b.r, t), u));
    return { r, u, f: cross(r, u) };
}
/** Rotates one axis of a frame towards another. */
function tip(frame, from, to, angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return {
        ...frame,
        [from]: add(scale(frame[from], cos), scale(frame[to], sin)),
        [to]: sub(scale(frame[to], cos), scale(frame[from], sin)),
    };
}
const WORLD = { r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1] };
/** Follows the spine from the pelvis up to a distance, bending on the way. */
function spineAt(joints, to) {
    const steps = 12;
    let at = joints.pelvis;
    let frame = joints.hips;
    for (let i = 0; i < steps; i++) {
        frame = spineFrame(joints, (to * (i + 0.5)) / steps);
        at = add(at, scale(frame.u, to / steps));
    }
    return { at, frame: spineFrame(joints, to) };
}
function spineFrame({ hips, chest }, t) {
    const k = Math.min(1, Math.max(0, (t - 0.02) / 0.42));
    return blendFrame(hips, chest, k * k * (3 - 2 * k));
}
/** Where the shoulders and head sit for a given pelvis and chest. */
export function shoulderAt(body, side, shrug = 0) {
    const top = spineAt(body, SHOULDER_UP);
    return add(top.at, add(scale(body.chest.r, side * SHOULDER_HALF), add(scale(body.chest.u, shrug), scale(body.chest.f, -0.005))));
}
export const hipAt = (pelvis, hips, side) => add(pelvis, scale(hips.r, side * HIP_HALF));
/** Solves a pose into joint positions. */
export function solvePose(pose) {
    const lift = pose.heel * 0.075;
    const pelvis = [pose.across, HIP_HEIGHT - pose.drop + lift, pose.shift];
    const hips = tip(tip(WORLD, 'u', 'f', pose.lean), 'u', 'r', pose.tilt);
    const chest = tip(tip(tip(hips, 'u', 'f', pose.curl), 'u', 'r', pose.bend), 'f', 'r', pose.twist);
    const body = { pelvis, hips, chest };
    // The head stays partly upright whatever the torso does.
    const headUp = unit(mix3(chest.u, WORLD.u, pose.head));
    const headRight = unit(reject(chest.r, headUp));
    let head = { r: headRight, u: headUp, f: cross(headRight, headUp) };
    head = tip(tip(head, 'u', 'f', pose.nod[0]), 'u', 'r', pose.nod[1]);
    const leg = (index) => {
        const side = index ? -1 : 1;
        const drive = pose.stride * side;
        const raised = Math.max(0, drive);
        const trailing = Math.max(0, -drive);
        const foot = index ? pose.footL : pose.foot;
        const target = [
            side * foot[0],
            foot[1] + lift + raised * 0.36 + trailing * 0.05,
            foot[2] + raised * 0.12 - trailing * 0.3,
        ];
        const hip = hipAt(pelvis, hips, side);
        const pole = index ? pose.kneeL : pose.knee;
        const solved = solveJoint(hip, target, THIGH, SHIN, [side * (pole[0] + pose.drop * 0.7 * pose.flare), pole[1], pole[2]]);
        const pitch = (index ? pose.toeL : pose.toe) + pose.heel * 0.55 + trailing * 0.7 + raised * 0.15;
        return {
            hip,
            knee: solved.mid,
            ankle: solved.end,
            foot: unit([side * 0.16, -Math.sin(pitch), Math.cos(pitch)]),
        };
    };
    const arm = (index) => {
        const side = index ? -1 : 1;
        const local = (p) => add(scale(chest.r, p[0]), add(scale(chest.u, p[1]), scale(chest.f, p[2])));
        const shoulder = shoulderAt(body, side, pose.shrug);
        const swing = pose.stride * side * -0.2;
        const hand = index ? pose.handL : pose.hand;
        const free = add(shoulder, local([side * hand[0], hand[1] + Math.abs(swing) * 0.4, hand[2] + swing]));
        const held = index ? pose.heldL : pose.held;
        const target = mix3(free, [side * held[0], held[1], held[2]], pose.grip);
        const elbow = index ? pose.elbowL : pose.elbow;
        const solved = solveJoint(shoulder, target, UPPER_ARM, FOREARM, local([side * elbow[0], elbow[1], elbow[2]]));
        return { shoulder, elbow: solved.mid, wrist: solved.end };
    };
    return { ...body, head, legs: [leg(0), leg(1)], arms: [arm(0), arm(1)], neutral: pose.neutral, wrist: pose.wrist };
}
const spineStep = (along) => {
    const at = ((along - SPINE_FROM) / (SPINE_TO - SPINE_FROM)) * SPINE_STEPS;
    const low = Math.min(SPINE_STEPS - 1, Math.max(0, Math.floor(at)));
    return { low, share: at - low };
};
/** `detail` thins out the mesh, for a figure that is only drawn small. */
export class Figure {
    /** Building one takes 10 ms, so it is done in parts. */
    static async create(detail) {
        const figure = new Figure();
        await figure.build(detail);
        return figure;
    }
    async build(detail = 1) {
        const breathe = createBreather();
        this.bones = [];
        this.spine = [];
        const bone = [];
        const along = [];
        const out = [];
        const front = [];
        const region = [];
        const neighbours = [];
        const triangles = [];
        const lines = [];
        const stitch = (base, rings, segments, flip) => {
            for (let r = 0; r < rings; r++) {
                for (let s = 0; s < segments; s++) {
                    const at = base + r * segments + s;
                    const next = base + r * segments + ((s + 1) % segments);
                    const prev = base + r * segments + ((s + segments - 1) % segments);
                    const up = r < rings - 1 ? at + segments : at;
                    const down = r > 0 ? at - segments : at;
                    neighbours.push(flip ? prev : next, flip ? next : prev, up, down);
                    lines.push(at, next);
                    if (r < rings - 1) {
                        triangles.push(at, next, up, next, next + segments, up);
                    }
                }
            }
        };
        for (const part of TUBES) {
            await breathe();
            const tube = {
                ...part,
                rings: Math.max(6, Math.round(part.rings * detail)),
                segments: Math.max(10, Math.round(part.segments * detail)),
            };
            const base = bone.length;
            const first = tube.stations[0][0];
            const last = tube.stations[tube.stations.length - 1][0];
            for (let r = 0; r < tube.rings; r++) {
                const t = first + ((last - first) * r) / (tube.rings - 1);
                const [halfWidth, depthFront, depthBack] = sample(tube.stations, t);
                for (let s = 0; s < tube.segments; s++) {
                    let angle = (s / tube.segments) * Math.PI * 2;
                    if (angle > Math.PI)
                        angle -= Math.PI * 2;
                    const swell = tube.bulge ? tube.bulge(t, angle) : 0;
                    const sin = Math.sin(angle);
                    const cos = Math.cos(angle);
                    bone.push(tube.bone);
                    along.push(t);
                    out.push(sin * (halfWidth + swell));
                    front.push(cos * ((cos > 0 ? depthFront : depthBack) + swell));
                    region.push(Math.max(0, REGIONS.indexOf(tube.region(t, angle))));
                }
            }
            // Torso and head are lofted upwards, limbs downwards, so their winding differs.
            stitch(base, tube.rings, tube.segments, tube.side < 0 || tube.bone <= BONE.head);
        }
        this.bodyCount = bone.length;
        await breathe();
        for (const { bone: slot, profile, block } of EQUIPMENT) {
            const base = bone.length;
            for (const [at, radius] of profile) {
                for (let k = 0; k < ROUND_SEGMENTS; k++) {
                    const angle = (k / ROUND_SEGMENTS) * Math.PI * 2;
                    const sin = Math.sin(angle);
                    const cos = Math.cos(angle);
                    // A high-power superellipse gives blocks flat faces and soft edges.
                    const square = block ? 1 / (Math.abs(sin) ** 8 + Math.abs(cos) ** 8) ** (1 / 8) : 1;
                    bone.push(slot);
                    along.push(at);
                    out.push(sin * radius * square);
                    front.push(cos * radius * square);
                    region.push(0);
                }
            }
            stitch(base, profile.length, ROUND_SEGMENTS, false);
        }
        this.vertexCount = bone.length;
        this.vertices = new Float32Array(this.vertexCount * STRIDE);
        this.region = Uint8Array.from(region);
        this.triangles = Uint16Array.from(triangles);
        this.lines = Uint16Array.from(lines);
        this.neighbours = Uint16Array.from(neighbours);
        await breathe();
        this.rest = {
            along: Float32Array.from(along),
            out: Float32Array.from(out),
            front: Float32Array.from(front),
            region: this.region,
            /** Where the bone of each vertex begins in the flat lists below. */
            slot: Uint16Array.from(bone, (at, i) => (at === BONE.torso ? spineStep(along[i]).low * 9 : at * 12)),
            /** How far the vertices of the torso are on their way to the next part of the spine. */
            share: Float32Array.from(bone, (at, i) => (at === BONE.torso ? spineStep(along[i]).share : 0)),
        };
        // The torso is the first tube.
        this.torsoCount = bone.lastIndexOf(BONE.torso) + 1;
        this.flatBones = new Float32Array((Math.max(...bone) + 1) * 12);
        this.flatSpine = new Float32Array((SPINE_STEPS + 1) * 9);
    }
    /**
     * Poses the mesh. `primary` and `secondary` hold a 0–1 activation level per
     * entry of REGIONS; active muscles swell slightly as well as change colour.
     */
    update(joints, move, gear, primary, secondary) {
        this.placeBody(joints);
        this.placeEquipment(joints, move, gear);
        const { along, out, front, region, slot, share } = this.rest;
        const v = this.vertices;
        // Everything per vertex reads from flat lists: this runs for thousands
        // of them in every frame.
        const { flatBones: b, flatSpine: a, bones, spine } = this;
        for (let i = 0; i < bones.length; i++) {
            const { origin, axis, out: side, front: ahead, length, wide = 1, deep = 1 } = bones[i] ?? HIDDEN;
            for (let c = 0; c < 3; c++) {
                b[i * 12 + c] = origin[c];
                b[i * 12 + 3 + c] = axis[c] * length;
                b[i * 12 + 6 + c] = side[c] * wide;
                b[i * 12 + 9 + c] = ahead[c] * deep;
            }
        }
        for (let i = 0; i <= SPINE_STEPS; i++) {
            const { at, frame } = spine[i];
            for (let c = 0; c < 3; c++) {
                a[i * 9 + c] = at[c];
                a[i * 9 + 3 + c] = frame.r[c];
                a[i * 9 + 6 + c] = frame.f[c];
            }
        }
        const { bodyCount, torsoCount, vertexCount } = this;
        for (let i = 0; i < vertexCount; i++) {
            const o = i * STRIDE;
            const equipment = i >= bodyCount;
            const p = equipment ? 0 : primary[region[i]];
            const s = equipment ? 0 : secondary[region[i]];
            const swell = 1 + 0.07 * p + 0.025 * s;
            const x = out[i] * swell;
            const z = front[i] * swell;
            const m = slot[i];
            if (i < torsoCount) {
                const k = share[i];
                const l = 1 - k;
                const n = m + 9;
                v[o] = a[m] * l + a[n] * k + (a[m + 3] * l + a[n + 3] * k) * x + (a[m + 6] * l + a[n + 6] * k) * z;
                v[o + 1] = a[m + 1] * l + a[n + 1] * k + (a[m + 4] * l + a[n + 4] * k) * x + (a[m + 7] * l + a[n + 7] * k) * z;
                v[o + 2] = a[m + 2] * l + a[n + 2] * k + (a[m + 5] * l + a[n + 5] * k) * x + (a[m + 8] * l + a[n + 8] * k) * z;
            }
            else {
                const d = along[i];
                v[o] = b[m] + b[m + 3] * d + b[m + 6] * x + b[m + 9] * z;
                v[o + 1] = b[m + 1] + b[m + 4] * d + b[m + 7] * x + b[m + 10] * z;
                v[o + 2] = b[m + 2] + b[m + 5] * d + b[m + 8] * x + b[m + 11] * z;
            }
            // Equipment is marked with a negative level, which the shader darkens.
            v[o + 6] = equipment ? -1 : p;
            v[o + 7] = s;
        }
        const n = this.neighbours;
        for (let i = 0; i < this.vertexCount; i++) {
            const o = i * STRIDE;
            const e = n[i * 4] * STRIDE;
            const w = n[i * 4 + 1] * STRIDE;
            const u = n[i * 4 + 2] * STRIDE;
            const d = n[i * 4 + 3] * STRIDE;
            const ax = v[e] - v[w];
            const ay = v[e + 1] - v[w + 1];
            const az = v[e + 2] - v[w + 2];
            const bx = v[u] - v[d];
            const by = v[u + 1] - v[d + 1];
            const bz = v[u + 2] - v[d + 2];
            const nx = by * az - bz * ay;
            const ny = bz * ax - bx * az;
            const nz = bx * ay - by * ax;
            const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
            v[o + 3] = nx / l;
            v[o + 4] = ny / l;
            v[o + 5] = nz / l;
        }
    }
    placeBody(joints) {
        const { bones, spine } = this;
        const { head } = joints;
        const step = (SPINE_TO - SPINE_FROM) / SPINE_STEPS;
        let at = add(joints.pelvis, scale(joints.hips.u, SPINE_FROM));
        for (let i = 0; i <= SPINE_STEPS; i++) {
            const t = SPINE_FROM + i * step;
            spine[i] = { at, frame: spineFrame(joints, t) };
            at = add(at, scale(spineFrame(joints, t + step / 2).u, step));
        }
        bones[BONE.head] = {
            origin: add(spineAt(joints, 0.64).at, scale(head.f, 0.012)),
            axis: head.u,
            front: head.f,
            out: head.r,
            length: 0.24,
        };
        for (const side of [1, -1]) {
            const index = side > 0 ? 0 : 1;
            const outward = scale(joints.hips.r, side);
            const { hip, knee, ankle, foot } = joints.legs[index];
            bones[BONE.thigh + index] = this.limb(hip, knee, THIGH, outward, side);
            bones[BONE.shin + index] = this.limb(knee, ankle, SHIN, outward, side);
            const footOut = unit(reject(outward, foot));
            const footUp = scale(cross(foot, footOut), side);
            bones[BONE.foot + index] = {
                origin: add(ankle, add(scale(foot, -0.062), scale(footUp, -0.042))),
                axis: foot,
                front: footUp,
                out: footOut,
                length: 0.25,
            };
            const { shoulder, elbow, wrist } = joints.arms[index];
            const upperAxis = unit(sub(elbow, shoulder));
            const foreAxis = unit(sub(wrist, elbow));
            // The biceps faces the way the elbow folds.
            const rest = scale(cross(upperAxis, scale(joints.chest.r, side)), side);
            const flex = reject(foreAxis, upperAxis);
            const face = unit(reject(add(scale(flex, 2), scale(rest, 0.35)), upperAxis));
            bones[BONE.upperArm + index] = {
                origin: shoulder,
                axis: upperAxis,
                front: face,
                out: scale(cross(face, upperAxis), side),
                length: UPPER_ARM,
            };
            const foreFront = unit(reject(add(face, scale(upperAxis, -0.6)), foreAxis));
            const foreOut = scale(cross(foreFront, foreAxis), side);
            const fore = { axis: foreAxis, front: foreFront, out: foreOut };
            bones[BONE.forearm + index] = { ...fore, origin: elbow, length: FOREARM };
            const curl = joints.wrist ?? 0;
            bones[BONE.hand + index] = {
                origin: wrist,
                axis: add(scale(foreAxis, Math.cos(curl)), scale(foreFront, Math.sin(curl))),
                front: add(scale(foreFront, Math.cos(curl)), scale(foreAxis, -Math.sin(curl))),
                out: foreOut,
                length: 0.105,
            };
        }
    }
    placeEquipment(joints, move, gear) {
        const { bones } = this;
        const palms = joints.arms.map(({ wrist }, i) => add(wrist, scale(bones[BONE.hand + i].axis, 0.055)));
        const middle = scale(add(palms[0], palms[1]), 0.5);
        const hold = move.hold ?? 'each';
        /** A piece turned about its own axis, sized evenly. */
        const round = (origin, axis, size) => {
            const out = unit(reject(Math.abs(axis[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], axis));
            return { origin, axis, out, front: cross(axis, out), length: size, wide: size, deep: size };
        };
        const across = unit(sub(palms[0], palms[1]));
        // A landmine bar pivots on the floor, so a rod and a plate stand in for it.
        const pivot = gear.barbell > 0.01 ? move.pivot : undefined;
        bones[BONE.bar] = gear.barbell > 0.01 && !pivot ? round(middle, hold === 'right' ? [1, 0, 0] : across, gear.barbell) : HIDDEN;
        for (const index of [0, 1]) {
            const hand = bones[BONE.hand + index];
            const unused = gear.dumbbell < 0.01 || (index === 1 && hold !== 'each');
            const axis = hold === 'together' ? WORLD.u : unit(mix3(hand.out, scale(hand.front, index ? -1 : 1), joints.neutral));
            bones[BONE.dumbbell + index] = unused
                ? HIDDEN
                : round(hold === 'together' ? middle : palms[index], axis, gear.dumbbell);
        }
        for (const index of [0, 1]) {
            if (gear.kettlebell < 0.01 || (index === 1 && hold !== 'each')) {
                bones[BONE.bell + index] = HIDDEN;
                bones[BONE.handle + index] = HIDDEN;
                continue;
            }
            const grip = hold === 'together' ? middle : palms[index];
            const arm = hold === 'together'
                ? unit(add(bones[BONE.hand].axis, bones[BONE.hand + 1].axis))
                : bones[BONE.hand + index].axis;
            // The bell hangs in line with a lowered arm and falls under a raised hand.
            const raised = Math.min(1, Math.max(0, (arm[1] - 0.1) / 0.4));
            const hang = unit(add(scale(arm, 1 - raised), [0, -raised, 0.35 * raised]));
            bones[BONE.bell + index] = round(add(grip, scale(hang, 0.115)), hang, gear.kettlebell);
            bones[BONE.handle + index] = round(grip, unit(reject(across, hang)), gear.kettlebell);
        }
        const anchor = move.anchor ?? [0.13, 0.03, 0];
        // One hand, a shared handle or an ankle needs a single cable.
        const single = hold !== 'each' || move.tether === 'foot';
        const source = move.tether === 'foot' ? joints.legs[0].ankle : hold === 'together' ? middle : palms[0];
        const beside = Math.abs(anchor[0]) > 0.2;
        // A cable needs a machine to come from, unless it is held underfoot.
        const post = move.anchor && gear.cable > 0.01 && move.post !== false;
        for (const index of [0, 1]) {
            const unused = gear.cable < 0.01 || (index === 1 && single);
            const from = index ? palms[1] : source;
            const end = [(index ? -1 : 1) * anchor[0], anchor[1], anchor[2]];
            const span = sub(end, from);
            bones[BONE.cable + index] = unused
                ? HIDDEN
                : { ...round(from, unit(span), 1), length: Math.hypot(...span) * gear.cable };
            bones[BONE.post + index] =
                post && !unused && (index === 0 || beside)
                    ? this.block([beside ? end[0] + Math.sign(end[0]) * 0.04 : 0, 1.05, end[2] + (beside ? 0 : Math.sign(end[2]) * 0.05)], [0.045, 1.05, 0.045], 0, gear.cable)
                    : HIDDEN;
        }
        if (pivot) {
            const span = sub(hold === 'right' ? palms[0] : middle, pivot);
            const axis = unit(span);
            const end = Math.hypot(...span);
            bones[BONE.cable] = { ...round(pivot, axis, 2.3), length: (end + 0.32) * gear.barbell };
            bones[BONE.disc] = { ...round(add(pivot, scale(axis, end + 0.22)), axis, 0.15 * gear.barbell), length: 0.03 };
        }
        else if (gear.plate > 0.01) {
            const axis = unit(reject(joints.chest.f, across));
            bones[BONE.disc] = { ...round(middle, axis, 0.155 * gear.plate), length: 0.022 };
        }
        else {
            bones[BONE.disc] = this.roundProp(move, 'roller', gear.props);
        }
        bones[BONE.ball] =
            gear.ball > 0.01
                ? round(middle, WORLD.u, 1.2 * (move.bulk ?? 1) * gear.ball)
                : this.roundProp(move, 'ball', gear.props);
        for (let i = 0; i < BOXES; i++) {
            const prop = move.props?.[i];
            bones[BONE.box + i] =
                prop && !prop.round && gear.props > 0.01 ? this.block(prop.at, prop.size, prop.pitch ?? 0, gear.props) : HIDDEN;
        }
    }
    /** The movement's exercise ball or foam roller, whose size is its radius. */
    roundProp(move, kind, amount) {
        const prop = amount > 0.01 ? move.props?.find(({ round }) => round === kind) : undefined;
        if (!prop)
            return HIDDEN;
        // The ball's profile has a radius of 0.1.
        const size = prop.size[1] * (kind === 'ball' ? 10 : 1) * amount;
        return {
            origin: prop.at,
            axis: [1, 0, 0],
            out: [0, 1, 0],
            front: [0, 0, 1],
            length: kind === 'ball' ? size : prop.size[0] * amount,
            wide: size,
            deep: size,
        };
    }
    /** A block given by its centre and half sizes; pitch tips it like the torso's lean. */
    block(at, size, pitch, amount) {
        return {
            origin: at,
            axis: [1, 0, 0],
            out: [0, Math.cos(pitch), Math.sin(pitch)],
            front: [0, -Math.sin(pitch), Math.cos(pitch)],
            length: size[0] * amount,
            wide: size[1] * amount,
            deep: size[2] * amount,
        };
    }
    limb(from, to, length, outward, side) {
        const axis = unit(sub(to, from));
        const out = unit(reject(outward, axis));
        return { origin: from, axis, front: scale(cross(axis, out), side), out, length };
    }
}
