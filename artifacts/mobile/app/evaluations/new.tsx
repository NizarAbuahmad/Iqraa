/**
 * New evaluation — scope, shape, generate, in one screen.
 *
 * The full authoring flow the plan describes (scope → shape → generate →
 * review/edit → preview → publish) is a multi-step wizard with per-question
 * editors for all eight types. This is deliberately smaller: pick a book,
 * pick objectives, pick question types and a count, and generate — enough to
 * reach a real published evaluation end to end. Editing individual generated
 * questions happens later, not here.
 *
 * Two modes share the same scope pickers. **Generate** builds the questions
 * from the curriculum. **Paper exam** is for an exam the teacher already set
 * and handed out: the app never sees the question text, only a grid of what
 * each question is worth and what it measures — enough to mark it, score it,
 * and afterwards say which objectives the class is weak on.
 *
 * Objectives come straight from `@workspace/curriculum` (already bundled with
 * the app, same package the API resolves against) rather than a network call
 * — the picker works offline and never drifts from what the server will
 * accept, since both read the same package.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { GRADES, SUBJECTS, getBookById, getObjectivesForBook, type CurriculumObjective } from '@/services/curriculumData';
import {
  lessonTickState, prefillNeedsAllBooks, resolveRecheckPrefill, selectedObjectiveTexts, takePrefillTicks, titleAfterBookChange,
  type RecheckPrefill,
} from '@/services/recheckPrefill';
import { NO_BOOK_FILTER, applyBookFilter, facetIds, resolveBookFilter } from '@/services/evaluationBookFilter';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { PickerField as SharedPickerField } from '@/components/ui/PickerField';
import {
  EvaluationError,
  createEvaluation,
  generateEvaluation,
  listEvaluableBooks,
  scanPaper,
  setEvaluationClass,
  setPaperQuestions,
  type CompetencyKey,
  type Difficulty,
  type EvaluableBook,
  type QuestionType,
} from '@/services/evaluations';
import type { TranslationKey } from '@/services/i18n';
import { palette } from '@/constants/colors';
import { SPACE, TYPE } from '@/constants/theme';
import { toLatinDigits } from '@/services/latinDigits';
import { selectedRow } from '@/services/readableColor';
import { QUICK_PAPER_MAX, measuredObjectiveId, quickPaperQuestions } from '@/services/paperMarks';
import { confirm } from '@/services/confirm';
import { pickMarkSheetPhotos } from '@/services/documents/pick';
import { blankMarkCount, gridFromScan, totalMismatch } from '@/services/paperScan';
import { scanErrorKey } from '@/services/scanErrors';
import { groupObjectivesByLesson, isEverythingSelected, toggleEverything } from '@/services/objectiveLessons';
import { selectionForGrade, typesOffered } from '@/services/evaluationTypes';
import { totalChoicesFor, totalToSend } from '@/services/examTotal';
import { generationWarnings } from '@/services/generationWarnings';
import { BackButton } from '@/components/ui/BackButton';

const ACCENT = palette.primary;
/** Solid fills carry white text: `hero` stays deep enough for that in dark mode. */
const ACCENT_FILL = palette.hero;

/**
 * The types a teacher may ask the generator for.
 *
 * `read_aloud` is deliberately absent. Its passage has to be real English at a
 * controlled reading level, and a model asked for one would invent it — text
 * nobody vetted, put in front of a class as a reading exercise. Passages come
 * from the curated external-resource manifest instead, and the server refuses
 * the type here too (`NOT_AI_GENERATABLE` in routes/evaluations.ts) so a stale
 * client cannot ask anyway.
 *
 * `dictation` is absent for the Arabic version of the same reason: its key is
 * a spelling, so a model that writes «هذة» for «هذه» hands a whole class a
 * wrong answer, and there is no verifier for Arabic orthography the way there
 * is SymPy for a maths key. Dictation words come from the curriculum spelling
 * bank or from the teacher.
 *
 * Both still have labels in TYPE_LABEL_KEY below: existing questions of these
 * types are displayed all over the teacher UI, they just are not born here.
 */
const ALL_TYPES: QuestionType[] = [
  'multiple_choice',
  'true_false',
  'matching',
  'fill_blank',
  'short_answer',
  'open_ended',
  'problem_solving',
  'practical_task',
];
const TYPE_LABEL_KEY: Record<QuestionType, TranslationKey> = {
  multiple_choice: 'typeMultipleChoice',
  true_false: 'typeTrueFalse',
  matching: 'typeMatching',
  fill_blank: 'typeFillBlank',
  short_answer: 'typeShortAnswer',
  open_ended: 'typeOpenEnded',
  problem_solving: 'typeProblemSolving',
  practical_task: 'typePracticalTask',
  read_aloud: 'typeReadAloud',
  dictation: 'typeDictation',
};
const DIFFICULTIES: Difficulty[] = ['basic', 'standard', 'advanced'];
const DIFFICULTY_KEY: Record<Difficulty, TranslationKey> = {
  basic: 'evalDifficultyBasic',
  standard: 'evalDifficultyStandard',
  advanced: 'evalDifficultyAdvanced',
};
const QUESTION_COUNTS = [5, 10, 15, 20, 25, 30];
/** The form's starting values; a re-check's prefill replaces them only while the teacher has not changed them. */
const DEFAULT_DIFFICULTY: Difficulty = 'standard';
const DEFAULT_COUNT_IDX = 1; // 10

