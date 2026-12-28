/**
 * The prompts the generators actually ship.
 *
 * Split out of `routes/generate.ts` so they can be imported without pulling in
 * the OpenAI client, which that file constructs at module scope and which
 * throws without a key (see CLAUDE.md). The provider-eval script needs the
 * real shipped prompts — comparing models on a prompt written for the
 * comparison would measure the wrong thing.
 *
 * The classroom-activity prompts live in `lib/classroomPrompts.ts` instead of
 * here — they outgrew this file's per-artifact-type shape once the Arabic
 * side needed the same 7 activity-type branches as the English side.
 */

import {
  lessonKindClauseAr, lessonKindClauseEn, usesWorkedExample, worksheetKindRuleAr, worksheetKindRuleEn,
} from "./lessonKinds.ts";
import { isLessonBlendId } from "@workspace/lesson-style";
import { QUIZ_TYPE_ORDER, type QuizType } from "./generationShape.ts";
import { coverageClauseAr, coverageClauseEn } from "./coverage.ts";
import { valuesPromptBlockAr } from "@workspace/curriculum/values";
import { cleanLessonValues } from "./lessonValues.ts";
import { parseRemedial, remedialClauseAr, remedialClauseEn } from "./remedial.ts";
import { revisionClauseAr, revisionClauseEn } from "./revision.ts";
import { FIRST_GRADE_DIFFICULTY_AR, FIRST_GRADE_DIFFICULTY_EN, firstGradeClauseAr, firstGradeClauseEn, isFirstGrade } from "./firstGrade.ts";
import { earlyDifficultyAr, earlyDifficultyEn, earlyGradeOf } from "./earlyGrade.ts";
import { figureClausesAr, figureClausesEn } from "./figurePrompt.ts";

/** «السؤال الأول» … — how a ministry paper numbers its question blocks. */
const ORDINAL_AR = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];

// ─── System prompts ──────────────────────────────────────────────────────────
/**
 * Why the figure rule is in the SYSTEM prompt and not one builder
 * ───────────────────────────────────────────────────────────────
 * Decks shipped with checks reading «يمثل الرسم البياني خطين مستقيمين…» beside
 * an empty slide. Nothing in this repo writes that sentence — the model does,
 * unprompted, and it did it across activity types. So the rule belongs where
 * every generator sees it rather than in the one builder that got caught.
 *
 * The latin-variable clause is load-bearing, not a style note.
 * `extractGraphCommands` matches `[a-z]` terms, so «y = 2س + 1» yields NOTHING
 * and the question is dropped exactly as if it had named no equations at all.
 * A rule that said only "state the equations" would have produced compliant
 * questions that still showed no graph. Verified before writing this: latin
 * «y = 2x + 1 و y = -x + 4» extracts both curves; the س form extracts zero.
 *
 * The app shows the same Latin letters: it no longer turns x into س.
 */
const FIGURE_RULE_AR = `قاعدة الرسوم والأشكال: لا تكتب سؤالًا يشير إلى رسم بياني أو شكل («يمثل الرسم البياني…»، «في الشكل المجاور…»، «الرسم الظاهر») إلا إذا ذكرتَ في نص السؤال نفسه معادلات ذلك الرسم.
يرسم التطبيق المنحنيات من المعادلات الواردة في النص فقط، فإن أشرتَ إلى رسم بلا معادلات لن يرى الطلبة شيئًا ويُحذف السؤال.
اكتب المعادلات بالحرفين اللاتينيين x و y حتى لو كان باقي النص عربيًا — مثال صحيح: «يمثل الرسم البياني المستقيمين y = 2x + 1 و y = -x + 4، جد نقطة تقاطعهما».
وإن أردتَ سؤالًا بلا معادلات فاكتبه بلا أي إشارة إلى رسم.
قاعدة الهندسة: سمِّ رؤوس المضلعات والنقاط بحروف لاتينية كبيرة كما في الكتاب المدرسي (ΔABC، ΔMNO، ∠PQR، AB ≅ DE)، ولا تستعمل الحروف العربية (أ ب ج د) لتسمية الرؤوس.
لا تُبسِّط سؤال الهندسة لتتجنب الشكل: اذكر في النص كل المعطيات التي كانت ستظهر في الرسم (قياسات الزوايا، أطوال الأضلاع، التوازي، التعامد، المنصِّف…) ثم اسأل عن استدلال بمستوى الكتاب: إيجاد قياس مجهول مع ذكر السبب، أو تحديد حالة التطابق وتبريرها، أو إكمال خطوات برهان. تجنب أسئلة التصنيف الأولية مثل «هل المثلث متساوي الأضلاع؟».`;

const FIGURE_RULE_EN = `Figures and graphs: never write a question that refers to a graph or figure ("the graph shows…", "in the diagram…", "the graph above") unless the question text itself states that figure's equations.
The app draws curves only from equations found in the text, so a question pointing at a figure without them shows students nothing and is dropped.
Write equations with latin x and y — correct example: "The graph shows the lines y = 2x + 1 and y = -x + 4; find their intersection."
If you want a question with no equations, write it with no reference to a figure.
Geometry: name vertices and points with latin capital letters as the textbook does (ΔABC, ΔMNO, ∠PQR, AB ≅ DE); never use Arabic letters for vertices.
Do not water a geometry question down to avoid the figure: state in the text every given the figure would show (angle measures, side lengths, parallel/perpendicular, bisectors) and ask for textbook-level reasoning — find an unknown measure and give the reason, name and justify a congruence criterion, or complete proof steps. Avoid trivial classification questions such as "is the triangle equilateral?".`;

/**
 * What the model may say about the book's OWN figures, and only when there
 * are some.
 *
 * The rule above was written for coordinate graphs the app plots from
 * equations, but it was phrased as "a graph OR figure" and so also banned
 * «في الشكل المجاور» — the sentence the ministry's own books use for every
 * circle-geometry, vector, solid-geometry and apparatus question. That put
 * an entire class of question out of scope on a technicality, at the same
 * time as 648 crops of those very figures were being printed in the export
 * appendix and the on-screen panel with nobody allowed to refer to them.
 *
 * Conditional because the appendix is only real for four subjects. Grade-10
 * maths, grade-9 maths, chemistry and financial literacy have extracted
 * figures; physics, biology, Arabic, English and the rest have none, and
 * there letting the model write «انظر الشكل المجاور» would produce exactly
 * the empty-reference bug the graph rule exists to prevent — in a new place.
 * So the caller says whether this lesson actually has figures, and the clause
 * is absent when it does not. Fail closed: an absent flag is read as "no
 * figures", so a caller that forgets gets the old, stricter behaviour.
 *
 * "Do not number them" is load-bearing. The appendix is lesson-level and
 * ordered by page, never per question — the model cannot see these images, so
 * «الشكل ٣» would be a citation it invented. `exportHtml.ts`'s
 * `figuresSectionHTML` documents the same reasoning from the other side.
 */
const BOOK_FIGURE_RULE_AR = `استثناء على قاعدة الرسوم أعلاه — أشكال الكتاب المدرسي: يحتوي هذا الدرس تحديدًا على أشكال ثابتة مأخوذة من كتاب الطالب (دائرة وأوتارها، جهاز مختبر، مجسّم، مخطط فِن…)، تُطبع مع الورقة في ملحق «من الكتاب المدرسي» وتظهر للمعلّم على الشاشة.
لذلك يجوز لك هنا أن تكتب سؤالًا يقول «في الشكل المجاور» أو «انظر الشكل» كما يكتبه الكتاب نفسه، دون ذكر معادلات. تبقى قاعدة الرسوم البيانية كما هي: أي منحنى يرسمه التطبيق يحتاج معادلته بالحرفين x و y.
ولا ترقّم الأشكال ولا تصفها ولا تدّعِ ما فيها («الشكل ٣»، «الشكل الذي يظهر مثلثًا قائمًا») — فأنت لا ترى هذه الصور، والمعلّم هو من يطابقها بعينه.`;

const BOOK_FIGURE_RULE_EN = `Exception to the figure rule above — student-book figures: this particular lesson has static figures taken from the student book (a circle with its chords, lab apparatus, a solid, a Venn diagram…). They are printed with the paper in a "From the Student Book" appendix and shown to the teacher on screen.
So here you may write a question that says "in the figure opposite" or "see the figure", exactly as the book itself writes them, without stating any equations. The graph rule is unchanged: any curve the app has to plot still needs its equation in latin x and y.
Do not number the figures, describe them, or claim what they contain ("Figure 3", "the figure showing a right triangle") — you cannot see these images; the teacher matches them by eye.`;

/**
 * The one rule in this file that asks for a visual rather than forbidding one.
 *
 * Until it was added, every mention of a picture in the whole prompt layer was
 * a prohibition, and the product's complaint was that generated material came
 * out as walls of text. The reason it stayed that way is sound — the model
 * cannot draw, and the app refuses to invent a picture — but the conclusion
 * drawn from it was too strong. Two of the app's three visual paths are fed
 * *by the model's prose*, and neither was ever asked for:
 *
 * - `extractGraphCommands` (`classMedia.ts`) turns latin equations in the text
 *   into a plotted curve. The figure rule above mentions this only as a
 *   constraint on questions that already reference a graph.
 * - `extractChartData` / `chartForLesson` (`deckVisuals.ts`) turns labelled
 *   quantities in the prose into a bar or pie chart. Nothing anywhere ever
 *   told the model that writing «الترفيه ٢٠٪، الادخار ٣٠٪، الطعام ٥٠٪» is what
 *   produces a chart, so financial-literacy and statistics decks — the ones
 *   that path exists for — almost never got one.
 *
 * Deliberately concrete about the format each miner needs, because both fail
 * closed: `extractChartData` refuses anything under three self-labelled values
 * (a mean-and-median exercise is a list of bare numbers, not a dataset), and a
 * near-miss silently yields no chart rather than a wrong one. A vague "use
 * visuals where helpful" would change nothing measurable.
 *
 * It asks for tables and worked structure too. Those are not charts, but they
 * are the difference between a wall of prose and something a teacher can
 * project — and unlike a `visual` field, they need no renderer that does not
 * already exist.
 */
const VISUAL_RULE_AR = `اجعل المحتوى قابلًا للعرض لا كتلةً من النثر:
• إن كان في الدرس بيانات مسمّاة (نسب، حصص، تكرارات) فاذكرها صراحةً بصيغة «الاسم: العدد» وبثلاثة بنود على الأقل — عندها يرسمها التطبيق تلقائيًا مخططًا بيانيًا. مثال: «توزيع المصروف: الطعام 50، الادخار 30، الترفيه 20».
• إن كان في الدرس اقتران أو علاقة يمكن رسمها، فاذكر معادلتها بالحرفين اللاتينيين x و y في النص — عندها يرسم التطبيق منحناها.
• استعمل المقارنات على هيئة جدول (صف لكل حالة) بدل فقرة تسرد الفروق.
• قسّم الشرح إلى خطوات مرقّمة قصيرة بدل فقرة واحدة طويلة.`;

const VISUAL_RULE_EN = `Make the content projectable rather than a wall of prose:
• If the lesson carries labelled data (percentages, shares, frequencies), state it explicitly as "label: number" with at least three items — the app then draws it as a chart automatically. Example: "Monthly budget: food 50, savings 30, leisure 20".
• If the lesson carries a function or relation that can be drawn, state its equation in the text using latin x and y — the app then plots the curve.
• Use a table for comparisons (one row per case) instead of a paragraph listing differences.
• Break explanations into short numbered steps rather than one long paragraph.`;

/**
 * Generic across every subject and grade on purpose: the book-fidelity gap
 * CLAUDE.md records for math ("قانون الجيوب" resolving to a different lesson
 * than "قانون جيب التمام") is a terminology problem, not a math-specific one —
 * chemistry and finlit fail the same way with their own vocabulary. The one
 * thing every subject's `additionalContext` shares is that it IS the book, so
 * "quote its wording" is the one rule that covers all of them; a hardcoded
 * glossary here would only ever cover the subjects someone thought to list.
 */
const STYLE_RULE_AR = `الالتزام بلغة الكتاب: إن ورد أدناه "سياق الكتاب المدرسي"، استعمل مصطلحاته وتراكيبه وأسلوبه بالحرف — لا تستبدلها بمرادفات عامة أو ترجمة حرة، ولا تُدخل مفاهيم أو مصطلحات غير واردة فيه ولو كانت صحيحة علميًا. أما المتغيرات فاكتبها x و y دائمًا كما في كتب الرياضيات الرسمية، في النص العادي والمعادلات والرسوم، حتى لو استعمل السياق (كورقة معلم) غير ذلك.`;

const STYLE_RULE_EN = `Match the textbook's own language: if an "additional context" / textbook passage is supplied below, reuse its exact terms, phrasing and style rather than generic paraphrasing or free translation, and do not introduce concepts or terms it does not contain, even if scientifically valid. This does not override the figures rule below — graph equations still stay in latin x/y.`;

export const SYSTEM_AR = `أنت مولّد محتوى تعليمي متخصص للمنهج الأردني.
قم بإنشاء محتوى احترافي ودقيق مناسب للمعلمين.
أجب دائمًا بـJSON صحيح فقط، بدون أي نص إضافي قبله أو بعده.
استخدم اللغة العربية الفصيحة في جميع النصوص.
اكتب الرموز والأرقام الرياضية كما في الكتاب المدرسي: متغيرات لاتينية (x, y, a, b, c) وأرقام إنجليزية (0-9)، لا س ولا ص ولا أ ب ج ولا الأرقام الهندية، ويبقى النص المحيط بالعربية.

${STYLE_RULE_AR}

${FIGURE_RULE_AR}

${VISUAL_RULE_AR}`;

export const SYSTEM_EN = `You are an educational content generator specialized in the Jordanian curriculum.
Produce professional, accurate content suitable for teachers.
Always respond with valid JSON only, no text before or after.
Use clear academic English throughout.

${STYLE_RULE_EN}

${FIGURE_RULE_EN}

${VISUAL_RULE_EN}`;

/**
 * The system prompt for one request.
 *
 * `SYSTEM_AR` / `SYSTEM_EN` remain the base and are still exported: the
 * provider-eval script and the prompt tests read them directly, and comparing
 * models against a prompt assembled for the comparison would measure the
 * wrong thing (see this file's header).
 *
 * The only thing this adds is the book-figure permission, and only when the
 * caller says the lesson has figures. Read as `false` when absent, so a route
 * or a caller that forgets the flag gets the stricter prompt rather than
 * permission to cite pictures that will not be printed.
 */
export function systemPrompt(
  isAr: boolean,
  opts?: { hasBookFigures?: boolean },
): string {
  const base = isAr ? SYSTEM_AR : SYSTEM_EN;
  if (!opts?.hasBookFigures) return base;
  return `${base}\n\n${isAr ? BOOK_FIGURE_RULE_AR : BOOK_FIGURE_RULE_EN}`;
}

// ─── Teaching style ──────────────────────────────────────────────────────────
/**
 * What each teaching style commits the WHOLE lesson to.
 *
 * Both builders used to interpolate the style's name into one line and stop —
 * the English one passed the raw enum token. Nothing told the model that
 * inquiry means students meet the phenomenon before the rule is named, or that
 * collaborative practice cannot end in "no peer discussion". The offline
 * generator had the same defect and now carries per-style phases in
 * `artifacts/mobile/services/ai/lessonPlanBlueprints.ts`; keep the two in step.
 */
