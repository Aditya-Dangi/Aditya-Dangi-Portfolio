import { add, scale, solvePose } from './figure';
import { MOVES } from './moves';
/** Shared by all standing movements, so the figure keeps its size between them. */
export const STANDING = {
    y: 1.09,
    z: 0,
    halfHeight: 1.25,
    halfWidth: 0.8,
    tilt: 0.07,
};
const cache = new Map();
function reach(joints) {
    const { pelvis, chest, head, arms, legs } = joints;
    const neck = scale(add(arms[0].shoulder, arms[1].shoulder), 0.5);
    return [
        pelvis,
        add(add(neck, scale(chest.u, 0.12)), scale(head.u, 0.28)),
        ...arms.flatMap(arm => [arm.elbow, arm.wrist]),
        ...legs.flatMap(leg => [leg.knee, leg.ankle, add(leg.ankle, scale(leg.foot, 0.17))]),
    ];
}
/** Fits a movement from its key positions and furniture. */
export function framingFor(id, load) {
    const key = `${id}|${load}`;
    const known = cache.get(key);
    if (known)
        return known;
    const move = MOVES[id];
    const solved = move.keys.map(solvePose);
    const points = solved.flatMap(reach);
    const upright = solved.every(({ hips, pelvis }) => hips.u[1] > 0.3 && pelvis[1] > 0.6);
    for (const { at, size } of move.props ?? []) {
        const deep = Math.max(size[2], size[1] * Math.abs(Math.sin(0.8)));
        points.push([at[0] + size[0], at[1] + size[1], at[2] + deep], [at[0] - size[0], at[1] - size[1], at[2] - deep]);
    }
    if (load === 'barbell') {
        for (const { arms } of solved) {
            const middle = scale(add(arms[0].wrist, arms[1].wrist), 0.5);
            points.push(add(middle, [0.74, 0.2, 0]), add(middle, [-0.74, -0.2, 0]));
        }
    }
    const range = (axis) => [
        Math.min(...points.map(p => p[axis])),
        Math.max(...points.map(p => p[axis])),
    ];
    const [, top] = range(1);
    const [back, front] = range(2);
    let framing = STANDING;
    const fits = top < 2.28 && back > -0.85 && front < 0.85;
    if (!upright || !fits) {
        const z = (back + front) / 2;
        const width = Math.max(...points.map(p => Math.hypot(p[0], p[2] - z)));
        const height = Math.max(0.9, top);
        framing = {
            y: height / 2 - 0.02,
            z,
            halfHeight: height / 2 + 0.16,
            halfWidth: Math.max(0.6, width + 0.1),
            tilt: upright ? 0.07 : 0.2,
        };
    }
    cache.set(key, framing);
    return framing;
}
