/**
 * Evaluation detail — review the generated questions, adjust them, publish.
 *
 * While a draft, each question can be edited or deleted, and the teacher can
 * add their own (`EditQuestionModal`). Once published it is read-only — the
 * server refuses question writes then, since students may be sitting it.
 */
import React, { useCallback, useRef, useState } from 'react';
import { isReadinessObjectives } from '@/services/readinessQuestions';
import { arMarksPhrase, enMarksPhrase } from '@/services/arCount';
import { examBlockMarks, examBlocks } from '@/services/examBlocks';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { generationWarnings } from '@/services/generationWarnings';
import { confirm } from '@/services/confirm';
import {
  EvaluationError,
  deleteEvaluationQuestion,
  generateEvaluation,
  getEvaluation,
  archiveEvaluation,
  closeEvaluation,
  publishEvaluation,
  setInstantFeedback,
  setResultsReleased,
  setSolutionsShown,
  prepareWorkedSteps,
  setEvaluationClass,
  type Evaluation,
  type EvaluationQuestion,
  type QuestionType,
} from '@/services/evaluations';
import { summariseKeyChecks, type KeyCheckSummary } from '@/services/keyCheckSummary';
import { bookItemNote } from '@/services/bookItemNote';
import { isolateForeignRuns, prettifySymPy } from '@/services/mathRender';
import { questionText as questionTextFor } from '@/services/evaluationQuestionText';
import { generateFailure } from '@/services/evaluationGenerateError';
import { archiveFailure, editRefusedAsNotDraft } from '@/services/evaluationEditError';
import { copyToClipboard } from '@/services/share';
import { AddReadAloudModal } from '@/components/AddReadAloudModal';
import { AddDictationModal } from '@/components/AddDictationModal';
import { showsDictation, showsReadAloud } from '@/services/contentLanguage';
import { EditQuestionModal } from '@/components/EditQuestionModal';
import { isEditableQuestion } from '@/services/questionDraft';
import { isPaperQuestion } from '@/services/paperQuestion';
import { ClassPickerSheet } from '@/components/ui/ClassPickerSheet';
import { Toast } from '@/components/ui/Toast';
import { FromBankButton, SaveToBankButton } from '@/components/QuestionBankEditorButtons';
import { useQuestionBankStatus } from '@/hooks/useQuestionBankEnabled';
import { BookFiguresPanel } from '@/components/ui/BookFiguresPanel';
import { QuestionFigure } from '@/components/ui/QuestionFigure';
import { QuestionVisual } from '@/components/ui/QuestionVisual';
import { bookFigureRefsForObjectives } from '@/services/bookFigureUri';
import type { TranslationKey } from '@/services/i18n';
import { goBack } from '@/services/navigation';
import { SendToManager } from '@/components/school/SendToManager';
import { groupSizeLabel } from '@/services/supportGroups';
import { palette } from '@/constants/colors';
import { ICON } from '@/constants/icons';
import { SPACE, TYPE } from '@/constants/theme';
import { PROD_ORIGIN } from '@/services/siteOrigin';
import { BackButton } from '@/components/ui/BackButton';
import { ExamDateCard } from '@/components/ExamDateCard';
import { isPaperExam, isQuickPaperExam, markBookReachable } from '@/services/paperMarks';

const ACCENT = palette.primary;
/** Solid fills carry white text: `hero` stays deep enough for that in dark mode. */
const ACCENT_FILL = palette.hero;

type EvaluationData = { evaluation: Evaluation; questions: EvaluationQuestion[] };
const evaluationQueryKey = (id: string) => ['evaluation', id] as const;
/** Matches the Classes list's cache window — a quick back-and-forth (check a
 *  question, go back, reopen) paints from cache instead of a fresh spinner. */
const EVALUATION_STALE_MS = 60_000;

const STATUS_KEY: Record<Evaluation['status'], TranslationKey> = {
  draft: 'evalStatusDraft',
  published: 'evalStatusPublished',
  closed: 'evalStatusClosed',
};
const STATUS_COLOR: Record<Evaluation['status'], string> = {
  draft: palette.warning,
  published: palette.success,
  closed: '#6B7280',
};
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

