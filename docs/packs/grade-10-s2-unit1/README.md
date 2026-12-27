# Grade 10, Semester 2, first unit: maths and chemistry teacher pack

Ready-to-use Arabic files for the first unit of Semester 2.

| | Maths, unit 5 «الاقترانات» | Chemistry, unit 4 «التفاعلات والحسابات الكيميائية» |
| --- | --- | --- |
| Plan | `maths-1-plan.docx`: whole-unit pacing, 5 detailed periods for lesson 1 | `chemistry-1-plan.docx`: whole-unit pacing, 3 detailed periods for lesson 1 |
| Slides | `maths-2-slides.pptx`: lesson 1, 16 slides with notes | `chemistry-2-slides.pptx`: lesson 1, 14 slides with notes |
| Worksheet | `maths-3-worksheet.docx`: 22 questions, whole unit | `chemistry-3-worksheet.docx`: 18 questions, whole unit |
| Worksheet key | `maths-4-worksheet-key.docx` | `chemistry-4-worksheet-key.docx` |
| Quiz and key | `maths-5-quiz-and-key.docx`: 20 marks, 40 minutes | `chemistry-5-quiz-and-key.docx`: 20 marks, 40 minutes |
| Interactive lesson | `/lessons/grade-10/mathematics/u5_l1-polynomials/` | none for unit 4 (unit 5 has the energy and heat labs) |

`pdf/` holds a print copy of every file. The last page of each quiz is the answer key: leave it out when copying for students.

## Rebuild

```bash
pip install python-docx python-pptx matplotlib sympy
cd docs/packs/grade-10-s2-unit1/build
python3 verify.py          # recomputes the numeric answers and checks that equations balance
python3 build.py --pdf     # writes the Word, PowerPoint and PDF files (PDF needs LibreOffice with Math)
```

`verify.py` holds its own copy of the questions' numbers. If you change a number in a document, change it there too.

## Before it goes to teachers

- Page and question references (كتاب الطالب ص …) come from the book text stored in this repo, not from the printed book.
- Period counts follow the teacher guides. The 45-minute period is an assumption.
- The questions are ours, not copied from the book.
- The chemistry plan includes the book's lead-nitrate demonstration, done by the teacher only, with a safer alternative.
  A chemistry teacher should confirm it fits the school's lab rules.
