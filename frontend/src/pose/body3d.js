// =============================================================================
// body3d.js — the 3D points of the body model for one pose (the same joint
// angles as mannequin.js), for the 3D view (components/Body3D.jsx). No React,
// no three.js: plain maths, so it can be tested against the flat drawing.
//
// Axes: x = towards the person's LEFT, y = up, z = forward (where they face).
// Same lengths and angle meanings as mannequin.js: seen from the front or the
// side, every arm and leg points exactly where the flat figure draws it.
// Adds what the flat figure can't show: wrists, fingers and feet in 3D.
// =============================================================================

import { LIMITS } from "./mannequin.js";

const UA = 62, FA = 58, TH = 92, SH = 92, TRUNK = 116, FOOT = 34;
const PALM = 16, PHAL = [8, 6, 5]; // hand: palm, then finger bones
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
// a unit vector at right angles to d, preferring `ref` (fallback when d lies along ref)
const across = (d, ref, alt) => (len(cross(d, ref)) > 0.2 ? unit(cross(d, ref)) : unit(cross(d, alt)));

export function skeleton3d(pose) {
  const T = p0(pose, "trunk");
  const up = lean(T);
  const out = { bones: [], joints: {} }; // bones: [from, to, thickness]; joints: name -> point
  const bone = (a, b, r) => out.bones.push([a, b, r]);
  const joint = (name, p) => (out.joints[name] = p);

  const hips = { r: v(-18, 0, 0), l: v(18, 0, 0) };
  const sh = { r: up(v(-32, TRUNK, 0)), l: up(v(32, TRUNK, 0)) };
  const neck = up(v(0, TRUNK + 14, 0)), head = up(v(0, TRUNK + 42, 0));
  joint("trunk", up(v(0, TRUNK * 0.55, 0)));
  joint("head", head);

  for (const [s, sign] of [["r", -1], ["l", 1]]) {
    // arm: shoulder -> elbow -> wrist -> hand, turned with the trunk
    const a = p0(pose, `${s}ShoulderAbd`), f = p0(pose, `${s}Shoulder`);
    const elbow = add(sh[s], up(dir(a, f, sign)), UA);
    const fa = up(dir(a, f + p0(pose, `${s}Elbow`), sign));
    const wrist = add(elbow, fa, FA);
    // wrist bend: towards the palm side (+), here "forward" for a hanging arm
    const palmSide = across(fa, X, FWD);
    const hand = turn(fa, palmSide, p0(pose, `${s}Wrist`));
    const width = across(hand, palmSide, X); // across the knuckles
    const knuckles = add(wrist, hand, PALM);
    bone(sh[s], elbow, 7); bone(elbow, wrist, 6); bone(wrist, knuckles, 4.5);
    joint(`${s}Shoulder`, sh[s]); joint(`${s}Elbow`, elbow); joint(`${s}Wrist`, wrist); joint(`${s}Fingers`, knuckles);
    const curl = p0(pose, `${s}Fingers`);
    const towardPalm = turn(palmSide, fa, -p0(pose, `${s}Wrist`)); // palm side of the bent hand: where fingers curl to
    for (const k of [-1.5, -0.5, 0.5, 1.5]) {
      let at = add(knuckles, width, k * 3.2), d = hand;
      PHAL.forEach((l, i) => {
        d = turn(hand, towardPalm, Math.min(170, curl * [1, 2.1, 2.8][i])); // each bone bends a little more
        const next = add(at, d, l);
        bone(at, next, 1.6);
        at = next;
      });
    }
    // thumb: from the side of the palm, out and towards the palm side
    const tBase = add(add(wrist, hand, 4), width, -sign * 5);
    const tDir = unit(add(add(hand, width, -sign * 0.8), palmSide, 0.5 + curl / 120));
    bone(tBase, add(tBase, tDir, 11), 2);

    // leg: hip -> knee -> ankle -> toes
    const la = p0(pose, `${s}HipAbd`), h = p0(pose, `${s}Hip`);
    // like the flat side figure: the hip angle is measured from the trunk, so a lean turns the legs too
    const knee = add(hips[s], up(dir(la, h, sign)), TH);
    const shin = up(dir(la, h - p0(pose, `${s}Knee`), sign));
    const ankle = add(knee, shin, SH);
    // the foot: at a right angle to the shin, pointing forward, turned by the ankle
    const foot0 = across(shin, X, FWD);
    const foot = turn(foot0, v(-shin.x, -shin.y, -shin.z), p0(pose, `${s}Ankle`));
    const toes = add(ankle, foot, FOOT), heel = add(ankle, foot, -8);
    bone(hips[s], knee, 9); bone(knee, ankle, 7.5); bone(heel, toes, 5);
    joint(`${s}Hip`, hips[s]); joint(`${s}Knee`, knee); joint(`${s}Ankle`, ankle); joint(`${s}Toes`, toes); joint(`${s}Heel`, heel);
  }
  bone(v(0, 0, 0), up(v(0, TRUNK, 0)), 17); // spine / torso
  bone(sh.r, sh.l, 8); bone(hips.r, hips.l, 10); bone(up(v(0, TRUNK, 0)), neck, 5);

  // stand on the floor (y = 0): the lowest heel or toe touches it
  const low = Math.min(...["rHeel", "rToes", "lHeel", "lToes"].map((k) => out.joints[k].y));
  const drop = (p) => v(p.x, p.y - low, p.z);
  out.bones = out.bones.map(([a, b, r]) => [drop(a), drop(b), r]);
  out.joints = Object.fromEntries(Object.entries(out.joints).map(([k, p]) => [k, drop(p)]));
  return out;
}

// The pose key a tap on a joint changes (Fingers: the knuckles; Toes: the ankle)
export const KEY_OF = (joint) => (joint.endsWith("Toes") || joint.endsWith("Heel") ? `${joint[0]}Ankle` : joint === "head" ? "trunk" : joint);

export { sub, unit };
