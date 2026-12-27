/**
 * Book questions first, on worksheets, homework and quizzes.
 *
 * The model (or the pool) writes the paper; every short-answer and
 * multiple-choice slot of a lesson that has real NCCD items is then filled from
 * the book, keeping the slot's marks. Only what the books cannot fill stays
 * model-written. Done on the way out, never stored: the pooled artifact is
 * unchanged, so turning the switch off restores it.
 *
 * Behind `BOOK_ITEMS_LIVE`, the exams' switch — see `isBookItemsLiveOn`.
 */
import {
  bookCitation,
  bookItemsForLesson,
  bookStatusLabel,
  displayMath,
  takeBookItem,
  type BookItem,
} from "@workspace/curriculum/bookItems";

type Raw = Record<string, unknown>;
type Slot = "multiple_choice" | "short_answer";

const SHORT: readonly ("exercise" | "unit-test")[] = ["exercise", "unit-test"];
const promptOf = (item: BookItem) => displayMath(`${item.instruction}\n${item.stem}`);
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** A multiple-choice item's options and key as printed, or null when the key is not among them. */
function choiceOf(item: BookItem): { options: string[]; answer: string } | null {
  const raw = item.options ?? [];
  const at = raw.indexOf(item.computedAnswer);
  if (raw.length < 3 || at < 0) return null;
  const options = raw.map(displayMath);
  return { options, answer: options[at]! };
}

/** One unspent item for a slot: unseen ones first, then any. */
function drawer(lessonId: string, avoid: ReadonlySet<string>) {
  const all = bookItemsForLesson(lessonId).filter(i => i.kind !== "unit-test-mcq" || choiceOf(i));
  const unseen = all.filter(i => !avoid.has(squash(promptOf(i))));
  const session = new Set<string>();
  return (slot: Slot): BookItem | null => {
    const kind = slot === "multiple_choice" ? "unit-test-mcq" as const : SHORT;
    return takeBookItem({ lessonId, kind, session, pool: unseen })
      ?? takeBookItem({ lessonId, kind, session, pool: all });
  };
}

type Draw = ReturnType<typeof drawer>;

/** Put a book item's question into a worksheet or quiz question, keeping its marks and id. */
function fill(question: Raw, item: BookItem): { answer: string } {
  const choice = item.kind === "unit-test-mcq" ? choiceOf(item) : null;
  question.text = promptOf(item);
  delete question.answer;
  delete question.fromBank;
  delete question.visual;
  if (item.visual) question.visual = item.visual;
  if (choice) question.options = choice.options;
  else delete question.options;
  return { answer: choice?.answer ?? displayMath(item.computedAnswer) };
}

const teacherNote = (item: BookItem) =>
  [bookCitation(item, "ar"), bookStatusLabel(item, "ar")].filter((s): s is string => !!s);

function fillWorksheet(paper: Raw, draw: Draw): void {
  const key = Array.isArray(paper.answerKey) ? (paper.answerKey as Raw[]) : [];
  let num = 0;
  for (const section of Array.isArray(paper.sections) ? (paper.sections as Raw[]) : []) {
    const type = String(section.type ?? "");
    for (const question of Array.isArray(section.questions) ? (section.questions as Raw[]) : []) {
      num += 1;
      if (type !== "multiple_choice" && type !== "short_answer" && type !== "mixed") continue;
      const hasOptions = Array.isArray(question.options) && question.options.length > 0;
      const item = draw(hasOptions ? "multiple_choice" : "short_answer");
      if (!item) continue;
      const { answer } = fill(question, item);
      const entry = key.find(k => Number(k.num) === num);
      const next = { num, answer, solution: teacherNote(item), fromBook: true };
      if (entry) Object.assign(entry, next);
      else key.push(next);
    }
  }
  paper.answerKey = key;
}

function fillQuiz(paper: Raw, draw: Draw): void {
  for (const question of Array.isArray(paper.questions) ? (paper.questions as Raw[]) : []) {
    const type = question.type;
    if (type !== "multiple_choice" && type !== "short_answer") continue;
    const item = draw(type);
    if (!item) continue;
    const { answer } = fill(question, item);
    question.correctAnswer = answer;
    question.explanation = teacherNote(item).join(" — ");
  }
}

export function useBookQuestions(
  kind: "worksheet" | "homework" | "quiz",
  content: unknown,
  body: Record<string, unknown>,
  enabled: boolean,
): unknown {
  const lessonId = typeof body.lessonId === "string" ? body.lessonId : "";
  // The items' instructions are Arabic, and a remedial paper is about a class's
  // mistakes rather than a lesson's coverage.
  if (!enabled || body.language === "english" || body.remedial || !bookItemsForLesson(lessonId).length) return content;
  if (typeof content !== "object" || content === null) return content;
  const avoid = new Set((Array.isArray(body.avoid) ? body.avoid : []).map(s => squash(String(s))));
  const paper = structuredClone(content) as Raw;
  const draw = drawer(lessonId, avoid);
  if (kind === "quiz") fillQuiz(paper, draw);
  else fillWorksheet(paper, draw);
  return paper;
}
