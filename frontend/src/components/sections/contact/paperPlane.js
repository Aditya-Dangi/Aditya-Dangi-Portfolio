import { clamp, mix, ramp } from "../story/motion";

/**
 * The letter arriving as a paper plane: it flies in, lands where the letter
 * goes and unfolds along its own creases.
 *
 * The sheet really is folded. Every crease of a dart runs through its nose, so
 * each half is cut into faces along those lines, and a face is placed by
 * turning it about the creases it lies beyond. Sheet coordinates start at the
 * nose, the middle of the top edge, with y down the page and z to the reader.
 */

const DEG = Math.PI / 180;
/** Angle of each crease from the middle of the sheet. */
const CORNER = 45 * DEG;
const SIDE = 22.5 * DEG;
const WING = 7 * DEG;
/** How far the finished plane is folded. */
const KEEL_ANGLE = 74 * DEG;
const WING_ANGLE = -64 * DEG;

/**
 * When each part happens, in seconds, though the scrollbar sets the pace; see
 * arrival.js. One fold has to end before the next.
 */
export const FLIGHT_S = 2.7;
const GROW = [2, 3.1];
const OPEN_WINGS = [2.3, 3];
const OPEN_SIDES = [3, 3.4];
const OPEN_CORNERS = [3.4, 3.8];
export const OPEN_S = 3.85;

/** The same paper as in letter.css, and its other side. */
const FRONT = [251, 250, 245];
const BACK = [236, 232, 221];
const LIGHT = [-0.36, -0.5, 0.79];
const EYE = 1700;
/** Gap between two points of the flight, in pixels. */
const STEP = 7;
/** Kept free between the plane and the bottom of the screen. */
const ROOM_PX = 100;
const STACKED = "(max-width: 900px)";

/** The part of a polygon where `side` is positive. */
function cut(polygon, side) {
  const kept = [];
  polygon.forEach((point, index) => {
    const next = polygon[(index + 1) % polygon.length];
    const a = side(point);
    const b = side(next);
    if (a >= 0) kept.push(point);
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) {
      const t = a / (a - b);
      kept.push([mix(point[0], next[0], t), mix(point[1], next[1], t)]);
    }
  });
  return kept.length > 2 ? kept : null;
}

/** Turns a point about a crease through the nose. Positive lifts it to the reader. */
function hinge([x, y, z], crease, angle) {
  const s = Math.sin(crease);
  const c = Math.cos(crease);
  const along = x * s + y * c;
  const across = x * c - y * s;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const turned = across * cos - z * sin;
  return [along * s + turned * c, along * c - turned * s, across * sin + z * cos];
}

/** Right half of the sheet as faces, each with the creases it lies beyond. */
function foldSheet(halfWidth, height) {
  let faces = [
    { polygon: [[0, 0], [halfWidth, 0], [halfWidth, height], [0, height]], beyond: [] },
  ];
  [CORNER, SIDE, WING].forEach((crease) => {
    faces = faces.flatMap(({ polygon, beyond }) => {
      // Which side the point is on once the earlier folds are pressed flat.
      const side = ([x, y]) => {
        const [fx, fy] = beyond.reduce((to, other) => hinge(to, other, Math.PI), [x, y, 0]);
        const across = fx * Math.cos(crease) - fy * Math.sin(crease);
        return Math.abs(across) < 1e-6 ? 0 : across;
      };
      return [
        { polygon: cut(polygon, (point) => -side(point)), beyond },
        { polygon: cut(polygon, side), beyond: [...beyond, crease] },
      ].filter((face) => face.polygon);
    });
  });
  return faces.map(({ polygon, beyond }) => ({
    polygon,
    corner: beyond.includes(CORNER),
    side: beyond.includes(SIDE),
    wing: beyond.includes(WING),
  }));
}

