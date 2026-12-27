# فتح القسطنطينية — playable siege game

Grade 10 · History · Semester 1 · Unit 2 · Lesson 2 (`u2_l2`, «فتحُ القسطنطينيّةِ (إسطنبولَ)»).

An Arabic, right-to-left game where the student is Sultan Mehmed II. Plain canvas and WebAudio, no libraries, no voice-over.

1. **لماذا القسطنطينية؟** — pick the book's three goals of the conquest from five options; each correct goal draws an arrow on the map.
2. **الاستعداد** — pick the book's three preparations (Rumeli fortress, army and fleet, treaties) from five options; each appears on the map.
3. **الحصار** — choose how the fleet meets the chain on the Golden Horn (direct attack fails, going round it is the book's way),
   then move a 54-day slider; on day 54 the city falls and is renamed إسلامبول / إسطنبول.
4. **النتائج** — sort eight consequences into «داخل الدولة العثمانية» and «في العالم».
5. **اختبر نفسك** — six questions from the lesson.

The map is drawn in canvas with animation: moving waves, sailing ships, a cannon that fires at the walls (flash, smoke, stone, dust),
marching soldiers, defenders, the sultan on a hill with a banner, cracks that grow in the wall, a day-to-night tint over the 54 days,
and a banner and title card when the city falls.

Served at `/lessons/grade-10/history/u2_l2-constantinople/`. Files: `index.html`, `app.js`, `thumb.jpg` (1200x630).

## Sound
Music and effects only (drum pulse during the siege, cannon, chain, fanfare). Toggles: «الموسيقى», «المؤثرات». Audio starts only after «ابدأ». No speechSynthesis code.

## Content to confirm before students see it
- **From the book (student book S1, pp.43-48):** conquest in 1453 by Mehmed II after a 54-day siege, Constantine Palaiologos,
  Bayezid I's earlier siege, the three goals, the three preparations, the fleet getting round the chain, the new name, the consequences.
- **Illustrative, and the screen says so:** the map is schematic; the failed frontal attack on the chain and the day-by-day pace inside the 54 days.
- The book text is OCR; check the Hijri year and wall figures were left out on purpose.