const LESSON_STYLE_RULES_AR: Record<string, string> = {
  direct: `أسلوب مباشر (أنا أفعل / نحن نفعل / أنت تفعل). التزم بالتسلسل: شرح بأمثلة محلولة كاملة، ثم حل مشترك يوجّهه الطلبة خطوة بخطوة، ثم عمل فردي صامت.
هنا فقط يكون التدريب المستقل فرديًا بلا نقاش — لأن النموذج نفسه يقتضي ذلك.`,
  inquiry: `أسلوب استقصائي. القاعدة تأتي في النهاية لا في البداية:
- "mainActivity": اطرح سؤال التحقيق دون إعطاء القاعدة، ويستكشف الطلبة أمثلة أو بيانات ويكتبون **تخمينهم** للقاعدة.
- "guidedPractice": لا تشرح القاعدة. اضغط على التخمينات («ما دليلك؟»، «هل تنطبق على هذه الحالة؟») وقدّم حالة تكسر تخمينًا شائعًا. سمِّ المصطلح العلمي بعد أن يستقر الصف على صياغة.
- "independentPractice": يختبر كل طالب الاستنتاج على حالة جديدة لم تُناقَش، ويكتب إن صمد أم لا وما الشرط الناقص.
- "assessment": قيّم جودة الاستدلال والدليل، لا سرعة الوصول إلى القاعدة.
ممنوع: أن تبدأ الحصة بتعريف القاعدة أو باسم المصطلح.`,
  collaborative: `أسلوب تعاوني باعتماد متبادل حقيقي:
- "mainActivity": أربع بطاقات مهمة **مختلفة** لكل مجموعة، بطاقة لكل فرد، ثم يشرح كل فرد بطاقته لمجموعته، ولا تكتمل إجابة المجموعة بغياب أي جزء.
- "guidedPractice": نقد متبادل بين المجموعات (تبادل الألواح، نقطة قوة وسؤال جادّ، ثم ردّ أمام الصف) — لا حل نموذجي من المعلم.
- "independentPractice": مساءلة فردية **بعد** العمل الجماعي: ورقة قصيرة يجيب عنها كل طالب وحده وتغطي البطاقات الأربع كلها.
ممنوع تمامًا: أي عبارة تمنع النقاش بين الطلبة («المناقشة بين الطلبة مؤجّلة») — فهي تناقض الأسلوب الذي بُنيت عليه الحصة.`,
  "discover-consolidate": `أسلوب مركّب: استقصاء ثم تثبيت مباشر. تسير الحصة بهذا التسلسل ولا تحيد عنه:
- "mainActivity": استقصاء. اطرح سؤال التحقيق دون إعطاء القاعدة، ويستكشف الطلبة أمثلة أو بيانات في مجموعات صغيرة ويكتبون **تخمينهم** للقاعدة.
- "guidedPractice": من التخمين إلى القاعدة. اضغط على التخمينات («ما دليلك؟»)، وقدّم حالة تكسر تخمينًا شائعًا، ثم اكتب الصياغة التي استقر عليها الصف وسمِّ المصطلح، ثم حُلَّ مع الطلبة مثالًا واحدًا يوجّهون كل خطوة فيه.
- "independentPractice": تدريب فردي صامت على تمارين محددة بعد أن سُمّيت القاعدة («أنت تفعل»)، دون اكتشاف جديد.
- "assessment": بعد التسمية — صحة التطبيق وسلامة الخطوات.
ممنوع: أن تبدأ الحصة بتعريف القاعدة أو باسم المصطلح. وممنوع ذكر بطاقات مهام أو ألواح مجموعات أو نقد متبادل بين المجموعات.`,
  "teach-collaborate": `أسلوب مركّب: شرح مباشر ثم تعلّم تعاوني. تسير الحصة بهذا التسلسل ولا تحيد عنه:
- "mainActivity": شرح مباشر بأمثلة محلولة كاملة («أنا أفعل»)، ولا ينفّذ الطلبة المهمة التعاونية (بطاقات المهام الأربع) بعد.
- "guidedPractice": تعلّم تعاوني في مجموعات 3-4: أربع بطاقات مهام **مختلفة** حول ما شُرح للتو، بطاقة لكل فرد، يشرح كل فرد بطاقته لمجموعته، وتكتب المجموعة إجابة واحدة كاملة على لوح، ثم تتبادل كل مجموعتين لوحيهما وتكتبان نقطة قوة وسؤالًا جادًّا. دورك إدارة الحوار لا تقديم الإجابة.
- "independentPractice": مساءلة فردية **بعد** العمل الجماعي: ورقة قصيرة يجيب عنها كل طالب وحده وتغطي البطاقات الأربع كلها.
- "assessment": يُقيَّم الفرد الذي سُحب رقمه، لا أفضل أفراد المجموعة.
ممنوع: أي عبارة تمنع النقاش بين الطلبة في "guidedPractice"، وممنوع إخفاء القاعدة عنهم — القاعدة تُشرح أولًا في هذا الأسلوب.`,
};

const LESSON_STYLE_RULES_EN: Record<string, string> = {
  direct: `Direct instruction (I do / we do / you do). Keep the sequence: teach with fully worked examples, then a shared solve that students direct step by step, then silent individual work.
Only here is independent practice individual and discussion-free — the model itself requires it.`,
  inquiry: `Inquiry. The rule comes last, not first:
- "mainActivity": pose the investigation question WITHOUT giving the rule; students explore examples or data and write their **conjecture** of the rule.
- "guidedPractice": do not explain the rule. Press on the conjectures ("What is your evidence?", "Does it hold for this case?") and offer a case built to break a common one. Attach the formal term only after the class settles on a wording.
- "independentPractice": each student tests the conclusion on a new, undiscussed case and writes whether it held and what condition was missing.
- "assessment": judge the quality of the reasoning and evidence, not the speed of reaching the rule.
Forbidden: opening the lesson by stating the rule or naming the term.`,
  collaborative: `Collaborative, with real interdependence:
- "mainActivity": four **different** task cards per group, one per member; each teaches their card to the group; the group answer cannot be completed if a part is missing.
- "guidedPractice": group-to-group critique (swap boards, one genuine strength and one genuine question, then answer in front of the class) — not a teacher-modelled solution.
- "independentPractice": individual accountability AFTER the group work: a short sheet each student answers alone covering all four cards.
Strictly forbidden: any clause banning peer discussion ("peer discussion is not permitted") — it contradicts the style the lesson was built on.`,
  "discover-consolidate": `Blended style: inquiry, then direct consolidation. The lesson runs in this order and does not depart from it:
- "mainActivity": inquiry. Pose the investigation question WITHOUT giving the rule; students explore examples or data in small groups and write their **conjecture** of the rule.
- "guidedPractice": from conjecture to rule. Press on the conjectures ("What is your evidence?"), offer a case built to break a common one, then write up the wording the class settled on and name the term, then work one shared example with students directing each step.
- "independentPractice": silent individual practice on assigned exercises after the rule has been named ("you do"), with no new discovery.
- "assessment": after the naming — correct application and sound steps.
Forbidden: opening the lesson by stating the rule or naming the term. Also forbidden: task cards, group boards or group-to-group critique.`,
  "teach-collaborate": `Blended style: direct instruction, then collaborative learning. The lesson runs in this order and does not depart from it:
- "mainActivity": direct instruction with fully worked examples ("I do"); students do not do the collaborative task (the four task cards) yet.
- "guidedPractice": collaborative learning in groups of 3-4: four **different** task cards on what was just taught, one per member; each member teaches their card to the group; the group writes one complete answer on a board; then groups swap boards in pairs and write one strength and one genuine question. Your job is to run the exchange, not to supply the answer.
- "independentPractice": Individual accountability **after** the group work: a short sheet each student answers alone, covering all four cards.
- "assessment": grade the student whose number was drawn, not the group's strongest member.
Forbidden: any phrase that bans discussion between students in "guidedPractice", and hiding the rule from them — in this style the rule is taught first.`,
};

function lessonStyleKey(b: any): string {
  const st = b.teachingStyle;
  return st === "inquiry" || st === "collaborative" || isLessonBlendId(st) ? st : "direct";
}

export function lessonStyleClauseAr(b: any): string {
  const key = lessonStyleKey(b);
  const label: Record<string, string> = {
    direct: "مباشر", inquiry: "استقصائي", collaborative: "تعاوني",
    "discover-consolidate": "استقصاء ثم تثبيت مباشر", "teach-collaborate": "شرح مباشر ثم تعلّم تعاوني",
  };
  return `أسلوب التدريس: ${label[key]}
بنية هذا الأسلوب — التزم بها في كل حقول الخطة، لا في "mainActivity" وحده:
${LESSON_STYLE_RULES_AR[key]}`;
}

export function lessonStyleClauseEn(b: any): string {
  const key = lessonStyleKey(b);
  const name = isLessonBlendId(key) ? { "discover-consolidate": "inquiry, then direct consolidation", "teach-collaborate": "direct instruction, then collaborative learning" }[key] : key;
  return `Teaching style: ${name}
The structure this style requires — follow it across EVERY field of the plan, not just "mainActivity":
${LESSON_STYLE_RULES_EN[key]}`;
}

/**
 * The teacher's voice in the Arabic plan: «سأعرض… ثم سأسأل…», not «اعرض… اسأل…».
 *
 * The plan is the teacher's own record of what they WILL do, and its stages are
 * copied into the «دور المُعلم» column of the Ministry form; written as
 * commands it read as instructions handed to somebody else. The offline plan
 * says the same thing (`artifacts/mobile/services/ai/lessonPlanBlueprints.ts`,
 * pinned by `lessonPlanTeacherVoice.test.ts`) — change one, change the other.
 * Words spoken to students stay quoted and imperative, so only the teacher's
 * own actions move. English is unchanged.
 */
const teacherVoiceAr = (b: any, hasPriorReview: boolean) => `صيغة النص — بصيغة المتكلم: المعلم هو الذي يكتب ما سيفعله في الحصة، فاكتب كل ما يفعله هو في ${hasPriorReview ? '"priorReview" و' : ""}"introduction" و"mainActivity" و"guidedPractice" و"independentPractice" و"closure" و"assessment" و"differentiation"${b.ministryRoles ? " وفي حقل \"ministryRoles\" (\"teacher\")" : ""} بضمير المتكلم وبصيغة المضارع المستقبل: «سأعرض الظاهرة دون أن أفسّرها، ثم سأسأل: «ماذا لاحظتم؟»، وسأسجّل التوقعات على السبورة»، ولا تستخدم صيغة الأمر («اعرض، اسأل، فسّر، صحّح»).
أما ما يفعله الطلبة فاكتبه بصيغة الغائب («يكتب كل طالب…»)، وما يقوله المعلم لهم حرفيًا فضعه بين «» كما هو.`;

/**
 * What a prior-knowledge review must contain, so it can be taught and not only
 * named. It used to ask for "a paragraph", and both paths returned a list of
 * the concepts' names — a teacher could not tell which students lacked them,
 * nor reteach them, from that. The offline review (`lpPriorReview` in
 * `artifacts/mobile/services/ai/generators.ts`) follows the same three steps
 * (check → re-teach → confirm) — change one, change the other. A change here
 * bumps `PRIOR_REVIEW_CLAUSE_VERSION` (`generationKey.ts`), or plans pooled
 * with the old review keep being served.
 */
const PRIOR_REVIEW_SHAPE_AR = `اجعل المراجعة درسًا قصيرًا يُنفَّذ، لا قائمة عناوين. لكل مفهوم (ثلاثة مفاهيم على الأكثر، هي الألزم لدرس اليوم؛ وما زاد عنها فاجمعه بعد آخر مفهوم تحت العنوان «أسئلة شفهية سريعة:» بسؤال شفهي سريع لكل منها مع إجابته) اكتب بالترتيب:
1) تحقّق: سؤال قصير أطرحه على الطلبة، بنصّه بين «» ومعه إجابته الصحيحة، لأعرف من يتقن المفهوم.
2) إعادة شرح: شرح موجز لمن لم يُجب صحيحًا، يغطي ما يعد به عنوان المفهوم كله (لا جزءًا منه)، فيه مثال محلول خطوة بخطوة. وإن سمّى العنوان حالتين أو أكثر (كفقد الإلكترونات أو اكتسابها) فاجعل المثال أو مثالًا ثانيًا قصيرًا يغطي كلًّا منها.
3) تأكيد: سؤال مشابه بأرقام أو أمثلة أخرى، بنصّه بين «» ومعه إجابته.
ابدأ كل مفهوم برقمه في سطر جديد، واختم بجملة تربط المراجعة بدرس اليوم. اكتب اسم المفهوم قبل كل سؤال شفهي سريع، واجعل السؤال عن ذلك المفهوم وحده؛ لا تنقل سؤال مفهوم إلى مفهوم آخر. تحقّق بنفسك من صحة كل إجابة وكل مثال.`;

const PRIOR_REVIEW_SHAPE_EN = `Make the review a short lesson that can be taught, not a list of headings. For each concept (at most three — the ones today's lesson needs most; gather any others after the last concept under the heading "Quick oral questions:", each with one quick oral question and its answer) write, in order:
1) Check: a short question I ask the class, quoted exactly, with its correct answer, so I can see who has the concept.
2) Re-teach: a brief explanation for those who missed it, covering all of what the concept's title promises (not only part of it), with one example worked step by step. If the title names two or more cases (losing or gaining electrons, say), make the example, or a short second one, work each of them.
3) Confirm: a similar question with different numbers or examples, quoted exactly, with its answer.
Start each concept on a new line with its number, and end with one sentence linking the review to today's lesson. Name the concept before each oral question and keep the question about that concept alone; never file one concept's question under another. Check every answer and example yourself.`;

/**
 * At or below this share of the class missing a concept on the readiness
 * check, the concept gets only a quick oral question. The mobile side's
 * `READINESS_WELL_KNOWN_SHARE` (`services/readinessOrder.ts`) must agree —
 * `prompts.test.ts` reads it.
 */
export const READINESS_WELL_KNOWN_SHARE = 0.15;

type ReadinessRow = { text: string; missed: number; answered: number };

/**
 * The class's readiness results from `b.priorReadiness`, kept only for
 * concepts this request reviews and only when the counts make sense. Null when
 * nothing usable is left — then the prompt is exactly what it was before.
 */
export function readinessRows(b: any, priorConcepts: readonly string[] | null): { studentCount: number; rows: ReadinessRow[] } | null {
  const r = b?.priorReadiness;
  if (!priorConcepts || !r || typeof r !== "object" || !Array.isArray(r.concepts)) return null;
  const studentCount = Number(r.studentCount);
  if (!Number.isInteger(studentCount) || studentCount <= 0) return null;
  const known = new Set(priorConcepts.map(c => String(c).trim()));
  const rows: ReadinessRow[] = [];
  for (const c of r.concepts as unknown[]) {
    const o = c as Record<string, unknown>;
    const text = typeof o?.text === "string" ? o.text.trim() : "";
    const missed = Number(o?.missed);
    const answered = Number(o?.answered);
    if (!known.has(text) || !Number.isInteger(missed) || !Number.isInteger(answered)) continue;
    if (answered <= 0 || missed < 0 || missed > answered || answered > studentCount) continue;
    rows.push({ text, missed, answered });
  }
  rows.sort((x, y) => y.missed / y.answered - x.missed / x.answered);
  return rows.length > 0 ? { studentCount, rows } : null;
}

