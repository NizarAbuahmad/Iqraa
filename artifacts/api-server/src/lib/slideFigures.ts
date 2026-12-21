/**
 * The server's half of the built-in drawings on a SLIDE (number line, counters, hundred chart, fact triangle):
 * a drawing the model wrote on a slide, or on a lesson explanation's concept or worked example, is kept only if
 * the shared gate accepts it (`slideFigure`, which also decides what a slide that teaches may draw), only if its
 * kind is one this request was offered (`slideFigureKindsFor`), and, on a slide that asks, only if its answer key
 * agrees with it and does not read off it. Everything else is dropped alone and the slide keeps its words.
 *
 * Runs before anything is stored or pooled, so a bad drawing never reaches another teacher. A kind the request
 * was not offered is stripped too: a model that draws one nobody asked for must not get it stored.
 */
import { figureAnswerAgrees, figureLeaksAnswer, isSlideFigureKind, slideFigure, type Figure, type SlideFigureKind } from "@workspace/figure";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);

/** A slide's `visual` is one of the four early drawings (bare, or already wrapped as the app stores it). */
export function isSlideVisual(raw: unknown): boolean {
  if (!isRec(raw)) return false;
  const inner = raw["kind"] === "figure" && isRec(raw["figure"]) ? raw["figure"] : raw;
  return isSlideFigureKind(inner["kind"]);
}

/**
 * The drawing to keep, or null. `answer` is the key of a slide that asks: a bare number is checked against the
 * drawing, anything in words cannot be judged and passes (as for a worksheet question).
 */
export function keepSlideFigure(
  raw: unknown,
  role: "question" | "teaching",
  offered: readonly SlideFigureKind[],
  answer?: unknown,
): Figure | null {
  const figure = slideFigure(raw, role);
  if (!figure || !(offered as readonly string[]).includes(figure.kind)) return null;
  if (role === "question") {
    const key = typeof answer === "number" && Number.isFinite(answer) ? String(answer) : answer;
    if (typeof key === "string" && (!figureAnswerAgrees(figure, key) || figureLeaksAnswer(figure, key))) return null;
  }
  return figure;
}

/** What a whole-class question slide's key reads as: its `answer`, else the option it points at. */
export function slideKey(slide: Rec): unknown {
  if (typeof slide["answer"] === "string" && slide["answer"].trim() !== "") return slide["answer"];
  const options = slide["options"];
  const at = slide["correctIndex"];
  return Array.isArray(options) && typeof at === "number" ? options[at] : undefined;
}

/** The role a deck slide plays: a question or a challenge asks; every other slide teaches. */
export const slideRole = (type: unknown): "question" | "teaching" =>
  type === "question" || type === "challenge" ? "question" : "teaching";

/**
 * A lesson explanation's concepts and worked example may carry a drawing as `visual` (a bare figure, which is how
 * the student's cards read it). Graphs and vectors are left alone (the student's screen gates them as it draws);
 * the four early drawings are gated here, before the explanation is pooled. A concept explains, so it takes a
 * complete drawing; the worked example asks first and reveals after, so it takes a question drawing whose key
 * (`workedExample.answer`) agrees with it.
 */
export function gateTeachingVisuals<T>(parsed: T, offered: readonly SlideFigureKind[]): T {
  if (!isRec(parsed)) return parsed;
  const gate = (raw: unknown, role: "question" | "teaching"): Rec | null => {
    if (!isRec(raw) || !isSlideVisual(raw["visual"])) return null;
    const { visual, ...rest } = raw;
    const figure = keepSlideFigure(visual, role, offered, role === "question" ? raw["answer"] : undefined);
    return figure ? { ...rest, visual: figure } : rest;
  };
  const out: Rec = { ...parsed };
  if (Array.isArray(out["concepts"])) out["concepts"] = out["concepts"].map(c => gate(c, "teaching") ?? c);
  const worked = gate(out["workedExample"], "question");
  if (worked) out["workedExample"] = worked;
  return out as T;
}
