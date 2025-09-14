# Data Aura – UX User Flow

A simple, human‑readable walkthrough of the current user experience from launch to completion.

## 0) Launch
- Canvas loads in the background with a solid black three.js scene.
- An Intro Overlay appears centered.

Primary action:
- Begin → dismisses the intro and shows the Setup Wizard.

---

## 1) Setup Wizard (no scrolling)
A centered, frosted‑glass card with five small steps. Navigation is one clear action at a time.

- Step order:
  1. Time Compression
  2. GPS
  3. Trackers
  4. App telemetry
  5. Fitness

- Navigation:
  - Next advances to the next step; Back goes to the previous step.
  - Enter key = Next. Arrow Left/Right = Back/Next.
  - Reset to default returns all answers to their defaults.

- Progress affordances:
  - Subtle dot indicators and a thin progress bar at the top of the card.
  - No page scrollbars; content fits within the card.

### What each step asks and why it matters
- Time Compression
  - Control: single slider.
  - Meaning: “24 hours of activity compressed into your selected on‑screen time.”
  - Range: 30 seconds – 60 minutes; default ≈ 2 minutes.
  - Display: shows minutes; below 2 minutes it shows minutes + seconds (e.g., 1m 59s).

- GPS
  - Control: select (“Always”, “Only when navigating”, “Off”, “I don’t know”).
  - Effect: more GPS → more cyan pulses.

- Trackers
  - Controls: sites/apps per day (slider) + blocking level (select).
  - Effect: more usage/less blocking → more magenta tracker bars.

- App telemetry
  - Controls: apps opened per day (slider) + background refresh (select).
  - Effect: more opens/bg refresh → more violet haze signals.

- Fitness
  - Controls: wearable usage (select) + optional steps/day number.
  - Effect: steps generate pink ripples.
  - Note: the visualization spawns 1 fitness particle per 10 steps (e.g., 7000 steps → 700 particles), but your factual step count is still displayed in the summary.

Primary action on final step:
- Start Visualization → fades out the form and proceeds to generation.

---

## 2) Generating Overlay
- A brief overlay appears: “Generating your Data Aura…” with subtle pulsing dots.
- The previous scene is hidden during this transition to avoid visual overlap.

Duration: short; depends on reduced‑motion preference.

---

## 3) Visualization Scene
Fullscreen three.js scene with painterly particles and a minimal UI overlay.

- What you see:
  - Cyan pulses = GPS hops.
  - Magenta bars = browsing/app tracker activity.
  - Violet haze = app telemetry/ad calls.
  - Pink ripples = fitness steps.

- Timeline (bottom):
  - A thin multicolor progress bar showing the compressed “day” passing.
  - Visible only during visualization. It resets/hides when returning to settings or restarting.

- Quick Settings (top‑right gear):
  - Opens a small popup with:
    - Back to Settings → stops the visualization, hides timeline, and returns to the wizard.
    - Resume → closes the popup and continues.

---

## 4) Completion
When the scheduled events finish:
- The canvas subtly fades, then a Finished Overlay appears.
- The overlay shows a small summary:
  - Count of GPS/Tracker/Telemetry particles.
  - Your full steps/day (factual number), alongside the total rendered events.
  - The compressed duration (e.g., ~120s).

Actions:
- Restart → resets settings to defaults, hides overlays, returns to the Setup Wizard.
- Close → dismisses the overlay (you can still restart from the overlay or the settings).

---

## Important Behaviors (at a glance)
- No scrollbars in the Setup Wizard; inputs are compact and centered.
- “Back to Settings” or “Restart” hides the timeline and stops/cleans the current scene.
- Returning to settings prevents the old scene from flashing under the generation overlay.
- Default time compression ≈ 2 minutes for a full day; minimum 30 seconds via the slider.
- Fitness: 1 particle per 10 steps (visual pacing), but the summary displays your full steps.

---

## Shortcuts & Tips
- Enter = Next; Arrow Left/Right = Next/Back in the wizard.
- If the scene has completed, use Restart to begin a fresh run.

---

## Notes for Exhibitions / Demos
- Start at the Intro Overlay → Begin → answer the 5 quick steps → Start Visualization.
- Use the gear to jump back to settings for the next participant.
- The visual runs deterministically to the end; the finish overlay communicates closure and offers Restart.