function readinessClauseAr(b: any, priorConcepts: readonly string[] | null): string {
  const r = readinessRows(b, priorConcepts);
  if (!r) return "";
  return `
نتائج اختبار الجاهزية الذي قدّمه الصف قبل الدرس (${r.studentCount} من الطلبة):
${r.rows.map(x => `- «${x.text}»: أخطأ ${x.missed} من ${x.answered}`).join("\n")}
رتّب المراجعة بحسب هذه النتائج: ابدأ بالمفهوم الذي أخطأ فيه أكبر نسبة من الطلبة، واذكر العدد في أول سطر المفهوم بنصّه (مثل «أخطأ 14 من 22 طالبًا في هذا المفهوم في اختبار الجاهزية»). المفهوم الذي أخطأ فيه ${Math.round(READINESS_WELL_KNOWN_SHARE * 100)}% من الطلبة أو أقل أتقنه معظم الصف: لا تعطه الخطوات الثلاث، بل سؤالًا شفهيًا سريعًا واحدًا تحت العنوان «أسئلة شفهية سريعة:». لا تذكر نتيجة لمفهوم لم يرد هنا.`;
}

function readinessClauseEn(b: any, priorConcepts: readonly string[] | null): string {
  const r = readinessRows(b, priorConcepts);
  if (!r) return "";
  return `
Results of the readiness check the class took before the lesson (${r.studentCount} students):
${r.rows.map(x => `- "${x.text}": ${x.missed} of ${x.answered} missed it`).join("\n")}
Order the review by these results: start with the concept the largest share of students missed, and state the count on that concept's first line (e.g. "14 of 22 students missed this on the readiness check"). A concept ${Math.round(READINESS_WELL_KNOWN_SHARE * 100)}% or fewer missed is one most of the class knows: give it no three-step routine, only one quick oral question under the heading "Quick oral questions:". Give no result for a concept not listed here.`;
}

// ─── Prompt builders ─────────────────────────────────────────────────────────
/** The subject-kind clause on its own lines, or nothing for maths and unknown subjects. */
const kindBlockAr = (b: any) => { const c = lessonKindClauseAr(b); return c ? `\n${c}` : ""; };
const kindBlockEn = (b: any) => { const c = lessonKindClauseEn(b); return c ? `\n${c}` : ""; };

export function lessonPlanPromptAr(b: any): string {
  const priorConcepts = b.includePriorReview && Array.isArray(b.priorKnowledge) && b.priorKnowledge.length
    ? b.priorKnowledge
    : null;
  const priorNotes = typeof b.priorTopicsNotes === "string" ? b.priorTopicsNotes.trim() : "";
  const hasPriorReview = Boolean(priorConcepts || priorNotes);
  const valueCandidates = cleanLessonValues(b.lessonValues);
  return `أنشئ خطة درس كاملة لمادة ${b.subject} للصف ${b.grade} حول موضوع "${b.topic}"، مدتها ${b.duration ?? 45} دقيقة.
${b.objectives ? `الأهداف المحددة:\n${b.objectives}` : ""}
${b.additionalContext ? `سياق إضافي: ${b.additionalContext}` : ""}
${lessonStyleClauseAr(b)}${kindBlockAr(b)}${revisionClauseAr(b, "plan")}${firstGradeClauseAr(b, "plan")}
${teacherVoiceAr(b, hasPriorReview)}${valuesPromptBlockAr(valueCandidates)}
${hasPriorReview ? `
خصّص 5-10 دقائق في بداية الحصة لمراجعة معارف سابقة قد لا يتقنها بعض الطلبة، واكتب خطة هذه المراجعة في حقل "priorReview". هذه مراجعة تمهيدية وليست من أهداف هذا الدرس، فلا تُدرجها ضمن "objectives".
${PRIOR_REVIEW_SHAPE_AR}
${priorConcepts ? `مفاهيم من المنهج يجب مراجعتها حرفيًا (لا تختلق غيرها):\n- ${priorConcepts.join("\n- ")}` : ""}${readinessClauseAr(b, priorConcepts)}
${priorNotes ? `ملاحظات المعلم عن موضوعات سابقة (قد تكون من دروس أو صفوف سابقة كالصف التاسع) يريد إعادة شرحها لأن بعض الطلبة لم يستوعبوها جيدًا؛ التزم بها كما هي:\n${priorNotes}` : ""}` : ""}

أعد JSON بالشكل الآتي (بالعربية):
{
  "title": "عنوان الدرس",
  "grade": "${b.grade}",
  "subject": "${b.subject}",
  "duration": ${b.duration ?? 45},
  "objectives": ["هدف 1", "هدف 2", "هدف 3"],
  "materials": ["مادة 1", "مادة 2"],${hasPriorReview ? `
  "priorReview": "مراجعة المعارف السابقة: لكل مفهوم سؤال تحقّق بإجابته، ثم إعادة شرح بمثال محلول، ثم سؤال تأكيد بإجابته — كل مفهوم في أسطر مستقلة",` : ""}
  "introduction": "نص التمهيد (3-4 جمل)",
  "mainActivity": "وصف النشاط الرئيسي (فقرة)",
  "guidedPractice": "وصف التدريب الموجّه (فقرة)",
  "independentPractice": "وصف التدريب المستقل (فقرة)",
  "closure": "نص الإغلاق (2-3 جمل)",
  "assessment": "وصف التقييم",
  "differentiation": "استراتيجيات التمييز",
  "homework": "الواجب البيتي المقترح"${valueCandidates.length ? `,
  "values": [ { "value": "اسم قيمة من القائمة", "how": "سأ… جملة واحدة" } ]` : ""}${b.ministryRoles ? `,
  "ministryRoles": [
    { "teacher": "ما سأفعله أنا المعلم في مرحلة التهيئة والاندماج (بصيغة سأ…)", "learner": "دور المتعلم في المرحلة نفسها" },
    { "teacher": "ما سأفعله أنا المعلم في مرحلة الشرح والتفسير (بصيغة سأ…)", "learner": "دور المتعلم في المرحلة نفسها" },
    { "teacher": "ما سأفعله أنا المعلم في مرحلة التوسع ودعم التميز (بصيغة سأ…)", "learner": "دور المتعلم في المرحلة نفسها" },
    { "teacher": "ما سأفعله أنا المعلم في مرحلة تأكيد التعلم (بصيغة سأ…)", "learner": "دور المتعلم في المرحلة نفسها" }
  ]` : ""}
}`;
}

export function lessonPlanPromptEn(b: any): string {
  const priorConcepts = b.includePriorReview && Array.isArray(b.priorKnowledge) && b.priorKnowledge.length
    ? b.priorKnowledge
    : null;
  const priorNotes = typeof b.priorTopicsNotes === "string" ? b.priorTopicsNotes.trim() : "";
  const hasPriorReview = Boolean(priorConcepts || priorNotes);
  return `Create a complete lesson plan for ${b.subject}, ${b.grade}, on the topic "${b.topic}", duration ${b.duration ?? 45} minutes.
${b.objectives ? `Specified objectives:\n${b.objectives}` : ""}
${b.additionalContext ? `Additional context: ${b.additionalContext}` : ""}
${lessonStyleClauseEn(b)}${kindBlockEn(b)}${revisionClauseEn(b, "plan")}${firstGradeClauseEn(b, "plan")}
${hasPriorReview ? `
Set aside 5-10 minutes at the start of the lesson to review prior material some students may not have fully grasped, and put that review plan in a "priorReview" field. This is a warm-up review, not one of this lesson's own objectives — do not list it under "objectives".
${PRIOR_REVIEW_SHAPE_EN}
${priorConcepts ? `Curriculum concepts to review verbatim (do not invent others):\n- ${priorConcepts.join("\n- ")}` : ""}${readinessClauseEn(b, priorConcepts)}
${priorNotes ? `Teacher's notes on prior topics (may be from earlier lessons or earlier grades, e.g. grade 9) they want re-explained because some students did not understand them well; follow these as given:\n${priorNotes}` : ""}` : ""}

Return JSON in this exact shape:
{
  "title": "Lesson title",
  "grade": "${b.grade}",
  "subject": "${b.subject}",
  "duration": ${b.duration ?? 45},
  "objectives": ["objective 1", "objective 2", "objective 3"],
  "materials": ["item 1", "item 2"],${hasPriorReview ? `
  "priorReview": "Prior-knowledge review: per concept a check question with its answer, a re-teach with a worked example, and a confirming question with its answer — each concept on its own lines",` : ""}
  "introduction": "Hook/intro text (3-4 sentences)",
  "mainActivity": "Main activity description (paragraph)",
  "guidedPractice": "Guided practice description (paragraph)",
  "independentPractice": "Independent practice description (paragraph)",
  "closure": "Closure text (2-3 sentences)",
  "assessment": "Assessment description",
  "differentiation": "Differentiation strategies",
  "homework": "Suggested homework"${b.ministryRoles ? `,
  "ministryRoles": [
    { "teacher": "Teacher's role in the Engagement stage", "learner": "Learner's role in the same stage" },
    { "teacher": "Teacher's role in the Explanation stage", "learner": "Learner's role in the same stage" },
    { "teacher": "Teacher's role in the Extension stage", "learner": "Learner's role in the same stage" },
    { "teacher": "Teacher's role in the Consolidation stage", "learner": "Learner's role in the same stage" }
  ]` : ""}
}`;
}

/**
 * The structure a worksheet follows: a worked example the class studies, one
 * half-solved question, then independent practice.
 *
 * This is the live twin of the offline worksheet in
 * `artifacts/mobile/services/ai/generators.ts` — change one, change the other,
 * or a teacher gets a different paper depending on whether live AI was on. The
 * count rule is the part to keep identical: the example and the half-solved
 * question are INSIDE the total the teacher picked, so a picker of 10 means
 * nine questions in the sections, not eleven. Homework does not use it.
 */
function workedExampleRuleAr(n: number): string {
  const q = Math.max(1, n - 1);
  return `
البنية المطلوبة (من المثال المحلول إلى العمل المستقل):
1. "workedExample": مسألة من الدرس نفسه محلولة كاملًا، يدرسها الطلبة ولا يحلّونها. "steps" من 3 إلى 6 خطوات، سطر لكل خطوة، وتُذكر القاعدة عند استعمالها، وآخر خطوة فيها الناتج. "answer" هو الناتج النهائي. "selfExplain" سؤال واحد يطلب من الطالب أن يشرح بجملة لماذا كانت الخطوة الأولى صحيحة. لا تكرّر مسألة المثال في أسئلة الورقة.
2. أول سؤال في أول قسم تدريب (بعد قسم المراجعة السابقة إن طُلب) سؤال نصف محلول: نص المسألة، ثم الخطوات الأولى مكتوبة، ثم بنود مرقّمة فارغة (__________) يكملها الطالب حتى الناتج.
3. المثال المحلول والسؤال نصف المحلول يُحسبان ضمن عدد الأسئلة الكلي (${n}): فمجموع الأسئلة في الأقسام ${q} بالضبط (غير أسئلة المراجعة السابقة إن طُلبت)، ويقابلها العدد نفسه في answerKey.
4. في كل عنصر من answerKey حقل "solution": مصفوفة خطوات الحل بالترتيب، سطر لكل خطوة وآخرها الناتج، ليقارن بها المعلم عمل الطالب.
5. إن لم يكن في الدرس إجراء متعدد الخطوات يصلح نمذجته (درس تعريفات مثلًا) فاحذف "workedExample" ولا تجعل أي سؤال نصف محلول، وأعطِ ${n} سؤالًا كالمعتاد.`;
}

function workedExampleRuleEn(n: number): string {
  const q = Math.max(1, n - 1);
  return `
Required structure (worked example, then faded, then independent):
1. "workedExample": a problem from this same lesson, solved in full for the class to study, not to solve. "steps" is 3 to 6 lines, one per step, naming the rule where it is used, and the last step states the result. "answer" is the final result. "selfExplain" is one question asking the student to say in a sentence why the first step was valid. Do not repeat the example's problem among the worksheet questions.
2. The first question of the first practice section (after the prior-knowledge review, if one is requested) is half-solved: the problem, then the first steps already written, then numbered blanks (__________) for the student to finish down to the result.
3. The worked example and the half-solved question both count toward the total of ${n}: the sections hold exactly ${q} questions in all (not counting any prior-knowledge review questions), with the same number of answerKey entries.
4. Every answerKey entry carries a "solution": an array of the working in order, one line per step, the last being the result, so the teacher can compare the student's work with it.
5. If the lesson has no multi-step procedure worth modelling (a definitions-only lesson, say), omit "workedExample", make no question half-solved, and give ${n} questions as usual.`;
}

/**
 * What each worksheet question type carries in JSON.
 *
 * The prompt's example shows one `{ "text", "points" }` item, so a model asked
 * for multiple choice had nowhere shown to put the options — they arrived
 * inside `text` or not at all, and `buildWorksheetHTML` (which prints
 * `options` as lettered rows) drew ruled lines under them. Only the requested
 * types are described, like the quiz's contracts.
 */
const WORKSHEET_TYPE_SHAPE_AR: Record<string, string> = {
  multiple_choice: `- multiple_choice: السؤال يحمل "options" أربعة خيارات نصّية بلا أحرف ترقيم، واحد منها صحيح، والمشتّتات أخطاء شائعة؛ وإجابته في answerKey نصّ الخيار الصحيح.`,
  true_false: `- true_false: "text" عبارة خبرية صحيحة أو خاطئة بلا لبس، و"options": ["صح", "خطأ"]؛ وإجابته في answerKey «صح» أو «خطأ» مع تصويب العبارة الخاطئة.`,
  fill_blank: `- fill_blank: "text" جملة فيها فراغ أو فراغان بعشر شرطات سفلية «__________» بلا "options"؛ وإجابته الكلمات الناقصة بالترتيب.`,
  short_answer: `- short_answer: سؤال يُجاب عنه بجملة أو جملتين أو بحل قصير، بلا "options".`,
  word_problem: `- word_problem: مسألة حياتية بسيناريو واقعي، بلا "options"؛ وإجابته خطوات الحل باختصار ثم الناتج.`,
};

const WORKSHEET_TYPE_SHAPE_EN: Record<string, string> = {
  multiple_choice: `- multiple_choice: the question carries "options" — four plain option texts with no leading letters, one correct, distractors being common mistakes; its answerKey entry is the correct option's text.`,
  true_false: `- true_false: "text" is one declarative statement, unambiguously true or false, with "options": ["True", "False"]; its answerKey entry is "True" or "False" plus the corrected statement when false.`,
  fill_blank: `- fill_blank: "text" is a sentence with one or two blanks written as ten underscores "__________", no "options"; its answer lists the missing words in order.`,
  short_answer: `- short_answer: answered in a sentence or two or a short working, no "options".`,
  word_problem: `- word_problem: a realistic scenario, no "options"; its answer is the working in brief, then the result.`,
};

function worksheetTypeShapesAr(types: string[]): string {
  const lines = types.map(t => WORKSHEET_TYPE_SHAPE_AR[t]).filter(Boolean);
  return lines.length ? `شكل كل نوع (و"type" كل قسم أحد هذه الأنواع فقط):\n${lines.join("\n")}` : "";
}

function worksheetTypeShapesEn(types: string[]): string {
  const lines = types.map(t => WORKSHEET_TYPE_SHAPE_EN[t]).filter(Boolean);
  return lines.length ? `The shape of each type (and every section's "type" is one of these only):\n${lines.join("\n")}` : "";
}

/**
 * Question types the MODEL is asked to write. صِل / رتّب / أين الخطأ؟ / ارسم
 * are built from the question bank by the app (`worksheetFormats.ts` in
 * artifacts/mobile) and appended to the paper afterwards — each counts inside
 * the teacher's total, which the client has already reduced by that many. A
 * model told to write them would invent unverified items, so they never reach
 * the prompt; a list left empty falls back to short answer.
 */
const BANK_ONLY_TYPES = new Set(["match", "order", "spot_error", "graph"]);
function worksheetModelTypes(raw: unknown): string[] {
  const types = (Array.isArray(raw) && raw.length ? (raw as string[]) : ["short_answer"]).filter(t => !BANK_ONLY_TYPES.has(t));
  if (types.length === 0) types.push("short_answer");
  return types;
}

