// =============================================================================
// sampleData.js — the made-up patients in the demo (/demo). Nobody real:
// names and emails are invented (@demo.rehabvision.org is not a real inbox).
// Each has a plan built from the catalog's recommended angles, and sessions
// over the last days, so the "needs attention" list, the session tables and
// the patient view all have something to show.
// =============================================================================

const DAY = 24 * 3600 * 1000

// Recommended angles from the catalog (backend JSON recommended_angles_deg),
// with fallbacks so the demo still works with an older server.
function plan(catalog, exerciseId, side, reps, stop, fallback) {
  const rec = catalog?.exercises?.find((e) => e.id === exerciseId)?.recommended_angles_deg
  const [startAngle, targetAngle, permittedMin, permittedMax] = rec
    ? [rec.start, rec.target, rec.permitted_min, rec.permitted_max]
    : fallback
  return { exerciseId, side, startAngle, targetAngle, permittedMin, permittedMax, reps, stopCriteria: stop, clinicalClearance: true }
}

const ids = {
  lina: '00000000000000000000d001', karim: '00000000000000000000d002', maria: '00000000000000000000d003',
}

export function samplePatients(catalog) {
  const withIds = (list, prefix) => list.map((a, i) => ({ _id: `${prefix}${String(i).padStart(4, '0')}`, ...a }))
  const created = new Date(Date.now() - 21 * DAY).toISOString()
  return [
    {
      _id: ids.lina, name: 'Lina Haddad', email: 'lina@demo.rehabvision.org', createdAt: created,
      exercises: withIds([
        plan(catalog, 'supine_heel_slide', 'right', 10, 'Sharp pain or swelling in the knee', [15, 90, 0, 90]),
        plan(catalog, 'seated_knee_extension', 'right', 10, 'Sharp pain or the knee giving way', [90, 15, 0, 100]),
        plan(catalog, 'supine_straight_leg_raise', 'right', 8, 'Pain in the lower back or knee', [10, 45, 0, 45]),
      ], '000000000000000000e1'),
    },
    {
      _id: ids.karim, name: 'Karim Nassar', email: 'karim@demo.rehabvision.org', createdAt: created,
      exercises: withIds([
        plan(catalog, 'standing_shoulder_forward_flexion', 'left', 10, 'Sharp pain or pins and needles in the arm', [10, 90, 0, 90]),
        plan(catalog, 'standing_shoulder_scaption', 'left', 10, 'Sharp pain at the top of the shoulder', [10, 90, 0, 90]),
      ], '000000000000000000e2'),
    },
    {
      _id: ids.maria, name: 'Maria Sarkis', email: 'maria@demo.rehabvision.org', createdAt: created,
      exercises: withIds([
        plan(catalog, 'sit_to_stand', 'right', 8, 'Dizziness or pain in the hip', [90, 15, 0, 100]),
        plan(catalog, 'standing_hip_abduction', 'right', 10, 'Pain in the groin or hip', [10, 30, 0, 30]),
      ], '000000000000000000e3'),
    },
  ]
}

// reps: [peak angles]; reached = within 80% of the way to the target
function session(n, patient, exerciseId, side, start, target, peaks, daysAgo, extra = {}) {
  const t0 = Date.now() - daysAgo * DAY
  const reps = peaks.map((peakAngle, i) => ({
    peakAngle, reachedTarget: Math.abs(peakAngle - start) >= 0.8 * Math.abs(target - start), t: t0 + i * 6000,
  }))
  return {
    _id: `00000000000000000000f${String(n).padStart(3, '0')}`, patient, exerciseId, side,
    plan: { startAngle: start, targetAngle: target, permittedMin: Math.min(start, target), permittedMax: Math.max(start, target), reps: peaks.length },
    reps, totalReps: reps.length, goodReps: reps.filter((r) => r.reachedTarget).length,
    performedAt: new Date(t0).toISOString(), ...extra,
  }
}

export function sampleSessions() {
  return [
    // Lina: doing well, every day
    session(1, ids.lina, 'supine_heel_slide', 'right', 15, 90, [78, 82, 85, 88, 84, 87, 90, 86, 89, 88], 6, { painScore: 3 }),
    session(2, ids.lina, 'supine_heel_slide', 'right', 15, 90, [84, 88, 90, 87, 91, 89, 88, 90, 92, 90], 4, { painScore: 2 }),
    session(3, ids.lina, 'seated_knee_extension', 'right', 90, 15, [28, 24, 22, 20, 21, 19, 18, 20, 17, 18], 3, { painScore: 2 }),
    session(4, ids.lina, 'supine_heel_slide', 'right', 15, 90, [88, 91, 90, 92, 93, 90, 91, 92, 90, 94], 1, { painScore: 1 }),
    // Karim: few sessions, short reps, high pain -> needs attention
    session(5, ids.karim, 'standing_shoulder_forward_flexion', 'left', 10, 90, [52, 58, 61, 55, 60, 57, 63, 59, 54, 56], 5, { painScore: 6 }),
    session(6, ids.karim, 'standing_shoulder_forward_flexion', 'left', 10, 90, [60, 66, 72, 64, 70, 68], 2, { painScore: 7, incident: 'Sharp pain at the front of the shoulder on rep 6' }),
    // Maria: one session ten days ago -> none this week
    session(7, ids.maria, 'sit_to_stand', 'right', 90, 15, [22, 18, 20, 16, 19, 17, 18, 20], 10, { painScore: 2 }),
  ]
}
