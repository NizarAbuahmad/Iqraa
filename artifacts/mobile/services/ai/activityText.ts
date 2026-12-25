/**
 * Plain text for an activity, a lesson plan and an assessment sheet.
 *
 * Nothing on either path renders markdown — the screen, the PDF and
 * slide exports, Word and the plain-text export all print a string as it
 * stands — so a `**bold**` in a step showed up as literal asterisks. The
 * offline blueprints wrote them, and the live prompt's own examples use them,
 * so a model can echo them. Stripped once, where an activity enters the app
 * and again where a saved one is reopened, rather than in each renderer.
 *
 * Free of react-native so `node --test` can load it.
 */
import type { ActivityOutput, AssessmentSheet, LessonPlanOutput } from './AIService.ts';

/**
 * `**word**` → `word`. Only a closed pair on one line counts as emphasis: a
 * lone `**`, or the single `*` of «2 * 3», is text and is left alone.
 */
export function stripInlineMarkdown(text: string): string {
  return text.replace(/\*\*([^*\n]+?)\*\*/g, '$1');
}

function plain<T>(value: T): T {
  if (typeof value === 'string') return stripInlineMarkdown(value) as T;
  if (Array.isArray(value)) return value.map(plain) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)])) as T;
  }
  return value;
}

/** The activity with markdown emphasis removed from every string it holds. */
export function plainActivity(activity: ActivityOutput): ActivityOutput {
  return plain(activity);
}

/** The assessment sheet with markdown emphasis removed from every string it holds. */
export function plainAssessmentSheet(sheet: AssessmentSheet): AssessmentSheet {
  return plain(sheet);
}

/**
 * The lesson plan with markdown emphasis removed from every string it holds.
 * The plan view, its Word/PDF exports and the Ministry form print fields as
 * they stand, and the offline blueprints wrote «**مختلفة**» into them.
 */
export function plainLessonPlan(plan: LessonPlanOutput): LessonPlanOutput {
  return mapStrings(plain(plan), breakInlineSteps);
}

function mapStrings<T>(value: T, fn: (s: string) => string): T {
  if (typeof value === 'string') return fn(value) as T;
  if (Array.isArray(value)) return value.map(v => mapStrings(v, fn)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, fn)])) as T;
  }
  return value;
}

/** A step marker: «1)» or «1.» (latin or Arabic-Indic digits) after a space or a line start, before a space. */
const STEP_MARKER = /(^|[ \t])([0-9\u0660-\u0669]{1,2})([.)])(?=[ \t])/gm;

/**
 * A labelled heading: one word, a number and a colon — «بطاقة 1:», «البطاقة ٢:», «Card 3:» —
 * after a space or a line start. The word is Arabic (with its marks) or Latin letters.
 */
const LABEL_MARKER = /(^|[ \t])([\u0621-\u0652\u0670-\u06D3A-Za-z]+)[ \t]+([0-9\u0660-\u0669]{1,2})[ \t]*:/gm;

function stepNumber(digits: string): number {
  return Number(digits.replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660)));
}

/** «البطاقة» and «بطاقة» are one label; so are «Card» and «card». */
function labelKey(word: string): string {
  return 'label:' + word.replace(/[\u064B-\u0652\u0670]/g, '').replace(/^ال(?=..)/, '').toLowerCase();
}

/**
 * «… بعد. 1) سأفتح … 2) سأكتب …» → each numbered step on its own line, and the same
 * for labelled cards: «… بطاقة 1: … بطاقة 2: …».
 *
 * The live model often writes a field's numbered steps as one paragraph, and the
 * plan view prints one paragraph. Only a real list is broken: markers of one
 * kind («1)», «1.», or one label such as «بطاقة N:») counting up from 1, at least
 * two of them. A lone «صفحة 3.», a decimal «2.5», a «(1)», a reference with no
 * colon («الصفحة 1 ثم الصفحة 2») or two different labels are left alone, and a
 * step that already starts its own line is not touched, so running it twice
 * changes nothing.
 */
export function breakInlineSteps(text: string): string {
  const markers = [
    ...[...text.matchAll(STEP_MARKER)].map(m => ({
      at: m.index! + m[1].length,
      n: stepNumber(m[2]),
      key: 'step:' + m[3],
    })),
    ...[...text.matchAll(LABEL_MARKER)].map(m => ({
      at: m.index! + m[1].length,
      n: stepNumber(m[3]),
      key: labelKey(m[2]),
    })),
  ].sort((a, b) => a.at - b.at);
  const breakAt = new Set<number>();
  for (let i = 0; i < markers.length; i++) {
    if (markers[i].n !== 1) continue;
    const run = [markers[i]];
    for (let j = i + 1; j < markers.length; j++) {
      const next = markers[j];
      if (next.key === run[0].key && next.n === run[run.length - 1].n + 1) run.push(next);
    }
    if (run.length >= 2) for (const m of run) breakAt.add(m.at);
  }
  if (breakAt.size === 0) return text;
  let out = '';
  let from = 0;
  for (const at of [...breakAt].sort((a, b) => a - b)) {
    let cut = at;
    while (cut > from && (text[cut - 1] === ' ' || text[cut - 1] === '\t')) cut--;
    if (cut === 0 || text[cut - 1] === '\n') continue; // already starts a line
    out += text.slice(from, cut) + '\n';
    from = at;
  }
  return out + text.slice(from);
}
