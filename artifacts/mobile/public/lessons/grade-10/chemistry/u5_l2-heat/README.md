# مختبر الحرارة النوعية — interactive specific-heat lab

Grade 10 · Chemistry · Semester 2 · Unit 5 · Lesson 2 (`u5_l2`, «الطاقة الممتصة والطاقة المنبعثة من المادة»).

An Arabic, right-to-left lab with four stages, plain canvas and WebAudio, no libraries:

1. **جرّب بنفسك** — the same energy is given to a chosen substance and to the same mass of water; two thermometers
   show how much each rises (`Δt = q / (s × m)`), and two tones climb at different speeds.
2. **المعادلة** — `q = s × m × Δt` with the book's three worked examples as presets (418 J, 337.5 J, -19 J); a negative
   `q` is shown as energy emitted.
3. **المسعر** — the book's experiment 2: a hot copper ball dropped into 100 g of water; the student reads `t3` and computes
   copper's specific heat, compared with the table (0.38). A heat-loss slider shows why the measured value comes out lower.
4. **اختبر نفسك** — six questions, four of them generated with fresh numbers.

Served at `/lessons/grade-10/chemistry/u5_l2-heat/`. Files: `index.html`, `app.js`, `thumb.jpg` (1200x630).

## Sound
Same engine as the other labs: generative music, effects, two thermal tones (substance and water) whose pitch follows each
thermometer, and a splash and sizzle when the ball drops. No voice-over (removed 2026-12-21; the stage text is written only).
Toggles: «الموسيقى», «المؤثرات». Audio starts only after «ابدأ».

## Content to confirm before students see it
- **From the book (student book S2, pp.54-61):** the specific heats (water 4.18, ethanol 2.44, aluminium 0.89, iron 0.45,
  copper 0.38, silver 0.24, gold 0.13 J/g·°C), the formula, and the three worked examples.
- **Illustrative, and the screen says so:** the masses, the energy given in stage 1, the ball's mass, the 100 °C start of
  the ball, and the heat-loss percentage in stage 3. `t3` is computed from a heat balance, not measured.
- Bond energy and Hess's law (`u5_l3`) are deliberately absent.