export function worksheetPromptAr(b: any): string {
  const n = b.numQuestions ?? 8;
  const isHW = b.homework;
  const types = worksheetModelTypes(b.questionTypes);
  const wantsWP = types.includes("word_problem");
  // Worked example, half-solved question and `solution` rows only where there is a calculation to model —
  // and never for Grade 1, whose clause forbids multi-step working and «explain» items.
  const example = !isHW && usesWorkedExample(b) && !isFirstGrade(b);
  const prior = b.includePriorReview && Array.isArray(b.priorKnowledge) && b.priorKnowledge.length
    ? b.priorKnowledge
    : null;
  const remedial = isHW ? [] : parseRemedial(b.remedial);
  return `أنشئ ${isHW ? "واجبًا منزليًا" : "ورقة عمل"} لمادة ${b.subject} للصف ${b.grade} حول "${b.topic}".
عدد الأسئلة: ${n}
أنواع الأسئلة المطلوبة (لا تستعمل غيرها، ووزّع الأسئلة عليها): ${types.join(", ")}
${worksheetTypeShapesAr(types)}
${difficultyClauseAr(b)}
${wantsWP ? "\nيجب تضمين مسألة حياتية واحدة على الأقل (سيناريو واقعي يتطلب تطبيق مفاهيم الدرس، بأسلوب «حل مسائل حياتية»)." : ""}
${prior ? `\nابدأ بقسم «مراجعة سابقة» فيه سؤالان أو ثلاثة فقط مبنية حرفيًا على هذه المفاهيم السابقة (لا تختلق غيرها):\n- ${prior.join("\n- ")}` : ""}${coverageClauseAr(b, !!example)}${remedialClauseAr(remedial)}
${b.additionalContext ? `\nسياق الكتاب المدرسي (استخدمه لصياغة أسئلة دقيقة ومرتبطة بالمنهج):\n${b.additionalContext}` : ""}
${example ? workedExampleRuleAr(n) : isHW ? "" : worksheetKindRuleAr(b, n)}${firstGradeClauseAr(b, "paper")}${figureClausesAr(b)}
أعد JSON بالشكل الآتي (بالعربية):
{
  "title": "عنوان الورقة",
  "instructions": "تعليمات عامة",${example ? `
  "workedExample": {
    "problem": "نص مسألة محلولة كاملًا",
    "steps": ["الخطوة الأولى", "الخطوة الثانية", "الخطوة الأخيرة وفيها الناتج"],
    "answer": "الناتج النهائي",
    "selfExplain": "سؤال يطلب من الطالب أن يشرح بجملة لماذا كانت الخطوة الأولى صحيحة"
  },` : ""}
  "sections": [
    {
      "type": "short_answer",
      "title": "عنوان القسم",
      "questions": [
        { "text": "نص السؤال", "points": 5 }
      ]
    }
  ],
  "answerKey": [
    { "num": 1, "answer": "الإجابة"${example ? `, "solution": ["خطوة", "خطوة", "الناتج"]` : ""} }
  ]
}
مهم: كل سؤال يجب أن يقابله عنصر في answerKey (قسم الإجابات).`;
}

export function worksheetPromptEn(b: any): string {
  const n = b.numQuestions ?? 8;
  const isHW = b.homework;
  const types = worksheetModelTypes(b.questionTypes);
  const wantsWP = types.includes("word_problem");
  const example = !isHW && usesWorkedExample(b) && !isFirstGrade(b);
  const prior = b.includePriorReview && Array.isArray(b.priorKnowledge) && b.priorKnowledge.length
    ? b.priorKnowledge
    : null;
  const remedial = isHW ? [] : parseRemedial(b.remedial);
  return `Create a ${isHW ? "homework assignment" : "worksheet"} for ${b.subject}, ${b.grade}, on "${b.topic}".
Number of questions: ${n}
${difficultyClauseEn(b)}
Question types requested (use no others, and spread the questions across them): ${types.join(", ")}
${worksheetTypeShapesEn(types)}
${wantsWP ? "\nInclude at least one real-life word problem (a realistic scenario that requires applying the lesson concepts)." : ""}
${prior ? `\nStart with a "Prior knowledge review" section of 2–3 questions drawn only from these concepts (do not invent others):\n- ${prior.join("\n- ")}` : ""}${coverageClauseEn(b, !!example)}${remedialClauseEn(remedial)}
${b.additionalContext ? `\nTextbook context (use this to craft accurate, curriculum-aligned questions):\n${b.additionalContext}` : ""}
${example ? workedExampleRuleEn(n) : isHW ? "" : worksheetKindRuleEn(b, n)}${firstGradeClauseEn(b, "paper")}${figureClausesEn(b)}
Return JSON in this exact shape:
{
  "title": "Worksheet title",
  "instructions": "General instructions",${example ? `
  "workedExample": {
    "problem": "A problem, solved in full",
    "steps": ["First step", "Second step", "Last step, ending in the result"],
    "answer": "The final result",
    "selfExplain": "One question asking the student to say in a sentence why the first step was valid"
  },` : ""}
  "sections": [
    {
      "type": "short_answer",
      "title": "Section title",
      "questions": [
        { "text": "Question text", "points": 5 }
      ]
    }
  ],
  "answerKey": [
    { "num": 1, "answer": "Answer"${example ? `, "solution": ["step", "step", "result"]` : ""} }
  ]
}
Important: every question must have a matching answerKey entry.`;
}

// ─── Quiz ────────────────────────────────────────────────────────────────────
/**
 * What each quiz question type must look like, and how the paper is laid out.
 *
 * The prompt used to send the teacher's picks as raw tokens («أنواع الأسئلة:
 * multiple_choice, true_false») beside a single MCQ example, so the model had
 * nothing to say what a true/false or fill-blank item *is* here, nor that
 * other types were off limits, nor how many of each. Papers came back all
 * MCQ, or with true/false items carrying four options, in whatever order the
 * model felt like — and the server checked only that `questions` existed.
 *
 * `normalizeQuiz` (`generationShape.ts`) is the backstop for a model that
 * still ignores this; the two must agree on type names, the true/false option
 * pair and `QUIZ_TYPE_ORDER`. The offline generator in
 * `artifacts/mobile/services/ai/generators.ts` builds the same grouped order.
 */
const QUIZ_TYPE_CONTRACT_AR: Record<QuizType, string> = {
  multiple_choice: `"multiple_choice": "options" أربعة خيارات نصّية بلا أحرف ترقيم في أولها (لا «أ)» ولا «1.»)، واحد منها فقط صحيح، و"correctAnswer" نصّ الخيار الصحيح حرفيًا كما ورد في "options". المشتّتات أخطاء شائعة يقع فيها الطالب فعلًا (خطأ حسابي معروف، خلط بين مصطلحين، شرط منسي) — وممنوع «جميع ما سبق» و«لا شيء مما سبق».`,
  true_false: `"true_false": "text" عبارة خبرية واحدة صحيحة أو خاطئة بلا أي لبس، "options": ["صح", "خطأ"] دائمًا، و"correctAnswer" إحداهما حرفيًا. اجعل نصف العبارات تقريبًا خاطئة، والخطأ في تفصيل محدد (رقم، مصطلح، شرط، اتجاه) لا في عبارة سخيفة يرفضها أي طالب.`,
  fill_blank: `"fill_blank": "text" جملة من الدرس فيها فراغ واحد أو اثنان مكتوبان بعشر شرطات سفلية «__________»، بلا "options"، و"correctAnswer" الكلمات أو القيم الناقصة بالترتيب مفصولة بـ«؛».`,
  short_answer: `"short_answer": سؤال يُجاب عنه بجملة أو جملتين أو بحل قصير (احسب، علّل، قارن، اذكر)، بلا "options"، و"correctAnswer" الإجابة النموذجية — وفي الرياضيات والعلوم خطوات الحل باختصار ثم الناتج.`,
};

const QUIZ_TYPE_CONTRACT_EN: Record<QuizType, string> = {
  multiple_choice: `"multiple_choice": "options" is four plain option texts with no leading letters or numbers (no "A)", no "1."), exactly one correct, and "correctAnswer" is that option's text verbatim as it appears in "options". Distractors are mistakes a student actually makes (a known slip, two confused terms, a forgotten condition) — never "all of the above" or "none of the above".`,
  true_false: `"true_false": "text" is one declarative statement that is unambiguously true or false, "options" is always ["True", "False"], and "correctAnswer" is one of those two verbatim. Make roughly half the statements false, with the error in a specific detail (a number, a term, a condition, a direction), never an absurdity.`,
  fill_blank: `"fill_blank": "text" is a sentence from the lesson with one or two blanks written as ten underscores "__________", no "options", and "correctAnswer" lists the missing words or values in order, separated by ";".`,
  short_answer: `"short_answer": a question answered in a sentence or two or a short working (calculate, justify, compare, state), no "options", and "correctAnswer" is the model answer — in maths and science the working in brief, then the result.`,
};

const QUIZ_SECTION_NAME_AR: Record<QuizType, string> = {
  multiple_choice: "الاختيار من متعدد",
  true_false: "صح / خطأ",
  fill_blank: "أكمل الفراغ",
  short_answer: "الإجابة القصيرة",
};

/** The teacher's picks, in ministry order, with anything unknown dropped. */
export function quizTypes(b: any): QuizType[] {
  const asked = Array.isArray(b.questionTypes) ? b.questionTypes.map(String) : [];
  const known = QUIZ_TYPE_ORDER.filter(t => asked.includes(t));
  return known.length ? known : ["multiple_choice", "true_false"];
}

const QUIZ_VARIETY_RULE_AR = `تنويع الأسئلة (اختبار مدرسي حقيقي لا قائمة متشابهة):
- نوّع المستويات المعرفية: استرجاع، فهم، تطبيق، وسؤال واحد على الأقل يتطلب تحليلًا أو ربطًا بموقف من الحياة.
- نوّع صيغ الأسئلة: لا تبدأ أكثر من سؤالين بالصيغة نفسها («أيّ مما يأتي…»)، واستعمل صيغ الكتاب: «احسب»، «علّل»، «قارن»، «ما ناتج…»، «ما المقصود بـ…»، «أكمل».
- غطِّ أجزاء الدرس المختلفة، ولا تسأل عن الفكرة نفسها مرتين بصياغتين.
- المحتوى من الكتاب المدرسي وبمصطلحاته، ولا تشر في نص السؤال إلى «الدرس» أو «الفقرة» أو «الفيديو».`;

const QUIZ_VARIETY_RULE_EN = `Vary the questions (a real school exam, not a list of look-alikes):
- Vary the cognitive demand: recall, comprehension, application, and at least one item that requires analysis or a link to a real-life situation.
- Vary the stems: no more than two questions open the same way ("Which of the following…"); use the book's own forms: "Calculate", "Justify", "Compare", "What is the result of…", "What is meant by…", "Complete".
- Cover different parts of the lesson; never ask the same idea twice in two wordings.
- Content and terminology come from the textbook; the question text never refers to "the lesson", "the paragraph" or "the video".`;

/**
 * The variety rule's first line asks for a spread of cognitive demand, which is
 * the opposite of what an easy or a hard quiz was picked for. Those two keep the
 * variety inside their level; medium and mixed keep the spread.
 */
function quizVarietyRule(rule: string, b: any, levelLine: Record<"easy" | "hard", string>): string {
  const key = difficultyKey(b);
  if (key !== "easy" && key !== "hard") return rule;
  const lines = rule.split("\n");
  lines[1] = levelLine[key];
  return lines.join("\n");
}

const QUIZ_LEVEL_LINE_AR = {
  easy: "- أسئلة الاختبار كلها بالمستوى السهل: استرجاع وفهم وتطبيق مباشر بخطوة واحدة، ولا تضع سؤال تحليل.",
  hard: "- أسئلة الاختبار كلها بالمستوى الصعب: تطبيق متعدد الخطوات وتحليل ومقارنة، ولا تضع سؤال استرجاع مباشر.",
};

const QUIZ_LEVEL_LINE_EN = {
  easy: "- Every question is at the easy level: recall, comprehension and one-step application; include no analysis item.",
  hard: "- Every question is at the hard level: multi-step application, analysis and comparison; include no direct recall item.",
};

export function quizPromptAr(b: any): string {
  const n = b.numQuestions ?? 10;
  const marks = b.totalMarks ?? 20;
  const types = quizTypes(b);
  const sections = types.map((t, i) => `السؤال ${ORDINAL_AR[i]}: ${QUIZ_SECTION_NAME_AR[t]}`).join("، ثم ");
  return `أنشئ اختبارًا لمادة ${b.subject} للصف ${b.grade} حول "${b.topic}".
عدد الأسئلة: ${n}، العلامة الكاملة: ${marks}
${quizDifficultyClauseAr(b)}

أنواع الأسئلة المطلوبة — لا تستعمل غيرها، ووزّع الأسئلة الـ${n} عليها بالتساوي قدر الإمكان: ${types.join(", ")}
رتّب الورقة كما في اختبارات وزارة التربية والتعليم الأردنية: كل نوع في مجموعة متتالية، بهذا الترتيب: ${sections}. لا تخلط الأنواع داخل المجموعة الواحدة.
شكل كل نوع في JSON:
${types.map(t => `- ${QUIZ_TYPE_CONTRACT_AR[t]}`).join("\n")}
العلامات: مجموع "points" لكل الأسئلة يساوي ${marks} بالضبط؛ أسئلة الاختيار وصح/خطأ وأكمل علامة أو علامتان للسؤال، والأسئلة المفتوحة أكثر.

${quizVarietyRule(QUIZ_VARIETY_RULE_AR, b, QUIZ_LEVEL_LINE_AR)}${coverageClauseAr(b)}${firstGradeClauseAr(b, "paper")}${figureClausesAr(b)}
${b.additionalContext ? `\nسياق الكتاب المدرسي (استخدمه لصياغة أسئلة دقيقة ومرتبطة بالمنهج):\n${b.additionalContext}` : ""}
أعد JSON بالشكل الآتي (بالعربية):
{
  "title": "عنوان الاختبار",
  "duration": ${b.duration ?? 45},
  "totalPoints": ${marks},
  "questions": [
    {
      "id": "q1",
      "type": "${types[0]}",
      "text": "نص السؤال",
      "options": ["خيار", "خيار", "خيار", "خيار"],
      "correctAnswer": "نص الخيار الصحيح",
      "points": 2,
      "explanation": "تفسير الإجابة"
    }
  ]
}`;
}

export function quizPromptEn(b: any): string {
  const n = b.numQuestions ?? 10;
  const marks = b.totalMarks ?? 20;
  const types = quizTypes(b);
  const sections = types.map((t, i) => `Question ${i + 1}: ${t}`).join(", then ");
  return `Create a quiz for ${b.subject}, ${b.grade}, on "${b.topic}".
Number of questions: ${n}, total marks: ${marks}
${quizDifficultyClauseEn(b)}

Question types requested — use no others, and spread the ${n} questions across them as evenly as the count allows: ${types.join(", ")}
Lay the paper out as a Jordanian Ministry of Education exam does: each type in one consecutive block, in this order: ${sections}. Never mix types inside a block.
The JSON shape of each type:
${types.map(t => `- ${QUIZ_TYPE_CONTRACT_EN[t]}`).join("\n")}
Marks: the "points" of all questions sum to exactly ${marks}; choice, true/false and fill-blank items carry one or two marks each, open questions more.

${quizVarietyRule(QUIZ_VARIETY_RULE_EN, b, QUIZ_LEVEL_LINE_EN)}${coverageClauseEn(b)}${firstGradeClauseEn(b, "paper")}${figureClausesEn(b)}
${b.additionalContext ? `\nTextbook context (use this to craft accurate, curriculum-aligned questions):\n${b.additionalContext}` : ""}
Return JSON in this exact shape:
{
  "title": "Quiz title",
  "duration": ${b.duration ?? 45},
  "totalPoints": ${marks},
  "questions": [
    {
      "id": "q1",
      "type": "${types[0]}",
      "text": "Question text",
      "options": ["option", "option", "option", "option"],
      "correctAnswer": "the correct option's text",
      "points": 2,
      "explanation": "Explanation of answer"
    }
  ]
}`;
}

