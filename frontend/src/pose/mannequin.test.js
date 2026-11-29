// Tests for the body model physios pose (mannequin.js) and the movement list
// shared with the backend. Run: node --test src/pose/
import { test } from "node:test";
import assert from "node:assert/strict";
import { NEUTRAL, figure, handles, angleFromDrag, detectMovement, nudge, between } from "./mannequin.js";
import { MOVEMENTS, registerCustomExercises, measureAngle, landmarksFor } from "./angles.js";
import { MOVEMENTS as BACKEND } from "../../../backend/src/data/movements.js";

// Dragging a handle to where the figure drew it must give back the same angle
function roundTrip(view, side, pose) {
  const fig = figure(pose, view, side);
  for (const h of handles(view, side)) {
    const pts = fig.limbs[h.limb];
    assert.equal(angleFromDrag(pose, view, h, pts[h.pivot], pts[h.tip]), Math.round(pose[h.key]), `${view} ${h.key}`);
  }
}

test("front view: drawing and dragging agree (arms and legs out to the side)", () => {
  roundTrip("front", "r", { ...NEUTRAL, rShoulder: 90, lShoulder: 30, rHip: 25, lHip: 10 });
});

test("side view: drawing and dragging agree, including elbow and knee bends", () => {
  roundTrip("side", "r", { ...NEUTRAL, rShoulder: 70, rElbow: 45, rHip: 60, rKnee: 90 });
  roundTrip("side", "l", { ...NEUTRAL, lShoulder: -30, lElbow: 100, lHip: -20, lKnee: 30 });
});

test("joints stay within what they can do", () => {
  const h = handles("front", "r").find((x) => x.key === "rHip");
  const fig = figure(NEUTRAL, "front", "r");
  // dragging the right leg far inwards / up is clamped to 0–60°
  assert.equal(angleFromDrag(NEUTRAL, "front", h, fig.limbs.rLeg[0], { x: 400, y: 208 }), 0);
  assert.equal(nudge({ ...NEUTRAL, rKnee: 148 }, "side", "rKnee", 5).rKnee, 150);
});

test("recording -> movement: the joint that moved most, with its side and angles", () => {
  assert.deepEqual(
    detectMovement({ view: "side", side: "r", start: NEUTRAL, end: { ...NEUTRAL, rKnee: 90, rHip: 5 } }),
    { movement: "knee_flexion", side: "right", startAngle: 0, endAngle: 90 });
  assert.deepEqual(
    detectMovement({ view: "front", start: NEUTRAL, end: { ...NEUTRAL, lShoulder: 120 } }),
    { movement: "shoulder_elevation", side: "left", startAngle: 0, endAngle: 120 });
  assert.deepEqual(
    detectMovement({ view: "front", start: NEUTRAL, end: { ...NEUTRAL, rHip: 35 } }),
    { movement: "hip_abduction", side: "right", startAngle: 0, endAngle: 35 });
  // hip extension: the camera measures the size of the angle
  assert.deepEqual(
    detectMovement({ view: "side", side: "l", start: NEUTRAL, end: { ...NEUTRAL, lHip: -20 } }),
    { movement: "hip_flexion_extension", side: "left", startAngle: 0, endAngle: 20 });
  // sitting knee straightening: angle goes down
  assert.deepEqual(
    detectMovement({ view: "side", side: "r", start: { ...NEUTRAL, rHip: 90, rKnee: 90 }, end: { ...NEUTRAL, rHip: 90, rKnee: 0 } }),
    { movement: "knee_flexion", side: "right", startAngle: 90, endAngle: 0 });
  assert.equal(detectMovement({ view: "side", side: "r", start: NEUTRAL, end: { ...NEUTRAL, rElbow: 6 } }), null);
});

test("playback eases from start to end", () => {
  const end = { ...NEUTRAL, rKnee: 90 };
  assert.equal(between(NEUTRAL, end, 0).rKnee, 0);
  assert.equal(between(NEUTRAL, end, 0.5).rKnee, 45);
  assert.equal(between(NEUTRAL, end, 1).rKnee, 90);
});

test("movement list matches the backend's (keys, landmark IDs, maths)", () => {
  assert.deepEqual(Object.keys(MOVEMENTS).sort(), Object.keys(BACKEND).sort());
  for (const [k, m] of Object.entries(MOVEMENTS)) {
    assert.deepEqual(m.ids, BACKEND[k].ids, k);
    assert.equal(m.measure, BACKEND[k].measure, k);
  }
});

test("a physio-made exercise is measured through its movement", () => {
  registerCustomExercises([{ id: "custom:" + "e".repeat(24), movement: "knee_flexion" }]);
  const id = "custom:" + "e".repeat(24);
  assert.deepEqual(landmarksFor(id, "right"), [24, 26, 28]);
  const w = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  w[24] = { x: 0, y: -1, z: 0 }; w[26] = { x: 0, y: 0, z: 0 }; w[28] = { x: 1, y: 0, z: 0 };
  assert.ok(Math.abs(measureAngle(id, "right", w) - 90) < 0.5);
});

test("custom-exercise text exists in all 8 languages with the same keys", async () => {
  const { CUSTOM } = await import("../i18n/custom.js");
  const keys = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, p + k + ".") : [p + k]));
  const ref = keys(CUSTOM.en).sort();
  assert.deepEqual(Object.keys(CUSTOM).sort(), ["ar", "de", "en", "es", "fr", "hyw", "it", "tr"]);
  for (const lang of Object.keys(CUSTOM)) assert.deepEqual(keys(CUSTOM[lang]).sort(), ref, lang);
  for (const m of Object.keys(MOVEMENTS)) assert.ok(CUSTOM.en[`cxMove_${m}`], `label for movement ${m}`);
});

test("admin page text exists in all 8 languages with the same keys", async () => {
  const { ADMIN } = await import("../i18n/admin.js");
  const keys = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, p + k + ".") : [p + k]));
  const ref = keys(ADMIN.en).sort();
  assert.deepEqual(Object.keys(ADMIN).sort(), ["ar", "de", "en", "es", "fr", "hyw", "it", "tr"]);
  for (const lang of Object.keys(ADMIN)) assert.deepEqual(keys(ADMIN[lang]).sort(), ref, lang);
});
