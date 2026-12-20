/**
 * «بنك الأسئلة» — browse the questions the bank holds for one lesson (ready-made ones and the teacher's own),
 * tick some and add them to a draft evaluation. Nothing here calls a model.
 *
 * Two ways in. From an evaluation's editor (`evaluationId` param, "pick mode") the one action adds to that
 * evaluation and goes back. From the Tools tab there is no evaluation yet, so the action lists the teacher's
 * draft evaluations and adds to the chosen one.
 *
 * The lesson is a KB id carried by `usePickedLesson`, never re-derived from a title. The screen renders its
 * «not available» state while the server flag is off, so a deep link then shows nothing useful.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { usePickedLesson } from '@/hooks/usePickedLesson';
import { useQuestionBankStatus } from '@/hooks/useQuestionBankEnabled';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { ICON, conceptOf } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { getPickerGrades, getPickerSubjects } from '@/services/curriculumData';
import { scopeFromParams, subjectPickerLabels, topicForScope } from '@/services/lessonPrep';
import { contentLang, topicInLang } from '@/services/contentLanguage';
import { carriedLessonTopic } from '@/services/pickedLesson';
import { readableOn, textOn } from '@/services/readableColor';
import { confirm } from '@/services/confirm';
import { getObjectiveById } from '@workspace/curriculum';
import { resolvePriorObjective } from '@workspace/curriculum/prior-knowledge';
import { getEvaluation, listEvaluations } from '@/services/evaluations';
import {
  bankBookNote,
  bankQuestionStem,
  classifyBankError,
  COMPETENCY_CHOICES,
  keyBasisBadge,
  objectiveForLesson,
  splitObjectives,
  type BadgeKind,
  type BankFailure,
  type BankQuestion,
  type BankType,
  type CompetencyChoice,
} from '@/services/questionBank';
import { questionBankApi } from '@/services/questionBankApi.default';
import { bankRowsToWorksheet } from '@/services/questionBankWorksheet';
import { bankRowsToQuiz, quizLanguageForRows, uniformSkipReason } from '@/services/questionBankQuiz';
import { saveItem } from '@/services/workspace';
import { getT } from '@/services/i18n';
import { ToolHeader } from '@/components/ui/ToolHeader';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadError } from '@/components/ui/LoadError';
import { Toast } from '@/components/ui/Toast';
import { ReportQuestionModal } from '@/components/ReportQuestionModal';
import { classifyReportError, markReported } from '@/services/questionBankReport';
import { useSurface } from '@/components/ui/Surface';
import { PickerField } from '@/components/ui/PickerField';
import { StrandedSelectionNote } from '@/components/ui/StrandedSelectionNote';
import { TopicSelector } from '@/components/ui/TopicSelector';
import { QuestionFigure } from '@/components/ui/QuestionFigure';
import { QuestionVisual } from '@/components/ui/QuestionVisual';
import { LessonCard } from '@/components/generator/LessonCard';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { ChipGroup } from '@/components/generator/ChipGroup';

/** The most questions one copy may carry: the API's `MAX_FROM_BANK`. */
export const BANK_COPY_LIMIT = 20;
const PAGE_SIZE = 50;

const SCOPES = ['all', 'catalog', 'mine'] as const;
type Scope = (typeof SCOPES)[number];

const TYPES: readonly BankType[] = [
  'multiple_choice', 'true_false', 'matching', 'fill_blank', 'short_answer', 'open_ended', 'problem_solving', 'practical_task',
];
const TYPE_LABEL = {
  multiple_choice: 'typeMultipleChoice',
  true_false: 'typeTrueFalse',
  matching: 'typeMatching',
  fill_blank: 'typeFillBlank',
  short_answer: 'typeShortAnswer',
  open_ended: 'typeOpenEnded',
  problem_solving: 'typeProblemSolving',
  practical_task: 'typePracticalTask',
} as const satisfies Record<BankType, string>;

const LEVELS = ['basic', 'standard', 'advanced'] as const;
type Level = (typeof LEVELS)[number];
const LEVEL_LABEL = {
  basic: 'evalDifficultyBasic',
  standard: 'evalDifficultyStandard',
  advanced: 'evalDifficultyAdvanced',
} as const satisfies Record<Level, string>;

const BADGE_ICON: Record<BadgeKind, keyof typeof Ionicons.glyphMap> = {
  checked: 'shield-checkmark',
  computed: 'calculator-outline',
  'teacher-key': 'book-outline',
  owned: 'person-outline',
  unchecked: 'help-circle-outline',
  approved: 'ribbon-outline',
};

export default function QuestionBankScreen() {
  const { enabled, loading, failed, retry } = useQuestionBankStatus();
  // Once the bank has been on, a later failed refetch must not unmount the screen and drop the teacher's selection.
  const wasOn = useRef(false);
  if (enabled) wasOn.current = true;
  if (wasOn.current) return <BankScreen />;
  if (loading) return <Checking />;
  if (failed) return <CheckFailed onRetry={retry} />;
  return <Unavailable />;
}