/**
 * The block appended to a quiz request when the first reply came back short.
 *
 * A model asked for 20 questions will often return 10 and call it done, in a
 * perfectly valid reply that nothing downstream can tell is incomplete. The
 * route counts, and asks again for only what is missing — with the stems it
 * already has, so the second batch is new questions and not a rewording of the
 * first. The reply is shaped like the original (a title is still required to
 * pass the shape check) but its `questions` holds only the new ones.
 *
 * `repeated` are questions the paper asks once too often (`quizRepeats`): the
 * new questions replace them, so the model is told which ask not to write again.
 */
export function quizTopUpBlock(isAr: boolean, have: string[], missing: number, repeated: string[] = []): string {
  const list = have.map((t, i) => `${i + 1}. ${t.slice(0, 160)}`).join("\n");
  const again = repeated.map(t => `- ${t.slice(0, 160)}`).join("\n");
  return isAr
    ? `

الورقة تحتوي حاليًا على ${have.length} سؤالًا، وهذه نصوصها:
${list}
${repeated.length ? `
هذه الأسئلة تكرر سؤالًا آخر في الورقة بأرقام أو بصياغة أخرى، وستُستبدل بالأسئلة الجديدة، فلا تكتب سؤالًا من نوعها:
${again}
` : ""}
اكتب ${missing} سؤالًا إضافيًا بالضبط، من الأنواع المطلوبة نفسها وبالشكل نفسه، عن أفكار وحقائق مختلفة عمّا سبق ولا تكرر أيًّا منها ولا تعد صياغته. أعد JSON بالشكل نفسه لكن "questions" فيه الأسئلة الجديدة وحدها (ترقيمها من q${have.length + 1}).`
    : `

The paper so far has ${have.length} questions, with these texts:
${list}
${repeated.length ? `
These questions repeat another one on the paper with other numbers or in other words, and the new questions will replace them, so write none of their kind:
${again}
` : ""}
Write exactly ${missing} MORE questions, of the same requested types and in the same shape, about different ideas and facts from the above — do not repeat or reword any of them. Return the same JSON shape, but "questions" holds only the new questions (numbered from q${have.length + 1}).`;
}

/**
 * The block appended to a worksheet or homework request when the first reply
 * came back short — the quiz's counterpart (`quizTopUpBlock`), for a paper whose
 * questions sit in sections beside an answer key.
 *
 * The new questions arrive as ONE extra section, so the merge never has to
 * guess where they belong; the answer key carries only their entries, numbered
 * on from the questions already there. No worked example: the first reply
 * already has whatever it was going to have.
 */
export function worksheetTopUpBlock(isAr: boolean, have: string[], missing: number): string {
  const list = have.map((t, i) => `${i + 1}. ${t.slice(0, 160)}`).join("\n");
  return isAr
    ? `

الورقة تحتوي حاليًا على ${have.length} سؤالًا، وهذه نصوصها:
${list}

اكتب ${missing} سؤالًا إضافيًا بالضبط، من أنواع الأسئلة المطلوبة نفسها وبالشكل نفسه، عن أفكار مختلفة عمّا سبق ولا تكرر أيًّا منها ولا تعد صياغته. أعد JSON بالشكل نفسه (مع "title" و"instructions" كما هما بإيجاز) لكن "sections" فيه قسم واحد جديد عنوانه «تمارين إضافية» يضم الأسئلة الجديدة وحدها، و"answerKey" فيه إجابات الأسئلة الجديدة وحدها بترقيم "num" يبدأ من ${have.length + 1}. بلا "workedExample".`
    : `

The paper so far has ${have.length} questions, with these texts:
${list}

Write exactly ${missing} MORE questions, of the same requested types and in the same shape, about different ideas from the above — do not repeat or reword any of them. Return the same JSON shape (with "title" and "instructions" repeated briefly), but "sections" holds ONE new section titled "Additional practice" with only the new questions, and "answerKey" holds only the new questions' answers, with "num" numbered from ${have.length + 1}. No "workedExample".`;
}

// ─── Difficulty ──────────────────────────────────────────────────────────────
/**
 * What a difficulty tier actually means, and how it lands on each artifact.
 *
 * The worksheet prompt used to interpolate the level name and stop; the quiz
 * prompt never mentioned `difficulty` at all. So the live path ignored the
 * picker exactly as the offline generator did — see the matching tiering in
 * `artifacts/mobile/services/ai/generators.ts` (`pickTiered`, and the
 * worksheet's `BANDS`). Keep the two in step: a teacher must not get a
 * different paper depending on whether live generation was on.
 *
 * A worksheet SHIFTS its band rather than flattening it — the easy → hard
 * progression is the scaffolding, and a "hard" worksheet that opens at hard
 * has thrown it away. A quiz is a flat assessment and takes the tier straight.
 */
const DIFFICULTY_MEANING_AR: Record<string, string> = {
  easy: "استرجاع وتعريف مباشر، خطوة واحدة، أرقام بسيطة.",
  medium: "تطبيق القاعدة على موقف مألوف، خطوتان أو ثلاث.",
  hard: "مقارنة أو تحليل أو موقف غير مألوف يتطلب اختيار الأسلوب المناسب أولًا.",
  mixed: "وزّع الأسئلة على المستويات الثلاثة (سهل / متوسط / صعب) بدل أن تجعلها كلها متوسطة.",
};

const DIFFICULTY_MEANING_EN: Record<string, string> = {
  easy: "Direct recall or definition; one step; simple numbers.",
  medium: "Apply the rule to a familiar situation; two or three steps.",
  hard: "Comparison, analysis, or an unfamiliar situation where the method must be chosen first.",
  mixed: "Spread the questions across all three levels rather than making them all medium.",
};

/** The three worksheet sections' tiers for a requested level — shifted, not flattened. */
const WORKSHEET_BAND: Record<string, [string, string, string]> = {
  easy: ["easy", "easy", "medium"],
  medium: ["easy", "medium", "hard"],
  hard: ["medium", "hard", "hard"],
};

/**
 * The level meanings for this request: Grade 1 has its own
 * (`FIRST_GRADE_DIFFICULTY_*`), grades 2–4 theirs (`earlyGrade.ts`), and grade 5
 * and up the ones above.
 */
const meaningAr = (b: any) => {
  if (isFirstGrade(b)) return FIRST_GRADE_DIFFICULTY_AR;
  const g = earlyGradeOf(b);
  return g ? earlyDifficultyAr(g) : DIFFICULTY_MEANING_AR;
};
const meaningEn = (b: any) => {
  if (isFirstGrade(b)) return FIRST_GRADE_DIFFICULTY_EN;
  const g = earlyGradeOf(b);
  return g ? earlyDifficultyEn(g) : DIFFICULTY_MEANING_EN;
};

function difficultyKey(b: any): string {
  const d = b.difficulty;
  return d === "easy" || d === "hard" || d === "mixed" ? d : "medium";
}

export function difficultyClauseAr(b: any): string {
  const key = difficultyKey(b);
  if (key === "mixed") return `\nالمستوى: متنوّع. ${meaningAr(b).mixed}`;
  const band = WORKSHEET_BAND[key];
  const label: Record<string, string> = { easy: "سهل", medium: "متوسط", hard: "صعب" };
  return `\nالمستوى المطلوب: ${label[key]} — ${meaningAr(b)[key]}
تدرّج الورقة (التزم به): القسم الأول ${label[band[0]]}، الثاني ${label[band[1]]}، الثالث ${label[band[2]]}.
لا تجعل الأقسام الثلاثة بالمستوى نفسه — التدرّج هو الهدف، والمستوى المطلوب ينقل النطاق لا يلغيه.`;
}

export function difficultyClauseEn(b: any): string {
  const key = difficultyKey(b);
  if (key === "mixed") return `\nDifficulty: mixed. ${meaningEn(b).mixed}`;
  const band = WORKSHEET_BAND[key];
  return `\nRequested difficulty: ${key} — ${meaningEn(b)[key]}
Worksheet progression (follow it): section 1 ${band[0]}, section 2 ${band[1]}, section 3 ${band[2]}.
Do not make all three sections the same level — the progression is the point; the requested level shifts the band rather than removing it.`;
}

export function quizDifficultyClauseAr(b: any): string {
  const key = difficultyKey(b);
  const label: Record<string, string> = { easy: "سهل", medium: "متوسط", hard: "صعب", mixed: "متنوّع" };
  return `\nمستوى الأسئلة: ${label[key]} — ${meaningAr(b)[key]}`;
}

export function quizDifficultyClauseEn(b: any): string {
  const key = difficultyKey(b);
  return `\nQuestion difficulty: ${key} — ${meaningEn(b)[key]}`;
}

// ─── Activity prompt builders ────────────────────────────────────────────────
/**
 * Per-format structure rules for the single-activity generator.
 *
 * The prompt used to inject the type name into one opening sentence and then
 * ask for the same fixed JSON shape for all five formats, so the model had
 * nothing to differentiate on — a "game" came back as the same four
 * cooperative steps with the word game in the title. These clauses say what
 * each format has to STRUCTURALLY contain, mirroring the blueprints the
 * offline generator builds in `artifacts/mobile/services/ai/activityBlueprints.ts`.
 * Keep the two in step: a teacher must not get a different kind of activity
 * depending on whether live generation was on.
 */
