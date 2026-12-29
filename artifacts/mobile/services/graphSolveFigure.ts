/**
 * A coordinate plane for «حل النظام بيانيًا».
 *
 * A question that asks the student to solve two (or more) equations graphically used to print no
 * plane at all: the app drew a curve only when the model returned a `visual`, and a model asked for
 * a figure rarely does for a "solve by graphing" stem. The teacher then handed out graph paper.
 *
 * The plane is DERIVED from the question's own text, never from the model: the same scan the class
 * slides use (`scanGraphCommands`) reads the latin equations, and the gate (`resolveFigure`) judges
 * the drawing. So the picture can never disagree with the stem, and an edit to the stem just
 * re-derives it (`quizEdits.ts`). No marked points: the plane must not print the intersection.
 *
 * Refuses (returns null) rather than draw half a picture: fewer than two plottable equations, or one
 * the scan could not plot (`unplottable`), or a stem that does not ask for a graphical solution.
 */
import { resolveFigure, type Figure } from '@workspace/figure';
import { scanGraphCommands } from './classMedia.ts';
import { expressionFromCommand } from './deckVisuals.ts';

/** «بيانيًا / بيانياً / بالرسم / بالتمثيل البياني» and the English phrasings, after diacritics are stripped. */
const ASKS_GRAPHICALLY_AR = /بيانيا|بالرسم|بالتمثيل البياني|بالتمثيل بيانيا|بطريقه الرسم|بالطريقه البيانيه|بالطريقه الرسم/;
const ASKS_GRAPHICALLY_EN = /\bgraphical(?:ly)?\b|\bby graphing\b|\bby drawing\b|\bgraph (?:the|each|both|these) (?:system|equations?|lines?|functions?)\b|\bsketch (?:the|both) (?:graphs?|lines?)\b/i;

export function asksGraphicalSolution(text: string): boolean {
  const ar = text
    .replace(/[\u064B-\u0652\u0640]/g, '') // tashkeel, tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه');
  return ASKS_GRAPHICALLY_AR.test(ar) || ASKS_GRAPHICALLY_EN.test(text);
}

// ponytail: fixed window, fine for textbook systems (small integers). Fit it to the intersection if a stem ever lands off-screen.
const WINDOW: [number, number] = [-6, 6];

/** The plane for a stem, or null when it does not ask for a graphical solution or cannot be drawn whole. */
export function graphSolveFigure(text: string): Figure | null {
  if (!text || !asksGraphicalSolution(text)) return null;
  const { commands, unplottable } = scanGraphCommands(text, 3);
  if (commands.length < 2 || unplottable.length > 0) return null;
  const exprs = commands.map(expressionFromCommand);
  if (exprs.some(e => e === null)) return null;
  return resolveFigure({ kind: 'function-graph', functions: exprs.map(expr => ({ expr })), x: WINDOW });
}

type Planed = { text: string; visual?: Figure; planeOff?: true };

/**
 * The question with its plane, if it needs one. Never replaces a drawing the question already has,
 * and never overrides a teacher who turned the plane off (`planeOff`).
 */
export function withSolvePlane<Q extends Planed>(q: Q): Q {
  if (q.visual || q.planeOff) return q;
  const visual = graphSolveFigure(q.text);
  return visual ? { ...q, visual } : q;
}

/** Does this question qualify for the teacher's «إخفاء/إظهار المستوى» switch? */
export const canTogglePlane = (q: Planed): boolean => graphSolveFigure(q.text) !== null;

/** Flip the switch: hide the plane (and remember it), or bring it back. */
export function toggleSolvePlane<Q extends Planed>(q: Q): Q {
  if (q.visual) {
    const { visual: _v, ...rest } = q;
    return { ...rest, planeOff: true } as Q;
  }
  const { planeOff: _off, ...rest } = q;
  return withSolvePlane(rest as Q);
}
