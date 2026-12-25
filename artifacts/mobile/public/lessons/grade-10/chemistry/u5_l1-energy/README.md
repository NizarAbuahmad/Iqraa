# مختبر طاقة التفاعلات — interactive energy lab

Grade 10 · Chemistry · Semester 2 · Unit 5 · Lesson 1 (`u5_l1`, «تغيرات الطاقة في التفاعلات الكيميائية»).

An Arabic, right-to-left lab with four stages, plain canvas and WebAudio, no libraries:

1. **جرّب بنفسك** — four mixing experiments from the student book (NH4Cl dissolving, Mg + HCl, HCl + NaOH,
   NaHCO3 + HCl). A thermometer rises or falls, the beaker glows warm or cold, arrows show energy leaving or entering.
2. **طارد وماصّ** — an enthalpy diagram: `ΔH = H(products) - H(reactants)`; its sign, and the surroundings' temperature.
3. **طاقة تغيّر حالة الماء** — fusion, evaporation, freezing, condensation with the book's molar values
   (+6.01, +40.7, -6.01, -40.7 kJ/mol), a particle view, and total energy for n mol.
4. **اختبر نفسك** — six questions, one numeric one generated fresh each time.

Served at `/lessons/grade-10/chemistry/u5_l1-energy/`. Files: `index.html`, `app.js`, `thumb.jpg` (1200x630).

## Sound
Same engine as the wave lab: generative music, effects (fizz for bubbling reactions, a tone whose pitch follows the
thermometer, rising/falling sweeps), correct/wrong tones, with no voice-over (removed 2026-12-21; the stage text is written only).
Toggles: «الموسيقى», «المؤثرات». Audio starts only after «ابدأ».

## Content to confirm before students see it
- **Directions** of temperature change come from the book (pp.47-48). The **temperatures drawn** (25 -> 17, 39, 34, 19 C)
  and the kJ size in stage 2 are illustrative; the screen says so.
- Water values are from the book's figure on p.51; the n-mol total is simply n x value.
- Bond energy, Hess's law and `q = mc dT` belong to later lessons (`u5_l2`, `u5_l3`) and are deliberately absent.
