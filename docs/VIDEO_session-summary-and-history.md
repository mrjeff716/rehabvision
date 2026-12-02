# RehabVision: Session summary, session history and calmer voice coaching

## Part 1: What was built (detailed explanation)

RehabVision is a home-rehabilitation web app. A physiotherapist prescribes an
exercise (for example "heel slide, left knee, from 0° to 90°, 10 reps"), and the
patient does it in front of their phone or laptop camera. Google's MediaPipe
Pose Landmarker runs **inside the browser**, finds the body's joints many times
per second, measures the joint angle, counts reps and coaches the patient out
loud in one of 8 languages. No video ever leaves the device: only the numbers
are saved.

This update adds three things.

### 1. A session summary screen after "Finish session"

Before, finishing an exercise only showed a short pop-up message. Now the
patient gets a full results screen:

- **Good reps**: how many reps reached the physiotherapist's target, for
  example "5/8". The card is green when 80% or more were good, amber from 50%,
  and red below that (the same colours the physiotherapist sees).
- **Best angle**: the furthest the joint moved towards the target, shown next
  to the target ("97°, target 90°"). It works for both kinds of exercise:
  bending (bigger is better) and straightening (smaller is better).
- **Average angle** over every rep, the **time** the set took, and reps done
  compared with reps planned ("8 of 10 planned reps").
- A short, encouraging message that matches the result, always reminding the
  patient to move only as far as feels safe.
- **A bar chart with one bar per rep**: teal bars reached the target, amber
  bars fell short, and a dashed line marks the target angle.
- A status line confirming the session is saved and visible to the
  physiotherapist, or, without internet, that it is stored on the phone and
  will be sent automatically later.
- Underneath, the existing **pain score (0–10) and "did anything go wrong?"**
  report, so the patient finishes everything on one screen.

### 2. Session history on the patient's home page

A new "My session history" section shows every past session, newest first:

- Three overview tiles: **total sessions**, **sessions this week**, and the
  **share of good reps** across all sessions.
- One card per session with the exercise name, date and time, side (left or
  right), good reps, best angle against the target, the pain score, and the
  patient's note if they wrote one.
- "See every rep" opens the average angle, time, and the same per-rep bar
  chart as the summary screen.
- "Show older sessions" loads 20 more at a time, so the page stays fast.

All the figures come from the reps the pose model measured and the app's own
rep counter. The server calculates the totals itself rather than trusting the
browser, and checks every value it is sent.

### 3. Calmer voice coaching

When something is wrong, for example the patient is too close and the camera
can't see the whole limb ("step back so I can see all of you"), or they bend
past the safe limit, the coach used to repeat the warning every 2.5 seconds
for as long as the problem lasted. Now:

- Each warning is spoken **at most once every 7.5 seconds**, however long the
  problem lasts. The written warning stays on screen the whole time.
- Different messages still keep a 2.5-second gap, so they never talk over
  each other.
- Rep feedback ("excellent", "try to go a little further") still comes right
  after each rep, and "you finished all your reps" is always spoken.

### Built to the project's standards

- Every new piece of text is in all 8 app languages: English, French, Arabic,
  Western Armenian, Spanish, German, Italian and Turkish.
- Arabic is laid out right-to-left. Charts and angles still read
  left-to-right, so the numbers stay correct.
- The bars only grow on screen when the device's "reduce motion" setting is off.
- Works on phones and desktops.
- New automated tests cover the statistics, the history paging, the server's
  input checks, the translations and the 5-second voice rule.

---

## Part 2: Video generation prompt (8 seconds)

> Paste this into a text-to-video model. It is one continuous 8-second shot.
> On-screen text is limited to a few short numbers, because video models often
> render long text badly. Add captions in editing if needed.

**Prompt:**

An 8-second, single continuous shot in a bright, calm living room with soft
morning daylight. A person in comfortable sportswear lies on a yoga mat and
slowly slides one heel towards them, bending the knee. A smartphone on a small
stand faces them. The camera glides slowly from the person to a close-up of the
phone screen. On screen, a thin glowing green skeleton follows the person's leg
in the live camera image, and a large number counts up from "45°" to "90°".
Halfway through, the screen softly changes to a clean results card: four
rounded tiles fade in showing "5/8", "97°", "84°" and "0:56", and a row of
eight rounded bars grows upward one by one. Teal bars rise above a dashed
line, and amber bars stop just below it. A small teal checkmark appears. The
shot ends on the person smiling at the phone.

**Style:** Clean, warm, modern health-tech look. Colour palette of deep petrol
blue, cedar teal, soft mint and a touch of sunlit amber on a light misty
background. Smooth, slow camera move, shallow depth of field, gentle UI motion.
Calm, uplifting soft music.

**Avoid:** medical gore, hospital settings, distressed or injured-looking
people, cluttered screens, long on-screen text, real brand logos, and any
recognisable real person.