/** The way out of a state that has no header of its own: a deep link must never be a dead end. */
function StateFrame({ children }: { children: React.ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isRTL } = useLanguage();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top + SPACE.sm, paddingHorizontal: SPACE.lg, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
        <BackButton color={colors.foreground} />
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>{children}</View>
    </View>
  );
}

function Checking() {
  const colors = useColors();
  return (
    <StateFrame>
      <ActivityIndicator color={colors.primary} />
    </StateFrame>
  );
}

/** The features check itself failed (offline, a cold start, a server error): offer a retry, not «not available», and never claim a cause. */
function CheckFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useLanguage();
  return (
    <StateFrame>
      <View style={{ padding: SPACE.lg }}>
        <LoadError message={t('qbLoadFailed')} onRetry={onRetry} />
      </View>
    </StateFrame>
  );
}

function Unavailable() {
  const { t } = useLanguage();
  return (
    <StateFrame>
      <EmptyState icon="lock-closed-outline" title={t('qbUnavailable')} body={t('qbErrDisabled')} />
    </StateFrame>
  );
}

function BankScreen() {
  const colors = useColors();
  const { t, lang: uiLang, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const topPad = insets.top + (insets.top === 0 ? 16 : 0);
  const surface = useSurface();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    lessonId?: string; topic?: string; gradeIdx?: string; subjectIdx?: string; evaluationId?: string;
  }>();
  const evaluationId = typeof params.evaluationId === 'string' && params.evaluationId ? params.evaluationId : undefined;

  const accent = conceptOf('question-bank').color;
  const ink = readableOn(accent, colors.card);
  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';

  // --- the lesson: grade, subject, topic and the KB id (the same wiring as the quiz screen) ---
  const grades = getPickerGrades();
  const subjects = getPickerSubjects();
  const gradeNames = grades.map(g => (uiLang === 'ar' ? g.nameAr : g.name));
  const teacherScope = useTeacherScope();
  const [initialScope] = useState(() => scopeFromParams(params, uiLang, teacherScope.defaultScope, teacherScope));
  const [gradeIdx, setGradeIdx] = useState(initialScope.gradeIdx);
  const [subjectIdx, setSubjectIdx] = useState(initialScope.subjectIdx);
  const subjectHidden = teacherScope.subjectHiddenFor(grades[gradeIdx]!.id);
  const subjectNames = subjectPickerLabels(grades[gradeIdx]!.id, uiLang);
  const lang = contentLang(subjects[subjectIdx]!.id, uiLang);
  const [topic, setTopic] = useState(() => {
    const initial = topicForScope(params, uiLang, teacherScope.defaultScope, teacherScope);
    const initialLang = contentLang(subjects[initialScope.subjectIdx]!.id, uiLang);
    return (initial.trim() && carriedLessonTopic(params.lessonId, initialLang)) || topicInLang(
      initial, uiLang, initialLang,
      { gradeId: grades[initialScope.gradeIdx]!.id, subjectId: subjects[initialScope.subjectIdx]!.id },
    );
  });
  const kbScope = { gradeId: grades[gradeIdx]!.id, subjectId: subjects[subjectIdx]!.id };
  const pickedLesson = usePickedLesson(params.lessonId, topic, kbScope);
  const lessonId = pickedLesson.lessonId;
  const [lessonOpen, setLessonOpen] = useState(() => !topic.trim());
  useEffect(() => { if (!topic.trim()) setLessonOpen(true); }, [topic]);

  // --- filters ---
  const [scopeIdx, setScopeIdx] = useState(0);
  const scope: Scope = SCOPES[scopeIdx]!;
  const [type, setType] = useState<BankType | 'all'>('all');
  const [level, setLevel] = useState<Level | 'all'>('all');

  const scopeLabels = [t('qbScopeAll'), t('qbScopeCatalog'), t('qbScopeMine')];
  const typeOptions = [{ id: 'all' as const, label: t('qbTypeAll') }, ...TYPES.map(id => ({ id, label: t(TYPE_LABEL[id]) }))];
  const levelOptions = [{ id: 'all' as const, label: t('qbDifficultyAll') }, ...LEVELS.map(id => ({ id, label: t(LEVEL_LABEL[id]) }))];

  // --- the list: only once a lesson exists, 50 at a time ---
  const listKey = ['question-bank', lessonId, scope, type, level] as const;
  const list = useInfiniteQuery({
    queryKey: listKey,
    enabled: !!lessonId,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => questionBankApi.list({
      lessonId: lessonId!,
      scope,
      type: type === 'all' ? undefined : type,
      difficulty: level === 'all' ? undefined : level,
      limit: PAGE_SIZE,
      offset: pageParam,
    }),
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + p.items.length, 0);
      return last.items.length > 0 && loaded < last.total ? loaded : undefined;
    },
    retry: false,
  });
  const items: BankQuestion[] = useMemo(() => list.data?.pages.flatMap(p => p.items) ?? [], [list.data]);
  const listFailure: BankFailure | null = list.isError ? classifyBankError(list.error) : null;

  // --- selection, capped at what one copy may carry ---
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  // A new lesson or filter is a new list: the basket and any message about the old one go.
  useEffect(() => {
    setSelected(new Set());
    setNotice(null);
    setNeed(null);
    setChoice(null);
    setChooserOpen(false);
    requestRef.current += 1; // an answer still in flight belongs to the old list
  }, [lessonId, scope, type, level]);
  const [toast, setToast] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  // The bar grows with its hint lines, so the toast sits above whatever height it has now.
  const [barHeight, setBarHeight] = useState(96);
  const say = (message: string) => { setToast(message); setToastVisible(true); };

  const failureText = (f: BankFailure): string => {
    switch (f) {
      case 'disabled': return t('qbErrDisabled');
      case 'not_found': return t('qbErrNotFound');
      case 'not_draft': return t('qbErrNotDraft');
      case 'objective_required': return t('qbErrObjective');
      case 'competency_required': return t('qbErrCompetency');
      case 'paper_full': return t('qbErrPaperFull');
      case 'rate_limited': return t('qbErrRate');
      case 'offline': return t('qbErrOffline');
      default: return t('qbErrOther');
    }
  };

  const toggle = (id: string) => {
    setNotice(null);
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); return next; }
      if (next.size >= BANK_COPY_LIMIT) {
        setNotice({ text: t('qbErrTooMany', BANK_COPY_LIMIT) });
        return prev;
      }
      next.add(id);
      return next;
    });
  };

  // --- the target evaluation ---
  const pickedEvaluation = useQuery({
    queryKey: ['evaluation', evaluationId] as const,
    queryFn: () => getEvaluation(evaluationId!),
    enabled: !!evaluationId,
  });
  const [chooserOpen, setChooserOpen] = useState(false);
  const drafts = useQuery({
    queryKey: ['evaluations', 'drafts'] as const,
    queryFn: async () => (await listEvaluations()).filter(e => e.status === 'draft'),
    enabled: chooserOpen && !evaluationId,
  });
  const [adding, setAdding] = useState(false);
  const addingRef = useRef(false);
  const requestRef = useRef(0);
  // What the teacher chose in the «choose» step, kept for the rest of this add and dropped when the target changes.
  const [choice, setChoice] = useState<{ forEval: string; forLesson: string | undefined; objectiveId?: string; competencyKey?: CompetencyChoice } | null>(null);
  // The choose step: which evaluation, its objectives, and which of the two the server said it still lacks.
  const [need, setNeed] = useState<{ targetId: string; objectiveIds: readonly string[]; missing: 'objective' | 'competency' } | null>(null);
  const [pendingObjective, setPendingObjective] = useState<string | undefined>();
  const [pendingCompetency, setPendingCompetency] = useState<CompetencyChoice | undefined>();

  const addTo = async (
    targetId: string,
    known: readonly string[] | undefined,
    chosen: { objectiveId?: string; competencyKey?: CompetencyChoice } = {},
  ) => {
    if (selected.size === 0 || addingRef.current) return;
    addingRef.current = true;
    const ticket = requestRef.current;
    setAdding(true);
    setNotice(null);
    try {
      // `GET /evaluations` carries no objectives, so a chosen draft is read in full first.
      const objectiveIds = known ?? (await queryClient.fetchQuery({
        queryKey: ['evaluation', targetId] as const,
        queryFn: () => getEvaluation(targetId),
        staleTime: 0,
      })).evaluation.objectiveIds;
      // A choice belongs to one evaluation AND one lesson: another lesson's outcome must not file these questions.
      const kept = choice && choice.forEval === targetId && choice.forLesson === lessonId ? choice : null;
      // Only an outcome of the lesson being browsed is sent unasked; any other is the teacher's call (the choose step).
      const objectiveId = chosen.objectiveId ?? kept?.objectiveId ?? objectiveForLesson(objectiveIds, lessonId);
      const competencyKey = chosen.competencyKey ?? kept?.competencyKey;
      let res;
      try {
        res = await questionBankApi.copyToEvaluation(targetId, {
          bankQuestionIds: [...selected],
          ...(objectiveId ? { objectiveId } : {}),
          ...(competencyKey ? { competencyKey } : {}),
        });
      } catch (e) {
        const f = classifyBankError(e);
        if (ticket !== requestRef.current) return; // the lesson or filter changed meanwhile
        // Any objective on the paper is acceptable to the server, so the panel never has nothing to offer unless the paper has none.
        if (f === 'objective_required' && objectiveIds.length > 0) {
          setPendingObjective(undefined);
          setChooserOpen(false);
          setNeed({ targetId, objectiveIds, missing: 'objective' });
          return;
        }
        if (f === 'competency_required') {
          setPendingCompetency(undefined);
          setChooserOpen(false);
          setNeed({ targetId, objectiveIds, missing: 'competency' });
          return;
        }
        throw e;
      }
      setNeed(null);
      await queryClient.invalidateQueries({ queryKey: ['evaluation', targetId] });
      await queryClient.invalidateQueries({ queryKey: ['evaluations'] });
      if (evaluationId) {
        if (router.canGoBack()) router.back();
        else router.replace(`/evaluations/${targetId}` as never);
        return;
      }
      setChooserOpen(false);
      setSelected(new Set());
      setChoice(null);
      say(t('qbAdded', res.created.length));
    } catch (e) {
      // Whatever failed, the selection stays: the teacher can fix the cause and press again.
      setNotice({ text: failureText(classifyBankError(e)) });
    } finally {
      addingRef.current = false;
      setAdding(false);
    }
  };

  const confirmChoice = () => {
    if (!need) return;
    const next = {
      forEval: need.targetId,
      forLesson: lessonId,
      ...(choice && choice.forEval === need.targetId && choice.forLesson === lessonId ? choice : {}),
      ...(need.missing === 'objective' ? { objectiveId: pendingObjective } : { competencyKey: pendingCompetency }),
    };
    setChoice(next);
    void addTo(need.targetId, need.objectiveIds, next);
  };

  const evaluationReady = !evaluationId || !!pickedEvaluation.data;
  const onAction = () => {
    if (selected.size === 0 || !evaluationReady) return;
    if (evaluationId) void addTo(evaluationId, pickedEvaluation.data?.evaluation.objectiveIds);
    else setChooserOpen(open => !open);
  };

  // --- «ورقة اختبار»: the ticked rows as an ordinary quiz, saved and opened on the quiz screen (standalone mode only) ---
  // Rows come from the loaded pages, so a tick that spans «load more» pages is found.
  const tickedRows = useMemo(() => items.filter(q => selected.has(q.id)), [items, selected]);
  // The saved language, title and topic are what the quiz screen computes for this subject (`lang`, from
  // `contentLang`): an English-subject paper saved as 'ar' would be regenerated over by `useEnglishRefresh`.
  // The rows decide only the true/false pair, because the maths and chemistry bank is Arabic in any UI.
  const pairLang = useMemo(() => quizLanguageForRows(tickedRows, lang), [tickedRows, lang]);
  // The lesson's name in that language, by its KB id (never by re-grounding the title).
  const paperTopic = (lessonId && carriedLessonTopic(lessonId, lang)) || topic;
  const quizPlan = useMemo(
    () => bankRowsToQuiz(tickedRows, { lang: pairLang, title: getT(lang)('qbQuizTitle', paperTopic) }),
    [tickedRows, pairLang, lang, paperTopic],
  );
  // The worksheet from the same rows: the same eligible set and skip reasons (it converts through the quiz's), so one skipped line serves both.
  const worksheetPlan = useMemo(
    () => bankRowsToWorksheet(tickedRows, {
      pairLang,
      lang,
      title: getT(lang)('qbWorksheetTitle', paperTopic),
      instructions: getT(lang)('qbWorksheetInstructions'),
    }),
    [tickedRows, pairLang, lang, paperTopic],
  );
  const skipReason = uniformSkipReason(quizPlan.skipped);
  // Only for a press that saved the paper but could not open it (router.push failed): the next press opens that copy
  // instead of saving a second one. Cleared once the push has been made.
  const savedQuizRef = useRef<{ id: string; content: string } | null>(null);
  // The worksheet's own copy of the same idea; separate, so a quiz and a worksheet of the same rows never collide.
  const savedWorksheetRef = useRef<{ id: string; content: string } | null>(null);
  // Ticks whose row is no longer loaded (a refetch dropped it) go, so the count and the buttons agree.
  useEffect(() => {
    if (list.isPending) return;
    const have = new Set(items.map(q => q.id));
    setSelected(prev => {
      if ([...prev].every(id => have.has(id))) return prev;
      return new Set([...prev].filter(id => have.has(id)));
    });
  }, [items, list.isPending]);
  const [makingQuiz, setMakingQuiz] = useState(false);
  const [makingWorksheet, setMakingWorksheet] = useState(false);
  const busy = makingQuiz || makingWorksheet;
  // One latch for both papers: they cannot be made at once.
  const paperRef = useRef(false);
  const makeQuiz = async () => {
    if (paperRef.current || !quizPlan.quiz) return;
    paperRef.current = true;
    setMakingQuiz(true);
    setNotice(null);
    try {
      const content = JSON.stringify(quizPlan.quiz);
      let savedId = savedQuizRef.current?.content === content ? savedQuizRef.current.id : undefined;
      if (!savedId) {
        try {
          // The payload shape of the quiz screen's own save, so reopening it by id works.
          const saved = await saveItem({
            type: 'quiz',
            title: quizPlan.quiz.title,
            subject: subjects[subjectIdx]!.name,
            grade: grades[gradeIdx]!.name,
            topic: paperTopic,
            language: lang,
            content,
            formState: { gradeIdx, subjectIdx, topic: paperTopic, ...(lessonId ? { lessonId } : {}) },
          });
          savedId = saved.id;
          savedQuizRef.current = { id: saved.id, content };
        } catch {
          // The selection stays: the teacher can press again.
          setNotice({ text: t('qbQuizFailed') });
          return;
        }
      }
      router.push({
        pathname: '/ai-tools/quiz',
        params: { savedId, ...(lessonId ? { lessonId } : {}), gradeIdx: String(gradeIdx), subjectIdx: String(subjectIdx), topic: paperTopic },
      });
      savedQuizRef.current = null; // a later press is a new paper, not this one again
      setSelected(new Set());
    } finally {
      paperRef.current = false;
      setMakingQuiz(false);
    }
  };

  const makeWorksheet = async () => {
    if (paperRef.current || !worksheetPlan.worksheet) return;
    paperRef.current = true;
    setMakingWorksheet(true);
    setNotice(null);
    try {
      const content = JSON.stringify(worksheetPlan.worksheet);
      let savedId = savedWorksheetRef.current?.content === content ? savedWorksheetRef.current.id : undefined;
      if (!savedId) {
        try {
          // The payload shape of the worksheet screen's own save, so reopening it by id works.
          const saved = await saveItem({
            type: 'worksheet',
            title: worksheetPlan.worksheet.title,
            subject: subjects[subjectIdx]!.name,
            grade: grades[gradeIdx]!.name,
            topic: paperTopic,
            language: lang,
            content,
            formState: { gradeIdx, subjectIdx, topic: paperTopic, ...(lessonId ? { lessonId } : {}) },
          });
          savedId = saved.id;
          savedWorksheetRef.current = { id: saved.id, content };
        } catch {
          // The selection stays: the teacher can press again.
          setNotice({ text: t('qbWorksheetFailed') });
          return;
        }
      }
      router.push({
        pathname: '/ai-tools/worksheet',
        params: { savedId, ...(lessonId ? { lessonId } : {}), bank: '1', gradeIdx: String(gradeIdx), subjectIdx: String(subjectIdx), topic: paperTopic },
      });
      savedWorksheetRef.current = null; // a later press is a new paper, not this one again
      setSelected(new Set());
    } finally {
      paperRef.current = false;
      setMakingWorksheet(false);
    }
  };

  const retiringRef = useRef(false);
  const retire = async (q: BankQuestion) => {
    if (retiringRef.current) return;
    retiringRef.current = true;
    try {
      await retireOnce(q);
    } finally {
      retiringRef.current = false;
    }
  };
  const retireOnce = async (q: BankQuestion) => {
    const ok = await confirm({
      title: t('qbRetire'),
      message: t('qbRetireConfirm'),
      confirmLabel: t('qbRetire'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await questionBankApi.retire(q.id);
      setSelected(prev => { const next = new Set(prev); next.delete(q.id); return next; });
      await queryClient.invalidateQueries({ queryKey: ['question-bank'] });
      say(t('qbRetired'));
    } catch (e) {
      setNotice({ text: failureText(classifyBankError(e)) });
    }
  };

  // Catalog questions this teacher reported during this visit; never persisted.
  const [reported, setReported] = useState<ReadonlySet<string>>(new Set());
  const [reporting, setReporting] = useState<BankQuestion | null>(null);
  const submitReport = async (reason: string) => {
    const q = reporting;
    if (!q) return;
    try {
      await questionBankApi.report(q.id, reason);
    } catch (e) {
      if (classifyReportError(e) === 'gone') {
        setReporting(null);
        say(t('qbReportGone'));
        await queryClient.invalidateQueries({ queryKey: ['question-bank'] });
        return;
      }
      throw e; // the modal stays open with its retry line
    }
    setReported(prev => markReported(prev, q.id));
    setReporting(null);
    say(t('qbReportSent'));
  };

  const badgeInk = (kind: BadgeKind): string => {
    // Only a checked key wears the success colour; a teacher's own and an unchecked one never do.
    switch (kind) {
      case 'checked': return readableOn(colors.success, colors.card);
      case 'unchecked': return readableOn(colors.warning, colors.card);
      case 'owned':
      case 'teacher-key':
      case 'computed': return colors.mutedForeground;
      default: return readableOn(colors.primary, colors.card);
    }
  };

  const renderCard = (q: BankQuestion) => {
    const checked = selected.has(q.id);
    const badge = keyBasisBadge(q.keyBasis);
    const bi = badgeInk(badge.kind);
    const stem = bankQuestionStem(q, uiLang === 'ar');
    const note = bankBookNote(q, uiLang === 'ar' ? 'ar' : 'en');
    return (
      <View key={q.id} style={[surface, styles.card, checked && { borderColor: ink }]}>
        <Pressable
          onPress={() => toggle(q.id)}
          accessibilityRole="checkbox"
          aria-checked={checked}
          style={[styles.cardRow, { flexDirection: row }]}
        >
          <View style={[styles.box, { borderColor: checked ? ink : colors.mutedForeground, backgroundColor: checked ? ink : colors.card }]}>
            {checked ? <Ionicons name="checkmark" size={ICON.lg} color={textOn(ink)} /> : null}
          </View>
          <View style={styles.cardBody}>
            <View style={[styles.chips, { flexDirection: row }]}>
              <Text style={[styles.chip, { color: ink, borderColor: ink }]}>{t(TYPE_LABEL[q.type])}</Text>
              <Text style={[styles.meta, { color: colors.mutedForeground }]}>{t('marksAbbrev', String(q.marks))}</Text>
              <Text style={[styles.meta, { color: colors.mutedForeground }]}>{t(LEVEL_LABEL[q.difficulty])}</Text>
              <View style={[styles.badge, { flexDirection: row }]}>
                <Ionicons name={BADGE_ICON[badge.kind]} size={ICON.md} color={bi} />
                <Text style={[styles.meta, { color: bi }]}>{t(badge.labelKey)}</Text>
              </View>
            </View>
            <Text style={[styles.stem, { color: colors.foreground, textAlign: align }]}>{stem}</Text>
            <QuestionFigure body={q.body} captionColor={colors.mutedForeground} />
            <QuestionVisual body={q.body} lang={uiLang === 'ar' ? 'ar' : 'en'} />
            {note ? <Text style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>{note}</Text> : null}
          </View>
        </Pressable>
        {q.mine ? (
          <Pressable
            onPress={() => { void retire(q); }}
            accessibilityRole="button"
            accessibilityLabel={`${t('qbRetire')}: ${stem.slice(0, 40)}`}
            style={[styles.retire, { flexDirection: row, alignSelf: isRTL ? 'flex-start' : 'flex-end' }]}
          >
            <Ionicons name="trash-outline" size={ICON.md} color={colors.destructive} />
            <Text style={[styles.meta, { color: colors.destructive }]}>{t('qbRetire')}</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setReporting(q)}
            disabled={reported.has(q.id)}
            accessibilityRole="button"
            accessibilityLabel={`${reported.has(q.id) ? t('qbReportSent') : t('qbReportAction')}: ${stem.slice(0, 40)}`}
            aria-disabled={reported.has(q.id)}
            style={[styles.retire, { flexDirection: row, alignSelf: isRTL ? 'flex-start' : 'flex-end', opacity: reported.has(q.id) ? 0.6 : 1 }]}
          >
            <Ionicons name={reported.has(q.id) ? 'checkmark-circle' : 'flag-outline'} size={ICON.md} color={colors.mutedForeground} />
            <Text style={[styles.meta, { color: colors.mutedForeground }]}>{reported.has(q.id) ? t('qbReportSent') : t('qbReportAction')}</Text>
          </Pressable>
        )}
      </View>
    );
  };

  const emptyBody = scope === 'mine' ? t('qbEmptyMine') : type === 'all' && level === 'all' ? t('qbEmptyAll') : t('qbEmpty');
  const actionLabel = evaluationId ? t('qbAddToThisEvaluation') : t('qbAddToEvaluation');
  const barPad = Math.max(insets.bottom, SPACE.md);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: SPACE.page, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        <ToolHeader
          topPad={topPad}
          isRTL={isRTL}
          title={t('qbTitle')}
          subtitle={t('qbSubtitle')}
          concept="question-bank"
          sourceBadge={false}
        />

        <View style={styles.body}>
          <LessonCard
            gradeLabel={gradeNames[gradeIdx]!}
            subjectLabel={subjectNames[subjectIdx]!}
            subjectId={subjects[subjectIdx]!.id}
            topic={topic}
            grounded={!!lessonId}
            expanded={lessonOpen}
            locked={!topic.trim()}
            onToggle={() => setLessonOpen(open => !open)}
          >
            <PickerField label={t('grade')} value={gradeNames[gradeIdx]!} options={gradeNames} onChange={setGradeIdx} hidden={teacherScope.gradeHidden} colors={colors} isRTL={isRTL} accent={ink} />
            <StrandedSelectionNote hidden={subjectHidden} index={subjectIdx} message={t(teacherScope.strandedNoteKey(grades[gradeIdx]!.id, subjectIdx))} isRTL={isRTL} colors={colors} />
            <PickerField label={t('subjects')} value={subjectNames[subjectIdx]!} options={subjectNames} onChange={setSubjectIdx} colors={colors} isRTL={isRTL} accent={ink} hidden={subjectHidden} />
            <TopicSelector
              subjectId={subjects[subjectIdx]!.id}
              gradeId={grades[gradeIdx]!.id}
              value={topic}
              onChange={text => setTopic(text)}
              onSelectionDetail={pickedLesson.onSelectionDetail}
              allowedKinds={['lesson']}
              lang={lang}
              isRTL={isRTL}
              colors={colors}
              accent={ink}
              t={t}
            />
          </LessonCard>

          <SegmentedControl label={t('qbScopeLabel')} options={scopeLabels} index={scopeIdx} onChange={setScopeIdx} accent={accent} />
          <ChipGroup
            label={t('questionTypesLabel')}
            options={typeOptions}
            selected={new Set<BankType | 'all'>([type])}
            onToggle={id => setType(id)}
            single
            accent={accent}
          />
          <ChipGroup
            label={t('evalDifficultyLabel')}
            options={levelOptions}
            selected={new Set<Level | 'all'>([level])}
            onToggle={id => setLevel(id)}
            single
            accent={accent}
          />

          {!lessonId ? (
            <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>{t('qbPickLesson')}</Text>
          ) : list.isPending ? (
            <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>{t('loading')}</Text>
          ) : listFailure === 'disabled' ? (
            <EmptyState icon="lock-closed-outline" title={t('qbUnavailable')} body={t('qbErrDisabled')} style={styles.flush} />
          ) : listFailure ? (
            <LoadError message={failureText(listFailure)} onRetry={() => { void list.refetch(); }} />
          ) : items.length === 0 ? (
            <EmptyState icon="albums-outline" title={emptyBody} style={styles.flush} />
          ) : (
            <View style={styles.list}>
              {items.map(renderCard)}
              {list.hasNextPage ? (
                <Button
                  label={t('qbLoadMore')}
                  variant="secondary"
                  onPress={() => { void list.fetchNextPage(); }}
                  loading={list.isFetchingNextPage}
                  fullWidth
                />
              ) : null}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Outside the scroll area, next to the button that caused it: a failure above the fold went unseen. */}
      {notice ? (
        <View style={[styles.notice, { borderColor: colors.destructive, backgroundColor: colors.card }]} accessibilityRole="alert">
          <Text style={[styles.noticeText, { color: colors.destructive, textAlign: align }]}>{notice.text}</Text>
        </View>
      ) : null}

      {evaluationId && pickedEvaluation.isError ? (
        <View style={styles.notice}>
          <LoadError message={t('qbErrOther')} onRetry={() => { void pickedEvaluation.refetch(); }} />
        </View>
      ) : null}

      {need ? (
        <View style={[styles.chooser, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {need.missing === 'objective' ? (
            <ScrollView style={styles.chooserList}>
              <Text style={[styles.chooserTitle, { color: colors.foreground, textAlign: align }]}>{t('qbChooseObjectiveTitle')}</Text>
              {(() => {
                const split = splitObjectives(need.objectiveIds, lessonId);
                // None maps to a curriculum lesson: offer every objective on the paper, labelled as well as we can.
                const mappable = split.here.length + split.other.length > 0;
                const here = mappable ? split.here : [...need.objectiveIds];
                const other = mappable ? split.other : [];
                const rowFor = (id: string) => {
                  const o = getObjectiveById(id);
                  // A prior-grade concept (`prior:…`, a readiness check's) reads as its own text, never as the raw id.
                  const prior = resolvePriorObjective(id)?.text;
                  const on = pendingObjective === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => setPendingObjective(id)}
                      accessibilityRole="radio"
                      aria-checked={on}
                      style={[styles.draftRow, { borderColor: on ? ink : colors.border, flexDirection: row }]}
                    >
                      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={ICON.lg} color={on ? ink : colors.mutedForeground} />
                      <Text style={[styles.draftTitle, { color: colors.foreground, textAlign: align }]} numberOfLines={3}>
                        {prior ?? (uiLang === 'ar' ? o?.descriptionAr || o?.description : o?.description) ?? id}
                      </Text>
                    </Pressable>
                  );
                };
                return (
                  <>
                    {here.map(rowFor)}
                    {other.length > 0 ? (
                      <Text style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>{t('qbChooseObjectiveOther')}</Text>
                    ) : null}
                    {other.map(rowFor)}
                  </>
                );
              })()}
            </ScrollView>
          ) : (
            <View style={{ gap: SPACE.sm }}>
              <ChipGroup
                label={t('qbChooseCompetencyTitle')}
                options={COMPETENCY_CHOICES.map(c => ({ id: c.key, label: t(c.labelKey) }))}
                selected={new Set<CompetencyChoice>(pendingCompetency ? [pendingCompetency] : [])}
                onToggle={id => setPendingCompetency(id)}
                single
                accent={accent}
              />
            </View>
          )}
          <Button
            label={t('qbChooseAdd')}
            onPress={confirmChoice}
            fill={accent}
            disabled={adding || (need.missing === 'objective' ? !pendingObjective : !pendingCompetency)}
            loading={adding}
          />
          <Button label={t('qbChooseCancel')} variant="ghost" onPress={() => setNeed(null)} disabled={adding} />
        </View>
      ) : null}

      {chooserOpen && !evaluationId ? (
        <View style={[styles.chooser, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.chooserTitle, { color: colors.foreground, textAlign: align }]}>{t('qbPickEvaluation')}</Text>
          {drafts.isPending ? (
            <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>{t('loading')}</Text>
          ) : drafts.isError ? (
            <LoadError message={failureText(classifyBankError(drafts.error))} onRetry={() => { void drafts.refetch(); }} />
          ) : (drafts.data ?? []).length === 0 ? (
            <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>{t('qbNoDraftEvaluations')}</Text>
          ) : (
            <ScrollView style={styles.chooserList}>
              {(drafts.data ?? []).map(e => (
                <Pressable
                  key={e.id}
                  onPress={() => { void addTo(e.id, undefined); }}
                  disabled={adding}
                  accessibilityRole="button"
                  style={[styles.draftRow, { borderColor: colors.border, flexDirection: row, opacity: adding ? 0.6 : 1 }]}
                >
                  <Text style={[styles.draftTitle, { color: colors.foreground, textAlign: align }]} numberOfLines={2}>
                    {uiLang === 'ar' ? e.titleAr || e.title : e.title}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      ) : null}

      <View
        onLayout={e => setBarHeight(Math.round(e.nativeEvent.layout.height))}
        style={[styles.bar, { backgroundColor: colors.card, borderColor: colors.border, paddingBottom: barPad }]}
      >
        <Text style={[styles.barCount, { color: colors.foreground, textAlign: align }]}>{t('qbSelectedCount', selected.size)}</Text>
        {!evaluationId && selected.size > 0 && quizPlan.eligible === 0 ? (
          <Text style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>{t('qbQuizNone')}</Text>
        ) : null}
        {!evaluationId && quizPlan.eligible > 0 && quizPlan.skipped.length > 0 ? (
          <Text style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>{t('qbQuizSkipped', quizPlan.skipped.length, skipReason)}</Text>
        ) : null}
        <View style={[styles.barActions, { flexDirection: row }]}>
          {!evaluationId ? (
            <>
              <Button
                label={t('qbQuizAction', quizPlan.eligible, selected.size)}
                onPress={() => { void makeQuiz(); }}
                variant="secondary"
                disabled={quizPlan.eligible === 0 || busy}
                loading={makingQuiz}
              />
              <Button
                label={t('qbWorksheetAction', worksheetPlan.eligible, selected.size)}
                onPress={() => { void makeWorksheet(); }}
                variant="secondary"
                disabled={worksheetPlan.eligible === 0 || busy}
                loading={makingWorksheet}
              />
            </>
          ) : null}
          <Button
            label={actionLabel}
            onPress={onAction}
            fill={accent}
            disabled={selected.size === 0 || !evaluationReady}
            loading={adding}
          />
        </View>
      </View>

      {reporting ? <ReportQuestionModal visible onClose={() => setReporting(null)} onSubmit={submitReport} /> : null}
      <Toast visible={toastVisible} message={toast} onHide={() => setToastVisible(false)} bottomOffset={barHeight + SPACE.sm} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: SPACE.lg, gap: SPACE.lg },
  list: { gap: SPACE.md },
  flush: { paddingTop: 0, paddingHorizontal: 0 },
  hint: { fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular' },
  notice: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, marginHorizontal: SPACE.lg, marginBottom: SPACE.sm },
  noticeText: { fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular' },
  card: { padding: SPACE.md, gap: SPACE.sm },
  cardRow: { alignItems: 'flex-start', gap: SPACE.md, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: RADIUS.sm, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: SPACE.xs },
  cardBody: { flex: 1, gap: SPACE.sm },
  chips: { flexWrap: 'wrap', alignItems: 'center', gap: SPACE.sm },
  chip: { fontSize: TYPE.caption, fontFamily: 'ReadexPro_500Medium', borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xxs },
  meta: { fontSize: TYPE.caption, lineHeight: 20, fontFamily: 'Almarai_400Regular' },
  badge: { alignItems: 'center', gap: SPACE.xs },
  stem: { fontSize: TYPE.body, lineHeight: 26, fontFamily: 'Almarai_400Regular' },
  retire: { alignItems: 'center', gap: SPACE.xs, minHeight: 44, paddingHorizontal: SPACE.sm },
  chooser: { borderTopWidth: 1, padding: SPACE.lg, gap: SPACE.sm, maxHeight: 280 },
  chooserTitle: { fontSize: TYPE.body, fontFamily: 'ReadexPro_600SemiBold' },
  chooserList: { flexGrow: 0 },
  draftRow: { minHeight: 44, borderBottomWidth: 1, alignItems: 'center', paddingVertical: SPACE.sm },
  draftTitle: { flex: 1, fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular' },
  bar: { borderTopWidth: 1, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, gap: SPACE.sm },
  barCount: { fontSize: TYPE.body, fontFamily: 'ReadexPro_500Medium' },
  barActions: { flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: SPACE.md },
});
