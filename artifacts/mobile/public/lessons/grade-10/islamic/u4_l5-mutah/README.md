# معركة مؤتة — interactive film

Grade 10 · Islamic Education · Semester 1 · Unit 4 · Lesson 5 (`u4_l5`,
«الصحابي الجليل خالد بن الوليد رضي الله عنه»).

A six-minute Arabic, right-to-left 3D film: the road to Mu'tah, the banner
passing between the five commanders, Khalid's night plan, the withdrawal. Nobody
is drawn; troops are abstract markers and the banner is plain white.

Served as a static page at `/lessons/grade-10/islamic/u4_l5-mutah/` by the web
build (everything in `public/` is copied into `dist/`).

| File | What |
| --- | --- |
| `index.html` | Page, styles and DOM. |
| `app.js` | The film: shaders, scenes, audio, input. |
| `three.min.js` | Three.js r128, vendored so the page needs no CDN script (the app's CSP allows `script-src 'self'` only). |
| `thumb.jpg` | 1200×630 preview. |

Fonts (Amiri, IBM Plex Sans Arabic) still load from Google Fonts. Offline they
fall back to the system Arabic font.

**Not wired into the lesson screen yet.** To show it in the lesson, frame the
URL above (same origin; `public/_headers` has a `/lessons/*` rule that allows
that) or open it from the lesson shelf.

**Content to confirm before students see it:** the enemy-size figure is hedged
in the film (old sources say about 200,000, modern historians far fewer), and
the "returning group with dust" detail is attributed to "some narrations".
Check the lesson against the NCCD Grade 10 book with the subject lead.
