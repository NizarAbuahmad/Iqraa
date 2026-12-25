# Iqrra: social posts, 27 Dec 2026 to 7 Jan 2027

Six posts (22 images) that share one useful thing each: a number about AI, education or
Jordanian teachers, then something to do with it in class. Copy: [`captions.md`](./captions.md).

| Date | Post | Format |
| --- | --- | --- |
| Sun 27 Dec | P6 January dates | image |
| Tue 29 Dec | P1 Jordan in PISA 2025 | carousel ×5 |
| Thu 31 Dec | P3 25 minutes less planning | carousel ×4 |
| Sun 3 Jan | P5 homework that is hard to copy-paste | carousel ×6 |
| Tue 5 Jan | P4 "have you used AI?" | image + Story poll |
| Thu 7 Jan | P2 practised with ChatGPT, then lost it | carousel ×5 |

## Sources

Checked on 25 Dec 2026 through search summaries, because most of these sites could not be opened
from the build machine. Only the PNAS abstract was read directly (Crossref). Open the page before
reusing a number elsewhere.

| Post | Claim | Source |
| --- | --- | --- |
| P1 | Science 375→407, maths 361→388, reading 342→363; 2018: 429/400/419; OECD: 482/463/461; 26% at Level 2+ in reading | [NCHRD](https://nchrd.gov.jo/News_PISA_2025.aspx), [Petra](https://petra.gov.jo/) |
| P2 | +48% in practice, −17% once access was removed, mostly mitigated with safeguards | [PNAS, 10.1073/pnas.2422633122](https://doi.org/10.1073/pnas.2422633122) |
| P3 | 81.5 vs 56.2 min a week (31% less), no evidence of a quality difference | [EEF](https://educationendowmentfoundation.org.uk/news/teachers-using-chatgpt-alongside-a-guide-to-support-them-to-use-it-effectively-can-cut-lesson-planning-time-by-over-30-per-cent), [NFER](https://www.nfer.ac.uk/publications/chatgpt-in-lesson-preparation-a-teacher-choices-trial/) |
| P4 | UAE and Singapore about 75%, OECD average 36%, France under 20% (lower secondary) | [OECD TALIS 2024](https://www.oecd.org/en/publications/results-from-talis-2024_90df6235-en/full-report/teaching-for-today-s-world_eefb146b.html) |
| P5 | 62% use AI for homework, 67% agree it harms critical thinking (US, Dec 2025; opinion, not measured harm) | [RAND](https://www.rand.org/pubs/research_reports/RRA4742-1.html) |
| P6 | Exams end 4 Jan, break 5–23 Jan, Semester 2 starts 24 Jan | [Petra, 30 Jun 2026](https://petra.gov.jo/ar/news/2027-7) |

P4: some summaries give 41% for the OECD. That is another average; 36% is OECD's own lower-secondary figure.

## Rebuild

`node design/render.cjs [id-prefix]` screenshots every `.page` of `design/posts.html` into `out/`.
