/**
 * The server's half of the built-in drawings: a figure the model wrote on a
 * question or a slide is kept only if the shared gate accepts it, and only on a
 * request whose prompt asked for figures (Grade 1–3 maths). Everything else is
 * stripped, so a pooled artifact never carries a drawing nobody checked.
 *
 * A figure that fails is dropped alone and the question stays — unless the
 * question's own words lean on it («الشكل الآتي»), in which case the question
 * is removed and the route's existing top-up call asks for a replacement.
 */
import { resolveFigure } from "@workspace/figure";

const POINTS_AR = /(الشكل|الرسم|الصورة|خط الأعداد|لوحة الأعداد|إطار العشرة|مثلث الحقائق|مثلث العلاقات)\s*(الآتي|الآتية|التالي|التالية|الظاهر|الظاهرة|أدناه|المرسوم|المجاور|أمامك)/u;
const POINTS_EN = /\b(the\s+(following|shown|given)\s+(figure|picture|diagram|number line|chart|ten frame|triangle)|in\s+the\s+(figure|picture|diagram)|(figure|picture|diagram)\s+(below|above|shown))\b/i;

export function pointsAtFigure(text: string): boolean {
  return POINTS_AR.test(text) || POINTS_EN.test(text);
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);

/** Gate one question's `visual`. Returns true when the question must go. */
function gateOne(q: Rec, early: boolean): boolean {
  if (!("visual" in q)) return false;
  const raw = q.visual;
  delete q.visual;
  if (!early) return false;
  const figure = resolveFigure(raw, { early: "question" });
  if (figure) {
    q.visual = figure;
    return false;
  }
  return pointsAtFigure(String(q.text ?? ""));
}

export function gateQuestionVisuals(kind: "worksheet" | "homework" | "quiz", parsed: unknown, early: boolean): { removed: number } {
  if (!isRec(parsed)) return { removed: 0 };
  let removed = 0;
  if (kind === "quiz") {
    if (!Array.isArray(parsed.questions)) return { removed: 0 };
    const kept = parsed.questions.filter(q => {
      if (!isRec(q)) return true;
      const drop = gateOne(q, early);
      if (drop) removed += 1;
      return !drop;
    });
    parsed.questions = kept;
    return { removed };
  }
  // A worksheet's key is by flat position across sections, so a removed question
  // takes its key row with it and everything after is renumbered.
  if (!Array.isArray(parsed.sections)) return { removed: 0 };
  const gone = new Set<number>();
  let pos = 0;
  for (const sec of parsed.sections) {
    if (!isRec(sec) || !Array.isArray(sec.questions)) continue;
    sec.questions = sec.questions.filter(q => {
      pos += 1;
      if (!isRec(q)) return true;
      const drop = gateOne(q, early);
      if (drop) gone.add(pos);
      return !drop;
    });
  }
  removed = gone.size;
  if (removed > 0) {
    parsed.sections = parsed.sections.filter(s => !isRec(s) || !Array.isArray(s.questions) || s.questions.length > 0);
    if (Array.isArray(parsed.answerKey)) {
      parsed.answerKey = parsed.answerKey
        .filter(k => !isRec(k) || !gone.has(Number(k.num)))
        .map((k, i) => (isRec(k) ? { ...k, num: i + 1 } : k));
    }
  }
  return { removed };
}

/** A slide's `visual` that is one of the four early kinds: gated, or undefined. */
export function gateSlideFigure(raw: unknown, slideType: unknown): unknown {
  const role = slideType === "question" || slideType === "challenge" ? "question" : "teaching";
  return resolveFigure(raw, { early: role }) ?? undefined;
}

export const EARLY_FIGURE_KIND_NAMES = ["number-line", "ten-frame", "hundred-chart", "fact-triangle"] as const;
export const isEarlyVisualKind = (raw: unknown): boolean => isRec(raw) && (EARLY_FIGURE_KIND_NAMES as readonly string[]).includes(String(raw.kind));
