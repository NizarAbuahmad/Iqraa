export const ASSESSMENT_METHOD_IDS = ['observation', 'oral', 'performance', 'self-peer', 'exit-ticket'] as const;
export type AssessmentMethodId = (typeof ASSESSMENT_METHOD_IDS)[number];

export type InstrumentKind = 'checklist' | 'rating-scale' | 'rubric' | 'criteria-grid' | 'answer-key';

/** Performance levels, best first. The checklist and the answer key do not use them. */
export const LEVELS = [
  { id: 'mastered', ar: 'متقن', en: 'Mastered' },
  { id: 'good', ar: 'جيد', en: 'Good' },
  { id: 'needs-practice', ar: 'يحتاج تدريبًا', en: 'Needs practice' },
  { id: 'not-started', ar: 'لم يبدأ بعد', en: 'Not started yet' },
] as const;

/** The checklist's two columns. */
export const CHECK_LABELS = { ar: ['ظهر', 'لم يظهر'], en: ['Observed', 'Not observed'] } as const;

export interface CountRange { min: number; max: number }

export interface MethodRow {
  id: AssessmentMethodId;
  ar: string; en: string;
  descAr: string; descEn: string;
  /** How many task items a sheet carries. */
  items: CountRange;
  /** Oral and exit-ticket items carry a model answer. */
  itemsHaveAnswers: boolean;
  instrument: InstrumentKind;
  /** Criteria in the instrument; {0,0} for the answer key. */
  criteria: CountRange;
  /** The exit ticket closes with a «ما الذي أعيد تدريسه؟» line. */
  needsReteach: boolean;
  taskHeadingAr: string; taskHeadingEn: string;
  instrumentHeadingAr: string; instrumentHeadingEn: string;
}

export const METHODS: readonly MethodRow[] = [
  {
    id: 'observation', ar: 'الملاحظة', en: 'Observation',
    descAr: 'ما الذي أراقبه أثناء الحصة، مع قائمة رصد', descEn: 'What to watch for in the lesson, with a checklist',
    items: { min: 3, max: 5 }, itemsHaveAnswers: false,
    instrument: 'checklist', criteria: { min: 5, max: 8 }, needsReteach: false,
    taskHeadingAr: 'ما الذي ألاحظه', taskHeadingEn: 'What I will watch for',
    instrumentHeadingAr: 'قائمة الرصد', instrumentHeadingEn: 'Observation checklist',
  },
  {
    id: 'oral', ar: 'التواصل الشفهي', en: 'Oral communication',
    descAr: 'أسئلة شفهية مع إجاباتها النموذجية وسلم تقدير', descEn: 'Probing questions with model answers and a rating scale',
    items: { min: 5, max: 8 }, itemsHaveAnswers: true,
    instrument: 'rating-scale', criteria: { min: 3, max: 5 }, needsReteach: false,
    taskHeadingAr: 'أسئلة شفهية', taskHeadingEn: 'Oral questions',
    instrumentHeadingAr: 'سلم التقدير', instrumentHeadingEn: 'Rating scale',
  },
  {
    id: 'performance', ar: 'المهمة الأدائية', en: 'Performance task',
    descAr: 'مهمة قصيرة تقيس المهارة، مع سلم تقدير لفظي', descEn: 'A short task for the skill, with an analytic rubric',
    items: { min: 3, max: 6 }, itemsHaveAnswers: false,
    instrument: 'rubric', criteria: { min: 4, max: 6 }, needsReteach: false,
    taskHeadingAr: 'المهمة الأدائية', taskHeadingEn: 'The task',
    instrumentHeadingAr: 'سلم التقدير اللفظي', instrumentHeadingEn: 'Analytic rubric',
  },
  {
    id: 'self-peer', ar: 'التقويم الذاتي وتقويم الأقران', en: 'Self and peer assessment',
    descAr: 'بطاقة تأمل للطلبة مع جدول معايير بسيط', descEn: 'A reflection card for students with a simple criteria grid',
    items: { min: 3, max: 5 }, itemsHaveAnswers: false,
    instrument: 'criteria-grid', criteria: { min: 4, max: 6 }, needsReteach: false,
    taskHeadingAr: 'بطاقة التأمل', taskHeadingEn: 'Reflection card',
    instrumentHeadingAr: 'جدول المعايير', instrumentHeadingEn: 'Criteria grid',
  },
  {
    id: 'exit-ticket', ar: 'بطاقة الخروج', en: 'Exit ticket',
    descAr: 'سؤالان أو ثلاثة في نهاية الحصة، مع المفتاح وما يُعاد تدريسه', descEn: 'Two or three closing questions with a key and what to reteach',
    items: { min: 2, max: 3 }, itemsHaveAnswers: true,
    instrument: 'answer-key', criteria: { min: 0, max: 0 }, needsReteach: true,
    taskHeadingAr: 'بطاقة الخروج', taskHeadingEn: 'Exit ticket',
    instrumentHeadingAr: 'المفتاح وما أعيد تدريسه', instrumentHeadingEn: 'Key and what to reteach',
  },
];

