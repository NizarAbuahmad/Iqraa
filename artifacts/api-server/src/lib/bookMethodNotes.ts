/**
 * A lesson's METHOD, in the book's own steps, for the lessons where a model has been seen to teach another one.
 *
 * Why: the 2026-12-20 auditor's review of the Grade 5 multiplying-numbers deck found it taught a grid method the book never
 * uses. The book (student book pp. 38-39) teaches the stacked algorithm, and the prompt had only the lesson's objectives and
 * whatever pages retrieval found, which do not say "do not teach the grid". `withGrounding` appends this after the book text
 * for that lesson, so every generator that already gets the lesson's book (slides plan, checks, explanation, worksheet, quiz)
 * gets the method too. Keyed by the lesson's knowledge-base id, which the app carries (`lessonId`); the arithmetic in each note
 * is checked in `bookMethodNotes.test.ts`.
 *
 * Add a lesson here only after reading its book pages and watching a generated deck teach something else.
 */
type Note = { ar: string; en: string };

const NOTES: Record<string, Note> = {
  // Grade 5, semester 1, unit 2, lesson 3: ضَرْبُ الأَعْدادِ (student book pp. 38-39).
  "kbl-g5-math-s1-nccd-u2_l3": {
    ar: [
      "=== طريقة الكتاب في هذا الدرس (التزم بها ولا تُدخل طريقة أخرى) ===",
      "يعلّم الكتاب ضرب الأعداد بخوارزمية الضرب العمودي وحدها، وبهذا الترتيب:",
      "1) أقدّر الناتج أولًا بتقريب أحد العددين: 1263 × 8 → 1000 × 8 = 8000، و 325 × 21 → 300 × 20 = 6000.",
      "2) أرتّب العددين عموديًّا (المضروب فوق المضروب فيه) وأضرب منزلةً منزلةً من اليمين، فأكتب رقم الآحاد من كل ناتج وأحمل العشرات إلى المنزلة التالية. مثال 1263 × 8: 3 × 8 = 24 أكتب 4 وأحمل 2، ثم 6 × 8 = 48 و 48 + 2 = 50 أكتب 0 وأحمل 5، ثم 2 × 8 = 16 و 16 + 5 = 21 أكتب 1 وأحمل 2، ثم 1 × 8 = 8 و 8 + 2 = 10 فالناتج 10104.",
      "3) عند الضرب في عدد من منزلتين: أضرب بالآحاد ثم بالعشرات (فيُكتب صفر في خانة الآحاد)، ثم أجمع الناتجين. مثال 325 × 21: 325 × 1 = 325 و 325 × 20 = 6500 و 325 + 6500 = 6825.",
      "4) أتحقق من معقولية الإجابة بمقارنتها بالتقدير: 10104 قريبة من 8000، و 6825 قريبة من 6000.",
      "لا تعلّم طريقة الشبكة أو المربعات أو الصندوق أو الجدول ولا نموذج المساحة ولا غيرها مما لم يرد في الكتاب. استعمل مثالَي الكتاب (1263 × 8 و 325 × 21) أو أعدادًا مشابهة بالمنازل نفسها.",
    ].join("\n"),
    en: [
      "=== The book's method for this lesson (follow it; do not introduce another) ===",
      "The book teaches multiplying numbers with the stacked (column) algorithm only, in this order:",
      "1) Estimate the product first by rounding one factor: 1263 × 8 → 1000 × 8 = 8000, and 325 × 21 → 300 × 20 = 6000.",
      "2) Write the numbers stacked (the number being multiplied on top) and multiply place by place from the right, writing the ones digit of each result and carrying the tens to the next place. Example 1263 × 8: 3 × 8 = 24, write 4 and carry 2; then 6 × 8 = 48 and 48 + 2 = 50, write 0 and carry 5; then 2 × 8 = 16 and 16 + 5 = 21, write 1 and carry 2; then 1 × 8 = 8 and 8 + 2 = 10, so the product is 10104.",
      "3) With a two-digit multiplier: multiply by the ones, then by the tens (a zero goes in the ones place), then add the two products. Example 325 × 21: 325 × 1 = 325, 325 × 20 = 6500, and 325 + 6500 = 6825.",
      "4) Check the answer is reasonable by comparing it with the estimate: 10104 is close to 8000, and 6825 is close to 6000.",
      "Do not teach a grid, box, lattice, table or area-model method, or any other method the book does not use. Use the book's two examples (1263 × 8 and 325 × 21) or similar numbers with the same number of digits.",
    ].join("\n"),
  },
};

/** The lesson's method note, or null: only a lesson in `NOTES` has one. */
export function bookMethodNote(lessonId: unknown, isAr: boolean): string | null {
  if (typeof lessonId !== "string") return null;
  const note = NOTES[lessonId];
  return note ? (isAr ? note.ar : note.en) : null;
}