/** Average of each value and its neighbours. */
const evenOut = (values, reach) =>
  values.map((_, index) => {
    const near = values.slice(Math.max(0, index - reach), index + reach + 1);
    return near.reduce((sum, value) => sum + value, 0) / near.length;
  });

/** Points along joined Bézier curves, all the same distance apart. */
function walk(curves) {
  const fine = curves.flatMap(([a, b, c, d]) =>
    Array.from({ length: 120 }, (_, index) => {
      const t = index / 120;
      const u = 1 - t;
      const on = (axis) =>
        u ** 3 * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t ** 3 * d[axis];
      return { x: on(0), y: on(1) };
    })
  );
  const [x, y] = curves[curves.length - 1][3];
  fine.push({ x, y });
  const reached = [0];
  fine.slice(1).forEach((point, index) => {
    reached.push(reached[index] + Math.hypot(point.x - fine[index].x, point.y - fine[index].y));
  });
  const length = reached[reached.length - 1];
  const count = Math.max(2, Math.round(length / STEP));
  let from = 0;
  return Array.from({ length: count + 1 }, (_, index) => {
    const wanted = (length * index) / count;
    while (from < fine.length - 2 && reached[from + 1] < wanted) from += 1;
    const part = (wanted - reached[from]) / (reached[from + 1] - reached[from]);
    return {
      x: mix(fine[from].x, fine[from + 1].x, part),
      y: mix(fine[from].y, fine[from + 1].y, part),
    };
  });
}

/** The way in: once around, then up to where the letter goes. */
function planFlight(width, sheet, floor, stacked) {
  const end = [sheet.x + sheet.w / 2, sheet.y + sheet.h / 2];
  const below = [end[0], Math.min(floor, end[1] + sheet.h * (stacked ? 0.36 : 0.75))];
  // Kept above the bottom of a short screen.
  const deep = Math.min(sheet.h, floor - ROOM_PX - sheet.y);
  // Across the section, and down from the top of the letter.
  const way = (
    stacked
      ? [[-0.35, 0.02], [0.3, -0.06], [1.02, 0.02], [0.88, 0.34], [0.76, 0.6], [0.1, 0.56],
         [0.14, 0.36], [0.18, 0.18], [0.72, 0.3], [0.66, 0.62], [0.62, 0.86]]
      : [[-0.14, 0.2], [0.06, 0.24], [0.18, 0.84], [0.34, 0.8], [0.47, 0.77], [0.49, 0.26],
         [0.38, 0.26], [0.27, 0.26], [0.28, 0.86], [0.46, 0.98], [0.6, 1.07]]
  ).map(([x, y]) => [x * width, sheet.y + y * deep]);
  way.push(below, end);
  const points = walk([0, 3, 6, 9].map((start) => way.slice(start, start + 4)));
  const count = points.length - 1;

  const full = 2 * Math.PI;
  let last = 0;
  const heading = evenOut(
    points.map((_, index) => {
      const from = points[Math.max(0, index - 1)];
      const to = points[Math.min(count, index + 1)];
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      // Keep counting past a full circle.
      last = angle + Math.round((last - angle) / full) * full;
      return last;
    }),
    8
  );
  const turn = evenOut(
    heading.map((angle, index) => (heading[Math.max(0, index - 1)] - angle) / STEP),
    12
  );
  const up = -Math.PI / 2;
  return { points, count, heading, turn, up: up + Math.round((last - up) / full) * full };
}

const outlineOf = (ctx, points) => {
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
};

/**
 * @param {HTMLCanvasElement} canvas covers the section
 * @param {HTMLElement} section its text colour is used for the trail
 */
