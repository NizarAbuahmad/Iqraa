/**
 * The prompt for one assessment-method sheet (observation, oral, performance,
 * self/peer, exit ticket). Everything that differs between methods — counts,
 * instrument kind, headings, whether items carry answers — is read from the
 * shared table (`@workspace/assessment-methods`), the same table the validator
 * and the app read, so the three cannot drift apart.
 */
import { LEVELS, CHECK_LABELS, methodRow, usesLevels, type AssessmentMethodRequest } from "@workspace/assessment-methods";
import { firstGradeClauseAr, firstGradeClauseEn } from "./firstGrade.ts";

export type AssessmentBody = AssessmentMethodRequest & Record<string, unknown>;

function range(r: { min: number; max: number }): string { return `${r.min}-${r.max}`; }

function replyShape(b: AssessmentBody): string {
  const row = methodRow(b.methodId)!;
  const item = row.itemsHaveAnswers ? '{ "text": "...", "modelAnswer": "..." }' : '{ "text": "..." }';
  const crit = usesLevels(row.instrument) ? '{ "text": "...", "levels": ["...", "...", "...", "..."] }' : '{ "text": "..." }';
  return `{
  "task": { "title": "...", "teacherNote": "...", "items": [${item}] },
  "instrument": { "kind": "${row.instrument}", "criteria": [${row.criteria.max > 0 ? crit : ""}]${row.needsReteach ? ', "reteach": "..."' : ""} }
}`;
}

export function assessmentMethodPromptAr(b: AssessmentBody): string {
  const row = methodRow(b.methodId)!;
  const objectives = b.objectives.map((o, i) => `${i + 1}. ${o}`).join("\n");
  const levels = usesLevels(row.instrument)
    ? `لكل معيار أربعة أوصاف بالترتيب نفسه: ${LEVELS.map((l) => `«${l.ar}»`).join("، ")}.`
    : row.instrument === "checklist"
      ? `القائمة بعمودين فقط: «${CHECK_LABELS.ar[0]}» و«${CHECK_LABELS.ar[1]}»، فلا تضع أوصاف مستويات.`
      : "";
  return `صمّم ورقة تقويم بطريقة «${row.ar}» (${row.descAr}) لمادة ${b.subject} للصف ${b.grade} حول درس "${b.topic}".
الأهداف المراد قياسها:
${objectives}
${b.gradeLevel ? `اكتب بلغة تناسب ${b.gradeLevel}.` : ""}
${b.additionalContext ? `\nسياق الكتاب المدرسي:\n${b.additionalContext}\n` : ""}
المطلوب:
- "${row.taskHeadingAr}": ${range(row.items)} بنود${row.itemsHaveAnswers ? "، لكل بند إجابة نموذجية في modelAnswer" : ""}، وعنوان وملاحظة قصيرة للمعلم/ـة.
- "${row.instrumentHeadingAr}" من النوع ${row.instrument}${row.criteria.max > 0 ? ` بعدد معايير ${range(row.criteria)}` : "، ولا معايير له: اترك criteria مصفوفة فارغة []"}. ${levels}${row.needsReteach ? ' وأضف في reteach سطرًا واحدًا بعنوان «ما الذي أعيد تدريسه؟» يربط الأخطاء الشائعة بما يُعاد شرحه.' : ""}
- كل ما يخص الطلبة بصيغة «الطالب/ة» أو «الطلبة»، وبلا ادعاء بأن المحتوى معتمد رسميًا.
- لا تستعمل أي تنسيق Markdown.${firstGradeClauseAr(b, "paper")}

أعد JSON فقط بهذا الشكل (بالعربية):
${replyShape(b)}`;
}

export function assessmentMethodPromptEn(b: AssessmentBody): string {
  const row = methodRow(b.methodId)!;
  const objectives = b.objectives.map((o, i) => `${i + 1}. ${o}`).join("\n");
  const levels = usesLevels(row.instrument)
    ? `Give each criterion four descriptors in this order: ${LEVELS.map((l) => `"${l.en}"`).join(", ")}.`
    : row.instrument === "checklist"
      ? `The checklist has two columns only, "${CHECK_LABELS.en[0]}" and "${CHECK_LABELS.en[1]}", so write no level descriptors.`
      : "";
  return `Design an assessment sheet using the "${row.en}" method (${row.descEn}) for ${b.subject}, ${b.grade}, lesson "${b.topic}".
Objectives to measure:
${objectives}
${b.gradeLevel ? `Write at the level of ${b.gradeLevel}.` : ""}
${b.additionalContext ? `\nTextbook context:\n${b.additionalContext}\n` : ""}
Required:
- "${row.taskHeadingEn}": ${range(row.items)} items${row.itemsHaveAnswers ? ", each with a model answer in modelAnswer" : ""}, plus a title and a short teacher note.
- "${row.instrumentHeadingEn}" of kind ${row.instrument}${row.criteria.max > 0 ? ` with ${range(row.criteria)} criteria` : ". It has no criteria. Leave criteria as an empty array []"}. ${levels}${row.needsReteach ? ' Add one line in reteach headed "What to reteach" linking common mistakes to what to explain again.' : ""}
- Do not claim the content is official.
- No Markdown.${firstGradeClauseEn(b, "paper")}

Return JSON only, in this shape (in English):
${replyShape(b)}`;
}