export default function EvaluationDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  // `warnings` rides in from new.tsx, which generates and then replaces the
  // route — the only way the create-time notes survive the redirect.
  const { id, warnings: warningsParam } = useLocalSearchParams<{ id: string; warnings?: string }>();

  const [pickingClass, setPickingClass] = useState(false);
  const [addingReadAloud, setAddingReadAloud] = useState(false);
  const [addingDictation, setAddingDictation] = useState(false);
  /** The question open in the editor; 'new' when writing one from scratch. */
  const [editing, setEditing] = useState<EvaluationQuestion | 'new' | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'generate' | 'publish' | 'close' | 'release' | 'solutions' | 'instant' | 'steps' | 'archive' | null>(null);
  /** After «جهّز خطوات الحل»: how many questions the model could not explain. */
  const [stepsMissed, setStepsMissed] = useState<number | null>(null);
  // What the generator said while producing this paper ("2 questions removed:
  // the verifier contradicted their key"). The questions cannot show a
  // question that was dropped, so this is the only place the teacher hears it.
  const [genWarnings, setGenWarnings] = useState<string[]>(
    () => (warningsParam ?? '').split('\n').filter(Boolean),
  );

  const queryClient = useQueryClient();
  // The question bank: its two buttons render only once the server's flag is resolved ON for a teacher.
  const bank = useQuestionBankStatus();
  const bankOn = bank.enabled && !bank.loading;
  const [toast, setToast] = useState<{ message: string; n: number } | null>(null);
  const {
    data,
    isLoading: loading,
    isError: loadFailed,
    error: loadErrorRaw,
    refetch,
  } = useQuery({
    queryKey: evaluationQueryKey(id),
    queryFn: () => getEvaluation(id),
    staleTime: EVALUATION_STALE_MS,
    enabled: !!id,
  });
  // Coming back from the bank screen the paper has grown: the screen invalidates this key, and a refocus asks again in
  // case the editor was not the one holding the observer. The first focus is the load above, not a return.
  const focusedOnce = useRef(false);
  const bankOnRef = useRef(false);
  bankOnRef.current = bankOn;
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current && bankOnRef.current && id) {
        // The bank screen invalidates this key before it goes back, which already starts a refetch: only ask again when
        // the paper was marked stale and nothing is fetching it.
        const key = evaluationQueryKey(id);
        if (!queryClient.isFetching({ queryKey: key }) && queryClient.getQueryState(key)?.isInvalidated) void refetch();
      }
      focusedOnce.current = true;
    }, [id, refetch, queryClient]),
  );
  const evaluation = data?.evaluation ?? null;
  const isReadinessPaper = !!evaluation && isReadinessObjectives(evaluation.objectiveIds);
  const questions = data?.questions ?? [];
  const paperExam = isPaperExam(questions);
  const quickPaper = isQuickPaperExam(questions);
  /** The mark book opens for a published OR a closed quick paper exam (the route takes both). */
  const markBookOpen = evaluation ? markBookReachable(evaluation.status, questions) : false;
  /** First question of each block -> its heading and marks. */
  const blockAt = new Map(
    examBlocks(questions, lang === 'ar').map(b => [b.start, { heading: b.heading, marks: examBlockMarks(b, q => q.marks) }] as const),
  );
  const audience = data?.audience ?? null;
  const loadError = loadFailed
    ? t('evaluationLoadFailed')
    : '';
  // Action error (delete/generate/publish/...) takes priority over a stale
  // load error — it's the more recent thing the teacher is looking at.
  const displayError = error || loadError;

  // Silence used to be the answer for three different situations — keys
  // verified, verifier unreachable, nothing checkable — and a teacher cannot
  // act on silence. Derived from the questions so it survives a reload.
  const keyChecks = summariseKeyChecks(questions, evaluation?.subjectId);
  // Prefer the objectives the *questions* actually target over the
  // evaluation's own scope: a generated paper can come back covering fewer
  // objectives than were requested (a type the generator could not produce for
  // one of them, an item the verifier contradicted and dropped), and showing a
  // diagram for a lesson no question asks about invites a teacher to look for
  // a question that is not there. Falls back to the evaluation's scope for a
  // paper exam, whose questions carry objectives but no generated body.
  const examFigures = bookFigureRefsForObjectives(
    questions.length > 0
      ? questions.map(q => q.objectiveId)
      : (evaluation?.objectiveIds ?? []),
    lang === 'ar',
  );

  // `toFixed(2)` is not cosmetic: `evaluations.total_marks` is numeric(6,2) and
  // `recomputeTotal` writes `total.toFixed(2)`, so this is exactly the string a
  // reload would bring back.
  const setTotal = (totalMarks: number) =>
    queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
      prev ? { ...prev, evaluation: { ...prev.evaluation, totalMarks: totalMarks.toFixed(2) } } : prev,
    );

  const onDelete = async (q: EvaluationQuestion) => {
    if (!id || busy) return;
    const ok = await confirm({
      title: t('questionDeleteConfirm'),
      message: questionTextFor(q, lang === 'ar') || undefined,
      confirmLabel: t('questionDeleteBtn'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    setError('');
    try {
      const { totalMarks } = await deleteEvaluationQuestion(id, q.id);
      queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
        prev ? { ...prev, questions: prev.questions.filter(x => x.id !== q.id) } : prev,
      );
      setTotal(totalMarks);
    } catch (err) {
      if (editRefusedAsNotDraft(err)) {
        // Published or removed meanwhile: nothing was changed, and the question list
        // on screen is stale until the exam is reloaded.
        setError(t('evaluationEditNoLongerDraft'));
        await refetch();
      } else {
        setError(t('questionSaveFailed'));
      }
    }
  };

  const onRegenerate = async () => {
    if (!id || busy) return;
    // Say what survives before anything is replaced — an edited AI question
    // does not, and the teacher should hear that first.
    if (questions.some(q => q.source !== 'ai')) {
      const ok = await confirm({
        title: t('regenerateQuestionsBtn'),
        message: t('regenerateKeepsOwnNote'),
        confirmLabel: t('regenerateQuestionsBtn'),
        cancelLabel: t('cancel'),
      });
      if (!ok) return;
    }
    setBusy('generate');
    setError('');
    try {
      setGenWarnings([]);
      const gen = await generateEvaluation(id);
      setGenWarnings(generationWarnings(gen, lang));
      await refetch();
    } catch (err) {
      const failure = generateFailure(err);
      setError(t(failure.messageKey));
      // An exam that stopped being a draft stays a draft on this screen until it is
      // reloaded, with a regenerate button that can only be refused again.
      if (failure.refetch) await refetch();
    } finally {
      setBusy(null);
    }
  };

  const onClose = async () => {
    if (!id || busy) return;
    const ok = await confirm({
      title: t('closeEvaluationBtn'),
      message: t('closeEvaluationConfirm'),
      confirmLabel: t('closeEvaluationBtn'),
      cancelLabel: t('cancel'),
    });
    if (!ok) return;

    setBusy('close');
    setError('');
    try {
      const updated = await closeEvaluation(id);
      queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
        prev ? { ...prev, evaluation: updated } : prev,
      );
    } catch (err) {
      setError(t('evaluationCloseFailed'));
    } finally {
      setBusy(null);
    }
  };

  // Removes the exam from the teacher's lists; marks and results are kept. Only
  // offered on a draft or a closed exam, and the server enforces the same.
  const onArchive = async () => {
    if (!id || busy) return;
    const ok = await confirm({
      title: t('archiveEvaluationBtn'),
      message: t('archiveEvaluationConfirm'),
      confirmLabel: t('archiveEvaluationBtn'),
      cancelLabel: t('cancel'),
    });
    if (!ok) return;

    setBusy('archive');
    setError('');
    try {
      await archiveEvaluation(id);
      // Every list of exams — «تقييماتي», a class's exams, the attach sheet.
      await queryClient.invalidateQueries({ queryKey: ['evaluations'] });
      queryClient.removeQueries({ queryKey: evaluationQueryKey(id) });
      goBack();
    } catch (err) {
      const failure = archiveFailure(err);
      setError(t(failure.messageKey));
      // Published meanwhile: the screen still shows a draft or closed exam with a
      // delete button that can only be refused again.
      if (failure.refetch) await refetch();
    } finally {
      setBusy(null);
    }
  };

  // Students see nothing of their results until this is on — see
  // api-server/src/lib/resultsRelease.ts. Releasing asks first; taking it back
  // does not, because hiding a result is never the harmful direction.
  const onToggleRelease = async () => {
    if (!id || busy || !evaluation) return;
    const release = !evaluation.releaseResultsToStudent;
    if (release) {
      const ok = await confirm({
        title: t('releaseResultsBtn'),
        message: t('releaseResultsConfirm'),
        confirmLabel: t('releaseResultsBtn'),
        cancelLabel: t('cancel'),
      });
      if (!ok) return;
    }
    setBusy('release');
    setError('');
    try {
      const updated = await setResultsReleased(id, release);
      queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
        prev ? { ...prev, evaluation: updated } : prev,
      );
    } catch {
      setError(t('releaseResultsFailed'));
    } finally {
      setBusy(null);
    }
  };

  // «تغذية راجعة فورية» — `feedbackReady` on the server. Turning it on asks
  // first, because on a published exam it also releases the results; turning
  // it off does not.
  const onToggleInstant = async () => {
    if (!id || busy || !evaluation) return;
    const enabled = !evaluation.instantFeedback;
    if (enabled) {
      const ok = await confirm({
        title: t('instantFeedbackOnBtn'),
        message: t('instantFeedbackConfirm'),
        confirmLabel: t('instantFeedbackOnBtn'),
        cancelLabel: t('cancel'),
      });
      if (!ok) return;
    }
    setBusy('instant');
    setError('');
    try {
      const updated = await setInstantFeedback(id, enabled);
      queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
        prev ? { ...prev, evaluation: updated } : prev,
      );
    } catch {
      setError(t('instantFeedbackFailed'));
    } finally {
      setBusy(null);
    }
  };

  // «راجع إجاباتك» for students — modules/assessment/answerReview.ts on the
  // server. Showing asks first, like releasing; hiding does not.
  const onToggleSolutions = async () => {
    if (!id || busy || !evaluation) return;
    const shown = !evaluation.showSolutionsToStudent;
    if (shown) {
      const ok = await confirm({
        title: t('showSolutionsBtn'),
        message: t('showSolutionsConfirm'),
        confirmLabel: t('showSolutionsBtn'),
        cancelLabel: t('cancel'),
      });
      if (!ok) return;
    }
    setBusy('solutions');
    setError('');
    try {
      const updated = await setSolutionsShown(id, shown);
      queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
        prev ? { ...prev, evaluation: updated } : prev,
      );
    } catch {
      setError(t('showSolutionsFailed'));
    } finally {
      setBusy(null);
    }
  };

  const onPrepareSteps = async () => {
    if (!id || busy) return;
    setBusy('steps');
    setError('');
    setStepsMissed(null);
    try {
      const { questions: updated, missed } = await prepareWorkedSteps(id);
      queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
        prev ? { ...prev, questions: updated } : prev,
      );
      setStepsMissed(missed);
    } catch (err) {
      const code = err instanceof EvaluationError ? err.code : '';
      setError(t(code === 'user_quota_exceeded' || code === 'budget_exceeded' ? 'aiQuotaSpent' : 'prepareStepsFailed'));
    } finally {
      setBusy(null);
    }
  };

  const onPublish = async () => {
    if (!id || busy || questions.length === 0) return;
    const ok = await confirm({
      title: t('publishEvaluationBtn'),
      confirmLabel: t('publishEvaluationBtn'),
      cancelLabel: t('cancel'),
    });
    if (!ok) return;
    await doPublish();
  };

  /**
   * Publish, or re-publish: the server keeps the code and pushes its expiry a
   * week out, which is also how an expired link is renewed.
   */
  const doPublish = async () => {
    if (!id) return;
    setBusy('publish');
    setError('');
    try {
      const updated = await publishEvaluation(id);
      queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
        prev ? { ...prev, evaluation: updated } : prev,
      );
    } catch (err) {
      if (err instanceof EvaluationError) {
        setError(err.details.length ? `${err.message}:\n${err.details.join('\n')}` : err.message);
      } else {
        setError(t('evaluationPublishFailed'));
      }
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={ACCENT} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: 60 }}>
      <View style={[styles.header, { backgroundColor: ACCENT_FILL, paddingTop: insets.top + 12 }]}>
        <BackButton color="#fff" style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} />
        <Text style={[styles.headerTitle, { fontFamily: 'ReadexPro_700Bold', textAlign: align }]} numberOfLines={2}>
          {evaluation ? (lang === 'ar' ? evaluation.titleAr : evaluation.title) || t('newEvaluation') : ''}
        </Text>
        {evaluation && (
          <View style={[styles.metaRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <View style={[styles.statusPill, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
              <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: 12 }}>
                {t(STATUS_KEY[evaluation.status])}
              </Text>
            </View>
            <Text style={{ color: 'rgba(255,255,255,0.9)', fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24 }}>
              {t('evalQuestionCount', questions.length)}
            </Text>
            <Text style={{ color: 'rgba(255,255,255,0.9)', fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24 }}>
              {t('evalTotalMarks', evaluation.totalMarks)}
            </Text>
            {audience ? (
              <Text style={{ color: 'rgba(255,255,255,0.9)', fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24 }}>
                {groupSizeLabel(audience.length, lang === 'ar' ? 'ar' : 'en')}
              </Text>
            ) : null}
          </View>
        )}
      </View>

      {displayError ? (
        <View style={[styles.errorBox, { borderColor: colors.destructive, margin: 20, marginBottom: 0 }]}>
          <Ionicons name="alert-circle" size={20} color={colors.destructive} />
          <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', flex: 1, textAlign: align }}>
            {displayError}
          </Text>
        </View>
      ) : null}

      {evaluation?.status === 'published' && (
        <ShareLinkCard
          shareCode={evaluation.shareCode ?? null}
          expired={Boolean(evaluation.shareCodeExpiresAt && Date.parse(evaluation.shareCodeExpiresAt) <= Date.now())}
          renewing={busy === 'publish'}
          onRenew={() => { if (!busy) void doPublish(); }}
          attachedToClass={Boolean(evaluation.classGroupId)}
          paper={paperExam}
          onAttach={() => setPickingClass(true)}
          colors={colors}
          isRTL={isRTL}
          align={align}
          t={t}
        />
      )}

      {/* Planned sitting — what colleagues at the same school see on their
          calendars. Not shown once closed: that exam has been sat, nor for a
          readiness check, whose date would be announced to families. */}
      {evaluation && evaluation.status !== 'closed' && !isReadinessPaper && (
        <ExamDateCard evaluation={evaluation} onSaved={refetch} />
      )}

      {/*
        Attaching was only possible from inside a class, which left the share
        card telling a teacher what was wrong and giving them nowhere to fix it.
        The same sheet the generators use handles it — it already loads the
        list, and already closes itself for a teacher who has no classes rather
        than offering an empty dialog.
      */}
      <ClassPickerSheet
        visible={pickingClass}
        onClose={() => setPickingClass(false)}
        onPick={async picks => {
          setPickingClass(false);
          // Single-pick (no `multiple`): an evaluation holds one class and has
          // no copy semantics, so there is never more than one here.
          const classId = picks[0]?.id;
          if (!id || !classId) return;
          try {
            await setEvaluationClass(id, classId);
            await refetch();
          } catch (err) {
            setError(t(err instanceof EvaluationError && err.code === 'audience_class_locked' ? 'supportGroupClassLocked' : 'saveToClassFailed'));
          }
        }}
      />

      {evaluation?.status === 'published' && (
        <View style={{ marginHorizontal: 20, marginTop: 16, gap: 10 }}>
          {markBookOpen ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/evaluations/[id]/marks', params: { id: evaluation.id } } as never)}
              style={[styles.enterAnswersBtn, { backgroundColor: ACCENT_FILL, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons name="create-outline" size={20} color="#fff" />
              <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                {t('marksGridBtn')}
              </Text>
            </Pressable>
          ) : null}
          {/* A quick paper exam is marked from the mark book above; the per-student
              entry stays for a paper with details to fill, as the quieter button. */}
          <Pressable
            onPress={() => router.push({ pathname: '/evaluations/[id]/answers', params: { id: evaluation.id } })}
            style={
              quickPaper
                ? [styles.resultsBtn, { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' }]
                : [styles.enterAnswersBtn, { backgroundColor: ACCENT_FILL, flexDirection: isRTL ? 'row-reverse' : 'row' }]
            }
          >
            <Ionicons name="create-outline" size={20} color={quickPaper ? ACCENT : '#fff'} />
            <Text style={{ color: quickPaper ? ACCENT : '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
              {t('enterAnswersBtn')}
            </Text>
          </Pressable>
          {/* A paper exam only: every question is a mark with no text. A generated
              exam marks itself, and a scan would write teacher marks over that. */}
          {questions.length > 0 && questions.every(isPaperQuestion) && (
            <Pressable
              onPress={() => router.push({ pathname: '/evaluations/[id]/scan-class', params: { id: evaluation.id } })}
              style={[styles.resultsBtn, { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons name="scan-outline" size={20} color={ACCENT} />
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                {t('classScanBtn')}
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => router.push({ pathname: '/evaluations/[id]/results', params: { id: evaluation.id } })}
            style={[styles.resultsBtn, { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="bar-chart-outline" size={20} color={ACCENT} />
            <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
              {t('resultsDashboardBtn')}
            </Text>
          </Pressable>
          <Pressable
            onPress={onClose}
            disabled={busy === 'close'}
            style={[styles.resultsBtn, { borderColor: colors.border, opacity: busy === 'close' ? 0.6 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="lock-closed-outline" size={20} color={colors.mutedForeground} />
            <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, lineHeight: 24, flexShrink: 1, textAlign: 'center' }}>
              {t('closeEvaluationBtn')}
            </Text>
          </Pressable>
        </View>
      )}

      {/* «تغذية راجعة فورية»: any status (a draft keeps it for publishing),
          never a paper exam — nobody hands one in through the app. */}
      {/* A readiness check's marks are the teacher's alone: no feedback or
          release switches (the API refuses them too). */}
      {isReadinessPaper && (
        <Text style={{ marginHorizontal: SPACE.xl, marginTop: SPACE.sm, color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 19, textAlign: align }}>
          {t('readinessPrivateNote')}
        </Text>
      )}
      {evaluation && !paperExam && !isReadinessPaper && (
        <View style={{ marginHorizontal: SPACE.xl, marginTop: SPACE.sm, gap: SPACE.sm }}>
          <Pressable
            onPress={onToggleInstant}
            disabled={busy === 'instant'}
            accessibilityRole="switch"
            aria-checked={evaluation.instantFeedback === true}
            aria-busy={busy === 'instant'}
            style={[
              styles.resultsBtn,
              {
                borderColor: evaluation.instantFeedback ? colors.border : ACCENT,
                opacity: busy === 'instant' ? 0.6 : 1,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Ionicons
              name={evaluation.instantFeedback ? 'flash-off-outline' : 'flash-outline'}
              size={ICON.lg}
              color={evaluation.instantFeedback ? colors.mutedForeground : ACCENT}
            />
            <Text style={{ color: evaluation.instantFeedback ? colors.mutedForeground : ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, flexShrink: 1, textAlign: 'center' }}>
              {t(evaluation.instantFeedback ? 'instantFeedbackOffBtn' : 'instantFeedbackOnBtn')}
            </Text>
          </Pressable>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 19, textAlign: align }}>
            {t(
              !evaluation.instantFeedback
                ? 'instantFeedbackOffNote'
                : evaluation.status !== 'draft' && !evaluation.releaseResultsToStudent
                  ? 'instantFeedbackPausedNote'
                  : 'instantFeedbackOnNote',
            )}
          </Text>
        </View>
      )}

      {(evaluation?.status === 'published' || evaluation?.status === 'closed') && !isReadinessPaper && (
        <View style={{ marginHorizontal: 20, marginTop: 10, gap: 6 }}>
          <Pressable
            onPress={onToggleRelease}
            disabled={busy === 'release'}
            accessibilityRole="button"
            style={[
              styles.resultsBtn,
              {
                borderColor: evaluation.releaseResultsToStudent ? colors.border : ACCENT,
                opacity: busy === 'release' ? 0.6 : 1,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Ionicons
              name={evaluation.releaseResultsToStudent ? 'eye-off-outline' : 'megaphone-outline'}
              size={20}
              color={evaluation.releaseResultsToStudent ? colors.mutedForeground : ACCENT}
            />
            <Text style={{ color: evaluation.releaseResultsToStudent ? colors.mutedForeground : ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
              {t(evaluation.releaseResultsToStudent ? 'hideResultsBtn' : 'releaseResultsBtn')}
            </Text>
          </Pressable>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 12, lineHeight: 19, textAlign: align }}>
            {t(evaluation.releaseResultsToStudent ? 'resultsReleasedNote' : 'resultsNotReleasedNote')}
          </Text>
          <SendToManager kind="evaluation" sourceId={evaluation.id} title={(lang === 'ar' ? evaluation.titleAr : evaluation.title) || t('newEvaluation')} />
        </View>
      )}

      {/* «راجع إجاباتك»: only once the exam is closed, and never for a paper
          exam — there are no questions to show. Maths gets worked steps the
          teacher prepares, and reads under each question, before showing. */}
      {evaluation?.status === 'closed' && !paperExam && !isReadinessPaper && (
        <View style={{ marginHorizontal: 20, marginTop: 12, gap: SPACE.sm }}>
          {evaluation.subjectId === 'mathematics' && (
            <Pressable
              onPress={onPrepareSteps}
              disabled={!!busy}
              accessibilityRole="button"
              style={[styles.resultsBtn, { borderColor: ACCENT, opacity: busy ? 0.6 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              {busy === 'steps' ? (
                <ActivityIndicator color={ACCENT} size="small" />
              ) : (
                <Ionicons name="list-outline" size={ICON.lg} color={ACCENT} />
              )}
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                {t('prepareStepsBtn')}
              </Text>
            </Pressable>
          )}
          {stepsMissed !== null ? (
            <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 19, textAlign: align }}>
              {stepsMissed > 0 ? t('prepareStepsMissed', stepsMissed) : t('prepareStepsDone')}
            </Text>
          ) : null}
          <Pressable
            onPress={onToggleSolutions}
            disabled={busy === 'solutions'}
            accessibilityRole="button"
            style={[
              styles.resultsBtn,
              {
                borderColor: evaluation.showSolutionsToStudent ? colors.border : ACCENT,
                opacity: busy === 'solutions' ? 0.6 : 1,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Ionicons
              name={evaluation.showSolutionsToStudent ? 'eye-off-outline' : 'school-outline'}
              size={ICON.lg}
              color={evaluation.showSolutionsToStudent ? colors.mutedForeground : ACCENT}
            />
            <Text style={{ color: evaluation.showSolutionsToStudent ? colors.mutedForeground : ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
              {t(evaluation.showSolutionsToStudent ? 'hideSolutionsBtn' : 'showSolutionsBtn')}
            </Text>
          </Pressable>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 19, textAlign: align }}>
            {t(evaluation.showSolutionsToStudent ? 'solutionsShownNote' : 'solutionsHiddenNote')}
          </Text>
        </View>
      )}

      {evaluation?.status === 'closed' && (
        <View style={{ marginHorizontal: 20, marginTop: 16, gap: 10 }}>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
            {t('evaluationClosedNote')}
          </Text>
          {markBookOpen ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/evaluations/[id]/marks', params: { id: evaluation.id } } as never)}
              style={[styles.enterAnswersBtn, { backgroundColor: ACCENT_FILL, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons name="create-outline" size={20} color="#fff" />
              <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                {t('marksGridBtn')}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => router.push({ pathname: '/evaluations/[id]/results', params: { id: evaluation.id } })}
            style={[styles.resultsBtn, { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="bar-chart-outline" size={20} color={ACCENT} />
            <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
              {t('resultsDashboardBtn')}
            </Text>
          </Pressable>
          <Pressable
            onPress={onPublish}
            disabled={busy === 'publish'}
            style={[styles.resultsBtn, { borderColor: colors.border, opacity: busy === 'publish' ? 0.6 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="lock-open-outline" size={20} color={colors.mutedForeground} />
            <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
              {t('publishEvaluationBtn')}
            </Text>
          </Pressable>
        </View>
      )}

      {(evaluation?.status === 'draft' || evaluation?.status === 'closed') && (
        <View style={{ marginHorizontal: 20, marginTop: 10, gap: 6 }}>
          <Pressable
            onPress={onArchive}
            disabled={busy === 'archive'}
            accessibilityRole="button"
            style={[styles.resultsBtn, { borderColor: colors.destructive, opacity: busy === 'archive' ? 0.6 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="trash-outline" size={20} color={colors.destructive} />
            <Text style={{ color: colors.destructive, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
              {t('archiveEvaluationBtn')}
            </Text>
          </Pressable>
        </View>
      )}

      {keyChecks.kind !== 'silent' && (
        <View style={{ paddingHorizontal: 20, paddingTop: 4 }}>
          <KeyCheckNotice summary={keyChecks} colors={colors} isRTL={isRTL} align={align} t={t} />
        </View>
      )}

      {genWarnings.length > 0 && (
        <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
          <View style={[styles.verifySummary, { backgroundColor: colors.card, borderColor: colors.border, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: 8 }]}>
            <Ionicons name="information-circle" size={16} color={colors.mutedForeground} />
            <View style={{ flex: 1, gap: 4 }}>
              {genWarnings.map((w, i) => (
                <Text key={i} style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, textAlign: align }}>
                  {`• ${w}`}
                </Text>
              ))}
            </View>
          </View>
        </View>
      )}

      <View style={{ padding: 20, gap: 10 }}>
        {questions.map((q, i) => (
          <React.Fragment key={q.id}>
          {blockAt.get(i) ? (
            // The ministry paper's «السؤال الأول: …» line above each run of one
            // type, with the run's marks. Only a heading — numbering stays flat.
            <View style={[styles.blockHead, { backgroundColor: ACCENT + '12', borderColor: ACCENT + '40' }]}>
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13, lineHeight: 22, textAlign: align, writingDirection: isRTL ? 'rtl' : 'ltr' }}>
                {`${blockAt.get(i)!.heading} (${lang === 'ar' ? arMarksPhrase(blockAt.get(i)!.marks) : enMarksPhrase(blockAt.get(i)!.marks)})`}
              </Text>
            </View>
          ) : null}
          <View style={[styles.qCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.qTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.qNum, { backgroundColor: ACCENT_FILL }]}>
                <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: 12 }}>{i + 1}</Text>
              </View>
              <View style={[styles.typeBadge, { backgroundColor: ACCENT + '18' }]}>
                <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 11 }}>
                  {t(TYPE_LABEL_KEY[q.type])}
                </Text>
              </View>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, marginLeft: isRTL ? 0 : 'auto', marginRight: isRTL ? 'auto' : 0 }}>
                {t('marksAbbrev', q.marks)}
              </Text>
              {evaluation?.status === 'draft' && (
                <>
                  {isEditableQuestion(q) && (
                    <Pressable onPress={() => setEditing(q)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('questionEditBtn')}>
                      <Ionicons name="pencil-outline" size={20} color={ACCENT} />
                    </Pressable>
                  )}
                  <Pressable onPress={() => void onDelete(q)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('questionDeleteBtn')}>
                    <Ionicons name="trash-outline" size={20} color={colors.destructive} />
                  </Pressable>
                </>
              )}
            </View>
            {/* Only a confirmed key is marked. Nothing is shown for the rest,
                because a "not verified" chip on most of the paper would read as
                doubt about questions the verifier never had an opinion on. */}
            {q.verification?.verified ? (
              <View style={[styles.verifiedRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Ionicons name="shield-checkmark" size={14} color="#067647" />
                <Text style={{ color: palette.success, fontFamily: 'ReadexPro_500Medium', fontSize: 11 }}>
                  {t('keyVerifiedBadge')}
                </Text>
              </View>
            ) : null}
            {/* The strongest evidence there is: the verifier's own answer,
                derived independently of the key it agreed with. */}
            {q.verification?.verified && q.verification.computedAnswer ? (
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18, marginBottom: 6, textAlign: align }}>
                {isolateForeignRuns(t('verifiedComputed', prettifySymPy(q.verification.computedAnswer)))}
              </Text>
            ) : null}
            {/* Where in the NCCD book this came from, and how its key was
                established when that is not "verified". Nothing for a question
                that did not come from a book. */}
            {bookItemNote(q.aiMetadata, lang === 'ar' ? 'ar' : 'en', q.source === 'ai_edited') ? (
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18, marginBottom: 4, textAlign: align }}>
                {isolateForeignRuns(bookItemNote(q.aiMetadata, lang === 'ar' ? 'ar' : 'en', q.source === 'ai_edited') ?? '')}
              </Text>
            ) : null}
            <Text
              style={[
                styles.qText,
                {
                  color: colors.foreground,
                  fontFamily: 'Almarai_400Regular',
                  textAlign: align,
                  writingDirection: isRTL ? 'rtl' : 'ltr',
                },
              ]}
            >
              {questionTextFor(q, lang === 'ar') || '—'}
            </Text>
            <QuestionFigure body={q.body} captionColor={colors.mutedForeground} />
            <QuestionVisual body={q.body} lang={lang} />
            {q.workedSteps?.length ? (
              <View style={[styles.verifySummary, { backgroundColor: ACCENT + '0D', borderColor: ACCENT + '33', marginTop: 8, gap: 4 }]}>
                <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13, textAlign: align }}>
                  {t('workedStepsTitle')}
                </Text>
                {q.workedSteps.map((step, n) => (
                  <Text key={n} style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: 14, lineHeight: 22, textAlign: align, writingDirection: isRTL ? 'rtl' : 'ltr' }}>
                    {isolateForeignRuns(`${n + 1}. ${step}`)}
                  </Text>
                ))}
              </View>
            ) : null}
            {bankOn && (
              <SaveToBankButton question={q} onToast={message => setToast(prev => ({ message, n: (prev?.n ?? 0) + 1 }))} />
            )}
          </View>
          </React.Fragment>
        ))}
      </View>

      {/* The book's own diagrams for the lessons this exam covers.

          Lesson-level, never bound to a question, for the reason
          `exportHtml.ts`'s `figuresSectionHTML` documents: the model that
          wrote these questions never saw the figures, so it cannot know which
          one belongs to which item, and letting it choose would be a citation
          it invented. A teacher reviewing the paper matches them by eye.

          The lesson comes from `objectiveIds`, not from `evaluation.lessonId`
          — that column exists and is always null, because no client has ever
          sent it. */}
      {questions.length > 0 && (
        <View style={{ paddingHorizontal: 20 }}>
          <BookFiguresPanel
            figures={examFigures}
            isRTL={isRTL}
            colors={colors}
            labels={{ title: t('bookFiguresTitle'), note: t('bookFiguresNote') }}
          />
        </View>
      )}

      {evaluation?.status === 'draft' && (
        <View style={{ paddingHorizontal: 20, gap: 10 }}>
          <Pressable
            onPress={onPublish}
            disabled={!!busy || questions.length === 0}
            style={[styles.actionBtn, { backgroundColor: ACCENT_FILL, opacity: !!busy || questions.length === 0 ? 0.6 : 1 }]}
          >
            {busy === 'publish' ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                {t('publishEvaluationBtn')}
              </Text>
            )}
          </Pressable>
          {/* A readiness check's questions are on earlier grades' concepts (`prior:` ids), which
              the generator cannot write for: the teacher edits them instead. */}
          {isReadinessPaper ? null : (
          <Pressable
            onPress={onRegenerate}
            disabled={!!busy}
            style={[styles.actionBtnOutline, { borderColor: ACCENT, opacity: !!busy ? 0.6 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            {busy === 'generate' ? (
              <ActivityIndicator color={ACCENT} size="small" />
            ) : (
              <>
                <Ionicons name="refresh-outline" size={16} color={ACCENT} />
                <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>
                  {t('regenerateQuestionsBtn')}
                </Text>
              </>
            )}
          </Pressable>
          )}
          <Pressable
            onPress={() => setEditing('new')}
            disabled={!!busy}
            style={[styles.actionBtnOutline, { borderColor: ACCENT, opacity: !!busy ? 0.6 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="add-circle-outline" size={16} color={ACCENT} />
            <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>
              {t('addOwnQuestionBtn')}
            </Text>
          </Pressable>
          {bankOn && !isReadinessPaper && (
            <FromBankButton evaluationId={id} objectiveIds={evaluation?.objectiveIds ?? []} disabled={!!busy} />
          )}
          {/* Hand-written questions, this one included, are appended and
              survive "regenerate": it replaces only generated questions.
              Read-aloud and إملاء only make sense in a language subject. */}
          {showsReadAloud(evaluation?.subjectId) && (
          <Pressable
            onPress={() => setAddingReadAloud(true)}
            disabled={!!busy}
            style={[styles.actionBtnOutline, { borderColor: ACCENT, opacity: !!busy ? 0.6 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="mic-outline" size={16} color={ACCENT} />
            <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>
              {t('addReadAloudBtn')}
            </Text>
          </Pressable>
          )}
          {/* Dictation is appended for the same reason, and adds a whole list
              at once: a teacher dictates ten words, not one. */}
          {showsDictation(evaluation?.subjectId) && (
          <Pressable
            onPress={() => setAddingDictation(true)}
            disabled={!!busy}
            style={[styles.actionBtnOutline, { borderColor: ACCENT, opacity: !!busy ? 0.6 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="create-outline" size={16} color={ACCENT} />
            <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>
              {t('addDictationBtn')}
            </Text>
          </Pressable>
          )}
        </View>
      )}

      <AddReadAloudModal
        visible={addingReadAloud}
        onClose={() => setAddingReadAloud(false)}
        onStale={refetch}
        evaluationId={id}
        objectiveIds={evaluation?.objectiveIds ?? []}
        onAdded={(question, totalMarks) => {
          queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
            prev ? { ...prev, questions: [...prev.questions, question] } : prev,
          );
          setTotal(totalMarks);
        }}
      />

      {editing && (
        <EditQuestionModal
          onClose={() => setEditing(null)}
          onStale={refetch}
          evaluationId={id}
          objectiveIds={evaluation?.objectiveIds ?? []}
          question={editing === 'new' ? undefined : editing}
          onSaved={(saved, totalMarks) => {
            queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
              prev
                ? {
                    ...prev,
                    questions: prev.questions.some(x => x.id === saved.id)
                      ? prev.questions.map(x => (x.id === saved.id ? saved : x))
                      : [...prev.questions, saved],
                  }
                : prev,
            );
            setTotal(totalMarks);
          }}
        />
      )}

      <AddDictationModal
        visible={addingDictation}
        onClose={() => setAddingDictation(false)}
        onStale={refetch}
        evaluationId={id}
        gradeId={evaluation?.gradeId}
        objectiveIds={evaluation?.objectiveIds ?? []}
        onAdded={(added, totalMarks) => {
          queryClient.setQueryData<EvaluationData>(evaluationQueryKey(id), prev =>
            prev ? { ...prev, questions: [...prev.questions, ...added] } : prev,
          );
          setTotal(totalMarks);
        }}
      />
    </ScrollView>
    {toast ? <Toast key={toast.n} visible message={toast.message} onHide={() => setToast(null)} /> : null}
    </View>
  );
}

/**
 * The link a teacher writes on the board.
 *
 * Shows the code large enough to read from the back of a classroom, because
 * that is literally what happens to it. The full URL is there to copy into
 * WhatsApp; the code is there for the board.
 *
 * An exam not attached to a class has a code that cannot work — the roster a
 * student picks their name from *is* the class. Rather than hide the card or
 * show a link that 404s, it says which step is missing.
 */
/**
 * One notice, three states, deliberately three different tones.
 *
 * Green is a claim: SymPy confirmed these keys. Amber is an outage the teacher
 * can retry, and its most important word is that nothing was removed. Grey is
 * not a complaint about the paper at all — most questions have no symbolic
 * answer, and a paper of them is perfectly good. None of the three may read as
 * "these answers are wrong": a key the verifier contradicts is dropped during
 * generation and never reaches this screen.
 */
function KeyCheckNotice({
  summary, colors, isRTL, align, t,
}: {
  summary: KeyCheckSummary;
  colors: ReturnType<typeof useColors>;
  isRTL: boolean;
  align: 'left' | 'right';
  t: (key: TranslationKey, ...args: any[]) => string;
}) {
  const tone = summary.kind === 'verified'
    ? { fg: palette.success, bg: '#05966912', border: '#05966933', icon: 'shield-checkmark' as const }
    : summary.kind === 'verifier-down'
      ? { fg: '#B45309', bg: '#F59E0B14', border: '#F59E0B38', icon: 'cloud-offline-outline' as const }
      : { fg: colors.mutedForeground, bg: colors.card, border: colors.border, icon: 'information-circle' as const };

  const title = summary.kind === 'verified'
    ? t('keysVerifiedSummary', String(summary.verified), String(summary.total))
    : summary.kind === 'verifier-down'
      ? t('keysVerifierDownTitle')
      : summary.kind === 'unlinked'
        ? t('keysUnlinkedTitle', String(summary.unlinked))
        : t('keysNoneCheckableTitle');

  const note = summary.kind === 'verified'
    ? t('keysVerifiedNote')
    : summary.kind === 'verifier-down'
      ? t('keysVerifierDownNote')
      : summary.kind === 'unlinked'
        ? t('keysUnlinkedNote')
        : t('keysNoneCheckableNote');

  return (
    <View style={[styles.verifySummary, { backgroundColor: tone.bg, borderColor: tone.border }]}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={tone.icon} size={16} color={tone.fg} />
        <Text style={{ flex: 1, color: tone.fg, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13, textAlign: align }}>
          {title}
        </Text>
      </View>
      <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, marginTop: 4, textAlign: align, lineHeight: 20 }}>
        {note}
      </Text>
    </View>
  );
}

function ShareLinkCard({
  shareCode, expired, renewing, onRenew, attachedToClass, paper, onAttach, colors, isRTL, align, t,
}: {
  shareCode: string | null;
  /**
   * The link lapsed (a week after the last publish). Students neither see the
   * exam in «اختباراتي» nor open the code, and nothing used to say so.
   */
  expired: boolean;
  renewing: boolean;
  onRenew: () => void;
  attachedToClass: boolean;
  /** A paper exam is sat in class: it has no code to hand out. */
  paper: boolean;
  onAttach: () => void;
  colors: ReturnType<typeof useColors>;
  isRTL: boolean;
  align: 'left' | 'right';
  t: (key: TranslationKey, ...args: any[]) => string;
}) {
  const [copied, setCopied] = useState(false);
  // A paper exam is sat in class: its code would open a paper with nothing on
  // it, so the card offers no code — only the class it still needs. After the
  // hook above, never before it: `questions` loads, so `paper` flips false → true.
  if (paper) {
    if (attachedToClass) return null;
    return (
      <View style={{ marginHorizontal: 20, marginTop: 16 }}>
        <View style={[styles.shareCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: palette.warning, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
            {t('marksGridNeedsClass')}
          </Text>
          <Pressable onPress={onAttach} style={[styles.shareBtn, { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="people-outline" size={16} color={ACCENT} />
            <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>{t('shareExamAttachNow')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  if (!shareCode) return null;

  // Always the live site. This used to follow the host of the current page, so
  // a teacher on a local build told thirty students to visit localhost; the
  // native app has no window at all and showed a bare `/take/ABC123`.
  const url = `${PROD_ORIGIN}/take/${shareCode}`;

  return (
    <View style={{ marginHorizontal: 20, marginTop: 16 }}>
      <View style={[styles.shareCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, textAlign: align }}>
          {t('shareExamTitle')}
        </Text>

        {!attachedToClass ? (
          <>
            <Text style={{ color: palette.warning, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, marginTop: 8, textAlign: align }}>
              {t('shareExamNeedsClass')}
            </Text>
            {/* Naming the problem without offering the fix is what made this a
                dead end — the only way to attach was from inside the class. */}
            <Pressable
              onPress={onAttach}
              style={[styles.shareBtn, { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons name="people-outline" size={16} color={ACCENT} />
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
                {t('shareExamAttachNow')}
              </Text>
            </Pressable>
          </>
        ) : expired ? (
          <>
            <Text style={{ color: palette.warning, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, marginTop: 8, textAlign: align }}>
              {t('shareExamExpired')}
            </Text>
            <Pressable
              onPress={onRenew}
              disabled={renewing}
              style={[styles.shareBtn, { borderColor: ACCENT, opacity: renewing ? 0.6 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              {renewing ? <ActivityIndicator size="small" color={ACCENT} /> : <Ionicons name="refresh" size={16} color={ACCENT} />}
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
                {t('shareExamRenew')}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, marginTop: 4, textAlign: align }}>
              {t('shareExamHint')}
            </Text>
            <Text
              selectable
              style={{ color: ACCENT, fontFamily: 'ReadexPro_700Bold', fontSize: 34, letterSpacing: 4, textAlign: 'center', marginVertical: 12 }}
            >
              {shareCode}
            </Text>
            <Text selectable style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, textAlign: 'center' }}>
              {url}
            </Text>
            <Pressable
              onPress={async () => {
                await copyToClipboard(url);
                setCopied(true);
              }}
              style={[styles.shareBtn, { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={16} color={ACCENT} />
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
                {t(copied ? 'copiedToClipboard' : 'shareExamCopyLink')}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 20, paddingBottom: 14, gap: 8 },
  headerTitle: { fontSize: 20, color: '#fff' },
  metaRow: { alignItems: 'center', gap: 12 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
  blockHead: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginTop: 6 },
  qCard: { borderWidth: 1, borderRadius: 12, padding: 14 },
  qTop: { alignItems: 'center', gap: 8, marginBottom: 8 },
  qNum: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  qText: { fontSize: TYPE.body, lineHeight: 24 },
  verifiedRow: { alignItems: 'center', gap: 5, marginBottom: 6 },
  verifySummary: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  actionBtn: { alignItems: 'center', justifyContent: 'center', paddingVertical: 15, borderRadius: 10 },
  actionBtnOutline: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 10, borderWidth: 1.5, marginBottom: 10 },
  shareCard: { borderWidth: 1, borderRadius: 12, padding: 16 },
  shareBtn: { alignSelf: 'center', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8, marginTop: 12 },
  enterAnswersBtn: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 10 },
  resultsBtn: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 10, borderWidth: 1.5 },
});
