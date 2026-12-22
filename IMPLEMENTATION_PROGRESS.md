# RehabVision 2.0 — implementation progress

Working file for the `rehabvision-2.0` branch. Contains no passwords, tokens or patient data.

## Baseline

- Branch `rehabvision-2.0`, isolated worktree, cut from `rehabvision/main` @ `2159ac6` (production remote, 5 commits ahead of
  local `main` @ `6b02173`: website redesign, recorded coach voice). No other branch had unmerged work; no stashes; main checkout was clean.
- Baseline checks before any change: backend 119/119, frontend 167/167, build OK, lint 0 errors (warnings only).
- `.env` files were deliberately NOT copied: the existing one may point at live services.

## Route and data map (before this work)

| Area | Where |
|---|---|
| Plan | `User.exercises` (max 50; plan limit 3/6/none). No schedule, sets, version or snapshot |
| Results | `Session` (one exercise, reps[], plan copy, pain, incident). No exercise name, no idempotency key |
| Attention list | `data/flags.js`, rolling 7 days, always expects 3 sessions |
| Custom exercises | `CustomExercise`, private to owner; edits change live plans |
| Media | `ExerciseResource` |
| Scheduler | hourly in-process timer (`data/paymentReminders.js`) |
| Demo | `/demo`: real pages on `frontend/src/demo/demoBackend.js` (a pretend server) |
| Public sandbox | `components/site/TherapistPreview.jsx` + `siteLogic.js` |
| Text | `frontend/src/i18n/*`, 8 languages |

## Root causes confirmed in code

1. **Raw exercise ID**: `nameOf(id) … ?? id` in patient and clinic pages; a patient only receives custom exercises still in the plan.
2. **12 recorded for 6 planned**: the coach kept counting after the prescribed number until "Finish" was pressed. There is no "sets" concept,
   so 6 was the total. "Reached" means 80% of the way from start to target (existing rule, unchanged), so 7 reached with an average of 78° is consistent.
3. **0/10 one minute after 8/10**: the pain form pre-selected 0, so an unanswered question was stored as "no pain".
4. **Duplicate results**: the offline queue re-posted without a key, so a lost reply created a second session.
5. **"Only N sessions"**: the rule expected 3 a week whether or not a schedule existed.
6. **Clearance**: the server does reject an unconfirmed exercise (tested). Only the feedback (reason, focus) was weak.
7. **0/0**: the current server refuses empty sessions, so that record predates the check. Display must handle it.

## Decisions

- `ProgramVersion` (append-only) is the authority for published plans; `User.exercises` stays as a mirror of the version in effect for old clients.
- Dates are civil dates (`YYYY-MM-DD`) in the program's documented time zone. Week = Monday–Sunday. "Rolling 7 days" is always labelled as such.
- Pure rules live in `shared/` and are byte-identical in backend and frontend (a test compares them), because the two deploy separately.
- Counting, scoring and safety maths in `pose/angles.js` are untouched.