const ACTIVITY_FORMAT_RULES_AR: Record<string, string> = {
  individual: `هذا نشاط فردي. يجب أن يتضمن بالترتيب: استرجاع صامت من الذاكرة والدفاتر مغلقة، ثم مثال محلول بالكامل يدرسه الطالب ولا يحله، ثم تدرّب متدرّج (سؤال نصفه محلول ثم سؤال بلا مساعدة)، ثم سؤال يشرح فيه الطالب لنفسه سبب صحة خطوته الأولى.
ممنوع تمامًا: المجموعات، توزيع الأدوار، العروض التقديمية، أي عبارة فيها «قسّم الطلبة» أو «كل مجموعة». حجم المجموعة هو «فردي».
مواد النشاط أدوات فردية (دفتر، بطاقة مثال محلول، ورقة عمل) لا مواد جماعية.`,
  group: `هذا نشاط تعلّم تعاوني بنية جيقسو حقيقية. يجب أن يتضمن: مجموعات أساسية من 4 يأخذ كل فرد فيها مهمة **مختلفة** عن زملائه (اذكر المهام الأربع صراحة)، ثم مجموعات خبراء يجتمع فيها أصحاب المهمة نفسها، ثم عودة كل خبير ليعلّم جزءه، ثم مساءلة فردية عشوائية يُسحب فيها رقم فيعرض صاحبه إجابة مجموعته كاملة.
اشترط أن إجابة المجموعة لا تكتمل بغياب أي جزء — هذا هو الاعتماد المتبادل، وبدونه يعمل طالب واحد ويشاهد ثلاثة.`,
  discussion: `هذا نقاش صفّي، وليس عملًا في مجموعات. يجب أن يتضمن: ادعاءً واحدًا قابلًا للجدل مصاغًا كجملة تقريرية (خطأ شائع معقول، لا عبارة صحيحة يتفق عليها الجميع)، تصويتًا أوليًا، دقيقتَي تفكير فردي صامت يكتب فيهما الطالب موقفه وسببًا واحدًا، مرحلة ثنائية يعيد فيها كل طالب صياغة سبب زميله قبل الرد، نقاشًا صفّيًا تديره بعبارات إدارة الحوار (من يعيد صياغة ما قاله زميله؟ ما دليلك؟ متى يفشل هذا الادعاء؟)، ثم تصويتًا ثانيًا يُقارن بالأول.
ممنوع: أوراق العمل، الأدوار داخل المجموعة، العروض. لا تكشف الحكم على الادعاء قبل الخطوة الأخيرة.
إن كان في هدف النشاط سؤال كتبه المعلم، فاجعله هو سؤال النقاش المكتوب على السبورة بنصّه، بدل ادعاء من عندك؛ وبما أنه سؤال مفتوح، يصبح التصويتان تصويتًا على أقوى الإجابات، مع إبقاء التفكير الفردي الصامت والمرحلة الثنائية وعبارات إدارة الحوار.`,
  "hands-on": `هذا نشاط تطبيقي عملي بمواد ملموسة. يجب أن يُنتج الطلبة شيئًا ماديًا يناسب المادة: في الرياضيات شكلًا يُقاس أو بطاقات تمثّل المسألة، وفي العلوم (الكيمياء والفيزياء والأحياء) نموذجًا مبنيًا من كرات وعيدان أو صلصال، وفي اللغات والمواد الاجتماعية بطاقات من مفاهيم الدرس تُرتَّب أو تُطابَق على لوح. يجب أن يتضمن خطوة يقارن فيها الطلبة ما أنتجوه بما تنص عليه القاعدة أو الصيغة أو **صفحة الكتاب**، ويفسّرون أي فرق أو اختلاف.
قائمة المواد يجب أن تكون أدوات حقيقية تناسب المادة (ورق مقوّى، مقص، كرات وعيدان، صلصال، بطاقات، شريط لاصق، صفحة الكتاب…) لا «أوراق عمل مطبوعة» فقط. لا تشترط المسطرة أو المنقلة إلا إذا كان الدرس يتضمن قياسًا. نشاط يُحلّ كله على الورق ليس نشاطًا تطبيقيًا.`,
  game: `هذه لعبة تعليمية تنافسية، ولا تكفي تسميتها لعبة. يجب أن تتضمن صراحةً: قواعد مكتوبة تُعلن قبل البدء، فرقًا مسمّاة، جولتين على الأقل بنظام نقاط مختلف بينهما (الثانية بمخاطرة/رهان يعلنه الفريق قبل رؤية السؤال)، لوحة نتائج محدَّثة أمام الجميع، مؤقتًا لكل سؤال، وشرط فوز واضح.
واختم بخطوة مراجعة للسؤال الذي أخطأت فيه أكثر الفرق — بلا هذه الخطوة تبقى المتعة وتضيع الفائدة.`,
  warmup: `هذه تهيئة قصيرة في بداية الحصة، لا نسخة مصغّرة من نشاط الحصة. ثلاث خطوات فقط: استرجاع من الذاكرة للمعرفة **السابقة** والدفاتر مغلقة، سؤال تحقّق واحد، ثم جملة تربط ما استُرجع بهدف حصة اليوم.
ممنوع: شرح المحتوى الجديد، المجموعات، العروض، بطاقات الخروج.`,
  debate: `هذه مناظرة رسمية، وليست نقاشًا صفيًا مفتوحًا. يجب أن تتضمن: موضوع مناظرة واحدًا مصاغًا جملةً تقريرية تبدأ بـ«يرى هذا الصف أن…» يمكن الدفاع عن جانبيه بصدق (مسألة طريقة أو قيمة، لا حقيقة لها إجابة واحدة)، فريقين مؤيدًا ومعارضًا **يُوزَّعان بالقرعة** لا باختيار الطلبة، أدوارًا داخل كل فريق (متحدث افتتاح، متحدث رد، متحدث ختام)، وقتًا لتحضير ثلاث حجج لكل منها دليل من الكتاب أو الدرس، جولة بترتيب ثابت ووقت محدد لكل متحدث (افتتاح، ثم ردّ يبدأ بإعادة صياغة حجة الخصم، ثم ختام)، لجنة تحكيم تمنح درجات على معايير معلنة (قوة الحجة، الدليل، الرد على الخصم، الإلقاء) وتعلن السبب، ثم خطوة خروج من الأدوار يكتب فيها كل طالب أقوى حجة سمعها من الجانب الآخر ويصحّح فيها المعلم أي معلومة خاطئة.
للجمهور عمل محدد (تسجيل حجج الجانبين). ممنوع: التصويت على الرأي الشخصي بدل التحكيم بالمعايير، المقاطعة، الرد على الشخص بدل الحجة.
إن كان في هدف النشاط موضوع أو سؤال كتبه المعلم، فاجعله هو موضوع المناظرة بنصّه.`,
  "role-play": `هذا لعب أدوار وتفاوض. يجب أن يتضمن: موقفًا واقعيًا مرتبطًا بموضوع الدرس، وبطاقتَي دور **سرّيتين** متعارضتين في الهدف، في كل منهما هدف وحدّ أدنى لا يُتنازل عنه ومعلومة لا يعرفها الطرف الآخر (اكتب نص البطاقتين كاملًا)، ثلاثيات من مفاوضَين ومراقب يسجّل العروض والتنازلات، خطوة تحضير فردية قبل الكلام، جولة تفاوض محددة الوقت بقواعد معلنة (لا تنازل بلا مقابل، وإعادة صياغة طلب الطرف الآخر قبل تقديم أي عرض)، اتفاقًا مكتوبًا موقّعًا يطبّق مفهومًا من الدرس بالاسم تطبيقًا صحيحًا (أو «لا اتفاق» مع السبب)، ثم خطوة خروج من الأدوار يعرض فيها المراقبون ما سجّلوه ويحسم المعلم أي بند يخالف الدرس.
ممنوع: النقاط والفائز ولوحة النتائج — التفاوض ليس لعبة. ممنوع أن يرى أي طرف بطاقة الآخر.`,
  presentation: `هذا عرض شفهي يتحدث فيه الطلبة أمام جمهور. يجب أن يتضمن: معايير عرض معلنة قبل التحضير (بداية تشدّ الانتباه، فكرة واحدة بمثال، صوت مسموع وتواصل بصري، خاتمة بجملة، الالتزام بالوقت)، محورًا مختلفًا من الدرس لكل متحدث (اذكر المحاور صراحة)، عرضًا قصيرًا من دقيقة إلى دقيقتين، بطاقة إلقاء من ثلاثة أسطر لا نصًا يُقرأ، تدريبًا ثنائيًا مع تغذية راجعة بالمعايير قبل العرض، عروضًا في دوائر صغيرة (نحو 5) يتحدث فيها كل طالب ثم بعض العروض أمام الصف كله، جمهورًا يقيّم بالمعايير ويطرح سؤالًا، ثم تأمّلًا يكتبه المتحدث عن عرضه.
ممنوع: أن يقرأ الطالب فقرة من ورقة، وأن يُكتفى بعرض طالبين أو ثلاثة بينما يشاهد الباقون، والتقييم بالإعجاب العام بدل المعايير.`,
  "peer-teaching": `هذا تعليم أقران في أزواج، وليس جيقسو ولا عملًا جماعيًا. يجب أن يتضمن: أزواجًا يأخذ فيها الطالب (أ) بطاقة تعليم والطالب (ب) بطاقة **مختلفة**، على كل بطاقة سؤال من الدرس مع حلّه (اكتب نص البطاقتين: السؤال والحل)، خطوة «تعلّم لتعلّم» يدرس فيها كل طالب بطاقته وحده ويكتب خطة تعليم قصيرة (الفكرة الأساسية، خطأ يحذّر منه، سؤال يتحقق به من فهم زميله) ويصحّح فيها المعلم أي فهم خاطئ قبل الشرح، جولة يعلّم فيها (أ) زميله ثم جولة يتبادلان فيها الدورين، وقاعدة معلنة: **القلم مع المتعلّم** — المعلّم الصغير يشرح ويسأل ولا يكتب الحل ولا يعطي الإجابة، ثم خطوة برهان أخيرة يحلّ فيها كل طالب وحده سؤالًا **جديدًا** يشبه ما تعلّمه من زميله (اكتب السؤالين الجديدين وإجابتيهما للمعلم)، ويصحّح كل معلّم صغير ورقة زميله أمامه.
اجعل نجاح المتعلّم في سؤال البرهان هو تقييم من علّمه. ممنوع: أن يكون سؤال البرهان هو السؤال الذي شُرح نفسه، وأن يكتب المعلّم الصغير عن زميله، والمجموعات الأكبر من زوج.`,
  "think-pair-share": `هذا نشاط «فكّر – زاوج – شارك» قائم بذاته، وليس نقاشًا حول ادعاء. يجب أن يتضمن: أزواجًا ثابتة، وثلاث دورات على ثلاثة أسئلة من الدرس لها إجابات وتتدرّج (تطبيق مباشر، ثم تطبيق أصعب، ثم سؤال «لماذا؟» يبرّر خطوة أو مفهومًا؛ اكتب الأسئلة الثلاثة وإجاباتها للمعلم)، وفي كل دورة: «فكّر» بوقت محدد وصمت تام يكتب فيه كل طالب إجابته قبل أي كلام، ثم «زاوج» يكتب فيه الزميلان إجابة **واحدة** أفضل من إجابتيهما ويحدّدان ما اختلفا فيه، ثم «شارك» يُسحب فيه اسم عشوائيًا فيجيب صاحبه باسم الزوج ويشير الصف بموافقته، ويثبّت المعلم الإجابة الصحيحة قبل الدورة التالية، ثم خطوة أخيرة يكتب فيها كل طالب وحده إجابة تغيّرت بعد حديثه مع زميله وما الذي غيّرها.
ممنوع: الادعاء القابل للجدل والتصويت (هذا نشاط النقاش)، ونداء المتطوّعين بدل السحب العشوائي، والكلام قبل الكتابة في «فكّر».`,
  "press-conference": `هذا مؤتمر صحفي: خبيران وصحفيون، وليس عرضًا شفهيًا ولا مناظرة ولا تعليم أقران. يجب أن يتضمن: مجموعات من نحو 5 طلبة (خبيران وثلاثة صحفيين)، وبطاقتين للخبيرين على كل بطاقة سؤال من الدرس مع حلّه (اكتب نص البطاقتين: السؤال والحل)، ومجالًا معلنًا لكل خبير، وسلّم أسئلة من ثلاث درجات يكتبه الصحفي قبل المؤتمر (سؤال يتحقّق من معلومة، ثم سؤال يطلب الفهم «كيف/لماذا»، ثم سؤال **متابعة** يبدأ من جملة قالها الخبير ويُكتب أثناء الاستماع)، وخطوة يستعدّ فيها الخبيران بكلماتهما والصحفيون لا يرون البطاقتين، ثم جولتين يجيب فيهما كل خبير عن أسئلة الصحفيين بالتناوب (يسجّل الصحفي ثلاثة أسطر مما سمع)، وقواعد معلنة: الخبير يجيب بكلماته ولا يقرأ بطاقته ولا يخمّن إن لم يعرف ولا يجيب بنعم أو لا فقط، ولا يُكرَّر سؤال سبق، ثم خبرًا من ثلاثة أسطر يكتبه كل صحفي (عنوان، ما قاله الخبير مع معلومة واحدة محدّدة، سؤال بقي بلا جواب) يوقّعه الخبير «دقيق» أو يصحّح معلومة فيه، ثم أفضل سؤال متابعة تقرؤه كل مجموعة مع الجملة التي بُني عليها.
ممنوع: أن يلقي الخبير كلمة متصلة بدل الإجابة عن الأسئلة، وأن يعرف الصحفي الجواب قبل أن يسأل، وسؤال المتابعة الذي لا يبدأ من كلام الخبير، والتقييم بالدرجات أو الفوز.`,
  "gallery-walk": `هذه جولة معرض: ملصقات يتنقّل بينها الطلبة ويعلّقون عليها، وليست تعليم أقران ولا جيقسو ولا مؤتمرًا صحفيًا. يجب أن يتضمن: أزواجًا لكل زوج ملصق وبطاقة سؤال من الدرس (بطاقتان مختلفتان بالتناوب بين الأزواج؛ اكتب نص البطاقتين: السؤال والحل)، وقاعدة تعليق تُعلن قبل أي عمل: يترك الزائر ملاحظتين فقط، «نجمة» لخطوة واضحة **مع سبب وضوحها**، و«سؤالًا» عن خطوة لم يفهم لماذا حدثت، ولا يكتب «صح» أو «خطأ» ولا «أحسنتم» وحدها، وخطوة يحلّ فيها كل زوج سؤال بطاقته على الملصق (كل خطوة في سطر وبجانبها سببها) ويضع دائرة حول الخطوة التي يتوقّع أن يخطئ فيها زملاؤهم، ثم جولتين مؤقتتين يبقى فيهما أحد الزوج مضيفًا عند ملصقه ويزور الآخر ملصق زوج غير زوجه (يقرأ الحل سطرًا سطرًا ويترك نجمة وسؤالًا ويقول السؤال بصوته، ولا يشرح المضيف إلا إذا سُئل ولا يغيّر الملصق أثناء الزيارة)، ويتبادل الزوجان الدورين في الثانية، ثم عودة إلى الملصق يفرز فيها الزوج الأسئلة ويعدّل خطوة واحدة على الأقل بقلم بلون مختلف ويكتب «غيّرنا… لأنّ زميلنا سأل…»، ثم يختار المعلم السؤال الأكثر تكرارًا ويثبّت الإجابة الصحيحة للبطاقتين.
ممنوع: أن يصحّح المعلم الملصقات أثناء الجولة، وأن يشرح المضيف دون أن يُسأل، والملاحظات العامة التي لا تسمّي خطوة، والتقييم بالدرجات أو الفوز.`,
  "fishbowl": `هذه حلقة حوض: دائرة داخلية تحلّ سؤالًا بالحوار ودائرة خارجية تراقب وتعدّ، وليست نقاشًا حول ادعاء ولا جيقسو ولا «فكّر – زاوج – شارك». يجب أن يتضمن: حلقات من 8 إلى 10 طلبة، في كل منها دائرة داخلية من أربعة طلبة مع **كرسي فارغ**، ودائرة خارجية يختار فيها كل مراقب متحدثًا واحدًا يراقبه طوال الجولة، وثلاث حركات إصغاء مكتوبة على السبورة يعدّها المراقب في بطاقته (أعاد بكلماته ما قاله زميله قبل أن يضيف، وسأل زميله «لماذا/كيف»، وبنى على فكرة زميله)، وقواعد معلنة: **أداة الكلام** بيد المتحدث وحده، ولا يتكلم أحد مرتين قبل أن يتكلم الجميع مرة، ومن يجلس على الكرسي الفارغ يسأل سؤالًا واحدًا أو يضيف نقطة واحدة ثم يعود، وجولتين تحلّ فيهما الدائرة الداخلية بالحوار وحده سؤال بطاقة من الدرس وتكتب حلًّا واحدًا متفقًا عليه (اكتب نص البطاقتين: السؤال والحل)، ثم تتبادل الدائرتان المكانين في الجولة الثانية، وخطوة «ما رأيته منك» يقول فيها كل مراقب لمتحدثه عدد كل حركة ومرة واحدة قال فيها شيئًا ساعد الحوار وحركة يجرّبها لاحقًا، دون «أحسنت» أو «لم تكن جيدًا»، ثم خطوة أخيرة يثبّت فيها المعلم الإجابة الصحيحة ويسأل أيّ حركة إصغاء سبقت صحة الحل.
ممنوع: ادعاء قابل للجدل والتصويت (هذا نشاط النقاش)، وأن يتدخل المعلم في الحل أثناء الجولة، وكلام من لا يحمل أداة الكلام، والتقييم بالدرجات أو الفوز.`,
  "numbered-heads": `هذه «الرؤوس المرقمة»: مجموعات تحلّ معًا ثم يُنادى رقم واحد فيشرح صاحبه عن المجموعة كلها، وليست «فكّر – زاوج – شارك» (لا كتابة فردية أولًا) ولا حلقة الحوض (لا مراقبون) ولا التدريس بين الأقران. يجب أن يتضمن: مجموعات من أربعة طلبة لكل طالب رقم من 1 إلى 4 على طاولته، وقاعدة تُعلَن قبل أي عمل: **سيُسحب رقم عشوائيًا** ومن يحمل هذا الرقم يشرح الحل أمام الصف باسم مجموعته، فلا تنتهي المجموعة قبل أن يستطيع كل عضو أن يشرحه؛ وجولتين تحلّ فيهما المجموعات سؤال بطاقة من الدرس معًا وتكتب حلًّا واحدًا متفقًا عليه (اكتب نص البطاقتين: السؤال والحل)، ثم يقول كل طالب الحل لمن بجانبه خطوةً خطوة مع السبب؛ وسحب رقم بلا نظر من كيس أو علبة، يقف صاحبه ويشرح للصف بجمل كاملة ويذكر **السبب بعد كل خطوة** بينما تسكت بقية مجموعته، وتسأله مجموعة أخرى سؤالًا واحدًا «لماذا/كيف»، وفي الجولة الثانية يُسحب رقم مختلف عن الأول؛ ثم خطوة أخيرة يثبّت فيها المعلم الإجابة الصحيحة ويسأل ماذا فعلت المجموعة حتى استطاع من نُودي رقمه أن يشرح.
ممنوع: أن يختار المعلم الرقم بنفسه، وأن تجيب المجموعة أو تهمس لصاحب الرقم، وقول «أحسنت» أو «خطأ» أثناء الشرح، والتقييم بالدرجات أو الفوز.`,
  "reciprocal": `هذا «التدريس التبادلي»: أربعة أدوار تتكلم عن السؤال قبل أن يحسب أحد، وليس الرؤوس المرقمة (لا يُسحب رقم: يتكلم الأربعة بالترتيب في كل جولة) ولا حلقة الحوض (لا مراقبون) ولا «فكّر – زاوج – شارك» (الكلام قبل الكتابة). يجب أن يتضمن: مجموعات من أربعة طلبة لكل طالب بطاقة دور وعلى السبورة سؤال كل دور: **الملخِّص** (ماذا يطلب السؤال بكلماتي؟)، **المتسائل** (ماذا نعرف وماذا نريد؟)، **الموضِّح** (أيّ كلمة أو خطوة قد لا يراها زميل وما معناها؟)، **المتنبِّئ** (ما الخطوة الأولى وكم تقريبًا ستكون الإجابة؟)؛ وقاعدة معلنة: تتكلم الأدوار بهذا الترتيب **ولا يحسب أحد ولا يكتب قبل أن يتكلم الأربعة**؛ وجولتين تتكلم فيهما الأدوار الأربعة على بطاقة من الدرس (اكتب نص البطاقتين: السؤال والحل) ثم تحلّ المجموعة وتكتب حلًّا واحدًا متفقًا عليه ويقارن المتنبِّئ توقّعه بالجواب، وفي الجولة الثانية ينتقل كل طالب إلى الدور التالي؛ وخطوة تقول فيها كل مجموعة أيّ دور أفادها وما قاله؛ ثم خطوة أخيرة يثبّت فيها المعلم الإجابة الصحيحة ويسأل أيّ دور أمسك بخطأ أو غموض قبل الحساب.
ممنوع: أن يحسب أحد أو يكتب قبل أن يتكلم الأدوار الأربعة، وأن يجيب المعلم عن أسئلة الأدوار، وأن يُحاسَب الطالب على توقّع بعيد، والتقييم بالدرجات أو الفوز.`,
  "jigsaw": `هذا «الخبراء والعودة» (جيجسو): المعلومة موزّعة بين زوجين فلا يرى أحدٌ البطاقة الأخرى، وليس التدريس التبادلي (لا أدوار تتكلم على السؤال نفسه) ولا الرؤوس المرقمة (لا يُسحب رقم) ولا مشاركة الأقران العامة. يجب أن يتضمن: مجموعات بيتية من أربعة طلبة تنقسم إلى زوجين، لكل زوج بطاقة مختلفة من الدرس (اكتب نص البطاقتين: السؤال والحل) وقاعدة معلنة: **لن ترى بطاقة زميلك**؛ ثم مجموعات الخبراء: يجتمع حاملو البطاقة نفسها من المجموعات المختلفة ويحلّونها ويكتب كلٌّ ملاحظاته (خطوة وسببها في كل سطر)؛ ثم العودة إلى المجموعة البيتية: يشرح كل خبير بطاقته لزميل من الزوج الآخر **من ملاحظاته وهي مقلوبة** ولا ينظر المستمع ولا يكتب حتى ينتهي الشرح، ويحقّ له أن يسأل «لماذا» و«كيف»، ثم يتبادلان؛ ثم خطوة يحلّ فيها كل طالب وحده السؤال الذي شُرح له ويقارن بملاحظات زميله؛ وخطوة أخيرة يثبّت فيها المعلم الإجابة الصحيحة. ممنوع: أن يعلّم المعلم البطاقة بنفسه، أو أن يرى المستمع بطاقة زميله أو ينسخ حلّه المكتوب، أو أي درجات أو فائز.`,
  "inside-outside": `هذا «الدائرتان» (الدائرة الداخلية والخارجية): الشريك يتغيّر والكلام بصوت مسموع فقط، وليس «فكّر – زاوج – شارك» (زوج ثابت) ولا تعليم الأقران (بطاقة تُعلَّم ثم اختبار مكتوب) ولا جولة الصور (تتحرك اللوحات لا الطلبة). يجب أن يتضمن: دائرتان متقابلتان داخلية وخارجية يصير لكل طالب شريك أمامه، لكل دائرة بطاقة مختلفة من الدرس (اكتب نص البطاقتين: السؤال والحل) وقاعدة معلنة: **الكلام بصوت مسموع ولا يكتب أحد حتى تنتهي الجولات**؛ جولة يسأل فيها الأول بطاقته ويجيب الآخر بكلماته (وإن أخطأ سأله «كيف عرفت؟» بدل أن يقول «خطأ»)، ثم يتبادلان؛ ثم تتحرك الدائرة الداخلية مكانين فيصير لكل طالب **شريك جديد** ويعيدون السؤالين، بقاعدة: **قل شيئًا لم يقله شريكك السابق**؛ وجولة ثالثة كذلك؛ ثم يعود الطلبة إلى مقاعدهم فيكتب كل طالب وحده الإجابة وجملة «أفضل ما سمعته من شريك لي»؛ وخطوة أخيرة يثبّت فيها المعلم الإجابة الصحيحة ويسأل عن الخطأ الذي تكرّر. ممنوع: أن يقف الزوج ذاته طوال النشاط، أو أن يكتب الطلبة قبل انتهاء الجولات، أو أن يصحّح المعلم بصوت عالٍ أثناء الجولات، أو أي درجات أو فائز.`,
  "solution-chain": `هذا «سلسلة الحل»: يُبنى الحل بصوت مسموع خطوة واحدة لكل طالب، وليس التدريس التبادلي (الأدوار تتكلم قبل الحساب لا أثناءه) ولا الرؤوس المرقمة (لا يُسحب رقم) ولا الدائرتين (المجموعة ثابتة والشريك لا يتغيّر). يجب أن يتضمن: مجموعات من أربعة طلبة حول عصا كلام واحدة (قلم)، لكل مجموعة بطاقتان من الدرس (اكتب نص البطاقتين: السؤال والحل)، وقاعدتان معلنتان: **لا يتكلم إلا من يمسك العصا ويقول خطوة واحدة فقط بجملة «الخطوة… لأن…» ثم يمرّرها**، و**لأيّ طالب أن يقول «قف» ويسأل «لماذا؟» فيبرّر صاحب الخطوة خطوته أو يغيّرها**؛ وقاعدة أنه **لا يكتب أحد حتى تصل السلسلة إلى الجواب**؛ سلسلة أولى على البطاقة الأولى ثم يكتب طالب واحد الحل كما قيل ويراجعه الباقون؛ وسلسلة ثانية على البطاقة الثانية تبدأ من طالب آخر؛ وخطوة تحكي فيها كل مجموعة موضعًا قيل فيه «قف» وماذا تغيّر؛ وخطوة أخيرة يثبّت فيها المعلم الإجابة الصحيحة ويسأل أيّ «لماذا؟» كشف خطوة غير دقيقة. ممنوع: أن يقول طالب واحد الحل كاملًا دفعة واحدة، أو الكتابة قبل أن تنتهي السلسلة، أو أن يؤكد المعلم صحة خطوة أثناء السلسلة، أو أي درجات أو فائز.`,
  "say-it-back": `هذا «أعِد ما سمعت»: نشاط استماع في أزواج، وليس فكّر-زاوج-شارك (لا تفكير صامت ولا مشاركة مع الصف بدل الإعادة)، ولا تعليم الأقران (لا يعلّم طالب زميله ولا يُختبر بسؤال جديد)، ولا الدائرتين (الشريك ثابت)، ولا سلسلة الحل (زوج وشرح كامل لا خطوة لكل صوت). يجب أن يتضمن: أزواجًا (متكلم ومستمع) وبطاقتين من الدرس (اكتب نص البطاقتين: السؤال والحل)، وقاعدة واحدة معلنة: **لا يضيف المستمع رأيه ولا يسأل ولا يعترض حتى يعيد ما سمعه بجملة تبدأ بـ«سمعتك تقول…»**، فيقول المتكلم «صحيح» أو يقول «لا، قلت…» ويعيد كلامه؛ وجولة أولى على البطاقة الأولى ثم جولة ثانية يتبادل فيها الزميلان الدورين على الثانية؛ **ولا يكتب أحد شيئًا**؛ وخطوة يحكي فيها كل زوج موضعًا لم تُقبل فيه الإعادة من أول مرة؛ وخطوة أخيرة يثبّت فيها المعلم الإجابة الصحيحة ويسأل متى غيّرت الإعادة ما كان الطالب سيقوله. ممنوع: أن يردّ المستمع قبل أن يعيد ما سمعه، أو الكتابة أثناء الجولتين، أو تصحيح المعلم للحل أثناء الجولتين، أو أي درجات أو فائز.`,
};

