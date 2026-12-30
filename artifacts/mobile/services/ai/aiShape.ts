/**
 * Puts a generated reply into the shape its type promises, where it enters the app.
 *
 * The server only checks that the load-bearing fields are not empty, so a model that answers «homework» with a list of
 * lines, or a check with `content` as an object, passes it, is pooled, and is served to every teacher who asks for that
 * lesson. The screens read these as strings (`.trim()`), and the slide builder threw on them.
 *
 * Free of react-native so `node --test` can load it.
 */
import type { ActivitySlide, LessonPlanOutput } from './AIService.ts';

const PLAN_TEXT = [
  'title', 'grade', 'subject', 'priorReview', 'introduction', 'mainActivity', 'guidedPractice',
  'independentPractice', 'closure', 'assessment', 'differentiation', 'homework',
] as const;
const PLAN_LISTS = ['objectives', 'materials'] as const;
const SLIDE_TEXT = ['title', 'content', 'hint', 'answer'] as const;
const SLIDE_LISTS = ['options', 'graphCommands'] as const;

/** A string as it is; a list or an object as its values, one per line. */
function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (!value || typeof value !== 'object') return '';
  return Object.values(value).map(asText).filter(Boolean).join('\n');
}

const asList = (value: unknown): string[] => (Array.isArray(value) ? value : [value]).map(asText).filter(Boolean);

export function shapeLessonPlan(plan: LessonPlanOutput): LessonPlanOutput {
  const out = { ...plan } as unknown as Record<string, unknown>;
  for (const key of PLAN_TEXT) if (key in out) out[key] = asText(out[key]);
  for (const key of PLAN_LISTS) if (key in out) out[key] = asList(out[key]);
  return out as unknown as LessonPlanOutput;
}

export function shapeSlides(slides: unknown): ActivitySlide[] {
  if (!Array.isArray(slides)) return [];
  return slides
    .filter(s => !!s && typeof s === 'object' && !Array.isArray(s))
    .map(s => {
      const slide = { ...(s as Record<string, unknown>) };
      for (const key of SLIDE_TEXT) if (key in slide) slide[key] = asText(slide[key]);
      for (const key of SLIDE_LISTS) {
        if (!(key in slide)) continue;
        if (Array.isArray(slide[key])) slide[key] = asList(slide[key]);
        else delete slide[key];
      }
      return slide as unknown as ActivitySlide;
    });
}
