# مختبر الموجات — interactive wave lab

Grade 10 · Physics · Semester 2 · Unit 6 · Lesson 1 (`u6_l1`, «الموجات وصفاتها»).

An Arabic, right-to-left lab with five stages, plain canvas and WebAudio, no libraries:

1. **الطاقة لا المادة** — a water tank: the wave front reaches a cork (which only bobs) and a boat (which then rocks).
2. **صفات الموجة** — amplitude, wavelength, frequency, period; live `T = 1/f`, `λ = v/f`, `λ × f = v`; two graphs
   (displacement–position and displacement–time).
3. **مستعرضة وطولية** — the two wave types side by side, with compression and rarefaction labelled.
4. **الصوت** — a longitudinal wave in air, water or vacuum, with a real tone at the chosen frequency.
5. **اختبر نفسك** — six questions, three of them numeric and generated fresh each time.

Served as a static page at `/lessons/grade-10/physics/u6_l1-waves/` by the web build (everything in `public/` is
copied into `dist/`).

| File | What |
| --- | --- |
| `index.html` | Page, styles and DOM. |
| `app.js` | Simulation, drawing, audio engine, voice, quiz. |
| `thumb.jpg` | 1200×630 preview. |

## Sound

- **Music** — a generative ambient pad and sparse bell notes (WebAudio). Toggle «الموسيقى».
- **Effects** — slider blips, a water swell that follows the wave frequency (stages 1-2), correct/wrong tones,
  and the stage-4 tone (pitch = the frequency slider, silent in vacuum, muffled in water). Toggle «المؤثرات».
- **Voice** — the browser's own Arabic speech voice reads each stage's text. Toggle «المعلّق». If the device has
  no Arabic voice the page says so and the written text carries the same content. Audio starts only after the
  «ابدأ» tap (browser autoplay rules).

A recorded human-sounding voice would need `.mp3` files shipped in this folder and a small change to `speak()`.

## Content to confirm before students see it

- Speed of sound is taken as **340 m/s in air and 1500 m/s in water** (rounded). Check the NCCD book's values.
- Stage 1 shows the cork moving only up and down, as the book's introductory experiment does. Real water waves move
  particles in small circles.
- Quiz answers are computed in code from the same numbers shown in the question; the three conceptual questions
  are fixed text.
- Fonts (IBM Plex Sans Arabic) load from Google Fonts and fall back to the system Arabic font offline.