export function methodRow(id: string): MethodRow | undefined {
  return METHODS.find((m) => m.id === id);
}

export function usesLevels(kind: InstrumentKind): boolean {
  return kind === 'rating-scale' || kind === 'rubric' || kind === 'criteria-grid';
}

export interface SheetItem { text: string; modelAnswer?: string }
export interface SheetCriterion {
  text: string;
  /** Four descriptors in LEVELS order; only for levelled instruments. */
  levels?: string[];
}
export interface AssessmentSheet {
  methodId: AssessmentMethodId;
  task: { title: string; teacherNote: string; items: SheetItem[] };
  instrument: { kind: InstrumentKind; criteria: SheetCriterion[]; reteach?: string };
}

/** What the app sends and the API accepts. `contextSource` is always 'teacher' so nothing is pooled. */
export interface AssessmentMethodRequest {
  methodId: AssessmentMethodId;
  subject: string;
  grade: string;
  topic: string;
  /** One or two objectives (curriculum or typed). */
  objectives: string[];
  language: 'arabic' | 'english';
  /** Optional wording level, a grade label; omitted = the lesson's own grade. */
  gradeLevel?: string;
  additionalContext?: string;
  lessonId?: string;
  unitId?: string;
  scope?: unknown;
  bookFigureCount?: number;
  grounding?: 'none';
  contextSource: 'teacher';
  regenerate?: boolean;
  /** On a regenerate: the lines of the sheet on screen, which the new one should not repeat. */
  avoid?: string[];
  /** On a regenerate: the pooled id of the sheet on screen, if it has one (nothing here is pooled in v1). */
  excludeVariantIds?: string[];
}

const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter(nonEmpty) : []);

