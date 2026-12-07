/**
 * The «ارسم» worksheet format for Grade 7 «العلاقات بين الزوايا» — draw on paper (spec 2026-12-06, slice 1b).
 *
 * A pick is built from ONE parameter set (θ, and α for the vertical draw): the stem, the blank figure the
 * student is given, the finished figure the key shows and the key's text all come from it, so they cannot
 * disagree. Nothing here is verified by anything and none of it claims to be: no `verified`,
 * `verificationSource` or `check` — marking a drawing stays with the teacher.
 *
 * A leaf of the format machinery: `formatsBank.ts` imports this file, never the other way round.
 */
import type { AnglesFigure } from '@workspace/figure';
import { isChemContext } from './chemistry.ts';
import { topicFor } from './topics.ts';
import { int, pick, type Rng } from './topicKit.ts';
import type { KBLesson, Lang } from './index.ts';

export type DrawKind = 'angle' | 'supplement' | 'vertical';

export interface DrawPick {
  /** The stem, in the requested language (Latin digits). */
  problem: string;
  /** What the student is given. */
  blank: AnglesFigure;
  /** What the key shows. */
  finished: AnglesFigure;
  /** The key's text, in the requested language. */
  answer: string;
  draw: DrawKind;
}

const MINUS = '−';

/** The grade the lesson belongs to: `topicFor` picks a generator by title AND grade. */
const GRADE = 7;

/**
 * Is this the Grade 7 lesson «العلاقات بين الزوايا»?
 *
 * Decided by the bank's own router — `topicFor`, which folds hamza, tashkeel and punctuation and then matches
 * the whole title against `T('angle_relations', /^العلاقات بين الزوايا$/, …)` in `geometry.ts` — over the
 * names the bank tries (`topicForLesson`: the topic, then the Arabic title). So the chip and the bank agree on
 * which lessons are this lesson, and a title that merely mentions «زوايا» (a chemistry bond-angle lesson,
 * «زوايا المثلث») is not.
 */
export function drawAnglesLesson(topic: string, kb: KBLesson | null, subject?: string): boolean {
  if (isChemContext(topic, kb, subject)) return false;
  return [topic, kb?.titleAr ?? ''].some(t => !!t && topicFor(t, GRADE)?.id === 'angle_relations');
}

const KINDS: DrawKind[] = ['angle', 'supplement', 'vertical'];

/** A draw question for the lesson, or null when it is not this lesson or every draw has been spent this pass. */
export function pickDraw(
  topic: string, kb: KBLesson | null, lang: Lang, session: Set<string>, rng: Rng = Math.random,
): DrawPick | null {
  if (!drawAnglesLesson(topic, kb)) return null;
  const ar = lang === 'ar';
  for (let tries = 0; tries < 20; tries++) {
    const draw = pick(rng, KINDS);
    const theta = 5 * int(rng, 6, 30); // 30…150
    const id = `draw:${draw}:${theta}`;
    if (session.has(id)) continue;
    session.add(id);

    if (draw === 'angle') {
      return {
        draw,
        problem: ar
          ? `ارسم الزاوية AOB التي قياسها ${theta}°، رأسها O وأحد ضلعيها OA المرسوم.`
          : `Draw angle AOB measuring ${theta}°, with vertex O and one arm OA (already drawn).`,
        blank: { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] },
        finished: {
          kind: 'angles', vertex: 'O',
          rays: [{ deg: 0, label: 'A' }, { deg: theta, label: 'B' }],
          arcs: [{ from: 0, to: 1, given: theta }],
        },
        answer: ar
          ? `الضلع OB يصنع ${theta}° مع OA (تُقاس بالمنقلة من OA).`
          : `Arm OB makes ${theta}° with OA (measured with a protractor from OA).`,
      };
    }

    if (draw === 'supplement') {
      const other = 180 - theta;
      return {
        draw,
        problem: ar
          ? `النقاط A و O و C على استقامة واحدة، والزاوية AOB = ${theta}°. ارسم الشعاع OC على امتداد AO، ثم أوجد قياس الزاوية BOC.`
          : `Points A, O and C lie on one straight line, and angle AOB = ${theta}°. Draw ray OC along the extension of AO, then find the measure of angle BOC.`,
        blank: {
          kind: 'angles', vertex: 'O',
          rays: [{ deg: 0, label: 'A' }, { deg: theta, label: 'B' }],
          arcs: [{ from: 0, to: 1, given: theta }],
        },
        finished: {
          kind: 'angles', vertex: 'O',
          rays: [{ deg: 0, label: 'A' }, { deg: theta, label: 'B' }, { deg: 180, label: 'C' }],
          arcs: [{ from: 0, to: 1, given: theta }, { from: 1, to: 2, given: other }],
        },
        answer: `BOC = 180° ${MINUS} ${theta}° = ${other}°`,
      };
    }

    // vertical: the stem gives θ (a slide, or any reading of the bare stem, must be answerable) and names the
    // two rays to draw. θ is also the blank's printed arc, so printing it gives nothing away.
    const alpha = 10 * int(rng, 0, 17);
    return {
      draw,
      problem: ar
        ? `الزاوية AOB قياسها ${theta}°. ارسم الشعاع OC امتدادًا للشعاع AO، والشعاع OD امتدادًا للشعاع BO، ثم أوجد قياس الزاوية COD.`
        : `Angle AOB measures ${theta}°. Draw ray OC as the extension of AO and ray OD as the extension of BO, then find the measure of angle COD.`,
      blank: {
        kind: 'angles', vertex: 'O',
        rays: [{ deg: alpha, label: 'A' }, { deg: alpha + theta, label: 'B' }],
        arcs: [{ from: 0, to: 1, given: theta }],
      },
      finished: {
        kind: 'angles', vertex: 'O',
        rays: [
          { deg: alpha, label: 'A' }, { deg: alpha + theta, label: 'B' },
          { deg: alpha + 180, label: 'C' }, { deg: (alpha + theta + 180) % 360, label: 'D' },
        ],
        arcs: [{ from: 0, to: 1, given: theta }, { from: 2, to: 3, given: theta }],
      },
      answer: ar
        ? `COD = ${theta}° لأن الزاويتين المتقابلتين بالرأس متساويتان.`
        : `COD = ${theta}° because vertical angles are equal.`,
    };
  }
  return null;
}
