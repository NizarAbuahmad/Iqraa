# نجمة من السماء — a playable story

Grade 1 · Arabic · Semester 2 · Unit 8 · Lesson 3 (`u8_l3`, student book pp. 79–84).

The book's story, line for line (pp. 80–81), read aloud while each word lights up.
After every line it stops and asks the class to count, guess, call out or act, and
waits for the teacher's tap. Then the class helps Sharif up the ladder, and answers
four questions from the book's exercises (pp. 83–84). About two minutes of
narration in all; how long it takes is up to the class.

Served at `/lessons/grade-1/arabic/s2-u8_l3-star/` and opened from the lesson page
and the Library (`services/lessonPages.ts`).

| File | What |
| --- | --- |
| `index.html` | Page and styles. |
| `app.js` | Playing, highlighting and input. Without sound it shows the same lines on a timer. |
| `story.js` | The text, the prompts and the questions. `book` / `from` give the page. |
| `art.js` | The drawings, all made here. They are not the book's pictures. |
| `times.js` | When each word starts in its clip (from the voice service, scaled for the slowing). |
| `audio/` | One clip per line: ElevenLabs, voice «Mahmoud - Arabic Teacher», slowed to 85%. |
| `naskh-*.woff2` | Noto Naskh Arabic, licence in `OFL.txt`. |

Changing a line means a new clip and new times; `services/__tests__/lessonPages.test.ts`
checks the text, the clips and the answers.

The prompts without a `from` page are ours. Not yet tried with a Grade 1 child.