const ACTIVITY_FORMAT_RULES_EN: Record<string, string> = {
  individual: `This is an INDIVIDUAL activity. It must contain, in order: silent retrieval from memory with notebooks closed; a fully worked example the student studies rather than solves; faded practice (one half-solved item, then one unaided); and a self-explanation prompt asking why their first step was legal.
Strictly forbidden: groups, role assignment, presentations, any phrase like "divide students into" or "each group". Group size is "Individual".
Materials must be individual tools (notebook, worked-example card, worksheet), not group supplies.`,
  group: `This is a cooperative activity with a real JIGSAW structure. It must contain: home groups of 4 where each member takes a **different** task from their teammates (state all four tasks explicitly); expert groups where students holding the same task meet; a return where each expert teaches their part; and random individual accountability where a drawn number decides who reports the group's whole answer.
Require that the group answer cannot be completed if any part is missing — that interdependence is the point; without it one student works and three watch.`,
  discussion: `This is a whole-class DISCUSSION, not group work. It must contain: one contestable claim written as an assertion (a plausible misconception, not a true statement everyone agrees with); an initial vote; two minutes of silent individual thinking where each student writes a position plus one reason; a paired stage where each student restates their partner's reason before responding; a whole-class discussion run with talk moves (who can restate that? what is your evidence? when does this claim fail?); and a second vote compared with the first.
Forbidden: worksheets, in-group roles, presentations. Do not settle the claim before the final step.
If the activity objective contains a question the teacher wrote, make that question, word for word, the discussion question on the board instead of a claim of your own; since it is an open question, the votes become a vote on the strongest answers, keeping the silent individual thinking, the paired stage and the talk moves.`,
  "hands-on": `This is a HANDS-ON activity with physical materials. Students must produce something physical that suits the subject: in maths a figure to measure, or cards that represent the problem; in the sciences (chemistry, physics, biology) a model built from balls and sticks or clay; in languages and the humanities, cards made from the lesson's concepts, sorted or matched on a board. It must contain a step where students compare what they produced with what the rule, formula or **textbook page** says, and account for any gap or difference.
The materials list must be real equipment that suits the subject (card stock, scissors, balls and sticks, clay, cards, adhesive tape, the textbook page…), not just "printed worksheets". Do not require a ruler or protractor unless the lesson involves measuring. An activity done entirely on paper is not hands-on.`,
  game: `This is a competitive learning GAME — calling it a game is not enough. It must explicitly contain: written rules announced before play; named teams; at least two rounds scored differently (the second with a wager the team declares before seeing the question); a scoreboard updated in full view; a timer per question; and a clear win condition.
Close with a review of the question most teams got wrong — without it the fun stays and the learning does not.`,
  warmup: `This is a short lesson-opening WARM-UP, not a miniature version of the lesson activity. Exactly three steps: retrieval of **prior** knowledge from memory with notebooks closed; one quick check question; and a sentence bridging what was retrieved to today's objective.
Forbidden: teaching the new content, groups, presentations, exit tickets.`,
  debate: `This is a formal DEBATE, not an open class discussion. It must contain: one motion written as an assertion starting "This class believes that…" that can be argued honestly from both sides (a question of method or value, not a fact with a single right answer); a proposition and an opposition team **assigned by drawing lots**, not by students' choice; roles inside each team (opening, rebuttal and closing speaker); preparation time for three arguments, each backed by evidence from the textbook or the lesson; a round in a fixed order with a set time per speaker (openings, then rebuttals that begin by restating the opponent's argument, then closings); a judging panel that scores announced criteria (strength of argument, evidence, answering the opponent, delivery) and gives its reason; and a step-out-of-role where every student writes the strongest argument they heard from the other side and the teacher corrects any inaccurate fact.
The audience has a defined job (recording both sides' arguments). Forbidden: a vote on personal opinion instead of judging by criteria, interruptions, attacking the person instead of the argument.
If the activity objective contains a motion or question the teacher wrote, make it the motion, word for word.`,
  "role-play": `This is a ROLE-PLAY NEGOTIATION. It must contain: a realistic situation linked to the lesson topic; two **secret** role cards with conflicting goals, each with a goal, a limit that will not be conceded and one piece of information the other side does not know (write both cards out in full); groups of three — two negotiators and an observer who records offers and concessions; individual planning before anyone speaks; a timed negotiation with announced rules (no concession without something in return, and restate the other side's request before making any offer); a written, signed agreement that names and correctly applies a concept from the lesson (or "no agreement" with the reason); and a step-out-of-role where observers report what they recorded and the teacher rules on any clause that contradicts the lesson.
Forbidden: points, a winner, a scoreboard — a negotiation is not a game. Neither side may see the other's card.`,
  presentation: `This is an ORAL PRESENTATION where students speak to an audience. It must contain: presentation criteria announced before preparation (an attention-grabbing opening, one idea with an example, an audible voice and eye contact, a one-sentence close, keeping to time); a different topic from the lesson for each speaker (list the topics explicitly); a short talk of one to two minutes; a three-line cue card, not a script to read; paired rehearsal with feedback against the criteria before presenting; presentations in small circles (about 5) where every student speaks, then some talks to the whole class; an audience that scores against the criteria and asks a question; and a reflection the speaker writes on their own talk.
Forbidden: reading a paragraph from a sheet, only two or three students presenting while the rest watch, and assessment by general approval instead of the criteria.`,
  "peer-teaching": `This is PEER TEACHING in pairs, not a jigsaw or group work. It must contain: pairs where student A gets one teaching card and student B a **different** one, each card a question from the lesson with its solution (write both cards out: the question and the solution); a "learn it to teach it" step where each student studies their card alone and writes a short teaching plan (the key idea, a mistake to warn about, a question to check the partner understood), during which the teacher corrects any misunderstanding before it is taught; a round where A teaches B, then a round where they swap; an announced rule that **the learner holds the pen** — the student teacher explains and asks but never writes the solution or gives the answer; and a final proof step where each student solves, alone, a **new** question like the one their partner taught them (write both new questions and their answers for the teacher), and each student teacher marks their partner's answer in front of them.
Make the learner's success on the proof question the assessment of the student who taught them. Forbidden: a proof question that is the one already taught, the student teacher writing for their partner, and groups larger than a pair.`,
  "think-pair-share": `This is THINK-PAIR-SHARE as a routine in its own right, not a discussion of a claim. It must contain: fixed pairs; three cycles on three lesson questions that have answers and climb (direct application, then a harder application, then a "why?" question justifying a step or idea; write all three questions and their answers for the teacher); in every cycle a timed, silent "think" where each student writes an answer before anyone talks, then a "pair" where the two write **one** answer better than both and mark where they differed, then a "share" where a name is drawn at random to answer for the pair, the class signals agreement, and the teacher fixes the correct answer before the next cycle; and a final step where each student writes alone one answer that changed after talking to their partner and what changed it.
Forbidden: a contestable claim and votes (that is the discussion format), calling volunteers instead of drawing names, and talking before writing during "think".`,
  "press-conference": `This is a PRESS CONFERENCE: two experts and reporters, not an oral presentation, a debate or peer teaching. It must contain: groups of about 5 students (two experts and three reporters); two expert cards, each a question from the lesson with its solution (write both cards out: the question and the solution); an announced beat for each expert; a three-rung question ladder each reporter writes before the conference (a question that checks a fact, then a question asking for understanding “how/why”, then a **follow-up** that starts from a sentence the expert said and is written while listening); a preparation step where the experts get ready to answer in their own words while the reporters do not see the cards; two rounds in which each expert answers the reporters’ questions in turn (the reporter notes three lines of what they heard); announced rules: the expert answers in their own words, does not read the card, does not guess if they do not know, and does not answer with only yes or no, and a question already asked is not repeated; then a three-line report each reporter writes (a headline, what the expert said with one specific fact, one question still unanswered) which the expert signs “accurate” or corrects one fact in; then the best follow-up question each group reads out with the sentence it was built on.
Forbidden: the expert giving a continuous talk instead of answering questions, a reporter who knows the answer before asking, a follow-up that does not start from what the expert said, and marks or a winner.`,
  "gallery-walk": `This is a GALLERY WALK: posters that students move between and comment on, not peer teaching, a jigsaw or a press conference. It must contain: pairs, each with a poster and a lesson question card (two different cards alternating between pairs; write both cards out: the question and the solution); a comment rule announced before any work: a visitor leaves exactly two notes, a "star" for a clear step **with the reason it is clear** and a "question" about a step whose reason they cannot see, with no "right" or "wrong" and no "well done" on its own; a step where each pair solves its card on the poster (one step per line with its reason beside it) and circles the step they expect classmates to get wrong; then two timed rounds in which one of each pair stays as host at their poster and the other visits a poster of a different pair (reading the working line by line, leaving a star and a question and saying the question aloud; the host explains only when asked and does not change the poster during the visit), with the pair swapping roles in the second round; then a return to the poster where the pair sorts the questions, changes at least one step in a pen of another colour and writes "We changed… because our classmate asked…"; then the teacher picks the most repeated question and fixes the correct answer to both cards.
Forbidden: the teacher correcting posters during the walk, a host who explains without being asked, general notes that do not name a step, and marks or a winner.`,
  "fishbowl": `This is a FISHBOWL: an inner circle solves a question by talking while an outer circle observes and tallies, not a discussion of a claim, a jigsaw or think-pair-share. It must contain: fishbowls of 8 to 10 students, each with an inner circle of four plus an **empty chair**, and an outer circle in which each observer picks one speaker to watch for the whole round; three listening moves written on the board that the observer tallies on a card (restated in their own words what a classmate said before adding, asked a classmate "why/how", built on a classmate's idea); announced rules: a **talking object** in the speaker's hand only, nobody speaks twice before everyone has spoken once, and whoever sits in the empty chair asks one question or adds one point and then returns; two rounds in which the inner circle solves a lesson card by talking alone and writes one agreed solution (write both cards out: the question and the solution), with the circles swapping places in round two; a "what I saw you do" step in which each observer tells their speaker the count of each move, one time they said something that helped the talk, and one move to try next, with no "well done" or "that was poor"; and a final step where the teacher fixes the correct answer and asks which listening move came before the solution became right.
Forbidden: a contestable claim and votes (that is the discussion format), the teacher stepping into the solution during a round, speaking without the talking object, and marks or a winner.`,
  "numbered-heads": `This is NUMBERED HEADS TOGETHER: groups solve together and then one number is called and its owner explains for the whole group, not think-pair-share (no individual writing first), a fishbowl (no observers) or peer teaching. It must contain: groups of four, each student with a number from 1 to 4 on their desk, and a rule announced before any work: **a number will be drawn at random** and whoever has it explains the solution to the class for their group, so a group is not finished until every member can explain it; two rounds in which the groups solve a lesson card together and write one agreed solution (write both cards out: the question and the solution), then each student says the solution to the student beside them, step by step with the reason; a number drawn without looking from a bag or box, whose owner stands and explains to the class in full sentences giving **the reason after each step** while the rest of their group stays silent, after which another group asks them one "why/how" question, and in round two a different number from the first is drawn; and a final step where the teacher fixes the correct answer and asks what the group did so that the student whose number was called could explain.
Forbidden: the teacher choosing the number, the group answering or whispering to the number's owner, saying "well done" or "wrong" during the explanation, and marks or a winner.`,
  "reciprocal": `This is RECIPROCAL TEACHING: four roles talk about the question before anyone calculates, not numbered heads (no number is drawn: all four speak in order every round), a fishbowl (no observers) or think-pair-share (talk before writing). It must contain: groups of four, each student with a role card, and each role's question on the board: **Summariser** (what does the question ask, in my words?), **Questioner** (what do we know and what do we want?), **Clarifier** (which word or step might a teammate not see, and what does it mean?), **Predictor** (what is the first step and roughly what will the answer be?); an announced rule: the roles speak in this order and **nobody calculates or writes until all four have spoken**; two rounds in which the four roles speak about a lesson card (write both cards out: the question and the solution), then the group solves and writes one agreed solution and the predictor compares their expectation with the answer, and in round two each student moves to the next role; a step in which each group says which role helped it and what it said; and a final step where the teacher fixes the correct answer and asks which role caught a mistake or something unclear before calculating.
Forbidden: calculating or writing before all four roles have spoken, the teacher answering the role questions, marking a student down for a far-off prediction, and marks or a winner.`,
  "jigsaw": `This is the JIGSAW (experts and return): the information is split between two pairs so nobody sees the other card, not reciprocal teaching (no roles talking about the same question), numbered heads (no number is drawn) or general peer sharing. It must contain: home groups of four split into two pairs, each pair with a different card from the lesson (write both cards out: the question and the solution) and an announced rule: **you will not see your teammate's card**; then expert groups: those holding the same card from different groups meet and solve it and each writes notes (one step and its reason per line); then back in the home group: each expert teaches their card to a teammate from the other pair **from their notes, face down**, the listener neither looks nor writes until the explanation ends and may ask “why” and “how”, then they swap; then a step in which each student solves alone the question they were taught and compares with their teammate's notes; and a final step where the teacher fixes the correct answer. Forbidden: the teacher teaching the card, the listener seeing a teammate's card or copying their written solution, and any marks or a winner.`,
  "inside-outside": `This is INSIDE-OUTSIDE CIRCLES: the partner changes and the talk is aloud only, not think-pair-share (a fixed pair), peer teaching (a card is taught and then a written check) or a gallery walk (the posters move, not the students). It must contain: two circles facing each other, inner and outer, so each student has a partner in front of them, each circle with a different card from the lesson (write both cards out: the question and the solution) and an announced rule: **talk aloud and nobody writes until the rounds are over**; a round in which one asks their card and the other answers in their own words (and if wrong, the asker says “how did you know?” instead of “wrong”), then they swap; then the inner circle moves two places so each student has a **new partner** and they repeat the two questions under the rule **say something your last partner did not**; a third round likewise; then the students return to their seats and each writes alone the answer and a sentence “the best thing I heard from a partner”; and a final step where the teacher fixes the correct answer and asks which mistake was repeated. Forbidden: the same pair staying together all through, students writing before the rounds end, the teacher correcting aloud during the rounds, and any marks or a winner.`,
  "solution-chain": `This is the SOLUTION CHAIN: the solution is built aloud, one step per student, not reciprocal teaching (the roles speak before calculating, not during it), numbered heads (no number is drawn) or inside-outside circles (the group stays the same and the partner does not change). It must contain: groups of four round one speaking baton (a pen), each group with two cards from the lesson (write both cards out: the question and the solution), and two announced rules: **only the holder of the baton speaks and says one step only, in the form “The step is… because…”, then passes it on**, and **any student may say “Stop” and ask “why?”, and the speaker must justify the step or change it**; and a rule that **nobody writes until the chain reaches the answer**; a first chain on the first card, after which one student writes the solution as it was said and the others check it; a second chain on the second card that starts from a different student; a step in which each group tells where someone said “Stop” and what changed; and a final step where the teacher fixes the correct answer and asks which “why?” exposed an inexact step. Forbidden: one student saying the whole solution at once, writing before the chain ends, the teacher confirming a step during the chain, and any marks or a winner.`,
  "say-it-back": `This is SAY IT BACK: a listening activity in pairs, not think-pair-share (no silent thinking round and no sharing with the class in place of the restatement), peer teaching (nobody teaches a partner or is tested on a fresh item), inside-outside circles (the partner stays the same) or the solution chain (one pair and a whole explanation, not one step per voice). It must contain: pairs (a speaker and a listener) and two cards from the lesson (write both cards out: the question and the solution), and one announced rule: **the listener may not add an opinion, ask or disagree until they have said back what they heard in a sentence that begins “I heard you say…”**, after which the speaker says “Right” or says “No, I said…” and repeats it; a first round on the first card and a second round where the partners swap roles on the second; **nobody writes anything**; a step in which each pair tells one place where the restatement was not accepted the first time; and a final step where the teacher fixes the correct answer and asks when saying it back changed what the student was going to say. Forbidden: the listener replying before saying back what they heard, writing during the two rounds, the teacher correcting the solution during the rounds, and any marks or a winner.`,
};

