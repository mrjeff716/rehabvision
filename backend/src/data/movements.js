// =============================================================================
// movements.js — the movements the camera can measure reliably, as building
// blocks for physio-made (custom) exercises. A custom exercise stores only
// one of these keys plus its angles and text: it never contains code, so it is
// safe to create from the website.
//
// The website has the same list with the maths attached (frontend/src/pose/
// angles.js, MOVEMENTS); a test checks the two stay identical.
//   measure: 'flexion'      -> 180 − angle at the middle point (0° = straight)
//            'joint'        -> angle at the middle point (0° = arm at side)
//            'hipAbduction' -> thigh angle out from the pelvis (frontal plane)
//            'ankleDorsi' / 'anklePlantar' / 'heelRaise' / 'fingers' -> see angles.js
//   model:   'hand' = measured with the hand model instead of the body (pose) model
// =============================================================================

const HAND_IDS = [0, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19]

export const MOVEMENTS = {
  elbow_flexion: {
    joint: 'elbow', measure: 'flexion', view: 'side',
    ids: { left: [11, 13, 15], right: [12, 14, 16] },
    names: ['shoulder', 'elbow', 'wrist'],
  },
  shoulder_elevation: {
    joint: 'shoulder', measure: 'joint', view: 'front',
    ids: { left: [23, 11, 13], right: [24, 12, 14] },
    names: ['hip', 'shoulder', 'elbow'],
  },
  hip_flexion_extension: {
    joint: 'hip', measure: 'flexion', view: 'side',
    ids: { left: [11, 23, 25], right: [12, 24, 26] },
    names: ['shoulder', 'hip', 'knee'],
  },
  hip_abduction: {
    joint: 'hip', measure: 'hipAbduction', view: 'front',
    ids: { left: [11, 23, 25, 24], right: [12, 24, 26, 23] },
    names: ['shoulder', 'hip', 'knee', 'other_hip'],
  },
  knee_flexion: {
    joint: 'knee', measure: 'flexion', view: 'side',
    ids: { left: [23, 25, 27], right: [24, 26, 28] },
    names: ['hip', 'knee', 'ankle'],
  },
  // Ankle: shin (ankle -> knee) against the foot (heel -> toe tip); 90° apart = 0°
  ankle_dorsiflexion: {
    joint: 'ankle', measure: 'ankleDorsi', view: 'side',
    ids: { left: [25, 27, 29, 31], right: [26, 28, 30, 32] },
    names: ['knee', 'ankle', 'heel', 'foot_index'],
  },
  ankle_plantarflexion: {
    joint: 'ankle', measure: 'anklePlantar', view: 'side',
    ids: { left: [25, 27, 29, 31], right: [26, 28, 30, 32] },
    names: ['knee', 'ankle', 'heel', 'foot_index'],
  },
  // Heel raise: how far the foot tilts up from flat (heel above the toes)
  heel_raise: {
    joint: 'ankle', measure: 'heelRaise', view: 'side',
    ids: { left: [29, 31], right: [30, 32] },
    names: ['heel', 'foot_index'],
  },
  // Wrist bend up or down (either way): elbow -> wrist -> the pose model's index-finger point
  wrist_flexion_extension: {
    joint: 'wrist', measure: 'flexion', view: 'side',
    ids: { left: [13, 15, 19], right: [14, 16, 20] },
    names: ['elbow', 'wrist', 'index'],
  },
  // Fingers into a fist, measured with the HAND model (its 21 points, the same
  // for both hands): wrist, then MCP, PIP, DIP of the index to little finger
  finger_flexion: {
    joint: 'hand', measure: 'fingers', view: 'side', model: 'hand',
    ids: { left: HAND_IDS, right: HAND_IDS },
    names: ['wrist', ...['index_finger', 'middle_finger', 'ring_finger', 'pinky'].flatMap((f) => [`${f}_mcp`, `${f}_pip`, `${f}_dip`])],
  },
}

export const isMovement = (key) => typeof key === 'string' && Object.hasOwn(MOVEMENTS, key)
