/**
 * A worksheet's purpose: the plain paper (absent), a remedial one («ورقة علاجية») for students who
 * have not yet got the idea, or an enrichment one («ورقة إثرائية») for students who have.
 *
 * Teachers asked for both at the 2026-12 workshop. It is a closed set read off the request body, never
 * free text, so what reaches the prompt is one of four fixed clauses below. The plain value is `undefined`:
 * a request without a purpose must read, and key, exactly as it did before this existed
 * (`worksheetPurpose.test.ts`). Homework shares the worksheet prompt builders and ignores it.
 *
 * The app also sends `difficulty` (easy for remedial, hard for enrichment), which is what the offline
 * generator reads; the clauses add what a level alone cannot say.
 */
export type WorksheetPurpose = "remedial" | "enrichment";

export function parsePurpose(raw: unknown): WorksheetPurpose | undefined {
  return raw === "remedial" || raw === "enrichment" ? raw : undefined;
}

const REMEDIAL_AR = `
هذه ورقة علاجية لطلبة لم يتقنوا فكرة الدرس بعد، فاجعلها تُعلّم ولا تكتفِ بأن تختبر:
- ابدأ كل قسم بسؤال مباشر على الفكرة الأساسية، ثم تدرّج بخطوة صغيرة في كل سؤال، وصُغ الأسئلة بجمل قصيرة واضحة.
- أضف إلى كل سؤال سطرًا قصيرًا يبدأ بـ«تلميح:» يوجّه الطالب إلى الخطوة الأولى دون أن يعطيه الإجابة.
- اجعل مفتاح الإجابة يشرح لماذا الإجابة صحيحة في جملة أو جملتين، ويذكر الخطأ الأكثر شيوعًا في هذا السؤال إن وُجد، ليتحقق الطالب من عمله فور انتهائه.
- لا تذكر في أي سؤال أو تعليمات أن الورقة علاجية أو أن الطالب ضعيف.`;

const REMEDIAL_EN = `
This is a remedial worksheet for students who have not yet got the idea of the lesson, so make it teach, not just test:
- Open each section with a direct question on the core idea, then grow by one small step per question, in short, plain sentences.
- Give every question a short line that starts with "Hint:" and points the student at the first step without giving the answer.
- Make the answer key explain in a sentence or two why the answer is right, and name the most common mistake on that question where there is one, so the student can check their own work straight away.
- Do not say in any question or instruction that the worksheet is remedial or that the student is weak.`;

const ENRICHMENT_AR = `
هذه ورقة إثرائية لطلبة أتقنوا فكرة الدرس، فاجعلها تفتح لهم ما بعد الكتاب:
- لا تُكرّر نمط تمارين الكتاب؛ اطلب التطبيق في مواقف جديدة، والربط بين فكرة الدرس وأفكار أخرى، وتعليل الإجابة وتبريرها.
- اجعل سؤالًا واحدًا على الأقل مفتوحًا لا إجابة واحدة له (أو له أكثر من طريق)، واكتب في مفتاح الإجابة نموذج إجابة جيدة ومعيارها.
- اختم الورقة بتحدٍّ واحد صعب يتطلب أكثر من خطوة.
- لا تذكر في أي سؤال أو تعليمات أن الورقة إثرائية أو أن الطالب متفوق.`;

const ENRICHMENT_EN = `
This is an enrichment worksheet for students who have mastered the lesson's idea, so take them beyond the textbook:
- Do not repeat the textbook's exercise pattern; ask for application in new situations, links between this idea and others, and a reason for each answer.
- Make at least one question open-ended (more than one valid answer or route), and give a model answer and what makes it good in the key.
- End the worksheet with one hard, multi-step challenge.
- Do not say in any question or instruction that the worksheet is enrichment or that the student is advanced.`;

export function purposeClauseAr(p: WorksheetPurpose | undefined): string {
  return p === "remedial" ? REMEDIAL_AR : p === "enrichment" ? ENRICHMENT_AR : "";
}

export function purposeClauseEn(p: WorksheetPurpose | undefined): string {
  return p === "remedial" ? REMEDIAL_EN : p === "enrichment" ? ENRICHMENT_EN : "";
}
