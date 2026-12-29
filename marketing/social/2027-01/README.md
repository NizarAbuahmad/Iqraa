# Iqrra: daily posts, 26 to 31 December 2026 (and seven for January)

Each post teaches one thing a Jordanian teacher can use, then shows the screen in Iqrra that does it.
Copy: [`captions.md`](./captions.md). Post at 20:00 Amman.

| Date | Post | Format | In the app |
| --- | --- | --- | --- |
| Sat 26 Dec | Spot the mistake in an AI-style solution | Reel 0:28 | Skills corner |
| Sun 27 Dec | January school dates | Infographic | |
| Mon 28 Dec | 25 minutes less planning a week | Reel 0:28 (carousel `d28` kept as a spare) | Quiz tool |
| Tue 29 Dec | Jordan in PISA 2025, and what helps reading | Carousel ×5 | Reciprocal teaching activity |
| Wed 30 Dec | Predict, try, explain: vectors | Reel 0:18 | Science Lab |
| Thu 31 Dec | Four teaching trends for 2027 | Carousel ×6 | Skills corner, quiz, Lab, results board |
| Fri 1 Jan | Thanks to supplementary Tawjihi invigilators and markers (`j1`) | Reel 0:16 | |
| Sat 2 Jan | Exam-marking bingo (`j2`) | Image | |
| Sun 3 Jan | Homework that is hard to copy-paste (`p5`) | Carousel ×6 | |
| Mon 4 Jan | Last exam day: finish the sentence (`j4`) | Reel 0:20 | |
| Tue 5 Jan | Have you used AI at work? (`p4`) | Image + Story poll | |
| Wed 6 Jan | 20 minutes that make 24 January easier (`j6`) | Carousel ×5 | Quiz tool |
| Thu 7 Jan | Practised with ChatGPT, then lost it (`p2`) | Carousel ×5 | |

This replaces the 28 to 31 December rows of [`../2026-12`](../2026-12/README.md). Colours and type follow
the live app and iqrra.com (indigo, coral, cream, IBM Plex Sans Arabic).

## Screens

Every phone screen is the real app, built from this repository in demo mode with a made-up teacher and class.
The questions visible in the images were solved by hand and are correct. The results screen shows an invented class
and says so on the slide.

## Sources

Checked on 25 Dec 2026 through search summaries, because most of these sites could not be opened from the build
machine. Only the PNAS abstract was read directly (Crossref). Open the page before reusing a number elsewhere.

| Post | Claim | Source |
| --- | --- | --- |
| 26, 31 Dec | PISA 2029 assesses Media and AI Literacy | [OECD](https://www.oecd.org/en/about/projects/pisa-2029-media-and-artificial-intelligence-literacy.html) |
| 27 Dec | Exams end 4 Jan, break 5–23 Jan, Semester 2 starts 24 Jan | [Petra, 30 Jun 2026](https://petra.gov.jo/ar/news/2027-7) |
| 28 Dec | 81.5 vs 56.2 min a week, no evidence of a quality difference (ChatGPT plus a guide, not Iqrra) | [NFER](https://www.nfer.ac.uk/publications/chatgpt-in-lesson-preparation-a-teacher-choices-trial/) |
| 29 Dec | Science 375→407, maths 361→388, reading 342→363; 26% at Level 2+ in reading | [NCHRD](https://nchrd.gov.jo/News_PISA_2025.aspx) |
| 29 Dec | Reading comprehension strategies: +7 months on average, 184 studies | [EEF](https://educationendowmentfoundation.org.uk/education-evidence/teaching-learning-toolkit/reading-comprehension-strategies) |
| 31 Dec | Practice testing is one of two high-utility techniques out of ten | [Dunlosky et al., 2013](https://www.psychologicalscience.org/publications/journals/pspi/learning-techniques.html) |
| `p2` | +48% in practice, −17% without the tool | [PNAS](https://doi.org/10.1073/pnas.2422633122) |
| `p4` | UAE and Singapore about 75%, OECD 36%, France under 20% | [OECD TALIS 2024](https://www.oecd.org/en/publications/results-from-talis-2024_90df6235-en/full-report/teaching-for-today-s-world_eefb146b.html) |
| `p5` | 62% use AI for homework, 67% say it harms critical thinking (US) | [RAND](https://www.rand.org/pubs/research_reports/RRA4742-1.html) |

For `j1`, checked on 29 Dec 2026 through search summaries only: 17,000+ invigilators, supervisors and hall heads, 9,000+ markers, exam 29 Dec to 18 Jan ([Petra](https://petra.gov.jo/ar/news/%D8%A7%D9%84%D8%AA%D8%B1%D8%A8%D9%8A%D8%A9-%D8%AA%D8%B9%D9%84%D9%86-%D8%AC%D8%A7%D9%87%D8%B2%D9%8A%D8%AA%D9%87%D8%A7-%D9%84%D8%B9%D9%82%D8%AF-%D8%A7%D9%84%D8%A7%D9%85%D8%AA%D8%AD%D8%A7%D9%86-%D8%A7%D9%84%D8%AA%D9%83%D9%85%D9%8A%D9%84%D9%8A-%D9%84%D9%84%D8%B9%D8%A7%D9%85-2026), [Ammon](https://www.ammonnews.net/article/1055489)).

"Trends" on 31 Dec is our own choice of four, not a published ranking.

## Rebuild

- Images: `node design/render.cjs [id-prefix]`
- Text reels (`j1`, `j4`): `node reels/text.cjs j1`.
- Reels: `OUT=<dir> node reels/record.cjs`, then `node reels/reel.cjs r1 <dir>/r1/list.txt [music]`.
  The music is the bed already used in the December reels.
