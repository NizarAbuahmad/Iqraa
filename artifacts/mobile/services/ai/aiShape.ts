/**
 * Puts a generated reply into the shape its type promises, where it enters the app.
 *
 * The server only checks that the load-bearing fields are not empty, so a model that answers «homework» with a list of
 * lines, or a check with `content` as an object, passes it, is pooled, and is served to every teacher who asks for that
 * lesson. The screens read these as strings (`.trim()`), and the slide builder threw on them.
 *
 * Free of react-native so `node --test` can load it.
 */
import type { ActivityOutput, ActivitySlide, LessonPlanOutput, QuizOutput, WorksheetOutput } from './AIService.ts';
import type { InfographicOutput } from './infographic.ts';

/**
 * What a value should be. `text` and `number` are coerced; `list` is always there afterwards (empty if the reply held
 * nothing usable); `maybe` is a list the screens may do without, one value read as a list of one; `only` is such a
 * list that is dropped unless a list was sent (one «option» is not a choice); an object names only the keys to shape.
 */
type Spec = 'text' | 'number' | { list: Spec } | { maybe: Spec } | { only: Spec } | { [key: string]: Spec };

/** A string as it is; a list or an object as its values, one per line. */
function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (!value || typeof value !== 'object') return '';
  return Object.values(value).map(asText).filter(Boolean).join('\n');
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function asList(value: unknown, item: Spec): unknown[] {
  if (typeof item === 'object') return (Array.isArray(value) ? value : []).filter(isRecord).map(v => shape(v, item));
  return (Array.isArray(value) ? value : [value]).map(v => shape(v, item)).filter(v => v !== '');
}

function shape(value: unknown, spec: Spec): unknown {
  if (spec === 'text') return asText(value);
  if (spec === 'number') return Number(value) || 0;
  if ('list' in spec) return asList(value, spec.list as Spec);
  if ('maybe' in spec) return asList(Array.isArray(value) ? value : [value], spec.maybe as Spec);
  if ('only' in spec) return Array.isArray(value) ? asList(value, spec.only as Spec) : undefined;
  const out = { ...(isRecord(value) ? value : {}) };
  for (const [key, inner] of Object.entries(spec)) {
    const wantsList = typeof inner === 'object' && 'list' in inner;
    if (key in out || wantsList) out[key] = shape(out[key], inner);
    if (out[key] === undefined) delete out[key];
  }
  return out;
}

const texts: Spec = { list: 'text' };

const PLAN: Spec = {
  title: 'text', grade: 'text', subject: 'text', priorReview: 'text', introduction: 'text', mainActivity: 'text',
  guidedPractice: 'text', independentPractice: 'text', closure: 'text', assessment: 'text', differentiation: 'text',
  homework: 'text', objectives: texts, materials: texts,
};

const WORKSHEET: Spec = {
  title: 'text', instructions: 'text',
  sections: { list: { title: 'text', questions: { list: { text: 'text', answer: 'text', options: { only: 'text' }, points: 'number' } } } },
  answerKey: { list: { num: 'number', answer: 'text', solution: { maybe: 'text' } } },
};

const QUIZ: Spec = {
  title: 'text', duration: 'number', totalPoints: 'number',
  questions: { list: { text: 'text', correctAnswer: 'text', explanation: 'text', options: { only: 'text' }, points: 'number' } },
};

const ACTIVITY: Spec = {
  title: 'text', activityType: 'text', objective: 'text', groupSize: 'text', differentiation: 'text', assessment: 'text',
  totalDuration: 'number', materials: texts, teacherTips: texts,
  steps: { list: { title: 'text', description: 'text', stepNumber: 'number', durationMin: 'number' } },
};

const INFOGRAPHIC: Spec = {
  title: 'text', subtitle: 'text', takeaway: 'text',
  keyFacts: { list: { label: 'text', value: 'text' } },
  sections: { list: { heading: 'text', icon: 'text', points: texts } },
};

const SLIDE_TEXT = ['title', 'content', 'hint', 'answer'] as const;
const SLIDE_LISTS = ['options', 'graphCommands'] as const;

export const shapeLessonPlan = (plan: LessonPlanOutput): LessonPlanOutput => {
  // `objectives` and `materials` are only shaped when sent: a plan without them stays without them.
  const sent = Object.fromEntries(Object.entries(PLAN as Record<string, Spec>).filter(([k]) => k in (plan ?? {})));
  return shape(plan, sent) as LessonPlanOutput;
};

/** Nothing to show is a failed generation, the same as a reply the server refused. */
function needs<T>(out: T, has: boolean): T {
  if (!has) throw new Error('The generated reply had nothing to show.');
  return out;
}

export function shapeWorksheet(reply: WorksheetOutput): WorksheetOutput {
  const out = shape(reply, WORKSHEET) as WorksheetOutput;
  return needs(out, out.sections.some(s => s.questions.length > 0));
}

export function shapeQuiz(reply: QuizOutput): QuizOutput {
  const out = shape(reply, QUIZ) as QuizOutput;
  return needs(out, out.questions.length > 0);
}

export function shapeActivity(reply: ActivityOutput): ActivityOutput {
  const out = shape(reply, ACTIVITY) as ActivityOutput;
  return needs(out, out.steps.length > 0);
}

export const shapeInfographic = (reply: InfographicOutput): InfographicOutput =>
  shape(reply, INFOGRAPHIC) as InfographicOutput;

export function shapeSlides(slides: unknown): ActivitySlide[] {
  if (!Array.isArray(slides)) return [];
  return slides.filter(isRecord).map(s => {
    const slide = { ...s };
    for (const key of SLIDE_TEXT) if (key in slide) slide[key] = asText(slide[key]);
    for (const key of SLIDE_LISTS) {
      if (!(key in slide)) continue;
      if (Array.isArray(slide[key])) slide[key] = asList(slide[key], 'text');
      else delete slide[key];
    }
    return slide as unknown as ActivitySlide;
  });
}
