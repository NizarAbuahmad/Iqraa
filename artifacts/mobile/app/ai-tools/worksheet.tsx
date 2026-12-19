import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useEnglishRefresh } from '@/hooks/useEnglishRefresh';
import { getT } from '@/services/i18n';
import type { QuizCopy } from '@/services/quizExport';
import { contentLang, topicInLang } from '@/services/contentLanguage';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { remoteAIService as aiService } from '@/services/ai/RemoteAIService';
import { getUnitPriorKnowledge, resolveGeneratorGrounding, type GeneratorGrounding } from '@/services/kbContext';
import { pooledVariantId } from '@/services/ai/regeneration';
import { WorksheetOutput, type QuestionFigure } from '@/services/ai/AIService';
import { formatAvailability, isFormatKind } from '@/services/ai/worksheetFormats';
import { formatTicks, isTickChecked, sanitizeQuestionTypes } from '@/services/worksheetFormatTicks';
import { buildDeckFromWorksheet } from '@/services/classDeck';
import { ShortPaperNotice } from '@/components/ui/ShortPaperNotice';
import { bookFigureUri } from '@/services/bookFigureUri';
import { summarizeVerification, type VerifyOutcome } from '@/services/quizVerification';
import { workingProvenance } from '@/services/worksheetWorking';
import { SPACE, TYPE } from '@/constants/theme';
import { VerificationSummaryRow } from '@/components/ui/VerificationSummaryRow';
import { setPendingClassroomActivity } from '@/services/classroomStore';
import { getPickerGrades, getPickerSubjects } from '@/services/curriculumData';
import { groundedSubjectConflict, scopeWithoutCurriculum, scopeFromParams, topicForScope, subjectPickerLabels } from '@/services/lessonPrep';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { TopicSelector } from '@/components/ui/TopicSelector';
import { PickerField as SharedPickerField } from '@/components/ui/PickerField';
import { StrandedSelectionNote } from '@/components/ui/StrandedSelectionNote';
import { getItem, saveItem, updateItem } from '@/services/workspace';
import { useFavorite } from '@/hooks/useFavorite';
import { useGeneratorExport } from '@/hooks/useGeneratorExport';
import { usePrintStyle } from '@/hooks/usePrintStyle';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { Toast } from '@/components/ui/Toast';
import { GenerationStatus } from '@/components/ui/GenerationStatus';
import { aiErrorText, getLastGeneration, isAbortError } from '@/services/ai/aiProvenance';
import { CoverageNotice } from '@/components/ui/CoverageNotice';
import { useWideScope } from '@/hooks/useWideScope';
import { DISTRIBUTIONS, type CoverageLesson, type Distribution } from '@/services/coveragePlan';
import { scopeLabel, type ScopeSelection } from '@/services/scopeSelection';
import {
  ALL_QUESTION_COUNTS, buildWideRequest, clampCountIndex, scopeFormState, visibleCountOptions,
} from '@/services/wideScopeRequest';
import { useAbortOnUnmount } from '@/hooks/useAbortOnUnmount';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { runOptions, type RunOptions } from '@/services/runOptions';
import { captureGenerationScope, materialScope, reopenedGenerationScope, type GenerationScope } from '@/services/generationScope';
import { createVerificationTracker } from '@/services/verificationTracker';
import { GroundingNotice } from '@/components/ui/GroundingNotice';
import { BookFiguresPanel } from '@/components/ui/BookFiguresPanel';
import { FigurePickerSheet } from '@/components/ui/FigurePickerSheet';
import { SendWorksheetSheet } from '@/components/ui/SendWorksheetSheet';
import { Image } from 'expo-image';
import { questionRefersToFigure } from '@/services/questionFigures';
import { GeneratorResultActions, GeneratorSaveBar } from '@/components/ui/GeneratorResultActions';
import { AiFallbackNotice } from '@/components/ui/AiFallbackNotice';
import { isolateForeignRuns, prettifySymPy } from '@/services/mathRender';
import { buildWorksheetHTML, buildWorksheetSlidesHTML, formatWorksheetText } from '@/services/share';
import { EditableText } from '@/components/ui/Editable';
import { DrawnFigure, KeyFigure } from '@/components/ui/QuestionVisual';
import { MathParagraph } from '@/components/ui/MathParagraph';
import { optionLetter } from '@/services/optionLabels';
import { confirm } from '@/services/confirm';
import { ToolHeader } from '@/components/ui/ToolHeader';
import { palette } from '@/constants/colors';
import {
  answerFor,
  applyWorksheetAnswerEdit,
  applyWorksheetOptionEdit,
  applyWorksheetFigure,
  applyWorksheetQuestionEdit,
  flatIndexOf,
  parsePoints,
  removeWorksheetQuestionAt } from '@/services/worksheetEdits';
import { optionMarkerState } from '@/services/quizEdits';
import { useWarmGrounding } from '@/hooks/useWarmGrounding';
import { usePickedLesson } from '@/hooks/usePickedLesson';
import { SavePaperToBankButton } from '@/components/generator/SavePaperToBankButton';
import { SaveOneToBankButton } from '@/components/generator/SaveOneToBankButton';
import { useQuestionBankStatus } from '@/hooks/useQuestionBankEnabled';
import { useSavePaperToBank } from '@/hooks/useSavePaperToBank';
import { bankQuestionFromPaper, bankQuestionsFromPaper } from '@/services/questionBankFromPaper';
import { ONE_HIDDEN_REASONS, paperQuestionKey, paperTier, worksheetPaperInputs, worksheetQuestionInput } from '@/services/questionBankSavePaper';
import { carriedLessonTopic } from '@/services/pickedLesson';
import { nextFrame } from '@/services/nextFrame';
import { buildWorksheetRequest } from '@/services/generatorRequests';
import { readHomeworkParam, readIndexParam } from '@/services/materialParams';
import { conceptOf, ICON } from '@/constants/icons';
import { readableOn, textOn, selectedRow, tintOver } from '@/services/readableColor';
import { generationPhase } from '@/services/generationPhase';
import { moreRowsLabel, previewRows, summaryLine } from '@/services/generatorSummary';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { Stepper } from '@/components/generator/Stepper';
import { ChipGroup } from '@/components/generator/ChipGroup';
import { LessonCard } from '@/components/generator/LessonCard';
import { RemedialBanner } from '@/components/generator/RemedialBanner';
import { useLastGeneration } from '@/components/ui/AiSourceBadge';
import { encodeRemedialParam, parseRemedialParam, remedialApplies, type RemedialItem } from '@/services/remedialFacts';
import { DockedAction, DOCKED_BAR_HEIGHT } from '@/components/generator/DockedAction';
import { toastLift } from '@/services/dockedBar';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { GeneratorLayout, useIsDesktopGenerator } from '@/components/generator/GeneratorLayout';
import { PaperPreview } from '@/components/generator/PaperPreview';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';

// This screen serves the worksheet AND the homework tool (`isHomework`), and each
// wears its own concept colour (`constants/icons.ts`), so `ACCENT` is read inside
// the component. It carries white text at 4.5:1, so it is the fill for solid
// buttons; as text or a ring on a card the form uses `accentInk` (`readableOn`),
// which stays readable on the dark card.

type DifficultyLevel = 'normal' | 'high' | 'difficult';
type Difficulty = 'easy' | 'medium' | 'hard' | 'mixed';
// The four formats are APPENDED: selected types are persisted in formState, so
// inserting would silently re-mean a saved selection. They are the bank's
// structured questions (see worksheetFormats.ts), not rotation types.
type QType = 'multiple_choice' | 'short_answer' | 'fill_blank' | 'true_false' | 'word_problem'
  | 'match' | 'order' | 'spot_error' | 'graph';

const DIFFICULTY_IDS: DifficultyLevel[] = ['normal', 'high', 'difficult'];
const DIFFICULTY_MAP: Record<DifficultyLevel, Difficulty> = {
  normal: 'easy',
  high: 'medium',
  difficult: 'hard',
};
// 25 and 30 are appended (saved positions keep their meaning) and shown only on a wide scope.
const NUM_Q_OPTIONS = ALL_QUESTION_COUNTS;
/**
 * What a unit / semester / book paper is anchored to: the scope itself, never one
 * lesson its label happens to match. Complete (not just lesson + grounded) because
 * `buildWorksheetRequest` takes a full grounding; null lesson skips prior knowledge
 * and lesson ids, empty context leaves `additionalContext` to `wide.fields`.
 */
const WIDE_GROUNDING: GeneratorGrounding = { lesson: null, grounded: true, score: 0, context: '', ungroundedNote: '' };
const ALL_Q_TYPES: QType[] = ['multiple_choice', 'short_answer', 'fill_blank', 'true_false', 'word_problem', 'match', 'order', 'spot_error', 'graph'];

type Level = 'easy' | 'medium' | 'hard';
/** Index-aligned with DIFFICULTY_IDS, so `diffIdx` doubles as the active level tab. */
const LEVELS: Level[] = ['easy', 'medium', 'hard'];
type LevelEntry = {
  result: WorksheetOutput;
  outcomes: (VerifyOutcome | undefined)[] | null;
  savedId?: string;
  /** Flat question positions the teacher has hand-edited on this level's paper. */
  editedFlatIndexes: Set<number>;
};