/** The format the activity should be built as — `activityVariant` wins. */
function activityFormatKey(b: any): string {
  return b.activityVariant === "warmup" ? "warmup" : (b.activityType ?? "group");
}

export function activityPromptAr(b: any): string {
  const key = activityFormatKey(b);
  const dur = b.duration ?? (key === "warmup" ? 8 : 30);
  const typeLabel: Record<string, string> = {
    individual: "فردي", group: "جماعي تعاوني", discussion: "نقاش صفي",
    "hands-on": "تطبيقي عملي", game: "لعبة تعليمية", warmup: "تهيئة واسترجاع",
    debate: "مناظرة", "role-play": "لعب أدوار وتفاوض", presentation: "عرض شفهي",
    "peer-teaching": "تعليم الأقران",
    "think-pair-share": "فكّر – زاوج – شارك",
    "press-conference": "مؤتمر صحفي",
    "gallery-walk": "جولة المعرض",
    "fishbowl": "حلقة الحوض",
    "numbered-heads": "الرؤوس المرقمة",
    "reciprocal": "التدريس التبادلي",
    "jigsaw": "الخبراء والعودة",
    "inside-outside": "الدائرتان",
    "solution-chain": "سلسلة الحل",
    "say-it-back": "أعِد ما سمعت",
  };
  const rule = ACTIVITY_FORMAT_RULES_AR[key] ?? ACTIVITY_FORMAT_RULES_AR.group;
  return `صمّم نشاطًا تعليميًا ${typeLabel[key] ?? key} لمادة ${b.subject} للصف ${b.grade} حول موضوع "${b.topic}".
مدة النشاط: ${dur} دقيقة.
${b.objectives ? `هدف النشاط: ${b.objectives}` : ""}
${b.additionalContext ? `\nسياق الكتاب المدرسي:\n${b.additionalContext}` : ""}

بنية هذا النوع من الأنشطة — التزم بها ولا تستبدلها ببنية عامة:
${rule}${revisionClauseAr(b, "activity")}${firstGradeClauseAr(b, "activity")}

قواعد عامة:
- مجموع durationMin لكل الخطوات يجب أن يساوي ${dur} بالضبط.
- اكتب خطوات يستطيع المعلم تنفيذها كما هي: ماذا يقول، ماذا يوزّع، كم دقيقة، وماذا يفعل الطلبة.
- يجب أن تعكس المواد والنصائح والتقييم هذا النوع تحديدًا؛ لا تكتب نصائح عن المجموعات في نشاط فردي.

أعد JSON بالشكل الآتي (بالعربية):
{
  "title": "عنوان النشاط",
  "activityType": "${key}",
  "totalDuration": ${dur},
  "objective": "هدف النشاط بجملة واحدة",
  "groupSize": "حجم المجموعة المناسب لهذا النوع",
  "materials": ["مادة 1", "مادة 2"],
  "steps": [
    { "stepNumber": 1, "title": "عنوان الخطوة", "description": "وصف تفصيلي للخطوة", "durationMin": 5 }
  ],
  "teacherTips": ["نصيحة 1", "نصيحة 2"],
  "differentiation": "كيف تتعامل مع الطلبة ذوي المستويات المختلفة",
  "assessment": "كيف تقيّم نجاح النشاط"
}`;
}

export function activityPromptEn(b: any): string {
  const key = activityFormatKey(b);
  const dur = b.duration ?? (key === "warmup" ? 8 : 30);
  const rule = ACTIVITY_FORMAT_RULES_EN[key] ?? ACTIVITY_FORMAT_RULES_EN.group;
  return `Design a ${key} classroom activity for ${b.subject}, ${b.grade}, on the topic "${b.topic}".
Duration: ${dur} minutes.
${b.objectives ? `Lesson objective: ${b.objectives}` : ""}
${b.additionalContext ? `\nTextbook context:\n${b.additionalContext}` : ""}

Structure required for this format — follow it, do not substitute a generic one:
${rule}${revisionClauseEn(b, "activity")}${firstGradeClauseEn(b, "activity")}

General rules:
- The durationMin values must sum to exactly ${dur}.
- Write steps a teacher can run as written: what they say, what they hand out, how long, what students do.
- Materials, tips and assessment must reflect THIS format; never give group advice in an individual activity.

Return JSON in this exact shape:
{
  "title": "Activity title",
  "activityType": "${key}",
  "totalDuration": ${dur},
  "objective": "One-sentence activity objective",
  "groupSize": "The grouping this format requires",
  "materials": ["item 1", "item 2"],
  "steps": [
    { "stepNumber": 1, "title": "Step title", "description": "Detailed step description for the teacher", "durationMin": 5 }
  ],
  "teacherTips": ["tip 1", "tip 2"],
  "differentiation": "How to adapt for different learner levels",
  "assessment": "How to assess activity success"
}`;
}

/**
 * Icons an infographic section may use. The app draws them with Ionicons and
 * swaps anything outside this list for a neutral one, so a model that invents
 * a name costs a generic icon, not a blank square. Keep in step with
 * `INFOGRAPHIC_ICONS` in artifacts/mobile/services/ai/infographic.ts.
 */
export const INFOGRAPHIC_ICONS = [
  "bulb-outline", "book-outline", "calculator-outline", "flask-outline",
  "globe-outline", "leaf-outline", "time-outline", "list-outline",
  "git-compare-outline", "alert-circle-outline", "checkmark-circle-outline",
  "star-outline", "people-outline", "stats-chart-outline", "shapes-outline",
  "water-outline", "planet-outline", "heart-outline", "construct-outline",
  "chatbubbles-outline",
] as const;

export function infographicPromptAr(b: any): string {
  return `صمّم محتوى إنفوجرافيك تعليمي لمادة ${b.subject} للصف ${b.grade} حول موضوع "${b.topic}".
${b.additionalContext ? `\nسياق الكتاب المدرسي:\n${b.additionalContext}` : ""}

الإنفوجرافيك صفحة واحدة يلخّص الدرس بصريًا للطلبة. قواعد:
- عبارات قصيرة لا فقرات: كل نقطة 12 كلمة على الأكثر.
- keyFacts: من 3 إلى 4 حقائق أو مصطلحات أساسية؛ label كلمة أو كلمتان، value جملة قصيرة أو رقم أو قانون.
- sections: من 3 إلى 5 أقسام، لكل قسم عنوان قصير و2 إلى 4 نقاط.
- icon لكل قسم من هذه القائمة فقط: ${INFOGRAPHIC_ICONS.join("، ")}.
- takeaway: جملة واحدة يتذكّرها الطالب.
- التزم بمصطلحات الكتاب المدرسي الأردني ومستوى الصف. اكتب الرياضيات بترميز نصي بسيط (x^2، 3/4) لا LaTeX.

أعد JSON بالشكل الآتي (بالعربية):
{
  "title": "عنوان الإنفوجرافيك",
  "subtitle": "سطر تعريفي قصير",
  "keyFacts": [{ "label": "مصطلح", "value": "تعريف قصير" }],
  "sections": [{ "heading": "عنوان القسم", "icon": "bulb-outline", "points": ["نقطة 1", "نقطة 2"] }],
  "takeaway": "الفكرة الأهم في جملة"
}${firstGradeClauseAr(b, "visual")}`;
}

export function infographicPromptEn(b: any): string {
  return `Design the content of a one-page educational infographic for ${b.subject}, ${b.grade}, on "${b.topic}".
${b.additionalContext ? `\nTextbook context:\n${b.additionalContext}` : ""}

The infographic summarises the lesson visually for students. Rules:
- Short phrases, never paragraphs: at most 12 words per point.
- keyFacts: 3 to 4 key facts or terms; label is one or two words, value a short sentence, number or formula.
- sections: 3 to 5 sections, each with a short heading and 2 to 4 points.
- Each section's icon must come from this list only: ${INFOGRAPHIC_ICONS.join(", ")}.
- takeaway: one sentence a student will remember.
- Use the Jordanian textbook's terminology and the grade's level. Write maths in plain notation (x^2, 3/4), never LaTeX.

Return JSON in this exact shape:
{
  "title": "Infographic title",
  "subtitle": "One short intro line",
  "keyFacts": [{ "label": "Term", "value": "Short definition" }],
  "sections": [{ "heading": "Section heading", "icon": "bulb-outline", "points": ["point 1", "point 2"] }],
  "takeaway": "The single most important idea"
}${firstGradeClauseEn(b, "visual")}`;
}