type Mode = 'generate' | 'paper';

/** One row of the paper grid, as it sits in the form. */
type PaperRow = {
  marks: string;
  objectiveId: string;
  competencyKey: CompetencyKey;
  /**
   * Came from a photo of the paper and the teacher has not touched it yet. Set
   * by a scan, cleared by any edit; `false` means "edited by hand", which is
   * what makes a rescan ask before it replaces the grid.
   */
  review?: boolean;
};
/** Pages of one exam a single scan will take. */
const MAX_SCAN_PAGES = 4;

const COMPETENCIES: CompetencyKey[] = ['knowledge', 'understanding', 'application', 'critical_thinking'];
const COMPETENCY_KEY: Record<CompetencyKey, TranslationKey> = {
  knowledge: 'competencyKnowledge',
  understanding: 'competencyUnderstanding',
  application: 'competencyApplication',
  critical_thinking: 'competencyCriticalThinking',
};
const DEFAULT_MARKS = '1';

export default function NewEvaluationScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  /**
   * `classId`: set when opened from a class — the new exam lands in that class.
   * `bookId` + `objectiveId`: set by the remedial plan's «تحقق للمجموعة» — the form opens on that book and that one objective.
   * Either is ignored when it does not resolve (`resolveRecheckPrefill`).
   */
  const { classId, bookId: bookIdParam, objectiveId: objectiveIdParam } =
    useLocalSearchParams<{ classId?: string; bookId?: string; objectiveId?: string }>();
  /** The prefill waits here for the `bookId` effect below, which clears the ticks when the book changes. */
  const pendingPrefill = useRef<RecheckPrefill | null>(null);
  const prefillTried = useRef(false);
  /** What was applied, kept (unlike `pendingPrefill`) to tell a still-prefilled title from one the teacher wrote. */
  const appliedPrefill = useRef<RecheckPrefill | null>(null);
  /** The teacher's book scope, as of the latest render: the books load resolves after the hook below has run. */
  const bookInScope = useRef<(id: string) => boolean>(() => true);

  const [books, setBooks] = useState<EvaluableBook[]>([]);
  const [loadingBooks, setLoadingBooks] = useState(true);
  const [bookId, setBookId] = useState<string | null>(null);
  const [objectives, setObjectives] = useState<CurriculumObjective[]>([]);
  const [selectedObjectives, setSelectedObjectives] = useState<Set<string>>(new Set());
  /**
   * The default must not be all-manual. `short_answer` + `open_ended` were both
   * types `gradeAttempt` leaves out entirely (no deterministic `grade()`), so a
   * teacher who accepted the defaults got ten questions to mark by hand for
   * every student — thirty students is three hundred marks, and the tool that
   * was supposed to save the evening cost it.
   *
   * Mixed rather than all-auto on purpose: `multiple_choice` self-marks, and one
   * open-response type survives so the default paper is still a defensible
   * assessment and not a quiz.
   */
  const [selectedTypes, setSelectedTypes] = useState<Set<QuestionType>>(
    new Set(['multiple_choice', 'short_answer']),
  );
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY);
  const [countIdx, setCountIdx] = useState(DEFAULT_COUNT_IDX); // 10
  /** «العلامة الكلية» of a generated paper; null keeps what its questions add up to. */
  const [targetTotal, setTargetTotal] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<Mode>('generate');
  // Total-only is the common case for a teacher's own paper: one mark per
  // student out of a total, no per-question grid to fill in.
  const [paperShape, setPaperShape] = useState<'questions' | 'total'>('total');
  const [paperTotal, setPaperTotal] = useState('20');
  const [paperRows, setPaperRows] = useState<PaperRow[]>([]);
  /** Set by a scan: the grid is as long as the paper was, not as long as the count picker says. */
  const [scannedCount, setScannedCount] = useState<number | null>(null);
  const [printedTotal, setPrintedTotal] = useState<number | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState('');
  /** The note beside the scan button reports a failure, so it reads in the destructive colour. */
  const [scanFailed, setScanFailed] = useState(false);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const totalOnly = mode === 'paper' && paperShape === 'total';
  // «مجموع فقط» credits the whole mark to ONE objective (the first selected): say which.
  const measuredId = measuredObjectiveId([...selectedObjectives]);
  const measuredObjective = measuredId ? objectives.find(o => o.id === measuredId) : undefined;
  const measuredLabel = measuredObjective ? (lang === 'ar' ? measuredObjective.descriptionAr || measuredObjective.description : measuredObjective.description) : '';

  useEffect(() => {
    listEvaluableBooks()
      .then(res => {
        setBooks(res.books);
        if (prefillTried.current) return;
        prefillTried.current = true;
        const prefill = resolveRecheckPrefill(res.books, bookIdParam, objectiveIdParam, getObjectivesForBook);
        if (!prefill) return;
        pendingPrefill.current = prefill;
        appliedPrefill.current = prefill;
        // Once, and only for a book outside the teacher's usual scope, so «عرض كتبي» keeps working afterwards.
        if (prefillNeedsAllBooks(res.books, prefill.bookId, bookInScope.current)) setShowAllBooks(true);
        setBookId(prefill.bookId);
        // Whatever the teacher changed before the books arrived stays theirs.
        setCountIdx(prev => (prev === DEFAULT_COUNT_IDX ? prefill.countIdx : prev));
        setDifficulty(prev => (prev === DEFAULT_DIFFICULTY ? prefill.difficulty : prev));
        setTitle(prev => prev || prefill.titleAr);
      })
      .catch(() => setError(t('evaluationLoadFailed')))
      .finally(() => setLoadingBooks(false));
  }, [t, bookIdParam, objectiveIdParam]);

  useEffect(() => {
    setObjectives(bookId ? getObjectivesForBook(bookId) : []);
    // A re-check's one objective is ticked here, after the reset, so the book change cannot wipe it.
    const { ticks } = takePrefillTicks(pendingPrefill.current, bookId);
    pendingPrefill.current = null;
    setSelectedObjectives(new Set(ticks));
    setTitle(prev => titleAfterBookChange(prev, appliedPrefill.current, bookId));
  }, [bookId]);

  /**
   * Keep the grid the length the count picker asks for, preserving what the
   * teacher already typed. A row whose objective was since deselected falls
   * back to the first still-selected one rather than silently keeping an
   * objective the evaluation no longer covers — the server would reject it,
   * and the teacher would have no idea which row was at fault.
   */
  useEffect(() => {
    if (mode !== 'paper') return;
    const objectiveIds = [...selectedObjectives];
    const fallback = objectiveIds[0] ?? '';
    const count = scannedCount ?? QUESTION_COUNTS[countIdx] ?? 10;
    setPaperRows(prev =>
      Array.from({ length: count }, (_, i): PaperRow => {
        const row = prev[i];
        const keepObjective = row && objectiveIds.includes(row.objectiveId);
        return {
          marks: row?.marks ?? DEFAULT_MARKS,
          objectiveId: keepObjective ? row.objectiveId : fallback,
          competencyKey: row?.competencyKey ?? 'understanding',
          review: row?.review,
        };
      }),
    );
  }, [mode, countIdx, selectedObjectives, scannedCount]);

  const setPaperRow = useCallback((index: number, patch: Partial<PaperRow>) => {
    setPaperRows(prev => prev.map((r, i) => (i === index ? { ...r, ...patch, review: false } : r)));
  }, []);

  /**
   * Fill the grid from photos of the exam paper. Saves nothing: the rows land in
   * the grid, flagged «راجع», and the existing create path validates them.
   * Unread marks stay blank, so the grid's own check names the row.
   */
  const onScanPaper = async () => {
    if (scanning) return;
    if (selectedObjectives.size === 0) {
      // Beside the button, not in the form-level error under the grid, which is out of sight.
      setScanNote(t('paperScanNeedObjective'));
      setScanFailed(true);
      return;
    }
    // Set before the picker opens, so a second tap while it is open is refused;
    // every way out below — cancel, declined replace, a picker that throws —
    // passes through the finally.
    setScanning(true);
    try {
      const images = await pickMarkSheetPhotos(MAX_SCAN_PAGES);
      if (images.length === 0) return;
      if (paperRows.some(r => r.review === false)) {
        const ok = await confirm({
          title: t('paperScanReplaceTitle'),
          message: t('paperScanReplaceBody'),
          confirmLabel: t('paperScanReplaceConfirm'),
          cancelLabel: t('cancel'),
        });
        if (!ok) return;
      }
      setError('');
      setScanNote('');
      setScanFailed(false);
      const res = await scanPaper(images, [...selectedObjectives]);
      if (res.rows.length === 0) {
        setScanNote(t('paperScanFoundNothing'));
        return;
      }
      const grid = gridFromScan(res.rows, [...selectedObjectives], 'understanding');
      setScannedCount(grid.length);
      setPaperRows(grid);
      setPrintedTotal(res.printedTotal);
      setScanNote(t('paperScanFilled', String(grid.length), String(blankMarkCount(grid))));
    } catch (err) {
      // A picker that throws is not a scan error: scanErrorKey maps it to scanFailed.
      setScanNote(t(scanErrorKey(err)));
      setScanFailed(true);
    } finally {
      setScanning(false);
    }
  };

  // Teachers think in lessons, not objectives: the picker lists lessons, and
  // ticking one selects every objective it carries. Downstream (paper rows,
  // create) still works on objective ids, so nothing else moves.
  const lessonGroups = useMemo(() => groupObjectivesByLesson(objectives), [objectives]);
  // A lesson with only some of its objectives ticked shows a dash; this names them, so a re-check's one objective is visible.
  const partialObjectiveLine = useMemo(() => {
    if (!lessonGroups.some(g => lessonTickState(g.objectives.map(o => o.id), selectedObjectives) === 'some')) return '';
    const { texts, more } = selectedObjectiveTexts(objectives, selectedObjectives, lang === 'ar' ? 'ar' : 'en');
    return texts.length ? t('evalSelectedObjectives', `${texts.join(lang === 'ar' ? '، ' : ', ')}${more ? ` (+${more})` : ''}`) : '';
  }, [lessonGroups, objectives, selectedObjectives, lang, t]);
  const toggleLesson = useCallback((ids: string[]) => {
    setSelectedObjectives(prev => {
      const next = new Set(prev);
      const allOn = ids.every(id => next.has(id));
      for (const id of ids) (allOn ? next.delete(id) : next.add(id));
      return next;
    });
  }, []);

  // «الكتاب كاملًا»: a Grade 10 vocational English track is its own book here,
  // so this is how a teacher sets an exam on the whole track in one tap.
  const toggleWholeBook = useCallback(() => {
    setSelectedObjectives(prev => toggleEverything(prev, objectives));
  }, [objectives]);

  const toggleObjective = useCallback((id: string) => {
    setSelectedObjectives(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const toggleType = useCallback((type: QuestionType) => {
    setSelectedTypes(prev => {
      const next = new Set(prev);
      if (next.has(type)) {
        if (next.size > 1) next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  }, []);

  const selectedBook = books.find(b => b.bookId === bookId) ?? null;

  // The server lists every evaluable book (~140); a Grade 10 maths teacher
  // should see their own few first. Same scope the generators use. "Show all"
  // stays one tap away — covering another teacher's class is routine. A book
  // the catalog doesn't know, or a teacher with no setup, stays visible.
  const { isGradeShown, isSubjectShown } = useTeacherScope();
  const [showAllBooks, setShowAllBooks] = useState(false);
  const myBooks = books.filter(b => {
    const book = getBookById(b.bookId);
    return !book || (isGradeShown(book.gradeId) && isSubjectShown(book.subjectId, book.gradeId));
  });
  const narrowed = myBooks.length > 0 && myBooks.length < books.length;
  const scopedBooks = narrowed && !showAllBooks ? myBooks : books;
  bookInScope.current = (id: string) => {
    const book = getBookById(id);
    return !book || (isGradeShown(book.gradeId) && isSubjectShown(book.subjectId, book.gradeId));
  };

  // Grade / subject drill-down on top of that scope. Options come from the
  // books on offer, so a teacher with two grades is never shown the other ten.
  const [pickedFilter, setPickedFilter] = useState(NO_BOOK_FILTER);
  const bookLookup = useCallback((id: string) => getBookById(id), []);
  /** A Grade 1 book is offered only the types a six-year-old can answer (`services/evaluationTypes.ts`). */
  const bookGradeId = bookId ? getBookById(bookId)?.gradeId : undefined;
  useEffect(() => {
    setSelectedTypes(prev => selectionForGrade(bookGradeId, prev));
  }, [bookGradeId]);
  const bookFilter = resolveBookFilter(scopedBooks, bookLookup, pickedFilter);
  const gradeIds = facetIds(scopedBooks, bookLookup, 'gradeId');
  const subjectIds = facetIds(scopedBooks, bookLookup, 'subjectId', { gradeId: bookFilter.gradeId });
  const nameOf = (list: { id: string; name: string; nameAr: string }[], id: string) => {
    const item = list.find(x => x.id === id);
    return item ? (lang === 'ar' ? item.nameAr : item.name) : id;
  };
  const visibleBooks = applyBookFilter(scopedBooks, bookLookup, bookFilter);

  const onSubmit = async () => {
    if (creating) return;
    if (!bookId || !selectedBook?.evaluable) {
      setError(t('bookNotEvaluable'));
      return;
    }
    if (selectedObjectives.size === 0) {
      setError(t('selectAtLeastOneObjective'));
      return;
    }
    if (mode === 'generate' && selectedTypes.size === 0) {
      setError(t('selectAtLeastOneType'));
      return;
    }
    const quick = totalOnly ? quickPaperQuestions(paperTotal, [...selectedObjectives], difficulty) : null;
    if (quick && !quick.ok) {
      setError(t('paperTotalInvalid', String(QUICK_PAPER_MAX)));
      return;
    }
    if (mode === 'paper' && !totalOnly) {
      // Named row, not "check your marks" — on a 30-row grid the teacher
      // should not have to hunt for the one that is wrong.
      const bad = paperRows.findIndex(r => !(Number(toLatinDigits(r.marks)) > 0));
      if (bad >= 0) {
        setError(t('paperMarksInvalid', String(bad + 1)));
        return;
      }
    }

    setError('');
    setCreating(true);
    try {
      const evaluation = await createEvaluation({
        bookId,
        objectiveIds: [...selectedObjectives],
        // A paper question carries no text, so its type is the one with no
        // automatic grader — the teacher marks every one of them by hand.
        assessmentTypes: mode === 'paper' ? ['open_ended'] : [...selectedTypes],
        targetQuestionCount: mode === 'paper' ? (totalOnly ? 1 : paperRows.length) : QUESTION_COUNTS[countIdx],
        ...(mode === 'generate' ? { targetTotalMarks: totalToSend(targetTotal, QUESTION_COUNTS[countIdx]) } : {}),
        difficulty,
        titleAr: title.trim() || undefined,
      });
      // Best effort: if it fails, the exam page still offers «أرفقه بشعبة الآن».
      if (classId) await setEvaluationClass(evaluation.id, classId).catch(() => {});
      let warnings: string[] = [];
      if (mode === 'paper') {
        await setPaperQuestions(
          evaluation.id,
          quick?.ok
            ? quick.questions
            : paperRows.map(r => ({
                marks: Number(toLatinDigits(r.marks)),
                objectiveId: r.objectiveId,
                competencyKey: r.competencyKey,
                difficulty,
              })),
        );
      } else {
        warnings = generationWarnings(await generateEvaluation(evaluation.id), lang);
      }
      // The detail screen re-derives everything else from the questions; the
      // generator's warnings are the one thing it cannot, so they ride along.
      router.replace({
        pathname: '/evaluations/[id]',
        params: { id: evaluation.id, ...(warnings.length ? { warnings: warnings.join('\n') } : {}) },
      });
    } catch (err) {
      if (err instanceof EvaluationError && err.code === 'no_level_scale') {
        setError(t('evaluationSetupNotReady'));
      } else {
        setError(t('evaluationCreateFailed'));
      }
      setCreating(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 60 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.header, { backgroundColor: ACCENT_FILL, paddingTop: insets.top + 12 }]}>
        <BackButton color="#fff" style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} />
        <Text style={[styles.headerTitle, { fontFamily: 'ReadexPro_700Bold', textAlign: align }]}>
          {t('newEvaluation')}
        </Text>
      </View>

      <View style={{ padding: 20 }}>
        <Text style={[styles.label, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
          {t('evalTitleLabel')}
        </Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={t('evalTitlePlaceholder')}
          placeholderTextColor={colors.mutedForeground}
          style={[
            styles.input,
            { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card, fontFamily: 'Almarai_400Regular', textAlign: align },
          ]}
        />

        <View style={[styles.modeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {(['generate', 'paper'] as Mode[]).map(m => {
            const active = mode === m;
            return (
              <Pressable
                key={m}
                onPress={() => setMode(m)}
                style={[styles.modeChip, { borderColor: active ? ACCENT : colors.controlBorder, backgroundColor: active ? ACCENT : colors.card }]}
              >
                <Text style={{ color: active ? palette.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
                  {t(m === 'generate' ? 'evalModeGenerate' : 'evalModePaper')}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.hint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
          {t(mode === 'generate' ? 'evalModeGenerateHint' : 'evalModePaperHint')}
        </Text>

        {mode === 'paper' && (
          <>
            <View style={[styles.modeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {(['total', 'questions'] as const).map(shape => {
                const active = paperShape === shape;
                return (
                  <Pressable
                    key={shape}
                    onPress={() => setPaperShape(shape)}
                    accessibilityRole="button"
                    aria-selected={active}
                    style={[styles.modeChip, { borderColor: active ? ACCENT : colors.controlBorder, backgroundColor: active ? ACCENT : colors.card }]}
                  >
                    <Text style={{ color: active ? palette.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
                      {t(shape === 'total' ? 'paperShapeTotal' : 'paperShapeQuestions')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {totalOnly && (
              <Text style={[styles.hint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                {t('paperShapeTotalHint')}
              </Text>
            )}
          </>
        )}

        {!loadingBooks && gradeIds.length > 1 && (
          <PickerField
            label={t('evalFilterGrade')}
            value={bookFilter.gradeId ? nameOf(GRADES, bookFilter.gradeId) : t('allFilter')}
            options={[t('allFilter'), ...gradeIds.map(id => nameOf(GRADES, id))]}
            onChange={i => setPickedFilter({ gradeId: i === 0 ? '' : gradeIds[i - 1]!, subjectId: '' })}
            colors={colors}
            isRTL={isRTL}
            accent={ACCENT}
          />
        )}
        {!loadingBooks && subjectIds.length > 1 && (
          <PickerField
            label={t('evalFilterSubject')}
            value={bookFilter.subjectId ? nameOf(SUBJECTS, bookFilter.subjectId) : t('allFilter')}
            options={[t('allFilter'), ...subjectIds.map(id => nameOf(SUBJECTS, id))]}
            onChange={i => setPickedFilter({ gradeId: bookFilter.gradeId, subjectId: i === 0 ? '' : subjectIds[i - 1]! })}
            colors={colors}
            isRTL={isRTL}
            accent={ACCENT}
          />
        )}

        <Text style={[styles.label, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
          {t('selectBookLabel')}
        </Text>
        {loadingBooks ? (
          <ActivityIndicator color={ACCENT} style={{ marginBottom: 16 }} />
        ) : (
          <View style={{ marginBottom: 8 }}>
            {visibleBooks.map(b => {
              const selected = b.bookId === bookId;
              return (
                <Pressable
                  key={b.bookId}
                  onPress={() => b.evaluable && setBookId(b.bookId)}
                  disabled={!b.evaluable}
                  style={[
                    styles.bookRow,
                    {
                      borderColor: selected ? ACCENT : colors.controlBorder,
                      backgroundColor: selected ? palette.selected : colors.card,
                      opacity: b.evaluable ? 1 : 0.5,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 14, textAlign: align }]}>
                      {b.titleAr}
                    </Text>
                    {!b.evaluable && (
                      <Text style={[{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18, marginTop: 2, textAlign: align }]}>
                        {t('bookNotEvaluable')}
                      </Text>
                    )}
                  </View>
                  {selected && <Ionicons name="checkmark-circle" size={20} color={ACCENT} />}
                </Pressable>
              );
            })}
            {narrowed && (
              <Pressable onPress={() => setShowAllBooks(v => !v)} hitSlop={8} accessibilityRole="button" style={{ paddingVertical: 6 }}>
                <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13, textAlign: align }}>
                  {showAllBooks ? t('evalShowMyBooks') : t('evalShowAllBooks', String(books.length))}
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {bookId && (
          <>
            <Text style={[styles.label, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
              {t('selectLessonsLabel', String(lessonGroups.length))}
            </Text>
            <Text style={[styles.hint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
              {t('selectLessonsHint')}
            </Text>
            {/* Exam-only targets (examTargetsFromBook): say what the questions
                are built on, since these are not the book's outcomes. */}
            {objectives.some(o => o.examTargetSource) && (
              <Text style={[styles.hint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                {t('evalTargetsFromBookNote')}
              </Text>
            )}
            <View style={[styles.checkboxGroup, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {lessonGroups.length > 1 && (
                <View style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, marginBottom: 8, paddingBottom: 4 }}>
                  <CheckboxRow
                    label={t('evalWholeBook')}
                    checked={isEverythingSelected(selectedObjectives, objectives)}
                    onToggle={toggleWholeBook}
                    accent={ACCENT}
                    colors={colors}
                    isRTL={isRTL}
                  />
                </View>
              )}
              {lessonGroups.map((g, i) => {
                const ids = g.objectives.map(o => o.id);
                return (
                  <View key={g.lessonId}>
                    {i === 0 || lessonGroups[i - 1]!.unitId !== g.unitId ? (
                      <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 20, textAlign: align, marginTop: i === 0 ? 0 : 10 }}>
                        {(lang === 'ar' ? g.unitNameAr : g.unitName) || g.unitName}
                      </Text>
                    ) : null}
                    <CheckboxRow
                      label={(lang === 'ar' ? g.lessonTitleAr : g.lessonTitle) || g.lessonTitle}
                      checked={lessonTickState(ids, selectedObjectives) === 'all'}
                      mixed={lessonTickState(ids, selectedObjectives) === 'some'}
                      onToggle={() => toggleLesson(ids)}
                      accent={ACCENT}
                      colors={colors}
                      isRTL={isRTL}
                    />
                  </View>
                );
              })}
            </View>
            {partialObjectiveLine ? (
              <Text style={[styles.hint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                {partialObjectiveLine}
              </Text>
            ) : null}
          </>
        )}

        {mode === 'generate' && (
          <>
            <Text style={[styles.label, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
              {t('assessmentTypesLabel')}
            </Text>
            <View style={[styles.checkboxGroup, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {typesOffered(bookGradeId, ALL_TYPES).map(type => (
                <CheckboxRow
                  key={type}
                  label={t(TYPE_LABEL_KEY[type])}
                  checked={selectedTypes.has(type)}
                  onToggle={() => toggleType(type)}
                  accent={ACCENT}
                  colors={colors}
                  isRTL={isRTL}
                />
              ))}
            </View>
          </>
        )}

        <PickerField
          label={t('evalDifficultyLabel')}
          value={t(DIFFICULTY_KEY[difficulty])}
          options={DIFFICULTIES.map(d => t(DIFFICULTY_KEY[d]))}
          onChange={i => setDifficulty(DIFFICULTIES[i])}
          colors={colors}
          isRTL={isRTL}
          accent={ACCENT}
        />
        {!totalOnly && (
          <PickerField
            label={t('questionCountLabel')}
            value={String(QUESTION_COUNTS[countIdx])}
            options={QUESTION_COUNTS.map(String)}
            onChange={i => {
              setCountIdx(i);
              // Choosing a count is choosing the grid's length again.
              setScannedCount(null);
              setPrintedTotal(null);
            }}
            colors={colors}
            isRTL={isRTL}
            accent={ACCENT}
          />
        )}

        {mode === 'generate' && (() => {
          const totals = totalChoicesFor(QUESTION_COUNTS[countIdx]);
          // A total the count has outgrown is not sent (`totalToSend`), so it reads as automatic.
          const shown = totalToSend(targetTotal, QUESTION_COUNTS[countIdx]) ?? null;
          const label = (v: number | null) => (v === null ? t('examTotalAuto') : String(v));
          return (
            <PickerField
              label={t('examTotalLabel')}
              value={label(shown)}
              options={totals.map(label)}
              onChange={i => setTargetTotal(totals[i] ?? null)}
              colors={colors}
              isRTL={isRTL}
              accent={ACCENT}
            />
          );
        })()}

        {totalOnly && (
          <>
            <Text style={[styles.label, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
              {t('paperTotalLabel')}
            </Text>
            <TextInput
              value={paperTotal}
              onChangeText={setPaperTotal}
              keyboardType="decimal-pad"
              maxLength={6}
              accessibilityLabel={t('paperTotalLabel')}
              placeholderTextColor={colors.mutedForeground}
              style={[
                styles.input,
                {
                  color: colors.foreground,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                  fontFamily: 'Almarai_400Regular',
                  textAlign: 'center',
                  width: SPACE.hero * 2,
                },
              ]}
            />
            {selectedObjectives.size === 0 && (
              <Text style={[styles.hint, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                {t('selectAtLeastOneObjective')}
              </Text>
            )}
            {measuredLabel ? (
              <Text style={[styles.hint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                {t('paperTotalMeasures', measuredLabel)}
              </Text>
            ) : null}
            {measuredLabel && selectedObjectives.size > 1 ? (
              <Text style={[styles.hint, { color: palette.warning, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                {t('paperTotalMeasuresMany')}
              </Text>
            ) : null}
          </>
        )}

        {mode === 'paper' && !totalOnly && (
          <>
            <Text style={[styles.label, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
              {t('paperGridLabel')}
            </Text>
            <Text style={[styles.hint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
              {t('paperGridHint')}
            </Text>
            <Pressable
              onPress={onScanPaper}
              disabled={scanning}
              style={[styles.scanPaperBtn, { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row', opacity: scanning ? 0.6 : 1 }]}
            >
              {scanning ? (
                <ActivityIndicator size="small" color={ACCENT} />
              ) : (
                <Ionicons name="scan-outline" size={20} color={ACCENT} />
              )}
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, flexShrink: 1, textAlign: 'center' }}>
                {scanning ? t('paperScanReading') : t('paperScanBtn')}
              </Text>
            </Pressable>
            <Text style={[styles.hint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
              {t('paperScanHint')}
            </Text>
            {scanNote ? (
              <Text style={[styles.hint, { color: scanFailed ? colors.destructive : colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                {scanNote}
              </Text>
            ) : null}
            {(() => {
              const mismatch = totalMismatch(paperRows, printedTotal);
              return mismatch ? (
                <Text style={[styles.hint, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                  {t('paperTotalMismatch', String(mismatch.sum), String(mismatch.printed))}
                </Text>
              ) : null;
            })()}
            {selectedObjectives.size === 0 ? (
              <Text style={[styles.hint, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                {t('selectAtLeastOneObjective')}
              </Text>
            ) : (
              paperRows.map((row, i) => (
                <PaperRowEditor
                  key={i}
                  index={i}
                  row={row}
                  objectives={objectives.filter(o => selectedObjectives.has(o.id))}
                  lang={lang}
                  onChange={patch => setPaperRow(i, patch)}
                  colors={colors}
                  isRTL={isRTL}
                  align={align}
                  t={t}
                />
              ))
            )}
          </>
        )}

        {error ? (
          <Text style={{ color: colors.destructive, fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular', marginBottom: 12, textAlign: align }}>
            {error}
          </Text>
        ) : null}

        <Pressable
          onPress={onSubmit}
          disabled={creating}
          style={[styles.submitBtn, { backgroundColor: ACCENT_FILL, opacity: creating ? 0.7 : 1 }]}
        >
          {creating ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
              {t(mode === 'paper' ? 'createPaperExamBtn' : 'generateAndCreateBtn')}
            </Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

/**
 * One question of a paper exam: what it is worth, what it measures, and at
 * what cognitive demand.
 *
 * The competency chips are not decoration and are not derived — see
 * `competency.ts` on the server: a question's cognitive demand is not its
 * objective's, and inheriting it produces a breakdown that is half
 * Understanding, half Application and nothing else. The default is a starting
 * point so a thirty-row grid stays fast to fill, not an answer.
 *
 * The objective picker is hidden when the evaluation covers exactly one —
 * there is nothing to choose, and a picker with a single option is furniture.
 */
function PaperRowEditor({
  index, row, objectives, lang, onChange, colors, isRTL, align, t,
}: {
  index: number;
  row: PaperRow;
  objectives: CurriculumObjective[];
  lang: string;
  onChange: (patch: Partial<PaperRow>) => void;
  colors: ReturnType<typeof useColors>;
  isRTL: boolean;
  align: 'left' | 'right';
  t: (key: TranslationKey, ...args: any[]) => string;
}) {
  const label = (o: CurriculumObjective) =>
    lang === 'ar' ? o.descriptionAr || o.description : o.description;
  const current = objectives.find(o => o.id === row.objectiveId);

  return (
    <View style={[styles.paperRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
        <View style={[styles.paperNum, { backgroundColor: ACCENT_FILL }]}>
          <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: 12 }}>{index + 1}</Text>
        </View>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
          {t('paperMarksLabel')}
        </Text>
        {row.review ? (
          <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{t('paperRowReview')}</Text>
        ) : null}
        <TextInput
          value={row.marks}
          onChangeText={v => onChange({ marks: v })}
          keyboardType="decimal-pad"
          style={[styles.paperMarks, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
        />
      </View>

      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
        {COMPETENCIES.map(key => {
          const active = row.competencyKey === key;
          return (
            <Pressable
              key={key}
              onPress={() => onChange({ competencyKey: key })}
              style={[styles.compChip, { borderColor: active ? ACCENT : colors.controlBorder, backgroundColor: active ? palette.selected : 'transparent' }]}
            >
              <Text style={{ color: active ? ACCENT : colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21 }}>
                {t(COMPETENCY_KEY[key])}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {objectives.length > 1 && (
        <PickerField
          label={t('paperObjectiveLabel')}
          value={current ? label(current) : ''}
          options={objectives.map(label)}
          onChange={i => onChange({ objectiveId: objectives[i]!.id })}
          colors={colors}
          isRTL={isRTL}
          accent={ACCENT}
        />
      )}
      {objectives.length === 1 && (
        <Text style={[styles.hint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align, marginTop: 8, marginBottom: 0 }]}>
          {label(objectives[0]!)}
        </Text>
      )}
    </View>
  );
}

function CheckboxRow({
  label, checked, onToggle, accent, colors, isRTL, mixed = false,
}: {
  label: string; checked: boolean; onToggle: () => void;
  accent: string; colors: ReturnType<typeof useColors>; isRTL: boolean;
  /** Some, not all, of what the row stands for is selected: a dash, announced as «mixed». */
  mixed?: boolean;
}) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      aria-checked={mixed ? 'mixed' : checked}
      style={[styles.checkRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <View style={[styles.checkbox, { borderColor: checked || mixed ? accent : colors.controlBorder, backgroundColor: checked ? accent : 'transparent' }]}>
        {checked && <Ionicons name="checkmark" size={14} color="#fff" />}
        {mixed && <Ionicons name="remove" size={14} color={accent} />}
      </View>
      <Text
        style={{ color: colors.foreground, fontFamily: checked ? 'ReadexPro_500Medium' : 'Almarai_400Regular', fontSize: 14, flex: 1, textAlign: isRTL ? 'right' : 'left' }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * The shared dropdown wearing this screen's skin, replacing a 43-line copy of
 * it: a teal-tinted selected row, and a radius this screen sets by hand. The
 * copy also tinted the open trigger's border, which every screen now does, so
 * the component handles that and it is not bound here.
 *
 * `radius` is overridden rather than left to the theme because this screen
 * rounds everything to 10 by hand — the text input, book rows, mode chips,
 * checkbox group and submit button all say `borderRadius: 10`, against a
 * `colors.radius` of 12. So 10 is this screen's convention, not picker drift,
 * and letting the picker take 12 would round its corners differently from the
 * input directly above it. Passing the screen's real radius through the prop
 * the component already reads keeps that local and needs no new API.
 */
function PickerField(props: React.ComponentProps<typeof SharedPickerField>) {
  // The selected row is an opaque fill with an ink judged against it (`selectedRow`), as on the generator screens.
  const row = selectedRow(props.accent, props.colors.card);
  return (
    <SharedPickerField
      {...props}
      colors={{ ...props.colors, radius: 10 }}
      selectedTint={row.fill}
      accent={row.ink}
    />
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 14, gap: 8 },
  headerTitle: { fontSize: 22, color: '#fff' },
  label: { fontSize: 13, marginBottom: 6 },
  hint: { fontSize: 13, lineHeight: 21, marginBottom: 8, marginTop: -2 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: TYPE.body, marginBottom: 16 },
  bookRow: { alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 8 },
  modeRow: { gap: 8, marginBottom: 8 },
  modeChip: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  paperRow: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 10 },
  scanPaperBtn: { alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 12, marginBottom: 6 },
  paperNum: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  paperMarks: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, minWidth: 64, textAlign: 'center', fontSize: 14 },
  compChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  checkboxGroup: { borderWidth: 1, borderRadius: 10, padding: 14, marginBottom: 16, gap: 4 },
  checkRow: { alignItems: 'center', gap: 10, paddingVertical: 6 },
  checkbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  submitBtn: { alignItems: 'center', justifyContent: 'center', paddingVertical: 15, borderRadius: 10, marginTop: 4 },
});