export default function WorksheetScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang: uiLang } = useLanguage();
  const params = useLocalSearchParams<{
    savedId?: string; gradeIdx?: string; subjectIdx?: string;
    topic?: string; diffIdx?: string; numQIdx?: string; selectedTypes?: string;
    isHomework?: string;
    scope?: string; distribution?: string;
    // The lesson itself (a lesson page, the lesson bar, a saved paper) — `usePickedLesson`.
    lessonId?: string;
    // The class's missed questions (quiz results → «ورقة علاجية»); worksheet only.
    remedial?: string;
    // '1' when the question bank's «ورقة عمل» action made this paper: its questions are already in the bank.
    bank?: string;
  }>();
  const scrollRef = useRef<ScrollView>(null);
  const isHomework = readHomeworkParam(params.isHomework);
  const ACCENT = conceptOf(isHomework ? 'homework' : 'worksheet').color;
  const accentInk = readableOn(ACCENT, colors.card);
  // Ink on a tint is judged against the tint, not the plain card: the ready banner is the accent at 8% over the
  // page, and the «attach figure» button the accent at 10% over the card.
  const bannerInk = readableOn(accentInk, tintOver(ACCENT, 0x15 / 255, colors.background));
  const figureInk = readableOn(accentInk, tintOver(ACCENT, 0x1a / 255, colors.card));

  const grades = getPickerGrades();
  const subjects = getPickerSubjects();
  const gradeNames = grades.map(g => uiLang === 'ar' ? g.nameAr : g.name);
  const diffLabels = [t('difficultyNormal'), t('difficultyHigh'), t('difficultyDifficult')];
  const numQLabels = NUM_Q_OPTIONS.map(n => String(n));

  const parseTypes = (raw?: string): Set<QType> => {
    if (!raw) return new Set(['multiple_choice', 'short_answer']);
    try { return new Set(JSON.parse(raw) as QType[]); } catch { return new Set(['multiple_choice', 'short_answer']); }
  };

  // An index the picker list cannot honour is NOT index 0 — see
  // `scopeFromParams`. Grounding the topic is what recovers the right scope.
  // Only the grades/subjects this teacher picked on /setup-subjects are offered.
  const teacherScope = useTeacherScope();
  const [initialScope] = useState(() => scopeFromParams(params, uiLang, teacherScope.defaultScope, teacherScope));
  const [gradeIdx, setGradeIdx] = useState(initialScope.gradeIdx);
  // Index-aligned flags rather than a pre-filtered `subjects`: these positions
  // are persisted as subjectIdx, so entries are dropped at render time only.
  const subjectHidden = teacherScope.subjectHiddenFor(grades[gradeIdx].id);
  // Labels are per-grade too: Grade 6's creative-arts book has no music
  // in it, so it must not be offered under the combined name. Same
  // index alignment as the mask above.
  const subjectNames = subjectPickerLabels(grades[gradeIdx].id, uiLang);
  const [subjectIdx, setSubjectIdx] = useState(initialScope.subjectIdx);
  // The picked subject's material language — English papers are in English.
  const lang = contentLang(subjects[subjectIdx].id, uiLang);
  const [topic, setTopic] = useState(() => {
    const initial = topicForScope(params, uiLang, teacherScope.defaultScope, teacherScope);
    const initialLang = contentLang(subjects[initialScope.subjectIdx].id, uiLang);
    return (initial.trim() && carriedLessonTopic(params.lessonId, initialLang)) || topicInLang(
      initial, uiLang, initialLang,
      { gradeId: grades[initialScope.gradeIdx].id, subjectId: subjects[initialScope.subjectIdx].id },
    );
  });
  useWarmGrounding(topic, lang);
  const kbScope = { gradeId: grades[gradeIdx].id, subjectId: subjects[subjectIdx].id };
  const pickedLesson = usePickedLesson(params.lessonId, topic, kbScope);
  const wideScope = useWideScope(params, { gradeId: grades[gradeIdx].id, subjectId: subjects[subjectIdx].id });
  /** The wide scope and distribution the paper on screen was generated under — what Save records. */
  const [wideFrozen, setWideFrozen] = useState<{ sel: ScopeSelection; distribution: Distribution } | null>(
    () => (wideScope.isWide ? { sel: wideScope.scopeSel!, distribution: wideScope.distribution } : null),
  );
  /** Which lessons the paper covers, and whether that is exact (offline) or the model's own word (live). */
  const [coverageInfo, setCoverageInfo] = useState<{ lessons: CoverageLesson[]; modelReported: boolean } | null>(null);
  const [diffIdx, setDiffIdx] = useState(readIndexParam(params.diffIdx, DIFFICULTY_IDS.length, 0));

  // Reset topic when grade or subject changes
  const prevGradeRef = React.useRef(gradeIdx);
  const prevSubjectRef = React.useRef(subjectIdx);
  useEffect(() => {
    if (prevGradeRef.current !== gradeIdx || prevSubjectRef.current !== subjectIdx) {
      setTopic('');
      // A «subject mismatch» refusal is about the old pairing; it used to
      // stay on screen in red under the now-empty topic field.
      setError('');
      // …and a Cancel from the old pairing: «أُلغي» is about a run that no longer matters.
      setCancelled(false);
      prevGradeRef.current = gradeIdx;
      prevSubjectRef.current = subjectIdx;
    }
  }, [gradeIdx, subjectIdx]);
  const [numQIdx, setNumQIdx] = useState(readIndexParam(params.numQIdx, NUM_Q_OPTIONS.length, 2));
  // 25 and 30 exist on a wide scope only. Derived, not written back: the selector
  // reports no scope for a moment mid-pick (unit A to unit B), and a reset would
  // lose the teacher's 30 each time.
  const effNumQIdx = clampCountIndex(numQIdx, wideScope.isWide);
  const [selectedTypes, setSelectedTypes] = useState<Set<QType>>(parseTypes(params.selectedTypes));
  const [includePriorReview, setIncludePriorReview] = useState(false);
  // What the class got wrong, carried in from the quiz results. State only: clearing it does not
  // touch a saved paper until the teacher saves again.
  const [carriedRemedial, setRemedial] = useState<RemedialItem[]>(() => (isHomework ? [] : parseRemedialParam(params.remedial)));
  // The facts describe the lesson they arrived with. Another lesson, or a unit / semester scope, drops them from
  // the banner, the request and the saved form: the paper is then the plain one (and not mislabeled «an earlier
  // quiz on this lesson», nor sent with a wide scope's 'curriculum' context source).
  const remedial = remedialApplies({
    factsLessonId: params.lessonId,
    pickedLessonId: pickedLesson.lessonId,
    wide: wideScope.isWide,
  }) ? carriedRemedial : [];
  // Whether a generation has run on THIS screen: the last record is global, and one from another screen
  // says nothing about this paper.
  const [generatedHere, setGeneratedHere] = useState(false);
  const lastGeneration = useLastGeneration();
  const remedialOffline = generatedHere && lastGeneration?.source === 'mock' && lastGeneration.kind === 'worksheet';
  const isDesktop = useIsDesktopGenerator();
  // The lesson card opens by itself while there is no lesson, and when the grade or
  // subject clears it; typing a title must not fold the field away mid-word, so only
  // the button (or an empty topic) changes it. Never unmounts the pickers below.
  const [lessonOpen, setLessonOpen] = useState(() => !topic.trim());
  useEffect(() => { if (!topic.trim()) setLessonOpen(true); }, [topic]);
  const [loading, setLoading] = useState(false);
  // Counts presses of generate. The status scroll depends on it as well as on the phase: a refusal
  // returns before `setError('')`, so pressing again with the same refusal leaves the phase at 'error'
  // and, without this, would show the teacher nothing.
  const [attempt, setAttempt] = useState(0);
  const lastRunRef = useRef<RunOptions>({ regenerate: false, levels: false });
  /**
   * Held across renders so Cancel can reach the in-flight request. A cancel
   * that only cleared the spinner would leave the call running and still
   * billing against AI_BUDGET_USD — the teacher would have stopped the
   * waiting, not the spending.
   */
  const abortRef = useRef<AbortController | null>(null);
  useAbortOnUnmount(abortRef);
  const [cancelled, setCancelled] = useState(false);
  const [result, setResult] = useState<WorksheetOutput | null>(null);
  /** null = not checked yet (or the check failed); [] onwards = per question. */
  const [outcomes, setOutcomes] = useState<(VerifyOutcome | undefined)[] | null>(null);
  /**
   * Whether the verifier proved the worked example's own answer. The example is
   * the one thing on the page students are told to study, so it earns a badge
   * only on a symbolic proof — never on the bank fallback, and never while the
   * check is still running.
   */
  const [exampleOutcome, setExampleOutcome] = useState<VerifyOutcome | null>(null);
  /**
   * Flat question positions (0-based, same indexing as `outcomes`) the
   * teacher has hand-edited. A verified badge is dropped for these — the
   * verifier proved the *generated* text, and an edit may have changed the
   * very thing it proved. Same rule as the quiz screen's `editedQuestions`,
   * keyed by position instead of a question id because `WorksheetQuestion`
   * has none.
   */
  const [editedFlatIndexes, setEditedFlatIndexes] = useState<Set<number>>(new Set());
  /**
   * Set only by «ثلاثة مستويات»: the same paper at each difficulty, keyed by
   * level. The active level lives in `result` / `outcomes` / `savedId` as
   * usual, so save, export, present and the verify summary need no changes;
   * this only holds the two the teacher is not looking at.
   */
  const [levels, setLevels] = useState<Partial<Record<Level, LevelEntry>> | null>(null);
  /**
   * The scope the paper on screen was generated under — pickers, topic and
   * the grounded lesson, frozen at generation time (or re-derived from the
   * saved form state on reopen). Save, export and present read this, never
   * the live pickers: changing the subject clears the topic but keeps the
   * paper, and reading the form at that point stored it under the new
   * subject as «ورقة عمل: » and re-grounded the deck from an empty topic.
   */
  const [generated, setGenerated] = useState<GenerationScope | null>(
    () => {
      if (!params.savedId) return null;
      // A restored wide scope is anchored to the scope, not to whichever lesson its
      // label («الفصل الأول كاملًا», a unit title) would ground to if looked up again.
      if (wideFrozen && topic.trim()) {
        return captureGenerationScope({ gradeIdx: initialScope.gradeIdx, subjectIdx: initialScope.subjectIdx, topic }, WIDE_GROUNDING);
      }
      return reopenedGenerationScope(initialScope, topic, lang, params.lessonId);
    },
  );
  const scope = materialScope(generated, { gradeIdx, subjectIdx, topic });
  // The paper on screen keeps the language it was generated in, even after the
  // pickers move on — like everything else read off `scope`.
  const outLang = contentLang(subjects[scope.subjectIdx].id, uiLang);
  const outT = getT(outLang);
  const outRTL = outLang === 'ar';
  const curriculumGrounded: boolean | null = generated ? generated.grounded : null;
  // A wide paper has no single lesson: name its scope instead of leaving the notice's tail empty.
  const groundedLesson: string | null = wideFrozen
    ? scopeLabel(wideFrozen.sel, outLang)
    : generated?.lesson
      ? (outLang === 'ar' ? generated.lesson.titleAr : generated.lesson.titleEn)
      : null;
  const [error, setError] = useState('');
  const [savedId, setSavedId] = useState<string | undefined>(params.savedId);
  const [saveLabel, setSaveLabel] = useState<'save' | 'saved' | 'updated'>('save');
  const [showExport, setShowExport] = useState(false);
  const [showAnswers, setShowAnswers] = useState(false);
  /**
   * With or without the answer key — picked in the export menu, not by the
   * screen's own toggle, so a teacher who hid the answers to project the
   * paper can still export the key at the bottom of the file. Each opening
   * of the menu starts from what the screen shows.
   */
  const [exportCopy, setExportCopy] = useState<QuizCopy>('student');
  const openExport = () => { setExportCopy(showAnswers ? 'teacher' : 'student'); setShowExport(true); };
  const exportWithKey = exportCopy === 'teacher';
  const [printStyle, setPrintStyle] = usePrintStyle();
  /** The question whose figure picker is open, by section and position. */
  const [figurePickFor, setFigurePickFor] = useState<{ si: number; qi: number } | null>(null);
  const [showSend, setShowSend] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const showToast = (msg: string) => { setToastMsg(msg); setToastVisible(true); };
  const { favorited, setFavorited, toggle: handleToggleFavorite } =
    useFavorite(savedId, key => showToast(t(key)));
  // qb-save-paper:begin — «احفظ أسئلة الورقة في بنكي». Reads the paper; never writes to it, so `savedId` and the
  // changed-since-saved state are untouched. A saved worksheet carries no mark of where it came from, so a paper the
  // bank's own action opened is told apart by the `bank` route param and forgotten on a regenerate. The lesson is the
  // picked one (by id) and only while the paper on screen was made for it.
  const [fromBankPaper, setFromBankPaper] = useState(params.bank === '1');
  const bankStatus = useQuestionBankStatus();
  const { savePaper, saveOne, isSaved, busy: savingPaper } = useSavePaperToBank(showToast);
  const bankLessonId = pickedLesson.lessonId && scope.lesson?.id === pickedLesson.lessonId ? pickedLesson.lessonId : undefined;
  // The difficulty the paper on screen was generated at (not the picker, which can move afterwards) is its bank tier.
  // In three-level mode the tab shown IS the paper's level, so there it follows the tab.
  const [paperDiffIdx, setPaperDiffIdx] = useState(diffIdx);
  const paperTierNow = paperTier(DIFFICULTY_MAP[DIFFICULTY_IDS[levels ? diffIdx : paperDiffIdx]]);
  const paperPlan = useMemo(
    () => (bankStatus.enabled && bankLessonId && result && !fromBankPaper
      ? bankQuestionsFromPaper(worksheetPaperInputs(result, paperTierNow, false))
      : null),
    [bankStatus.enabled, bankLessonId, result, paperTierNow, fromBankPaper],
  );
  /** Each question's saved-state key, by flat position: position, text, its answer-key entry and options. */
  const paperKeys = useMemo(() => {
    const keys: string[] = [];
    (result?.sections ?? []).forEach((sec, si) => sec.questions.forEach((q, qi) => {
      keys.push(paperQuestionKey(keys.length, q.text, answerFor(result!, si, qi), q.options));
    }));
    return keys;
  }, [result]);
  /** Why the converter left each question out, by its position on the paper. */
  const oneSkip = useMemo(() => new Map((paperPlan?.skipped ?? []).map(s => [s.index, s.reason] as const)), [paperPlan]);
  const showSavePaper = !!paperPlan && !loading;
  // qb-save-paper:end

  // The lesson the topic grounds to, in the picked grade/subject. Resolved once
  // per render: prior-knowledge availability and the format ticks both read it.
  // A wide scope has no single lesson, and its label must not be looked up as one:
  // the review option would light up for whichever lesson the label happens to match.
  // The picked lesson's id wins over the title (`usePickedLesson`).
  const groundedKb = topic.trim() && !wideScope.isWide
    ? resolveGeneratorGrounding(topic.trim(), lang, { scope: kbScope, lessonId: pickedLesson.lessonId }).lesson
    : null;
  // Prior-knowledge availability for the currently selected lesson (no fabrication)
  const priorKnowledge = groundedKb ? getUnitPriorKnowledge(groundedKb.id) : [];
  const priorReviewAvailable = priorKnowledge.length > 0;

  useEffect(() => {
    if (!priorReviewAvailable && includePriorReview) setIncludePriorReview(false);
  }, [priorReviewAvailable, includePriorReview]);

  useEffect(() => {
    if (params.savedId) {
      getItem(params.savedId).then(item => {
        if (item) {
          try { setResult(JSON.parse(item.content) as WorksheetOutput); } catch { /* noop */ }
          setFavorited(item.isFavorite);
        }
      });
    }
  }, [params.savedId]);

  useEffect(() => {
    if (result) setSaveLabel('save');
  }, [result]);

  const toggleType = (type: QType) => {
    setSelectedTypes(prev => {
      const next = new Set(prev);
      if (next.has(type)) {
        if (next.size === 1) return prev;
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  // The four formats come from the lesson's question bank, so a lesson with
  // too little of it cannot offer them. Judged only once a lesson is GROUNDED:
  // a half-typed title grounds to nothing, which says nothing about the bank.
  // Subject is the one the request carries, so the tick and the generator agree.
  const subjectName = subjects[subjectIdx].name;
  const groundedKbId = groundedKb?.id;
  const availability = useMemo(
    () => (groundedKb ? formatAvailability(topic.trim(), groundedKb, subjectName) : null),
    // groundedKb is a fresh object each render; its id is what identifies it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [topic, groundedKbId, subjectName],
  );
  // A wide scope hides the ticks and drops them from the request; the stored
  // selection keeps them (`worksheetFormatTicks.ts`).
  const tickCtx = { isHomework, isWide: wideScope.isWide, availability };
  const { shown: shownFormats, greyed: greyedFormats } = formatTicks(tickCtx);

  // Homework never builds formats, so a carried-in tick leaves the stored
  // selection. A GREYED tick does not: it draws unchecked and is dropped from
  // the request below, but stays selected so typing a title cannot wipe it.
  useEffect(() => {
    setSelectedTypes(prev => sanitizeQuestionTypes(prev, { isHomework, availability: null }));
  }, [isHomework]);

  /**
   * A hand-edit invalidates whatever the verifier proved about that question
   * — it checked the generated text, not whatever the teacher typed over it.
   * Same shield-dropping rule as the quiz screen, applied by flat position.
   */
  const effectiveOutcomes: (VerifyOutcome | undefined)[] =
    outcomes && result
      ? outcomes.map((o, i) => (editedFlatIndexes.has(i) ? undefined : o))
      : [];
  // Edited questions leave the summary altogether: the teacher wrote what is
  // there now, so it is neither proved nor unreviewed. An `undefined` that
  // stays in counts as "nobody reviewed this" — see `summarizeVerification`.
  const verification = summarizeVerification(
    outcomes && result ? outcomes.filter((_, i) => !editedFlatIndexes.has(i)) : [],
  );

  /**
   * Same pattern as the quiz tool: verification runs after the worksheet is
   * on screen, against a service that may be asleep or absent. The summary
   * appears when it resolves; until then the screen makes no claim. The ref
   * drops a result that arrives after the teacher has switched to another
   * level — it would otherwise badge the wrong paper.
   */
  const verifyRef = useRef(createVerificationTracker<WorksheetOutput>());
  const verifyKeys = (out: WorksheetOutput) => {
    verifyRef.current.begin(out);
    setOutcomes(null);
    setExampleOutcome(null);
    void (async () => {
      const { verifyWorksheetAnswers } = await import('@/services/quizVerification');
      const { verifyMathItem } = await import('@/services/ai/verifyMath');
      const [checked, example] = await Promise.all([
        verifyWorksheetAnswers(out, verifyMathItem),
        out.workedExample ? verifyMathItem(out.workedExample.problem, out.workedExample.answer) : Promise.resolve(null),
      ]);
      if (verifyRef.current.accepts(out)) { setOutcomes(checked); setExampleOutcome(example); }
    })().catch(() => { if (verifyRef.current.accepts(out)) { setOutcomes(null); setExampleOutcome(null); } });
  };

  /** Swap the paper on screen; everything below reads `result` + `diffIdx`. */
  const showLevel = (i: number) => {
    if (!levels || !result || i === diffIdx) return;
    const cur = LEVELS[diffIdx]!;
    const next: Partial<Record<Level, LevelEntry>> = { ...levels, [cur]: { result, outcomes, savedId, editedFlatIndexes } };
    const entry = next[LEVELS[i]!];
    if (!entry) return;
    setLevels(next);
    setDiffIdx(i);
    setResult(entry.result);
    setSavedId(entry.savedId);
    setEditedFlatIndexes(entry.editedFlatIndexes);
    // null = never checked, or the check failed — ask again rather than show nothing.
    if (entry.outcomes) { verifyRef.current.begin(entry.result); setOutcomes(entry.outcomes); }
    else verifyKeys(entry.result);
  };

  /**
   * `regenerate` is the teacher asking for a replacement, not another copy.
   *
   * It used to be the same call: the button re-ran this function with an
   * identical body, and the same prompt came back as the same content
   * reworded. The flag lets the server answer from a variant it has already
   * paid for — free, and certain to be different — and steer a fresh
   * generation away from what is on screen when it cannot.
   */
  const generate = async (opts?: { regenerate?: boolean; levels?: boolean }) => {
    // Read before any setState clears it — this is what the teacher is
    // looking at, and what a regeneration must not hand back.
    setAttempt(n => n + 1);
    // What this run was asked for, so Retry after a failure repeats it (a failed «ثلاثة مستويات» retried as one paper).
    lastRunRef.current = runOptions(opts);
    // A Cancel leaves `cancelled` set, and it outranks an error in the status block: clear it before any
    // refusal below can return, or «أُلغي» would be shown over the refusal's own message.
    setCancelled(false);
    const previous = result;
    // Everything a failed or cancelled run must hand back: the paper, its
    // badges, edits and levels, and the scope it was generated under. It
    // used to be cleared up front and never restored, so Cancel on a
    // regenerate threw away the unsaved paper the teacher was looking at.
    const held = { result, outcomes, editedFlatIndexes, levels, savedId, generated, wideFrozen, coverageInfo, fromBankPaper };
    if (!topic.trim()) { setError(t('topicRequired')); return; }
    // A topic that grounds to another subject's lesson cannot make an honest
    // paper — the KB serves that lesson's own content while the header claims
    // the picked subject. Refuse and name the real subject instead.
    const missing = scopeWithoutCurriculum(grades[gradeIdx].id, subjects[subjectIdx].id, uiLang);
    if (missing) { setError(t('scopeNoCurriculum', missing.grade, missing.subject)); return; }
    // A wide scope's topic is a label («الفصل الأول كاملًا»), not a lesson: the
    // subject-conflict check reads a lesson, so it applies to a single lesson only.
    // A wide scope that cannot be grounded is refused here, never generated mislabeled.
    const wide = wideScope.isWide
      ? buildWideRequest(wideScope.scopeSel!, lang, NUM_Q_OPTIONS[effNumQIdx]!, wideScope.distribution, { offset: opts?.regenerate ? Math.floor(Math.random() * 1000) : 0 })
      : null;
    if (wideScope.isWide && !wide) { setError(t('wideScopeUngrounded')); return; }
    if (!wide) {
      const conflict = groundedSubjectConflict(topic.trim(), lang, subjects[subjectIdx].id, grades[gradeIdx].id);
      if (conflict) { setError(t('subjectTopicMismatch', uiLang === 'ar' ? conflict.nameAr : conflict.name)); return; }
    }
    setError(''); setCancelled(false);
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true); setResult(null); setOutcomes(null); setFromBankPaper(false);
    verifyRef.current.drop();
    setEditedFlatIndexes(new Set());
    // ponytail: Regenerate inside three-level mode regenerates the active
    // level only and drops back to a single paper. Regenerating all three at
    // once is a `levels: true` regenerate if teachers ask for it.
    setLevels(null);
    setSaveLabel('save');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await nextFrame();
    try {
      const grounding = wide
        ? WIDE_GROUNDING
        : resolveGeneratorGrounding(topic.trim(), lang, { scope: kbScope, lessonId: pickedLesson.lessonId });
      const ownReq = buildWorksheetRequest({
        gradeName: lang === 'ar' ? grades[gradeIdx].nameAr : grades[gradeIdx].name,
        subjectName: subjects[subjectIdx].name,
        topic,
        lang,
        difficulty: DIFFICULTY_MAP[DIFFICULTY_IDS[diffIdx]],
        numQuestions: NUM_Q_OPTIONS[effNumQIdx],
        questionTypes: Array.from(sanitizeQuestionTypes(selectedTypes, tickCtx)),
        // The checkbox is hidden on a wide scope; a stale tick must not split the cache key.
        includePriorReview: wide ? false : includePriorReview,
        regenerate: opts?.regenerate === true,
        previous,
        // `remedial` is already [] off its lesson or on a wide scope; the `wide` test is the belt to that brace,
        // because a wide scope resets contextSource to 'curriculum' and the two must never travel together.
        remedial: wide ? [] : remedial,
      }, grounding);
      // Last: the wide scope's digest replaces the lesson-derived context, and its
      // explicit-undefined lessonId / unitId clear the single-lesson fields. It also
      // carries `distribution` and `coverage` through the three-level spreads below.
      const baseReq = wide ? { ...ownReq, ...wide.fields } : ownReq;
      // Homework uses a distinct generator — not a worksheet clone.
      const call = (req: typeof baseReq) => isHomework
        ? aiService.generateHomework(req, { signal: controller.signal })
        // A worksheet draws and stores a question's `visual`; homework rebuilds a question from its
        // text, options and answer, so it is asked for no figures and never prints a stem about one.
        : aiService.generateWorksheet({ ...req, figures: true }, { signal: controller.signal });
      let out: WorksheetOutput;
      if (opts?.levels) {
        // Difficulty is part of the server's strict cache key, so these are
        // three independent pool slots — fanned out, not queued. One abort
        // signal covers all three.
        // Settled, not `all`: one failed level used to throw away the two
        // that had already come back and been paid for. A cancel still
        // cancels the lot; a plain failure keeps whatever finished.
        const settled = await Promise.allSettled(LEVELS.map(d => call({ ...baseReq, difficulty: d })));
        const aborted = settled.find((s): s is PromiseRejectedResult => s.status === 'rejected' && isAbortError(s.reason));
        if (aborted) throw aborted.reason;
        const entries: Partial<Record<Level, LevelEntry>> = {};
        settled.forEach((s, i) => {
          if (s.status === 'fulfilled') entries[LEVELS[i]!] = { result: s.value, outcomes: null, editedFlatIndexes: new Set<number>() };
        });
        const first = LEVELS.find(d => entries[d]);
        if (!first) throw (settled[0] as PromiseRejectedResult).reason;
        if (LEVELS.some(d => !entries[d])) showToast(t('levelsPartial'));
        setLevels(entries);
        setDiffIdx(LEVELS.indexOf(first));
        setSavedId(undefined);
        out = entries[first]!.result;
      } else {
        out = await call(baseReq);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setGenerated(captureGenerationScope({ gradeIdx, subjectIdx, topic }, grounding));
      setWideFrozen(wide ? { sel: wideScope.scopeSel!, distribution: wideScope.distribution } : null);
      setCoverageInfo(wide ? { lessons: wide.lessons, modelReported: getLastGeneration()?.source === 'live' } : null);
      setResult(out);
      setPaperDiffIdx(diffIdx);
      setGeneratedHere(true);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 200);
      verifyKeys(out);
    } catch (e) {
      // A cancel is the teacher's own doing, so it is reported as a stop, not
      // as a failure they need to diagnose or retry out of. The raw error text
      // is deliberately not shown (aiProvenance records it for the badge), except
      // when live failed and the offline path has no bank — see aiErrorText.
      if (isAbortError(e)) setCancelled(true);
      else setError(aiErrorText(e, t));
      // Hand back what was on screen; a stop or a failure is not a reason to
      // lose it. The scope goes back with it so the badges and the grounding
      // notice describe the restored paper, not the one that never came.
      if (held.result) {
        setResult(held.result);
        setOutcomes(held.outcomes);
        setEditedFlatIndexes(held.editedFlatIndexes);
        setLevels(held.levels);
        setSavedId(held.savedId);
        setGenerated(held.generated);
        setWideFrozen(held.wideFrozen);
        setCoverageInfo(held.coverageInfo);
        setFromBankPaper(held.fromBankPaper);
        if (held.outcomes) verifyRef.current.begin(held.result);
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  /** Stop the in-flight request and hand the teacher their form back. */
  const cancelGenerate = () => {
    abortRef.current?.abort();
  };

  // Three papers on one topic need three titles in موادي and in the export.
  const levelSuffix = levels
    ? ` — ${[outT('difficultyNormal'), outT('difficultyHigh'), outT('difficultyDifficult')][diffIdx]}`
    : '';

  /**
   * One title for موادي and for every export. The export used to keep its
   * own copy, which never learnt about homework — a saved «واجب بيتي» left
   * the app as «ورقة عمل».
   */
  const materialTitle = () => (isHomework
    ? (outLang === 'ar' ? `واجب بيتي: ${scope.topic}` : `Homework: ${scope.topic}`)
    : (outLang === 'ar' ? `ورقة عمل: ${scope.topic}` : `Worksheet: ${scope.topic}`)) + levelSuffix;

  const handleSave = async () => {
    if (!result) return;
    const title = materialTitle();
    const formState = {
      gradeIdx: scope.gradeIdx, subjectIdx: scope.subjectIdx, topic: scope.topic,
      diffIdx, numQIdx: effNumQIdx, selectedTypes: JSON.stringify(Array.from(selectedTypes)),
      // From the frozen scope, not the live pickers (a teacher can move them after generating).
      ...scopeFormState(wideFrozen?.sel ?? null, wideFrozen?.distribution ?? 'balanced'),
      materialKind: isHomework ? 'homework' : 'worksheet',
      isHomework,
      // Undefined when empty: JSON drops it, so a plain paper saves exactly what it did before.
      remedial: encodeRemedialParam(remedial),
      // The facts are only honoured on the lesson they arrived with (`remedialApplies`), so a reopened paper must
      // carry that lesson's id or its facts would be dropped on reopen. A plain paper saves nothing new.
      ...(remedial.length > 0 && pickedLesson.lessonId ? { lessonId: pickedLesson.lessonId } : {}),
    };
    // Built once: the two branches below used to each spell out the payload.
    const payload = {
      title, subject: subjects[scope.subjectIdx].name, grade: grades[scope.gradeIdx].name,
      // `repeated` describes a regenerate, not the paper: reopened later it would be stale.
      topic: scope.topic, language: outLang, content: JSON.stringify({ ...result, repeated: undefined }), formState,
    };
    // `updateItem` answers false when the material is no longer there — the
    // teacher deleted it from موادي while this screen still held its id. The
    // return value used to be dropped, so the button reported "تم التحديث"
    // over a material that no longer existed and the work was never saved
    // again. Folding the call into the condition makes a failed update fall
    // through to creating a fresh one, which is what pressing Save meant.
    let id: string;
    if (savedId && (await updateItem(savedId, payload))) {
      id = savedId;
      setSaveLabel('updated');
    } else {
      const saved = await saveItem({ type: 'worksheet', ...payload });
      id = saved.id;
      setSavedId(saved.id);
      setSaveLabel('saved');
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // The id «مشاركة رابط» shares (useGeneratorExport's `ensureSaved`).
    return id;
  };

  /** Marks the paper dirty and drops the verified badge at this position. */
  const markEdited = (flatIndex: number) => {
    if (flatIndex < 0) return;
    setEditedFlatIndexes(prev => new Set(prev).add(flatIndex));
    setSaveLabel('save');
  };

  const updateQuestionText = (sectionIndex: number, questionIndex: number, text: string) => {
    if (!result) return;
    markEdited(flatIndexOf(result, sectionIndex, questionIndex));
    setResult(prev => (prev ? applyWorksheetQuestionEdit(prev, sectionIndex, questionIndex, { text }) : prev));
  };

  /**
   * Attach, swap or remove a question's book figure. Not `markEdited`: the
   * question and its answer are unchanged, so its verification badge stands;
   * only the saved copy is now behind.
   */
  const setQuestionFigure = (sectionIndex: number, questionIndex: number, figure: QuestionFigure | null) => {
    setResult(prev => (prev ? applyWorksheetFigure(prev, sectionIndex, questionIndex, figure) : prev));
    setSaveLabel('save');
    setFigurePickFor(null);
  };

  const updateQuestionPoints = (sectionIndex: number, questionIndex: number, raw: string) => {
    if (!result) return;
    // Marks must stay a positive number — a zero-mark question takes a
    // student's time and counts for nothing.
    const points = parsePoints(raw);
    if (points === null) return;
    markEdited(flatIndexOf(result, sectionIndex, questionIndex));
    setResult(prev => (prev ? applyWorksheetQuestionEdit(prev, sectionIndex, questionIndex, { points }) : prev));
  };

  const updateOption = (sectionIndex: number, questionIndex: number, optionIndex: number, next: string) => {
    if (!result) return;
    markEdited(flatIndexOf(result, sectionIndex, questionIndex));
    setResult(prev => (prev ? applyWorksheetOptionEdit(prev, sectionIndex, questionIndex, optionIndex, next) : prev));
  };

  /** Free-text retype, or a tap marking a different option correct. */
  const updateAnswer = (sectionIndex: number, questionIndex: number, next: string) => {
    if (!result) return;
    markEdited(flatIndexOf(result, sectionIndex, questionIndex));
    setResult(prev => (prev ? applyWorksheetAnswerEdit(prev, sectionIndex, questionIndex, next) : prev));
  };

  const removeQuestion = async (sectionIndex: number, questionIndex: number) => {
    const q = result?.sections[sectionIndex]?.questions[questionIndex];
    if (!q || !result) return;
    const ok = await confirm({
      title: t('deleteQuestion'),
      message: q.text,
      confirmLabel: t('remove'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    const flatIndex = flatIndexOf(result, sectionIndex, questionIndex);
    const next = removeWorksheetQuestionAt(result, sectionIndex, questionIndex);
    setResult(next);
    // `outcomes` and `editedFlatIndexes` are positional against the old flat
    // list — a delete shifts every later position down by one, not just this
    // question's slot, or the badges after it would land on the wrong item.
    // A check still in flight is for the old list and would land one slot
    // off — it is dropped and run again for the new one.
    verifyRef.current.drop();
    if (outcomes) setOutcomes(outcomes.filter((_, i) => i !== flatIndex));
    else verifyKeys(next);
    setEditedFlatIndexes(prev => {
      const next = new Set<number>();
      prev.forEach(i => {
        if (i < flatIndex) next.add(i);
        else if (i > flatIndex) next.add(i - 1);
      });
      return next;
    });
    setSaveLabel('save');
  };

  const typeLabels: Record<QType, string> = {
    multiple_choice: t('typeMultipleChoice'),
    short_answer: t('typeShortAnswer'),
    fill_blank: t('typeFillBlank'),
    true_false: t('typeTrueFalse'),
    word_problem: t('typeWordProblem'),
    match: t('typeMatch'),
    order: t('typeOrder'),
    spot_error: t('typeSpotError'),
    graph: t('typeGraph'),
  };

  // An English material saved in Arabic (before 2026-10-04) is redone in
  // English as soon as it opens, and the English copy replaces it.
  useEnglishRefresh({
    savedId: params.savedId,
    current: result,
    generate: () => generate(),
    save: async () => { await handleSave(); showToast(t('englishMaterialRedone')); },
  });

  const topPad = insets.top + (insets.top === 0 ? 16 : 0);

  const getExportTitle = materialTitle;
  // Localised, like the picker above it. Taking `.name` straight off the
  // catalog put "Mathematics | Grade 10" at the top of an otherwise Arabic
  // material — the screen showed الرياضيات and the exported file disagreed.
  // Labels are per grade, so they are read against the generated grade.
  const getExportMeta = () => ({
    subject: subjectPickerLabels(grades[scope.gradeIdx].id, outLang)[scope.subjectIdx]!,
    grade: outLang === 'ar' ? grades[scope.gradeIdx].nameAr : grades[scope.gradeIdx].name,
  });

  const {
    getExportFigures,
    handleShareLink,
    handleCopy,
    handlePDF,
    handleWord,
    handleSlides,
    loadingPDF,
    loadingWord,
    loadingSlides,
  } = useGeneratorExport({
    result,
    topic: scope.topic,
    lessonId: scope.lesson?.id,
    // A wide paper has no figures of its own; see `noFigures`.
    noFigures: wideFrozen !== null,
    lang: outLang,
    getTitle: getExportTitle,
    getMeta: getExportMeta,
    formatText: (ws, title, meta, isAr) => formatWorksheetText(ws, title, meta, isAr, exportWithKey),
    buildHTML: (ws, title, meta, isAr, figures) => buildWorksheetHTML(ws, title, meta, isAr, figures, exportWithKey, printStyle),
    buildSlidesHTML: (ws, title, meta, isAr, figures) => buildWorksheetSlidesHTML(ws, title, meta, isAr, figures, exportWithKey),
    onError: key => showToast(t(key)),
    onCopied: key => showToast(t(key)),
    ensureSaved: handleSave,
  });
  /** What a question can be given — the lesson's own book figures, every one of them. */
  const lessonFigures: QuestionFigure[] = result ? getExportFigures() : [];
  const pickingQuestion = figurePickFor && result
    ? result.sections[figurePickFor.si]?.questions[figurePickFor.qi]
    : undefined;

  const exportLabels = {
    title: t('exportTitle'),
    shareLabel: t('exportShare'), shareSub: t('exportShareSub'),
    copyLabel: t('exportCopy'), copySub: t('exportCopySub'),
    pdfLabel: t('exportPDF'), pdfSub: t('exportPDFSub'),
    wordLabel: t('exportWord'), wordSub: t('exportWordSub'),
    slidesLabel: t('exportSlides'), slidesSub: t('exportSlidesSub'),
    cancel: t('cancel'),
  };

  // What the button will make, said before it is pressed (docked bar on a phone, preview on desktop).
  // Counted from the types the REQUEST will carry (`sanitizeQuestionTypes`), so a greyed format or a
  // wide scope's hidden ones are not claimed, and the line is true to the paper.
  const requestTypes = sanitizeQuestionTypes(selectedTypes, tickCtx);
  const ticked = ALL_Q_TYPES.filter(type => requestTypes.has(type));
  const summary = summaryLine({ questions: NUM_Q_OPTIONS[effNumQIdx], kinds: ticked.length, level: diffLabels[diffIdx] }, uiLang);
  const preview = previewRows(ticked, NUM_Q_OPTIONS[effNumQIdx]!, 6);
  // A grade/subject pair with no book: the note that says so lives in the lesson card's body,
  // so the card stays open for as long as it applies (the same test `StrandedSelectionNote` makes).
  const stranded = subjectHidden?.[subjectIdx] === true;
  // What GenerationStatus shows. Under the form it is out of sight of a docked button, so a
  // phone scrolls it into view when this leaves 'idle' (a refusal such as scopeNoCurriculum or
  // subjectTopicMismatch, a network error, the spinner and its Cancel).
  const statusPhase = generationPhase({ loading, cancelled, failed: !!(error && topic.trim()) });
  const statusY = useRef(0);
  const reduceMotion = useReduceMotion();
  // Layout effect, not effect: the jump is made before the frame is painted, so there is no flash
  // of the form first. No animated scroll under reduced motion.
  useLayoutEffect(() => {
    if (isDesktop || statusPhase === 'idle') return;
    scrollRef.current?.scrollTo({ y: Math.max(0, statusY.current - SPACE.lg), animated: !reduceMotion });
  }, [statusPhase, attempt]);
  // The result's own save bar takes the bottom of a phone while a fresh paper is unsaved.
  const saveBarVisible = !!result && !loading && !savedId && saveLabel === 'save';
  // The toast sits above the docked bar while the bar is really on screen (a phone, not yielded to the screen's own bar, keyboard closed).
  const keyboardOpen = useKeyboardVisible();
  const toastBottom = toastLift({ isDesktop, barHidden: saveBarVisible, keyboardOpen });
  const surface = useSurface();

  // The question types as chips. A format the lesson's bank cannot build is offered DISABLED, drawn
  // unticked (`isTickChecked`) while its tick stays in the stored selection; on a wide scope and in
  // homework the formats are not offered at all (`formatTicks`).
  const typeOptions = ALL_Q_TYPES
    .filter(type => !isFormatKind(type) || shownFormats.includes(type))
    .map(type => ({ id: type, label: typeLabels[type], disabled: isFormatKind(type) && greyedFormats.includes(type) }));
  const shownSelected = new Set(typeOptions.filter(o => isTickChecked(o.id, selectedTypes, tickCtx)).map(o => o.id));

  const action = (docked: boolean) => (
    <DockedAction
      summary={summary}
      label={loading ? t('generating') : t(isHomework ? 'genHomeworkBtn' : 'createWorksheetBtn')}
      onPress={() => generate()}
      loading={loading}
      disabled={!topic.trim()}
      // A greyed-out primary button with nothing next to it reads as a broken
      // product rather than an unmet precondition. It says which one.
      hint={t('genNeedLessonHint')}
      // The same paper at every difficulty, for a class that is not one
      // level. Costs three generations the first time a lesson is asked
      // for; every teacher after that is served from the pools.
      secondary={{ label: t('worksheetThreeLevelsBtn'), onPress: () => generate({ levels: true }), disabled: !topic.trim() }}
      accent={ACCENT}
      docked={docked}
      hidden={docked && saveBarVisible}
    />
  );

  const form = (
    <>
      {remedial.length > 0 && !isHomework ? (
        <RemedialBanner accent={ACCENT} offline={remedialOffline} onClear={() => setRemedial([])} />
      ) : null}
      <LessonCard
        gradeLabel={gradeNames[gradeIdx]!}
        subjectLabel={subjectNames[subjectIdx]!}
        subjectId={subjects[subjectIdx].id}
        topic={topic}
        grounded={!!pickedLesson.lessonId || wideScope.isWide}
        expanded={lessonOpen || stranded}
        locked={!topic.trim() || stranded}
        onToggle={() => setLessonOpen(open => !open)}
      >
        <PickerField label={t('grade')} value={gradeNames[gradeIdx]} options={gradeNames} onChange={setGradeIdx} hidden={teacherScope.gradeHidden} colors={colors} isRTL={isRTL} accent={accentInk} />
        <StrandedSelectionNote hidden={subjectHidden} index={subjectIdx} message={t(teacherScope.strandedNoteKey(grades[gradeIdx].id, subjectIdx))} isRTL={isRTL} colors={colors} />
        <PickerField label={t('subjects')} value={subjectNames[subjectIdx]} options={subjectNames} onChange={setSubjectIdx} colors={colors} isRTL={isRTL} accent={accentInk} hidden={subjectHidden} />

        <TopicSelector
          subjectId={subjects[subjectIdx].id}
          gradeId={grades[gradeIdx].id}
          value={topic}
          onChange={text => { setTopic(text); setError(''); }}
          onSelectionDetail={pickedLesson.onSelectionDetail}
          allowedKinds={['lesson', 'unit', 'semester', 'book']}
          onScopeChange={wideScope.setScopeSel}
          offlineWideScope
          lang={lang}
          isRTL={isRTL}
          colors={colors}
          accent={accentInk}
          hasError={!!error && !topic}
          t={t}
        />

        {/*
          The validation error (an empty topic) stays here, next to the field
          it is about. Generation failures moved down to GenerationStatus,
          beside the spinner they replace — they used to render above the form,
          out of sight of the button that had just been pressed.
        */}
        {error && !topic.trim() ? <Text style={[{ color: colors.destructive, fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>{error}</Text> : null}
      </LessonCard>

      {/* In three-level mode the difficulty IS the active tab, so the control
          switches papers instead of relabelling the one on screen — which
          filed it under the wrong level on the next tab tap. */}
      <SegmentedControl label={t('difficultyLabel')} options={diffLabels} index={diffIdx} onChange={i => (levels ? showLevel(i) : setDiffIdx(i))} accent={ACCENT} />

      <View style={{ gap: SPACE.xs }}>
        <Stepper label={t('numQuestionsLabel')} options={numQLabels.slice(0, visibleCountOptions(wideScope.isWide))} index={effNumQIdx} onChange={setNumQIdx} accent={ACCENT} />
        {isHomework ? null : (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 19, textAlign: isRTL ? 'right' : 'left' }}>
            {t('numQuestionsIncludesExample')}
          </Text>
        )}
      </View>

      <View style={{ gap: SPACE.sm }}>
        <ChipGroup label={t('questionTypesLabel')} options={typeOptions} selected={shownSelected} onToggle={toggleType} min={1} accent={ACCENT} />
        {greyedFormats.length > 0 ? (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 21, textAlign: isRTL ? 'right' : 'left' }}>
            {t('formatUnavailable')}
          </Text>
        ) : null}
      </View>

      {/* A prior-knowledge review is built from one lesson's unit; a wide scope has none, so the option is not offered. */}
      {wideScope.isWide ? null : (
        <View style={[surface, styles.priorCard]}>
          <CheckboxRow
            label={t('includePriorReviewLabel')}
            checked={includePriorReview && priorReviewAvailable}
            onToggle={() => { if (priorReviewAvailable) setIncludePriorReview(v => !v); }}
            accent={ACCENT}
            colors={colors}
            isRTL={isRTL}
            disabled={!priorReviewAvailable}
          />
          {!priorReviewAvailable ? (
            <Text style={{
              color: colors.mutedForeground,
              fontFamily: 'Almarai_400Regular',
              fontSize: TYPE.caption, lineHeight: 21,
              textAlign: isRTL ? 'right' : 'left',
            }}>
              {t('priorReviewUnavailableNote')}
            </Text>
          ) : null}
        </View>
      )}

      {wideScope.isWide && (
        <SegmentedControl
          label={t('distributionLabel')}
          options={[t('distributionBalanced'), t('distributionRandom')]}
          index={Math.max(0, DISTRIBUTIONS.indexOf(wideScope.distribution))}
          onChange={i => wideScope.setDistribution(DISTRIBUTIONS[i]!)}
          accent={ACCENT}
        />
      )}
    </>
  );

  const side = (
    <>
      <PaperPreview
        title={isHomework ? t('createHomework') : t('createWorksheetTitle')}
        subtitle={`${topic.trim() || t('selectLesson')} · ${gradeNames[gradeIdx]}`}
        rows={preview.rows.map(r => ({ n: r.n, tag: r.type ? typeLabels[r.type] : null }))}
        more={moreRowsLabel(preview.remainder, uiLang)}
        footer={[summaryLine({ questions: NUM_Q_OPTIONS[effNumQIdx] }, uiLang), diffLabels[diffIdx]!]}
        note={t(isHomework ? 'genPreviewHomeworkNote' : 'genPreviewWorksheetNote')}
        accent={ACCENT}
      />
      {action(false)}
    </>
  );

  return (
    <View style={{ flex: 1 }}>
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: DOCKED_BAR_HEIGHT + SPACE.xxl + insets.bottom, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <ToolHeader topPad={topPad} isRTL={isRTL} title={isHomework ? t('createHomework') : t('createWorksheetTitle')} concept={isHomework ? 'homework' : 'worksheet'} subtitle={isHomework ? t('homeworkSubtitle') : t('worksheetSubtitle')} />

      {/* Form */}
      <View style={{ padding: isDesktop ? SPACE.xxl : SPACE.xl }}>
        <GeneratorLayout form={form} side={side} isDesktop={isDesktop} />
      </View>

      {/* Loading. The wrapper only records where this sits, for the scroll above. */}
      <View onLayout={e => { statusY.current = e.nativeEvent.layout.y; }}>
      <GenerationStatus
        phase={statusPhase}
        loadingLabel={t('buildingWorksheet')}
        errorDetail={error}
        onCancel={cancelGenerate}
        // Repeats what was last asked (three levels included); never the press event Retry hands in.
        onRetry={() => generate(lastRunRef.current)}
        colors={colors}
        isRTL={isRTL}
        lang={uiLang}
        accent={accentInk}
        t={t}
      />
      </View>

      {/* Grounding status — never present ungrounded output as curriculum-backed */}
      {/* What the material is anchored to. Shown both ways: a teacher needs
          to know it IS tied to the lesson as much as when it isn't. */}
      {/* Above everything else in the result: when it is the offline sample,
          the teacher reads that before reading the content. */}
      {result && !loading && <AiFallbackNotice kinds={['worksheet', 'homework']} onRetry={() => generate()} isRTL={isRTL} />}
      {result && curriculumGrounded !== null && (
        <View style={{ marginHorizontal: 20 }}>
          <GroundingNotice
            grounded={curriculumGrounded}
            lessonTitle={groundedLesson}
            sources={result.sources}
            isRTL={isRTL}
            colors={colors}
            labels={{
              grounded: (l: string) => t('groundedInCurriculum', l),
              generic: t('notGroundedTitle'),
              genericHint: t('notGroundedHint'),
            }}
          />
          {curriculumGrounded && (
            <BookFiguresPanel
              figures={getExportFigures()}
              isRTL={isRTL}
              colors={colors}
              labels={{ title: t('bookFiguresTitle'), note: t('bookFiguresNote') }}
            />
          )}
          {/* Whether anything actually checked the answer keys. Silent until
              the check resolves: saying nothing is honest, saying "not
              verified" while a request is still in flight is not. */}
          {outcomes && verification.total > 0 && (
            <VerificationSummaryRow summary={verification} />
          )}
        </View>
      )}

      {/* The worked example and the key's working are only as good as whoever
          wrote them: the bank's was checked by a person, a model's was not.
          Known the moment the paper is on screen, so unlike the answer check
          above it does not wait for the verifier. */}
      {result && workingProvenance(result).needsAiNote && (
        <View style={{ marginHorizontal: 20, marginBottom: 12, gap: 8, alignItems: 'center', flexDirection: isRTL ? 'row-reverse' : 'row' }}>
          <Ionicons name="alert-circle" size={14} color={colors.warning} />
          <Text style={{ flex: 1, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption, color: colors.warning, textAlign: isRTL ? 'right' : 'left' }}>
            {t('workingUnreviewed')}
          </Text>
        </View>
      )}

      {/* Result */}
      {result && (
        <View style={{ paddingHorizontal: 20 }}>
          {levels ? (
            <View style={[styles.levelTabs, { borderColor: accentInk + '40', borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {diffLabels.map((label, i) => {
                const active = i === diffIdx;
                return (
                  <Pressable
                    key={label}
                    onPress={() => showLevel(i)}
                    accessibilityRole="button"
                    aria-selected={active}
                    style={[styles.levelTab, { backgroundColor: active ? ACCENT : 'transparent', borderRadius: colors.radius }]}
                  >
                    <Text style={{ color: active ? textOn(ACCENT) : accentInk, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption }}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <View style={[styles.successBanner, { backgroundColor: ACCENT + '15', borderColor: ACCENT + '30', borderRadius: colors.radius, flexDirection: outRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="document-text" size={20} color={bannerInk} />
            <Text style={[{ color: bannerInk, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, flex: 1, textAlign: outRTL ? 'right' : 'left' }]}>{result.title}</Text>
          </View>

          <ShortPaperNotice shortfall={result.shortfall} repeated={result.repeated} />
          {result.missingFormats?.length ? (
            <View
              style={[styles.noticeBox, { flexDirection: isRTL ? 'row-reverse' : 'row', borderColor: colors.border, backgroundColor: colors.card, borderRadius: colors.radius }]}
              accessibilityRole="alert"
            >
              <Ionicons name="information-circle" size={20} color={colors.mutedForeground} style={{ marginTop: 2 }} />
              <Text style={[styles.noticeText, { color: colors.mutedForeground, textAlign: isRTL ? 'right' : 'left' }]}>
                {t('formatsMissing', result.missingFormats.map(k => typeLabels[k]).join(isRTL ? '، ' : ', '))}
              </Text>
            </View>
          ) : null}
          {coverageInfo && result && (
            <CoverageNotice
              lessons={coverageInfo.lessons}
              questions={result.sections.flatMap(s => s.questions)}
              modelReported={coverageInfo.modelReported}
            />
          )}

          <Text style={[{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, marginBottom: 16, lineHeight: 20, textAlign: outRTL ? 'right' : 'left' }]}>
            {result.instructions}
          </Text>

          {/* Class Mode: project the same worksheet the class is holding.
              Students answer from their seats (hands raised / whiteboards);
              the teacher reveals each answer on screen. */}
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setPendingClassroomActivity(
                buildDeckFromWorksheet(result, scope.topic, outRTL, {
                  // The lesson this paper was generated for — not one re-derived
                  // from whatever the topic box says now.
                  lesson: scope.lesson,
                  // Was a blanket verified: false, which hid the keys the
                  // verifier had actually proved. Per question now, so the
                  // projector badges exactly what was checked — and not a
                  // key the teacher has since hand-edited on this screen.
                  outcomes: effectiveOutcomes,
                  figureUri: bookFigureUri,
                  ...getExportMeta(),
                }),
              );
              router.push('/ai-tools/classroom/presentation' as any);
            }}
            style={({ pressed }) => [
              styles.presentBtn,
              {
                backgroundColor: ACCENT,
                borderRadius: colors.radius,
                flexDirection: isRTL ? 'row-reverse' : 'row',
                opacity: pressed ? 0.88 : 1,
              },
            ]}
            accessibilityRole="button"
          >
            <Ionicons name="tv-outline" size={20} color="#fff" />
            <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: 14 }}>
              {t('presentOnScreen')}
            </Text>
          </Pressable>

          {/* A digital copy for the class — the server builds a draft exam the
              teacher reviews and publishes on the ordinary exam screen. */}
          <Pressable
            onPress={() => setShowSend(true)}
            style={[styles.toggleBtn, { borderColor: accentInk, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row', alignSelf: 'stretch', justifyContent: 'center' }]}
            accessibilityRole="button"
          >
            <Ionicons name="phone-portrait-outline" size={16} color={accentInk} />
            <Text style={[{ color: accentInk, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }]}>{t('sendToClass')}</Text>
          </Pressable>

          <Pressable
            onPress={() => setShowAnswers(v => !v)}
            style={[styles.toggleBtn, { borderColor: accentInk, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row', alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}
          >
            <Ionicons name={showAnswers ? 'eye-off-outline' : 'eye-outline'} size={16} color={accentInk} />
            <Text style={[{ color: accentInk, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption }]}>
              {showAnswers ? t('hideAnswers') : t('showAnswers')}
            </Text>
          </Pressable>

          {result.workedExample ? (
            <View
              style={[styles.workedCard, { backgroundColor: ACCENT + '0F', borderColor: accentInk + '40', borderRadius: colors.radius }]}
              accessible
              accessibilityLabel={outT('workedExampleTitle')}
            >
              <View style={[styles.akHeader, { flexDirection: outRTL ? 'row-reverse' : 'row', marginTop: 0 }]}>
                <Ionicons name="create-outline" size={16} color={accentInk} />
                <Text style={[styles.akTitle, { color: accentInk, fontFamily: 'ReadexPro_600SemiBold', textAlign: outRTL ? 'right' : 'left' }]}>{outT('workedExampleTitle')}</Text>
              </View>
              <MathParagraph
                text={result.workedExample.problem}
                isRTL={outRTL}
                containerStyle={{ marginBottom: 8 }}
                style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: 14, lineHeight: 24, textAlign: outRTL ? 'right' : 'left' }}
              />
              {result.workedExample.steps.map((step, i) => (
                <View key={i} style={[styles.optionRow, { flexDirection: outRTL ? 'row-reverse' : 'row', alignItems: 'flex-start' }]}>
                  <Text style={[styles.optLabel, { color: accentInk, fontFamily: 'ReadexPro_600SemiBold' }]}>{i + 1}.</Text>
                  <MathParagraph
                    text={step}
                    isRTL={outRTL}
                    containerStyle={{ flex: 1 }}
                    style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 22, textAlign: outRTL ? 'right' : 'left' }}
                  />
                </View>
              ))}
              {exampleOutcome?.verifiedBy === 'symbolic' ? (
                <View style={[styles.verifyRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Ionicons name="shield-checkmark" size={14} color="#067647" />
                  <Text style={[styles.verifyText, { fontSize: TYPE.caption, color: palette.success, textAlign: isRTL ? 'right' : 'left' }]}>
                    {t('verifiedBySymbolic')}
                  </Text>
                </View>
              ) : null}
              {result.workedExample.selfExplain ? (
                <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20, marginTop: 8, textAlign: outRTL ? 'right' : 'left' }}>
                  {isolateForeignRuns(result.workedExample.selfExplain)}
                </Text>
              ) : null}
            </View>
          ) : null}

          {result.sections.map((sec, si) => (
            <View key={sec.title} style={{ marginBottom: 20 }}>
              <Text style={[styles.secTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: outRTL ? 'right' : 'left' }]}>{sec.title}</Text>
              {sec.questions.map((q, i) => {
                const correctAnswer = answerFor(result, si, i);
                const flatIndex = flatIndexOf(result, si, i);
                return (
                <View key={i} style={[styles.qCard, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius, flexDirection: outRTL ? 'row-reverse' : 'row' }]}>
                  {/* Numbered straight through, as the answer key and both
                      exports are — per-section numbering made «٣» in the key
                      point at a different question on screen. */}
                  <Text style={[styles.qNum, { color: accentInk, fontFamily: 'ReadexPro_600SemiBold' }]}>{flatIndex + 1}.</Text>
                  <View style={{ flex: 1 }}>
                    <EditableText
                      value={q.text}
                      onChange={next => updateQuestionText(si, i, next)}
                      colors={colors}
                      isRTL={outRTL}
                      placeholder={t('editPlaceholder')}
                      edited={editedFlatIndexes.has(flatIndex)}
                    />
                    {q.visual ? <DrawnFigure figure={q.visual} lang={outLang === 'en' ? 'en' : 'ar'} /> : null}
                    {q.figure ? (
                      <Pressable
                        onPress={() => setFigurePickFor({ si, qi: i })}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('changeFigure')} — ${q.figure.caption}`}
                        style={[styles.qFigure, { borderColor: colors.border, backgroundColor: colors.muted }]}
                      >
                        <Image source={{ uri: q.figure.uri }} style={styles.qFigureImage} contentFit="contain" />
                        <Text style={[styles.qFigureCaption, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{q.figure.caption}</Text>
                      </Pressable>
                    ) : null}
                    {q.options?.map((o, oi) => {
                      const marker = optionMarkerState(showAnswers, o, correctAnswer);
                      const isCorrect = marker === 'selected';
                      return (
                        <View key={oi} style={[styles.optionRow, { flexDirection: outRTL ? 'row-reverse' : 'row' }]}>
                          <Text style={[styles.optLabel, { color: isCorrect ? palette.success : colors.mutedForeground, fontFamily: 'ReadexPro_500Medium' }]}>
                            {optionLetter(oi, outRTL)}.
                          </Text>
                          <View style={{ flex: 1 }}>
                            <EditableText
                              value={o}
                              onChange={next => updateOption(si, i, oi, next)}
                              colors={colors}
                              isRTL={outRTL}
                              placeholder={t('editPlaceholder')}
                            />
                          </View>
                          {/* Marking the answer is a choice among the options, so
                              it is made by picking one rather than retyping it
                              into the key below — that also removes the way a
                              retyped key could stop matching any option's text.
                              It disappears with the rest of the key: it names
                              the answer to a screen reader as well as drawing
                              it, so leaving it up while "hide answers" is on
                              shows the class the answer. */}
                          {marker !== 'hidden' && (
                            <Pressable
                              onPress={() => updateAnswer(si, i, o)}
                              hitSlop={6}
                              accessibilityRole="button"
                              aria-selected={isCorrect}
                              accessibilityLabel={`${o} — ${t('answer')}`}
                            >
                              <Ionicons
                                name={isCorrect ? 'checkmark-circle' : 'ellipse-outline'}
                                size={16}
                                color={isCorrect ? palette.success : colors.mutedForeground}
                              />
                            </Pressable>
                          )}
                        </View>
                      );
                    })}
                    <View style={[styles.qFooter, { flexDirection: outRTL ? 'row-reverse' : 'row' }]}>
                      <View style={{ minWidth: 54 }}>
                        <EditableText
                          value={`${q.points}`}
                          onChange={next => updateQuestionPoints(si, i, next)}
                          colors={colors}
                          isRTL={outRTL}
                          placeholder={outT('pts')}
                        />
                      </View>
                      <Text style={[styles.pts, { color: accentInk, fontFamily: 'ReadexPro_500Medium' }]}>{outT('pts')}</Text>
                      {lessonFigures.length > 0 ? (() => {
                        // A question whose words point at a figure («انظر الشكل»)
                        // and has none yet is the one a teacher must not miss.
                        const wanted = !q.figure && questionRefersToFigure(q.text);
                        return (
                          <Pressable
                            onPress={() => setFigurePickFor({ si, qi: i })}
                            hitSlop={8}
                            accessibilityRole="button"
                            style={[styles.figureBtn, { flexDirection: outRTL ? 'row-reverse' : 'row', marginLeft: outRTL ? 0 : 'auto', marginRight: outRTL ? 'auto' : 0 }, wanted && { backgroundColor: ACCENT + '1A', borderColor: figureInk }]}
                          >
                            <Ionicons name="image-outline" size={16} color={wanted ? figureInk : colors.mutedForeground} />
                            <Text style={[styles.figureBtnText, { color: wanted ? figureInk : colors.mutedForeground, fontFamily: 'ReadexPro_500Medium' }]}>
                              {t(q.figure ? 'changeFigure' : 'attachFigure')}
                            </Text>
                          </Pressable>
                        );
                      })() : null}
                      <Pressable
                        onPress={() => { void removeQuestion(si, i); }}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t('deleteQuestion')}
                        style={lessonFigures.length > 0 ? undefined : { marginLeft: outRTL ? 0 : 'auto', marginRight: outRTL ? 'auto' : 0 }}
                      >
                        <Ionicons name="trash-outline" size={16} color={colors.mutedForeground} />
                      </Pressable>
                    </View>
                    {/* qb-save-paper:begin */}
                    {/* `from_bank` is not listed: a bank-made paper has no plan at all, so no card reaches this. */}
                    {showSavePaper && !ONE_HIDDEN_REASONS.includes(oneSkip.get(flatIndex) ?? 'key') ? (
                      <SaveOneToBankButton
                        label={t('qbSaveOneAction')}
                        savedLabel={t('qbSaveOneAlready')}
                        busy={savingPaper}
                        saved={isSaved(bankLessonId, paperKeys[flatIndex]!)}
                        rtl={outRTL}
                        onPress={() => {
                          // From the whole paper and this question's REAL indexes: its key is the answer key's entry at its position.
                          void saveOne(bankLessonId, paperKeys[flatIndex]!, bankQuestionFromPaper(worksheetQuestionInput(result, si, i, paperTierNow, false)));
                        }}
                      />
                    ) : null}
                    {/* qb-save-paper:end */}
                  </View>
                </View>
                );
              })}
            </View>
          ))}

          {showAnswers && result.answerKey.length > 0 && (
            <View style={{ marginBottom: 8 }}>
              <View style={[styles.akHeader, { flexDirection: outRTL ? 'row-reverse' : 'row' }]}>
                <Ionicons name="key-outline" size={16} color={accentInk} />
                <Text style={[styles.akTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: outRTL ? 'right' : 'left' }]}>{outT('answerKeyTitle')}</Text>
              </View>
              <View style={[styles.akBody, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
                {/* `item.num` is the same 1-based flat position as `sections[].questions[]`
                    in on-paper order — this is how an edit here finds its own question. */}
                {(() => {
                  const flatPositions = result.sections.flatMap((sec, si) => sec.questions.map((_, qi) => ({ si, qi })));
                  return result.answerKey.map(item => {
                  // Outcomes are flat and positional; `item.num` is the same
                  // flat position, 1-based. Symbolic only — `bank` is also the
                  // verifier-down fallback and must not read as a per-key claim.
                  // A hand-edit invalidates it — `effectiveOutcomes` drops it.
                  const o = effectiveOutcomes[item.num - 1];
                  const proved = o?.verifiedBy === 'symbolic';
                  const pos = flatPositions[item.num - 1];
                  return (
                  <View key={item.num} style={[styles.akRow, { flexDirection: outRTL ? 'row-reverse' : 'row' }]}>
                    <Text style={[styles.akNum, { color: accentInk, fontFamily: 'ReadexPro_600SemiBold' }]}>{item.num}.</Text>
                    <View style={{ flex: 1 }}>
                      <EditableText
                        value={item.answer}
                        onChange={next => { if (pos) updateAnswer(pos.si, pos.qi, next); }}
                        colors={colors}
                        isRTL={outRTL}
                        placeholder={t('editPlaceholder')}
                      />
                      {/* A hundred chart's blanks or a fact triangle's corner, written in; nothing for any other drawing. */}
                      {pos ? <KeyFigure figure={result.sections[pos.si]?.questions[pos.qi]?.visual} lang={outLang === 'en' ? 'en' : 'ar'} /> : null}
                      {item.solution?.length ? (
                        <View style={{ marginTop: 4 }}>
                          <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption, textAlign: isRTL ? 'right' : 'left' }}>
                            {t('workedSolutionTitle')}
                          </Text>
                          {item.solution.map((line, li) => (
                            <MathParagraph
                              key={li}
                              text={`${li + 1}) ${line}`}
                              isRTL={isRTL}
                              style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20, textAlign: isRTL ? 'right' : 'left' }}
                            />
                          ))}
                        </View>
                      ) : null}
                      {proved ? (
                        <View style={[styles.verifyRow, { marginTop: 2, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                          <Ionicons name="shield-checkmark" size={14} color="#067647" />
                          <Text style={[styles.verifyText, { fontSize: TYPE.caption, color: palette.success, textAlign: isRTL ? 'right' : 'left' }]}>
                            {t('verifiedBySymbolic')}
                          </Text>
                        </View>
                      ) : null}
                      {proved && o?.computedAnswer ? (
                        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20, textAlign: isRTL ? 'right' : 'left' }}>
                          {isolateForeignRuns(t('verifiedComputed', prettifySymPy(o.computedAnswer)))}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  );
                  });
                })()}
              </View>
            </View>
          )}
        </View>
      )}

      {/* qb-save-paper:begin */}
      {showSavePaper && paperPlan ? (
        <SavePaperToBankButton
          label={t('qbSavePaperAction')}
          busy={savingPaper}
          onPress={() => { void savePaper(bankLessonId, paperPlan, index => paperKeys[index]!); }}
        />
      ) : null}
      {/* qb-save-paper:end */}
      {result && !loading && (
        <GeneratorResultActions
          accent={accentInk}
          savedId={savedId}
          onToast={showToast}
          saveState={saveLabel}
          onSave={handleSave}
          favorite={{ favorited, onToggle: handleToggleFavorite }}
          onExport={openExport}
          onRegenerate={() => generate({ regenerate: true })}
          variantId={pooledVariantId(result)}
          materialType="worksheet"
          toolId={isHomework ? 'homework' : 'worksheet'}
          topic={scope.topic}
          title={scope.topic}
          lessonId={scope.lesson?.id}
          // Its chips open other tools with this label as a bare topic they re-ground.
          hideRelated={wideFrozen !== null}
          marginTop={8}
        />
      )}
    </ScrollView>
    {isDesktop ? null : action(true)}
    {result && !loading && (
      <GeneratorSaveBar accent={accentInk} savedId={savedId} saveState={saveLabel} onSave={handleSave} onExport={openExport} />
    )}

    {result ? (
      <SendWorksheetSheet
        visible={showSend}
        worksheet={result}
        lessonId={scope.lesson?.id}
        language={outLang === 'en' ? 'en' : 'ar'}
        accent={accentInk}
        colors={colors}
        onClose={() => setShowSend(false)}
        onSent={(id, auto, teacher) => {
          setShowSend(false);
          showToast(t('sendToClassSent', auto, teacher));
          router.push({ pathname: '/evaluations/[id]', params: { id } } as any);
        }}
      />
    ) : null}
    <FigurePickerSheet
      visible={!!pickingQuestion}
      figures={lessonFigures}
      current={pickingQuestion?.figure}
      onPick={figure => { if (figurePickFor) setQuestionFigure(figurePickFor.si, figurePickFor.qi, figure); }}
      onClose={() => setFigurePickFor(null)}
      isRTL={isRTL}
      accent={accentInk}
      colors={colors}
      labels={{ title: t('attachFigureTitle'), note: t('attachFigureNote'), none: t('removeFigure'), cancel: t('cancel') }}
    />
    <ExportMenu
      visible={showExport}
      onClose={() => setShowExport(false)}
      onShare={handleShareLink}
      onCopy={handleCopy}
      onPDF={handlePDF}
      onWord={handleWord}
      onSlides={handleSlides}
      copyChoice={{ value: exportCopy, onChange: setExportCopy }}
      printStyle={{ value: printStyle, onChange: setPrintStyle }}
      isRTL={isRTL}
      loadingPDF={loadingPDF}
      loadingWord={loadingWord}
      loadingSlides={loadingSlides}
      labels={exportLabels}
    />
    <Toast visible={toastVisible} message={toastMsg} onHide={() => setToastVisible(false)} bottomOffset={toastBottom} />
    </View>
  );
}

/**
 * The one boolean left on the form (a prior-knowledge review): a labelled
 * checkbox, 44 points tall, announced as a checkbox (`aria-checked`). The fill is
 * the tool's colour and the tick is `textOn` it. A disabled row dims itself.
 */
function CheckboxRow({ label, checked, onToggle, accent, colors, isRTL, disabled, disabledOpacity = 0.6 }: {
  label: string; checked: boolean; onToggle: () => void;
  accent: string; colors: ReturnType<typeof useColors>; isRTL: boolean;
  disabled?: boolean;
  disabledOpacity?: number;
}) {
  return (
    <PressableScale
      accessibilityRole="checkbox"
      aria-checked={checked}
      aria-disabled={!!disabled}
      onPress={disabled ? undefined : onToggle}
      disabled={disabled}
      style={[styles.checkRow, { flexDirection: isRTL ? 'row-reverse' : 'row', opacity: disabled ? disabledOpacity : 1 }]}
    >
      <View style={[styles.checkbox, { borderColor: checked ? accent : colors.controlBorder, backgroundColor: checked ? accent : 'transparent' }]}>
        {checked && <Ionicons name="checkmark" size={ICON.sm} color={textOn(accent)} />}
      </View>
      <Text style={[{ color: disabled ? colors.mutedForeground : colors.foreground, fontFamily: checked ? 'ReadexPro_500Medium' : 'Almarai_400Regular', fontSize: TYPE.label, flex: 1, textAlign: isRTL ? 'right' : 'left' }]}>{label}</Text>
    </PressableScale>
  );
}

/**
 * The shared dropdown wearing this screen's skin: a shorter list and a
 * selected row tinted with the `accent` it is given (the tool's ink, so the tint
 * follows the worksheet's or the homework's colour). Binding them here rather
 * than at each call site means a picker cannot be added half-styled — which is
 * how the 45-line copy this replaces drifted away from
 * components/ui/PickerField in the first place.
 *
 * The open trigger's border tint was bound here for one commit, after this
 * screen turned out to be the only generator without it. It now lives in the
 * component, because the answer was that every screen wanted it.
 */
function PickerField(props: React.ComponentProps<typeof SharedPickerField>) {
  const row = selectedRow(props.accent, props.colors.card);
  return <SharedPickerField maxHeight={180} selectedTint={row.fill} {...props} accent={row.ink} />;
}

const styles = StyleSheet.create({
  toggleBtn: { alignItems: 'center', gap: 8, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 16 },
  verifyRow: { alignItems: 'center', gap: 6, marginTop: 8 },
  verifyText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption, flex: 1 },
  priorCard: { padding: SPACE.md, gap: SPACE.xs },
  checkRow: { alignItems: 'center', gap: SPACE.md, minHeight: 44 },
  noticeBox: { alignItems: 'flex-start', gap: 12, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 12 },
  noticeText: { flex: 1, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20 },
  checkbox: { width: 22, height: 22, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  successBanner: { alignItems: 'center', gap: 10, padding: 14, borderWidth: 1, marginBottom: 12 },
  levelTabs: { borderWidth: 1, padding: 4, gap: 4, marginBottom: 12 },
  levelTab: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  secTitle: { fontSize: 14, marginBottom: 10 },
  presentBtn: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 16, marginBottom: 16 },
  qCard: { padding: 14, borderWidth: 1, gap: 10, marginBottom: 8 },
  qNum: { fontSize: 14, width: 20 },
  optionRow: { alignItems: 'center', gap: 8, marginTop: 6 },
  optLabel: { fontSize: TYPE.caption, width: 20 },
  qFooter: { alignItems: 'center', gap: 8, marginTop: 8 },
  qFigure: { borderWidth: 1, borderRadius: 8, padding: 8, alignItems: 'center', gap: 4 },
  qFigureImage: { width: '100%', height: 160 },
  qFigureCaption: { fontSize: TYPE.caption, textAlign: 'center' },
  figureBtn: { alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: 'transparent' },
  figureBtnText: { fontSize: TYPE.caption },
  pts: { fontSize: TYPE.caption },
  akHeader: { alignItems: 'center', gap: 6, marginBottom: 8, marginTop: 4 },
  akTitle: { fontSize: 14 },
  akBody: { borderWidth: 1, padding: 14 },
  akRow: { gap: 8, marginBottom: 6, alignItems: 'flex-start' },
  akNum: { fontSize: TYPE.caption, width: 24 },
  workedCard: { borderWidth: 1, padding: 14, marginBottom: 16 },
});
