// =============================================================================
// mannequin.js — the maths behind the body model physios pose with the mouse.
// No React. A pose is a set of joint angles in degrees (0 = limb hanging
// straight down / joint straight), seen from the front or the side:
//   front view: rShoulder/lShoulder = arm out to the side, rHip/lHip = leg out
//   side view:  <s>Shoulder = arm forward (negative = back), <s>Elbow = bend,
//               <s>Hip = thigh forward (negative = back), <s>Knee = bend
// A recording is { view, side, start, end }. detectMovement() turns it into
// one of the camera's MOVEMENTS with start and end angles: that is how a
// recording becomes an exercise.
// =============================================================================

export const POSE_KEYS = ["rShoulder", "rElbow", "lShoulder", "lElbow", "rHip", "rKnee", "lHip", "lKnee"];
export const NEUTRAL = Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
// Drawing area: the figure is drawn in 0–300 × 0–420, with room around it so a
// fully raised arm (up to 120 units out or above the shoulder) stays visible.
export const VIEW = { x: -45, y: -45, w: 390, h: 465 };

const UA = 62, FA = 58, TH = 92, SH = 92; // segment lengths (upper arm, forearm, thigh, shank)
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const dir = (a, sign = 1) => ({ x: sign * Math.sin(rad(a)), y: Math.cos(rad(a)) }); // 0° = straight down
const add = (p, v, len) => ({ x: p.x + v.x * len, y: p.y + v.y * len });
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180; // to [-180, 180)

// Allowed range per joint, per view (what the joint can roughly do)
export const LIMITS = {
  front: { Shoulder: [0, 180], Hip: [0, 60] },
  side: { Shoulder: [-60, 180], Elbow: [0, 150], Hip: [-30, 130], Knee: [0, 150] },
};

// Points to draw. Front: the person faces you, so their right side is on your left.
// Side: facing right; only the chosen side's limbs move (the other side is drawn faded).
export function figure(pose, view, side = "r") {
  if (view === "front") {
    const limb = (shoulderOrHip, angle, sign, a, b) => {
      const mid = add(shoulderOrHip, dir(angle, sign), a);
      return [shoulderOrHip, mid, add(mid, dir(angle, sign), b)];
    };
    const rS = { x: 118, y: 92 }, lS = { x: 182, y: 92 }, rH = { x: 132, y: 208 }, lH = { x: 168, y: 208 };
    return {
      head: { x: 150, y: 50 }, neck: { x: 150, y: 74 },
      trunk: [rS, lS, lH, rH],
      limbs: {
        rArm: limb(rS, pose.rShoulder, -1, UA, FA), lArm: limb(lS, pose.lShoulder, 1, UA, FA),
        rLeg: limb(rH, pose.rHip, -1, TH, SH), lLeg: limb(lH, pose.lHip, 1, TH, SH),
      },
    };
  }
  const S = { x: 150, y: 92 }, H = { x: 150, y: 208 };
  const arm = (s) => { const e = add(S, dir(pose[`${s}Shoulder`]), UA); return [S, e, add(e, dir(pose[`${s}Shoulder`] + pose[`${s}Elbow`]), FA)]; };
  const leg = (s) => { const k = add(H, dir(pose[`${s}Hip`]), TH); return [H, k, add(k, dir(pose[`${s}Hip`] - pose[`${s}Knee`]), SH)]; };
  const other = side === "r" ? "l" : "r";
  return {
    head: { x: 156, y: 50 }, neck: { x: 152, y: 74 },
    trunk: [S, H],
    limbs: { arm: arm(side), leg: leg(side), armBack: arm(other), legBack: leg(other) },
  };
}

// Which handles can be dragged, and which joint angle each one sets.
// joint: the pose key; pivot: index of the point it rotates around; tip: the dragged point.
export function handles(view, side = "r") {
  if (view === "front") {
    return [
      { key: "rShoulder", limb: "rArm", pivot: 0, tip: 1, sign: -1 },
      { key: "lShoulder", limb: "lArm", pivot: 0, tip: 1, sign: 1 },
      { key: "rHip", limb: "rLeg", pivot: 0, tip: 1, sign: -1 },
      { key: "lHip", limb: "lLeg", pivot: 0, tip: 1, sign: 1 },
    ];
  }
  return [
    { key: `${side}Shoulder`, limb: "arm", pivot: 0, tip: 1 },
    { key: `${side}Elbow`, limb: "arm", pivot: 1, tip: 2, parent: `${side}Shoulder`, add: true },
    { key: `${side}Hip`, limb: "leg", pivot: 0, tip: 1 },
    { key: `${side}Knee`, limb: "leg", pivot: 1, tip: 2, parent: `${side}Hip`, add: false },
  ];
}

const jointName = (key) => key.slice(1); // "rShoulder" -> "Shoulder"

// The new angle for a joint when its handle is dragged to point p.
export function angleFromDrag(pose, view, h, pivot, p) {
  const theta = deg(Math.atan2(p.x - pivot.x, p.y - pivot.y)); // 0 = straight down, + towards +x
  const [lo, hi] = LIMITS[view][jointName(h.key)];
  if (view === "front") return Math.round(clamp(h.sign * theta, lo, hi));
  if (!h.parent) return Math.round(clamp(theta, lo, hi));
  // Elbow bends the forearm further forward; knee bends the shank backward
  const rel = h.add ? wrap(theta - pose[h.parent]) : wrap(pose[h.parent] - theta);
  return Math.round(clamp(rel, lo, hi));
}

// Keyboard: arrow keys nudge a joint by `step` degrees, within its limits.
export function nudge(pose, view, key, step) {
  const [lo, hi] = LIMITS[view][jointName(key)];
  return { ...pose, [key]: clamp(pose[key] + step, lo, hi) };
}

// Smooth playback between start and end (t from 0 to 1).
export function between(a, b, t) {
  const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // ease in-out
  return Object.fromEntries(POSE_KEYS.map((k) => [k, a[k] + (b[k] - a[k]) * e]));
}

// Turns a recording into a measurable movement: the joint that moved most
// (at least 10°), on which side, from what angle to what angle. The values are
// what the camera will measure, so hip and shoulder use their size (the camera
// can't tell forward from back). Returns null when nothing moved enough.
export function detectMovement({ view, side = "r", start, end }) {
  if (!start || !end) return null;
  const sides = view === "front" ? ["r", "l"] : [side];
  const candidates = [];
  for (const s of sides) {
    const c = (joint, movement, clinical = (v) => v) =>
      candidates.push({ movement, side: s === "r" ? "right" : "left", from: clinical(start[`${s}${joint}`]), to: clinical(end[`${s}${joint}`]) });
    if (view === "front") {
      c("Shoulder", "shoulder_elevation");
      c("Hip", "hip_abduction");
    } else {
      c("Shoulder", "shoulder_elevation", Math.abs);
      c("Elbow", "elbow_flexion");
      c("Hip", "hip_flexion_extension", Math.abs);
      c("Knee", "knee_flexion");
    }
  }
  const best = candidates.sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))[0];
  if (!best || Math.abs(best.to - best.from) < 10) return null;
  return { movement: best.movement, side: best.side, startAngle: Math.round(best.from), endAngle: Math.round(best.to) };
}
