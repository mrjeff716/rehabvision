// =============================================================================
// body3d.js — the 3D points of the body model for one pose (the same joint
// angles as mannequin.js), for the 3D view (components/Body3D.jsx). No React,
// no three.js: plain maths, so it can be tested against the flat drawing.
//
// Everything is in METRES, for a person 1.75 m tall: segment lengths are the usual
// fractions of body height (Drillis & Contini).
// Axes: x = towards the person's LEFT, y = up, z = forward (where they face).
// Same angle meanings as mannequin.js: seen from the front or the side, every arm
// and leg points exactly where the flat figure draws it.
// Adds what the flat figure can't show: wrists, fingers and feet in 3D.
// =============================================================================

import { LIMITS, setJoint } from "./mannequin.js";

export const SIZE = {
  upperArm: 0.326, forearm: 0.256, palm: 0.095, phalanges: [0.045, 0.028, 0.022], thumb: [0.042, 0.032],
  thigh: 0.429, shin: 0.431, heel: 0.055, foot: 0.19, // heel and foot: behind and in front of the ankle
  sole: 0.07,                                        // ankle joint to the ground
  trunk: 0.504, neck: 0.075, head: 0.205,            // up from the hips; neck and head up from the shoulders
  shoulders: 0.17, hips: 0.1, knuckles: 0.019,       // joint centres left and right of the middle; finger spacing
};
export const FINGER = [0.86, 1, 0.94, 0.76]; // index to little finger, times the bone lengths above
const rad = (d) => (d * Math.PI) / 180;
const v = (x, y, z) => ({ x, y, z });
const add = (a, b, k = 1) => v(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
const sub = (a, b) => v(a.x - b.x, a.y - b.y, a.z - b.z);
const len = (a) => Math.hypot(a.x, a.y, a.z);
const unit = (a) => { const l = len(a) || 1; return v(a.x / l, a.y / l, a.z / l); };
const cross = (a, b) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const X = v(1, 0, 0), FWD = v(0, 0, 1);
const p0 = (pose, k) => {
  const [lo, hi] = LIMITS[k === "trunk" ? "trunk" : k.slice(1)];
  return Math.min(hi, Math.max(lo, pose[k] ?? 0));
};

// A limb segment: out to the side by a, forward by f (degrees). sign: -1 right, +1 left.
const dir = (a, f, sign) => v(sign * Math.sin(rad(a)) * Math.cos(rad(f)), -Math.cos(rad(a)) * Math.cos(rad(f)), Math.sin(rad(f)));
// Forward lean of the upper body by T degrees, around the hips
const lean = (T) => (p) => v(p.x, p.y * Math.cos(rad(T)) - p.z * Math.sin(rad(T)), p.y * Math.sin(rad(T)) + p.z * Math.cos(rad(T)));
// turn direction a towards direction b by angle (both unit, at right angles)
const turn = (a, b, deg) => unit(add(v(a.x * Math.cos(rad(deg)), a.y * Math.cos(rad(deg)), a.z * Math.cos(rad(deg))), b, Math.sin(rad(deg))));
// The front of a limb pointing along dir(a, f): at right angles to it, turning with it
const front = (a, f, sign) => v(-sign * Math.sin(rad(a)) * Math.sin(rad(f)), Math.cos(rad(a)) * Math.sin(rad(f)), Math.cos(rad(f)));

// parts: the solid pieces, each { name, at, to, front } (name without side: "upperArm";
// `s` = "r" | "l"); joints: name -> point. Lengths never change, only where they point.
export function skeleton3d(pose) {
  const T = p0(pose, "trunk");
  const up = lean(T);
  const parts = [], joints = {};
  const part = (name, s, at, to, facing, more) => parts.push({ name, s, at, to, front: facing, ...more });
  const joint = (name, p) => (joints[name] = p);

  const hips = { r: v(-SIZE.hips, 0, 0), l: v(SIZE.hips, 0, 0) };
  const sh = { r: up(v(-SIZE.shoulders, SIZE.trunk, 0)), l: up(v(SIZE.shoulders, SIZE.trunk, 0)) };
  const chest = up(v(0, SIZE.trunk, 0)), ahead = up(FWD);
  joint("trunk", up(v(0, SIZE.trunk * 0.55, 0)));
  joint("head", up(v(0, SIZE.trunk + SIZE.head, 0)));
  part("torso", "", v(0, 0, 0), chest, ahead);
  part("head", "", up(v(0, SIZE.trunk + SIZE.neck, 0)), joints.head, ahead);

  for (const [s, sign] of [["r", -1], ["l", 1]]) {
    // arm: shoulder -> elbow -> wrist -> hand, turned with the trunk
    const a = p0(pose, `${s}ShoulderAbd`), f = p0(pose, `${s}Shoulder`), bend = f + p0(pose, `${s}Elbow`);
    const elbow = add(sh[s], up(dir(a, f, sign)), SIZE.upperArm);
    const fa = up(dir(a, bend, sign)), palmSide = up(front(a, bend, sign));
    const wrist = add(elbow, fa, SIZE.forearm);
    // wrist bend: towards the palm side (+), "forward" for a hanging arm
    const W = p0(pose, `${s}Wrist`);
    const hand = turn(fa, palmSide, W), palm = turn(palmSide, fa, -W);
    const width = unit(cross(hand, palm)); // across the knuckles
    const knuckles = add(wrist, hand, SIZE.palm);
    part("upperArm", s, sh[s], elbow, up(front(a, f, sign)));
    part("forearm", s, elbow, wrist, palmSide);
    part("palm", s, wrist, knuckles, palm);
    joint(`${s}Shoulder`, sh[s]); joint(`${s}Elbow`, elbow); joint(`${s}Wrist`, wrist); joint(`${s}Fingers`, knuckles);
    const curl = p0(pose, `${s}Fingers`);
    FINGER.forEach((k, n) => {
      let at = add(knuckles, width, (1.5 - n) * -sign * SIZE.knuckles); // index finger on the thumb's side
      SIZE.phalanges.forEach((l, i) => {
        const bent = Math.min(230, curl * [1, 2.1, 2.8][i]); // each bone bends a little more
        const to = add(at, turn(hand, palm, bent), l * k);
        part("phalanx", s, at, to, turn(palm, hand, -bent), { bone: i });
        at = to;
      });
      if (n === 1) joint(`${s}Tips`, at);
    });
    // thumb: from the side of the palm, out and towards the palm side
    const out = v(width.x * -sign, width.y * -sign, width.z * -sign);
    let at = add(add(wrist, hand, 0.03), out, 0.03);
    SIZE.thumb.forEach((l, i) => {
      const d = unit(add(add(hand, out, 0.75 - i * 0.35 - curl / 150), palm, 0.35 + (curl / 90) * (0.5 + i * 0.4)));
      const to = add(at, d, l);
      part("thumb", s, at, to, unit(cross(cross(d, palm), d)), { bone: i });
      at = to;
    });

    // leg: hip -> knee -> ankle -> toes
    const la = p0(pose, `${s}HipAbd`), h = p0(pose, `${s}Hip`), low = h - p0(pose, `${s}Knee`);
    // like the flat side figure: the hip angle is measured from the trunk, so a lean turns the legs too
    const knee = add(hips[s], up(dir(la, h, sign)), SIZE.thigh);
    const shin = up(dir(la, low, sign)), shinFront = up(front(la, low, sign));
    const ankle = add(knee, shin, SIZE.shin);
    // the foot: at a right angle to the shin, pointing forward, turned by the ankle
    const A = p0(pose, `${s}Ankle`);
    const foot = turn(shinFront, v(-shin.x, -shin.y, -shin.z), A), top = turn(v(-shin.x, -shin.y, -shin.z), shinFront, -A);
    const toes = add(ankle, foot, SIZE.foot), heel = add(ankle, foot, -SIZE.heel);
    part("thigh", s, hips[s], knee, up(front(la, h, sign)));
    part("shin", s, knee, ankle, shinFront);
    part("foot", s, heel, toes, top);
    joint(`${s}Hip`, hips[s]); joint(`${s}Knee`, knee); joint(`${s}Ankle`, ankle); joint(`${s}Toes`, toes); joint(`${s}Heel`, heel);
    joint(`${s}SoleToes`, add(toes, top, -SIZE.sole)); joint(`${s}SoleHeel`, add(heel, top, -SIZE.sole));
  }

  // stand on the floor (y = 0): the lowest end of a sole touches it
  const low = Math.min(...["rSoleHeel", "rSoleToes", "lSoleHeel", "lSoleToes"].map((k) => joints[k].y));
  const drop = (p) => v(p.x, p.y - low, p.z);
  return {
    parts: parts.map((p) => ({ ...p, at: drop(p.at), to: drop(p.to) })),
    joints: Object.fromEntries(Object.entries(joints).map(([k, p]) => [k, drop(p)])),
  };
}

// The pose key a tap on a joint changes (Fingers: the knuckles; Toes: the ankle)
export const KEY_OF = (joint) => (/(Toes|Heel)$/.test(joint) ? `${joint[0]}Ankle` : joint.endsWith("Tips") ? `${joint[0]}Fingers` : joint === "head" ? "trunk" : joint);

// --- Dragging a limb in the 3D view ---------------------------------------------
// What can be grabbed (the end of a segment) and what it turns, nearest joint first:
// [grabbed joint, the joint it turns around, the angles that change]. When the camera
// looks along the way a joint bends, dragging can't bend it, so the next one up moves.
const GRAB = {
  Elbow: [["Shoulder", ["ShoulderAbd", "Shoulder"]]],
  Wrist: [["Elbow", ["Elbow"]], ["Shoulder", ["ShoulderAbd", "Shoulder"]]],
  Fingers: [["Wrist", ["Wrist"]], ["Elbow", ["Elbow"]], ["Shoulder", ["ShoulderAbd", "Shoulder"]]],
  Tips: [["Fingers", ["Fingers"]], ["Wrist", ["Wrist"]], ["Elbow", ["Elbow"]], ["Shoulder", ["ShoulderAbd", "Shoulder"]]],
  Knee: [["Hip", ["HipAbd", "Hip"]]],
  Ankle: [["Knee", ["Knee"]], ["Hip", ["HipAbd", "Hip"]]],
  Toes: [["Ankle", ["Ankle"]], ["Knee", ["Knee"]], ["Hip", ["HipAbd", "Hip"]]],
};
export const GRABBABLE = ["head", ...["r", "l"].flatMap((s) => Object.keys(GRAB).map((k) => s + k))];
const STEP = 2; // degrees, to feel which way a joint moves the picture

// Where the grabbed point is on screen if its pivot had stayed where it was: posing a
// leg can lift the whole body, and that must not pull the limb out of the hand.
function seen(pose, name, pivot, held, project) {
  const { joints } = skeleton3d(pose);
  return project(add(held, sub(joints[name], joints[pivot])));
}

// Start of a drag: which angles this limb changes from this camera.
//   project(point) -> { x, y } on screen
//   close -> a close-up of the hand or foot: only the nearest joint moves, never the arm or leg
export function grab(pose, name, project, close = false) {
  const s = name[0];
  const all = name === "head" ? [["rHip", ["trunk"]]] : GRAB[name.slice(1)].map(([p, keys]) => [s + p, keys.map((k) => s + k)]);
  const options = close ? all.slice(0, 1) : all;
  const { joints } = skeleton3d(pose);
  for (const [i, [pivot, keys]] of options.entries()) {
    const held = joints[pivot], here = seen(pose, name, pivot, held, project);
    // how far it could move at most: the same arm swung straight across the view
    const arm = len(sub(joints[name], held)), side = project(add(held, X)), upward = project(add(held, v(0, 1, 0))), out = project(add(held, FWD)), o = project(held);
    const metre = Math.max(...[side, upward, out].map((q) => Math.hypot(q.x - o.x, q.y - o.y)));
    const reach = Math.max(...keys.flatMap((k) => [STEP, -STEP].map((d) => {
      const q = seen({ ...pose, [k]: p0(pose, k) + d }, name, pivot, held, project);
      return Math.hypot(q.x - here.x, q.y - here.y);
    })));
    if (i === options.length - 1 || reach > 0.35 * metre * arm * rad(STEP)) return { name, pivot, keys, held, active: keys.at(-1) };
  }
  return null;
}

// The pose that brings the grabbed point closest to `target` on screen, changing the
// angles as little as possible (damped least squares, a few steps).
export function drag(pose, g, target, project) {
  let q = { ...pose };
  const at = (p) => seen(p, g.name, g.pivot, g.held, project);
  const miss = (p) => { const e = at(p); return Math.hypot(target.x - e.x, target.y - e.y); };
  let best = miss(q);
  for (let n = 0; n < 24 && best > 0.5; n++) {
    const here = at(q), e = [target.x - here.x, target.y - here.y];
    const J = g.keys.map((k) => { // screen movement per degree, felt on both sides
      const a = at({ ...q, [k]: p0(q, k) + STEP / 2 }), b = at({ ...q, [k]: p0(q, k) - STEP / 2 });
      return [(a.x - b.x) / STEP, (a.y - b.y) / STEP];
    });
    // An angle that hardly shows from this camera is left alone: pulling an arm out to
    // the side in the front view must not also bring it forward
    const shows = J.map(([x, y]) => Math.hypot(x, y)), most = Math.max(...shows);
    J.forEach((_, i) => { if (shows[i] < 0.35 * most) J[i] = [0, 0]; });
    const size = J.reduce((m, [x, y]) => m + x * x + y * y, 0);
    if (size < 1e-9) break;
    // (J Jt + damping) w = e, then each angle moves by its share
    const damp = 0.02 * size;
    const a = J.reduce((m, j) => m + j[0] * j[0], damp), b = J.reduce((m, j) => m + j[0] * j[1], 0), d = J.reduce((m, j) => m + j[1] * j[1], damp);
    const det = a * d - b * b, w = [(d * e[0] - b * e[1]) / det, (a * e[1] - b * e[0]) / det];
    let moved = false;
    for (let share = 1; share > 0.05 && !moved; share /= 2) {
      const next = { ...q };
      g.keys.forEach((k, i) => {
        const [lo, hi] = LIMITS[k === "trunk" ? k : k.slice(1)];
        const turnBy = Math.max(-25, Math.min(25, (J[i][0] * w[0] + J[i][1] * w[1]) * share));
        next[k] = Math.min(hi, Math.max(lo, p0(q, k) + turnBy));
      });
      const m = miss(next);
      if (m < best - 1e-3) { q = next; best = m; moved = true; }
    }
    if (!moved) break;
  }
  return g.keys.reduce((p, k) => setJoint(p, k, q[k]), pose);
}