/** Returns problems; an empty array means the sheet is usable. */
export function validateSheet(sheet: unknown): string[] {
  const out: string[] = [];
  if (!sheet || typeof sheet !== 'object') return ['sheet is not an object'];
  const s = sheet as Partial<AssessmentSheet>;
  const row = typeof s.methodId === 'string' ? methodRow(s.methodId) : undefined;
  if (!row) return ['unknown methodId'];
  const task = s.task;
  const ins = s.instrument;
  if (!task || typeof task !== 'object') return ['task missing'];
  if (!ins || typeof ins !== 'object') return ['instrument missing'];
  if (!nonEmpty(task.title)) out.push('task.title empty');
  if (!nonEmpty(task.teacherNote)) out.push('task.teacherNote empty');
  if (!Array.isArray(task.items)) out.push('task.items must be an array');
  const items = Array.isArray(task.items) ? task.items : [];
  if (Array.isArray(task.items) && (items.length < row.items.min || items.length > row.items.max)) {
    out.push(`task.items count ${items.length} outside ${row.items.min}-${row.items.max}`);
  }
  items.forEach((it, i) => {
    if (!nonEmpty(it?.text)) out.push(`task.items[${i}].text empty`);
    if (row.itemsHaveAnswers && !nonEmpty(it?.modelAnswer)) out.push(`task.items[${i}].modelAnswer empty`);
  });
  if (ins.kind !== row.instrument) out.push(`instrument.kind ${String(ins.kind)} should be ${row.instrument}`);
  // A missing criteria list is read as empty (fine only where the row's min is 0); a present non-array never is.
  if (ins.criteria !== undefined && !Array.isArray(ins.criteria)) out.push('instrument.criteria must be an array');
  const criteria = Array.isArray(ins.criteria) ? ins.criteria : [];
  if ((ins.criteria === undefined || Array.isArray(ins.criteria)) && (criteria.length < row.criteria.min || criteria.length > row.criteria.max)) {
    out.push(`instrument.criteria count ${criteria.length} outside ${row.criteria.min}-${row.criteria.max}`);
  }
  const levelled = usesLevels(row.instrument);
  criteria.forEach((c, i) => {
    if (!nonEmpty(c?.text)) out.push(`instrument.criteria[${i}].text empty`);
    if (levelled) {
      const ok = Array.isArray(c?.levels) && c.levels.length === LEVELS.length && c.levels.every(nonEmpty);
      if (!ok) out.push(`instrument.criteria[${i}].levels must hold ${LEVELS.length} descriptors`);
    } else if (c?.levels !== undefined) {
      out.push(`instrument.criteria[${i}].levels not allowed for ${row.instrument}`);
    }
  });
  if (row.needsReteach && !nonEmpty(ins.reteach)) out.push('instrument.reteach empty');
  return out;
}

export function parseAssessmentRequest(
  raw: unknown,
): { ok: true; value: AssessmentMethodRequest } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'body is not an object' };
  const b = raw as Record<string, unknown>;
  if (typeof b.methodId !== 'string' || !methodRow(b.methodId)) return { ok: false, error: 'unknown methodId' };
  for (const k of ['subject', 'grade', 'topic'] as const) {
    if (!nonEmpty(b[k])) return { ok: false, error: `${k} is required` };
  }
  const objectives = Array.isArray(b.objectives) ? b.objectives.filter(nonEmpty).map((o) => o.trim()) : [];
  if (objectives.length < 1 || objectives.length > 2) return { ok: false, error: 'give one or two objectives' };
  if (objectives.some((o) => o.length > 400)) return { ok: false, error: 'an objective is over 400 characters' };
  const language = b.language === 'english' ? 'english' : 'arabic';
  const avoid = strings(b.avoid);
  const excludeVariantIds = strings(b.excludeVariantIds);
  return {
    ok: true,
    value: {
      methodId: b.methodId as AssessmentMethodId,
      subject: (b.subject as string).trim(),
      grade: (b.grade as string).trim(),
      topic: (b.topic as string).trim(),
      objectives,
      language,
      ...(nonEmpty(b.gradeLevel) ? { gradeLevel: b.gradeLevel.trim() } : {}),
      ...(typeof b.additionalContext === 'string' ? { additionalContext: b.additionalContext } : {}),
      ...(typeof b.lessonId === 'string' ? { lessonId: b.lessonId } : {}),
      ...(typeof b.unitId === 'string' ? { unitId: b.unitId } : {}),
      ...(b.scope !== undefined ? { scope: b.scope } : {}),
      ...(typeof b.bookFigureCount === 'number' && Number.isFinite(b.bookFigureCount) && b.bookFigureCount >= 0 ? { bookFigureCount: b.bookFigureCount } : {}),
      ...(b.grounding === 'none' ? { grounding: 'none' as const } : {}),
      contextSource: 'teacher',
      ...(b.regenerate === true ? { regenerate: true } : {}),
      ...(avoid.length ? { avoid } : {}),
      ...(excludeVariantIds.length ? { excludeVariantIds } : {}),
    },
  };
}