export function createPaperPlane(canvas, section) {
  const ctx = canvas.getContext("2d");
  let ratio = 1;
  let sheet = null;
  let faces = [];
  let flight = null;
  let small = 1;
  let ink = "";
  let isBlank = true;

  const drawTrail = (reached, time) => {
    const strength = 0.85 * (1 - ramp(time, FLIGHT_S - 0.5, FLIGHT_S + 0.4));
    if (strength <= 0) return;
    ctx.fillStyle = ink;
    const tail = reached - (small * sheet.h * 0.55) / STEP;
    for (let index = 0; index < tail; index += 2) {
      const { x, y } = flight.points[index];
      ctx.globalAlpha = strength * (1 - clamp((tail - index) / (flight.count * 0.5)));
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  /** The faces as they stand on the screen, from the furthest to the nearest. */
  const pose = (reached, time, clock) => {
    const landing = ramp(time, FLIGHT_S - 0.7, FLIGHT_S + 0.2);
    const index = Math.min(flight.count - 1, Math.floor(reached));
    const between = (from, to) => mix(from, to, reached - index);
    const here = flight.points[index];
    const next = flight.points[index + 1];
    const x = between(here.x, next.x);
    const y = between(here.y, next.y);
    const angle = mix(
      between(flight.heading[index], flight.heading[index + 1]),
      flight.up,
      landing
    );
    // Level flight shows the plane a little from the side; turns lean into the curve.
    const lean = 0.75 * Math.cos(angle) + between(flight.turn[index], flight.turn[index + 1]) * 130;
    const bank = (clamp(lean, -1.7, 1.7) + 0.09 * Math.sin(clock * 5)) * (1 - landing);
    const scale = mix(small * mix(1.25, 1, ramp(time, 0, 1.2)), 1, ramp(time, ...GROW));

    // Nose, top and right wing of the plane as directions on the screen.
    const nose = [Math.cos(angle), Math.sin(angle)];
    const size = Math.hypot(1, bank);
    const top = [(nose[1] * bank) / size, (-nose[0] * bank) / size, 1 / size];
    const right = [-top[2] * nose[1], top[2] * nose[0], top[0] * nose[1] - top[1] * nose[0]];
    const middle = sheet.h / 2;
    const toScreen = ([px, py, pz]) => [
      right[0] * px - nose[0] * py + top[0] * pz,
      right[1] * px - nose[1] * py + top[1] * pz,
      right[2] * px + top[2] * pz,
    ];

    const folded = 1 - ramp(time, ...OPEN_WINGS);
    const side = Math.PI * (1 - ramp(time, ...OPEN_SIDES));
    const corner = Math.PI * (1 - ramp(time, ...OPEN_CORNERS));
    const place = (face, point) => {
      let to = point;
      if (face.corner) to = hinge(to, CORNER, corner);
      if (face.side) to = hinge(to, SIDE, side);
      if (face.wing) to = hinge(to, WING, WING_ANGLE * folded);
      return hinge(to, 0, KEEL_ANGLE * folded);
    };

    const eyeX = (right[2] * EYE) / scale;
    const nearSide = eyeX < 0 ? -1 : 1;
    return [-nearSide, nearSide].flatMap((mirror) => {
      const eye = [eyeX * mirror, middle, (top[2] * EYE) / scale];
      const isSeen = (normal) => normal[0] * eye[0] + normal[1] * eye[1] + normal[2] * eye[2] > 0;
      const seesWing = isSeen(place({ wing: true }, [0, 0, 1]));
      const seesKeel = isSeen(place({}, [0, 0, 1]));
      const seesSide = isSeen(hinge([0, 0, 1], SIDE, side));
      const layer = (face) => {
        if (side === 0 || !face.side) return Number(face.corner);
        return 2 + Number(seesSide ? face.corner : !face.corner);
      };
      // While the wings are folded, wing and keel are two separate stacks.
      const order = (face) => {
        if (folded === 0) return layer(face);
        const isFacing = face.wing ? seesWing : seesKeel;
        return (face.wing === seesWing ? 10 : 0) + (isFacing ? layer(face) : 9 - layer(face));
      };
      return [...faces]
        .sort((a, b) => order(a) - order(b))
        .map((face) => {
          const [nx, ny, nz] = place(face, [0, 0, 1]);
          const isFront = isSeen([nx, ny, nz]);
          const facing = toScreen([nx * mirror, ny, nz]);
          const lit = LIGHT.reduce((sum, value, axis) => sum + value * facing[axis], 0) / LIGHT[2];
          const shade = clamp(1 - 0.42 * (1 - (isFront ? lit : -lit)), 0.55, 1);
          const paint = (isFront ? FRONT : BACK).map((value) => Math.round(value * shade));
          return {
            color: `rgb(${paint.join(",")})`,
            outline: face.polygon.map(([px, py]) => {
              const [fx, fy, fz] = place(face, [px, py, 0]);
              const [sx, sy, sz] = toScreen([fx * mirror, fy - middle, fz]);
              const near = (scale * EYE) / (EYE - sz * scale);
              return [x + sx * near, y + sy * near];
            }),
          };
        });
    });
  };

  const drawSheet = (reached, time, clock) => {
    const drawn = pose(reached, time, clock);

    // One shadow for the whole plane, so all faces as a single shape.
    ctx.beginPath();
    drawn.forEach(({ outline }) => {
      const area = outline.reduce((sum, [ax, ay], index) => {
        const [bx, by] = outline[(index + 1) % outline.length];
        return sum + ax * by - bx * ay;
      }, 0);
      outlineOf(ctx, area < 0 ? [...outline].reverse() : outline);
    });
    const lifted = 1 - ramp(time, OPEN_SIDES[0], OPEN_S);
    ctx.save();
    ctx.shadowColor = `rgba(0, 0, 0, ${mix(0.18, 0.3, lifted)})`;
    ctx.shadowBlur = mix(24, 20, lifted) * ratio;
    ctx.shadowOffsetY = mix(2, 30, lifted) * ratio;
    ctx.fillStyle = `rgb(${FRONT.join(",")})`;
    ctx.fill();
    ctx.restore();

    const creases = 0.16 * (1 - ramp(time, OPEN_CORNERS[0] + 0.1, OPEN_S - 0.05));
    ctx.lineJoin = "round";
    ctx.lineWidth = 0.7;
    drawn.forEach(({ outline, color }) => {
      ctx.beginPath();
      outlineOf(ctx, outline);
      ctx.fillStyle = color;
      ctx.fill();
      // Closes the hairline between two faces that meet.
      ctx.strokeStyle = color;
      ctx.stroke();
      if (creases > 0) {
        ctx.strokeStyle = `rgba(70, 55, 40, ${creases})`;
        ctx.stroke();
      }
    });
  };

  const clear = () => {
    if (isBlank) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    isBlank = true;
  };

  return {
    /**
     * `box` is where the sheet lies once it is open and `floor` the bottom of
     * the screen, both in section pixels.
     */
    resize(width, height, pixelRatio, box, floor) {
      ratio = pixelRatio;
      const wide = Math.round(width * ratio);
      const high = Math.round(height * ratio);
      if (canvas.width !== wide || canvas.height !== high) {
        canvas.width = wide;
        canvas.height = high;
        isBlank = true;
      }
      sheet = box;
      faces = foldSheet(sheet.w / 2, sheet.h);
      flight = planFlight(width, sheet, floor, window.matchMedia(STACKED).matches);
      small = clamp(width * 0.14, 130, 250) / sheet.h;
    },
    /** @param {number} time seconds since it set off  @param {number} clock keeps it swaying */
    draw(time, clock) {
      clear();
      isBlank = false;
      ink = getComputedStyle(section).color;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const reached = (1 - (1 - clamp(time / FLIGHT_S)) ** 1.6) * flight.count;
      drawTrail(reached, time);
      drawSheet(reached, time, clock);
    },
    clear,
    /** Gives the memory of the picture back until the next resize. */
    release() {
      canvas.width = 0;
      canvas.height = 0;
      isBlank = true;
    },
  };
}
