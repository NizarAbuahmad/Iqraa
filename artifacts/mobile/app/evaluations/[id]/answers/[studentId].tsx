/**
 * Answer entry for one student — the teacher types or taps in what the
 * student wrote on paper, then submits for grading.
 *
 * Opening the screen opens the student's paper if they have one. If they have
 * none it starts the teacher's — except on a live online exam, where it asks
 * first (`teacherEntryOpen`): a teacher's paper takes the student's one place,
 * and their own link would then refuse them. Reopening a student
 * mid-register is the normal flow, not a retry. Each answer saves as
 * it's entered rather than in one batch at the end, so a dropped connection
 * loses at most the field being edited, not the whole sitting.
 *
 * Four of the eight types (multiple choice, true/false, matching, fill-blank)
 * mark themselves on submit. The other four have no automatic grader — Tier 3
 * (AI rubric grading) does not exist — so the teacher marks them here: a mark
 * box and a comment box under every question. The server never guesses a mark
 * from a blank, so a question left unmarked keeps the result provisional
 * rather than scoring the student zero.
 *
 * A mark the teacher types wins over the machine's, and re-submitting does not
 * wipe it — see the note on the submit route.
 */
import { TYPE } from '@/constants/theme';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { copyToClipboard, formatAttemptResultText, shareAsText } from '@/services/share';
import { shareToastKey } from '@/services/shareText';
import { scopePickerParams } from '@/services/lessonPrep';
import { pickMarkSheetPhoto } from '@/services/documents/pick';
import { Toast } from '@/components/ui/Toast';
import {
  EvaluationError,
  getAttempt,
  getEvaluation,
  listAttempts,
  saveAnswer,
  scanMarks,
  setQuestionGrade,
  setTeacherComment,
  startAttempt,
  startAttemptChecked,
  submitAttempt,
  type AttemptEvaluationSummary,
  type AttemptQuestionGrade,
  type AttemptResult,
  type CompetencyKey,
  type EvaluationQuestion,
  type Grader,
  type LevelKey,
  type Recommendation,
  type RecommendationKind,
} from '@/services/evaluations';
import { isolateForeignRuns } from '@/services/mathRender';
import { teacherEntryAfterPress, teacherEntryOpen } from '@/services/teacherEntryOpen';
import { FillBlankInput, MatchingInput } from '@/components/QuestionInputs';
import type { TranslationKey } from '@/services/i18n';
import { palette } from '@/constants/colors';
import { CHAT_MAX_WIDTH } from '@/constants/layout';
import { toLatinDigits } from '@/services/latinDigits';
import { getClass } from '@/services/roster';
import { playUri } from '@/services/englishAudio';
import { isPaperQuestion } from '@/services/paperQuestion';
import { BackButton } from '@/components/ui/BackButton';

const ACCENT = palette.primary;

/** «12.50» and «12.5» are the same score; one card should not print both. */
function tidyPercent(p: string | number | null): string {
  if (p == null) return '—';
  const n = Number(p);
  return Number.isFinite(n) ? String(n) : String(p);
}
/** Solid fills carry white text: `hero` stays deep enough for that in dark mode. */
const ACCENT_FILL = palette.hero;

const LEVEL_KEY: Record<LevelKey, TranslationKey> = {
  beginner: 'levelBeginner',
  developing: 'levelDeveloping',
  proficient: 'levelProficient',
  advanced: 'levelAdvanced',
};
const LEVEL_COLOR: Record<LevelKey, string> = {
  beginner: palette.destructive,
  developing: palette.warning,
  proficient: palette.success,
  advanced: palette.success,
};
const COMPETENCY_ORDER: CompetencyKey[] = ['knowledge', 'understanding', 'application', 'critical_thinking'];
const COMPETENCY_KEY: Record<CompetencyKey, TranslationKey> = {
  knowledge: 'competencyKnowledge',
  understanding: 'competencyUnderstanding',
  application: 'competencyApplication',
  critical_thinking: 'competencyCriticalThinking',
};

type Response = Record<string, unknown>;


/**
 * The mark and comment as they sit in the boxes, before they're saved.
 * `saved` is the last value the server accepted — a rejected edit reverts to
 * it, so the box can never sit there showing a mark that was refused.
 */
type GradeDraft = { marks: string; note: string; saved: string; grader?: Grader };

/**
 * Only a teacher's own comment is loaded back into the comment box. A machine
 * grade's `rationaleAr` is the grader's sentence ("إجابة صحيحة"), and putting
 * that in the teacher's box would make them the author of a line they never
 * wrote the moment they saved anything else on that question.
 */
/**
 * A mark sitting in its box that the server has not accepted: a scan
 * proposal, or a typed mark whose box never lost focus. Compared as numbers
 * so «٥» against a saved "5" is not dirty.
 */
function isUnsavedMark(d: GradeDraft | undefined): boolean {
  if (!d || d.marks.trim() === '') return false;
  return d.saved === '' || Number(toLatinDigits(d.marks.trim())) !== Number(d.saved);
}

function gradeDrafts(rows: AttemptQuestionGrade[]): Record<string, GradeDraft> {
  return Object.fromEntries(
    rows.map(g => [
      g.questionId,
      {
        marks: String(Number(g.awardedMarks)),
        note: g.grader === 'teacher' ? g.rationaleAr ?? '' : '',
        saved: String(Number(g.awardedMarks)),
        grader: g.grader,
      },
    ]),
  );
}

export default function AnswerEntryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  const { id, studentId, classId } = useLocalSearchParams<{ id: string; studentId: string; classId?: string }>();
  // The next name on the roster this teacher came from. Marking thirty papers
  // used to mean back to the list after every one.
  const [nextStudent, setNextStudent] = useState<{ id: string; displayName: string } | null>(null);
  useEffect(() => {
    setNextStudent(null);
    if (!classId || !studentId) return;
    getClass(classId)
      .then(({ students }) => {
        const i = students.findIndex(s => s.id === studentId);
        const next = i >= 0 ? students[i + 1] : undefined;
        setNextStudent(next ? { id: next.id, displayName: next.displayName } : null);
      })
      .catch(() => {});
  }, [classId, studentId]);

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<EvaluationQuestion[]>([]);
  const [studentName, setStudentName] = useState('');
  const [evaluationTitle, setEvaluationTitle] = useState('');
  const [answers, setAnswers] = useState<Record<string, Response>>({});
  const [recordings, setRecordings] = useState<Record<string, string>>({});
  const [grades, setGrades] = useState<Record<string, GradeDraft>>({});
  const [comment, setComment] = useState('');
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [nextSteps, setNextSteps] = useState<Recommendation[]>([]);
  const [scope, setScope] = useState<AttemptEvaluationSummary | null>(null);
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(true);
  /** The link is live and this student has not started: nothing is created until the teacher says so. */
  const [notStarted, setNotStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const showToast = (msg: string) => { setToastMsg(msg); setToastVisible(true); };

  const loadPaper = async (paperId: string) => {
    const data = await getAttempt(paperId);
    setAttemptId(paperId);
    setQuestions(data.questions);
    setStudentName(data.student.displayName);
    setEvaluationTitle(lang === 'ar' ? data.evaluation.titleAr : data.evaluation.title);
    setScope(data.evaluation);
    setNextSteps(data.recommendations ?? []);
    setAnswers(Object.fromEntries(data.answers.map(a => [a.questionId, a.response])));
    setRecordings(Object.fromEntries(data.answers.flatMap(a => (a.audioUrl ? [[a.questionId, a.audioUrl]] : []))));
    setGrades(gradeDrafts(data.grades));
    setComment(data.attempt.teacherComment ?? '');
    setResult(data.result);
  };

  useEffect(() => {
    if (!id || !studentId) return;
    setNotStarted(false);
    setStudentName('');
    (async () => {
      try {
        // Read first, write only when it is safe to: see `teacherEntryOpen`.
        const [{ evaluation, questions: live }, attempts] = await Promise.all([getEvaluation(id), listAttempts(id)]);
        const plan = teacherEntryOpen({
          status: evaluation.status,
          shareCode: evaluation.shareCode,
          questions: live,
          attempts,
          studentId,
        });
        if (plan.kind === 'open') {
          await loadPaper(plan.attemptId);
        } else if (plan.kind === 'start') {
          await loadPaper((await startAttempt(id, studentId)).id);
        } else {
          setEvaluationTitle(lang === 'ar' ? evaluation.titleAr : evaluation.title);
          setNotStarted(true);
          // No paper yet, so no name from it: the teacher must see whose paper
          // they are about to start. The class roster has it.
          if (evaluation.classGroupId) {
            getClass(evaluation.classGroupId)
              .then(({ students }) => setStudentName(students.find(s => s.id === studentId)?.displayName ?? ''))
              .catch(() => {});
          }
        }
      } catch (err) {
        setError(t('attemptLoadFailed'));
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, studentId]);

  /** The teacher chose to type this student's paper in, knowing the link will then refuse them. */
  const onStartPaper = async () => {
    if (!id || !studentId || starting) return;
    setStarting(true);
    setError('');
    try {
      const started = await startAttemptChecked(id, studentId);
      if (teacherEntryAfterPress(started) === 'student_started') {
        // Their own paper, from the link: open it to read, as on any later
        // visit, and say why it is not the empty paper the teacher asked for.
        showToast(t('entryStudentJustStarted'));
      }
      await loadPaper(started.attempt.id);
      setNotStarted(false);
    } catch {
      setError(t('attemptLoadFailed'));
    } finally {
      setStarting(false);
    }
  };

  const setAnswer = useCallback((questionId: string, response: Response) => {
    setAnswers(prev => ({ ...prev, [questionId]: response }));
  }, []);

  const persist = useCallback((questionId: string, response: Response) => {
    if (!attemptId) return;
    saveAnswer(attemptId, questionId, response).catch(() => showToast(t('attemptLoadFailed')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  const setGradeField = useCallback((questionId: string, patch: Partial<GradeDraft>) => {
    setGrades(prev => {
      const current: GradeDraft = prev[questionId] ?? { marks: '', note: '', saved: '' };
      return { ...prev, [questionId]: { ...current, ...patch } };
    });
  }, []);

  /**
   * Saves on blur, not on every keystroke: a mark is one short field and a
   * half-typed "1" out of "12" is a mark the server would accept as real.
   */
  const commitGrade = useCallback(
    async (question: EvaluationQuestion, marks: string, note: string) => {
      if (!attemptId) return false;
      if (marks.trim() === '') return true;
      const max = Number(question.marks);
      const value = Number(toLatinDigits(marks.trim()));
      if (!Number.isFinite(value) || value < 0 || value > max) {
        showToast(t('markOutOfRange', String(max)));
        // Put the accepted mark back in the box. Leaving the refused one on
        // screen reads as saved once the toast fades.
        setGrades(prev => {
          const current = prev[question.id];
          return current ? { ...prev, [question.id]: { ...current, marks: current.saved } } : prev;
        });
        return false;
      }
      try {
        const res = await setQuestionGrade(attemptId, question.id, { awardedMarks: value, note });
        setGradeField(question.id, { grader: 'teacher', saved: String(value) });
        setResult(res.result);
        setNextSteps(res.recommendations ?? []);
        return true;
      } catch {
        showToast(t('markSaveFailed'));
        return false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attemptId, setGradeField],
  );

  /**
   * Fill the mark boxes from a photo of the paper.
   *
   * Nothing is saved here — the proposals go into the boxes and the teacher
   * confirms each one the way they would if they had typed it. That is the
   * point: a misread cannot become a mark without a person seeing the number.
   *
   * Questions the scan could not read are left **empty**, never zero, and the
   * teacher is told how many still need them.
   */
  const onScanMarks = useCallback(async () => {
    if (!attemptId || scanning) return;
    const image = await pickMarkSheetPhoto();
    if (!image) return;
    setScanning(true);
    setError('');
    try {
      const res = await scanMarks(attemptId, image);
      if (res.proposals.length === 0) {
        showToast(t('scanFoundNothing'));
        return;
      }
      setGrades(prev => {
        const next = { ...prev };
        for (const p of res.proposals) {
          const current: GradeDraft = next[p.questionId] ?? { marks: '', note: '', saved: '' };
          // `saved` is left alone deliberately: these are not saved yet, and
          // a rejected edit must still revert to the last accepted mark.
          next[p.questionId] = { ...current, marks: String(p.awardedMarks) };
        }
        return next;
      });
      showToast(
        res.skipped.length > 0
          ? t('scanFilledSome', String(res.proposals.length), String(res.skipped.length))
          : t('scanFilledAll', String(res.proposals.length)),
      );
    } catch (err) {
      // The API answers in English, and this screen is Arabic. Every failure
      // here carries a code precisely so the teacher is told what to do in
      // their own language instead of being shown the server's sentence —
      // which is what production did on the first real scan.
      const code = err instanceof EvaluationError ? err.code : '';
      setError(
        code === 'image_too_large' || code === 'payload_too_large'
          ? t('scanTooLarge')
          : code === 'live_mode_off'
            ? t('scanUnavailable')
            : code === 'user_quota_exceeded' || code === 'budget_exceeded'
              ? t('scanBudgetSpent')
              : t('scanFailed'),
      );
    } finally {
      setScanning(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId, scanning]);

  const commitComment = useCallback(
    async (value: string) => {
      if (!attemptId) return;
      try {
        await setTeacherComment(attemptId, value);
      } catch {
        showToast(t('commentSaveFailed'));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attemptId],
  );

  /**
   * Save every mark still only in its box — every scan proposal, or a box
   * that never lost focus. Submit re-reads marks from the server and «next»
   * leaves the screen, so either would drop them. False if one was refused.
   */
  const saveUnsavedMarks = async () => {
    for (const q of questions) {
      const d = grades[q.id];
      if (isUnsavedMark(d) && !(await commitGrade(q, d!.marks, d!.note))) return false;
    }
    return true;
  };

  const goToNextStudent = async () => {
    if (!nextStudent || submitting) return;
    if (!(await saveUnsavedMarks())) return;
    router.replace({
      pathname: '/evaluations/[id]/answers/[studentId]',
      params: { id: id as string, studentId: nextStudent.id, classId: classId ?? '' },
    });
  };

  const onSubmit = async () => {
    if (!attemptId || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      if (!(await saveUnsavedMarks())) return;
      await submitAttempt(attemptId);
      // Re-read rather than patching state from the response: submit returns
      // only the marks it produced, and the machine may have just replaced a
      // rationale on a question the teacher had already looked at.
      const data = await getAttempt(attemptId);
      setGrades(gradeDrafts(data.grades));
      setResult(data.result);
      setNextSteps(data.recommendations ?? []);
      // The result card is at the top of the page and the button is at the
      // bottom, so a successful submit changed nothing where the teacher was
      // looking — it read as a button that did nothing. Say so, then take them
      // to the thing that changed.
      showToast(t('attemptGradedToast'));
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } catch (err) {
      setError(t('attemptSubmitFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const resultText = useMemo(
    () => (result ? formatAttemptResultText(result, studentName, evaluationTitle, lang === 'ar') : ''),
    [result, studentName, evaluationTitle, lang],
  );

  const onCopy = async () => {
    await copyToClipboard(resultText);
    showToast(t('copiedToClipboard'));
  };
  const onShare = async () => {
    const outcome = await shareAsText(resultText, evaluationTitle || t('resultTitle'));
    const key = shareToastKey(outcome);
    if (key) showToast(t(key));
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
      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.header, { backgroundColor: ACCENT_FILL, paddingTop: insets.top + 12 }]}>
          <BackButton color="#fff" style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} />
          <Text style={[styles.headerTitle, { fontFamily: 'ReadexPro_700Bold', textAlign: align }]}>{studentName}</Text>
          <Text style={[styles.headerSub, { fontFamily: 'Almarai_400Regular', textAlign: align, color: 'rgba(255,255,255,0.95)' }]} numberOfLines={1}>
            {evaluationTitle}
          </Text>
        </View>

        {/* The teal header spans the window; the cards under it do not. Uncapped,
            a 1920px browser put each competency's name and its score 1,700px
            apart. */}
        <View style={{ width: '100%', maxWidth: CHAT_MAX_WIDTH, alignSelf: 'center' }}>
        {error ? (
          <View style={[styles.errorBox, { borderColor: colors.destructive, margin: 20, marginBottom: 0 }]}>
            <Ionicons name="alert-circle" size={20} color={colors.destructive} />
            <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', flex: 1, textAlign: align }}>
              {error}
            </Text>
          </View>
        ) : null}

        {result && (
          <ResultCard
            result={result}
            colors={colors}
            isRTL={isRTL}
            align={align}
            t={t}
            onCopy={onCopy}
            onShare={onShare}
          />
        )}

        {nextSteps.length > 0 && (
          <NextStepsCard
            recommendations={nextSteps}
            scope={scope}
            colors={colors}
            isRTL={isRTL}
            align={align}
            lang={lang}
            t={t}
          />
        )}

        {notStarted ? (
          <View style={{ padding: 20, gap: 12 }}>
            <View style={[styles.notStartedCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: align }}>
                {t('entryNotStartedTitle')}
              </Text>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 14, lineHeight: 22, textAlign: align }}>
                {t('entryNotStartedBody')}
              </Text>
            </View>
            <Pressable
              onPress={() => { void onStartPaper(); }}
              disabled={starting}
              accessibilityRole="button"
              style={[styles.submitBtn, { backgroundColor: 'transparent', borderWidth: 1, borderColor: ACCENT, opacity: starting ? 0.6 : 1 }]}
            >
              {starting ? (
                <ActivityIndicator color={ACCENT} size="small" />
              ) : (
                <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                  {t('entryStartPaperBtn')}
                </Text>
              )}
            </Pressable>
            {nextStudent ? (
              <Pressable
                onPress={() => { void goToNextStudent(); }}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.submitBtn,
                  { backgroundColor: ACCENT_FILL, opacity: pressed ? 0.7 : 1, flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6 },
                ]}
              >
                <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                  {t('nextStudentBtn', nextStudent.displayName)}
                </Text>
                <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color="#fff" />
              </Pressable>
            ) : null}
          </View>
        ) : (
        <>
        <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
          <Pressable
            onPress={onScanMarks}
            disabled={scanning}
            style={[styles.scanBtn, { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row', opacity: scanning ? 0.6 : 1 }]}
          >
            {scanning ? (
              <ActivityIndicator size="small" color={ACCENT} />
            ) : (
              <Ionicons name="camera-outline" size={20} color={ACCENT} />
            )}
            <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>
              {scanning ? t('scanReading') : t('scanMarksBtn')}
            </Text>
          </Pressable>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18, marginTop: 6, textAlign: align }}>
            {t('scanMarksHint')}
          </Text>
        </View>

        <View style={{ padding: 20, gap: 14 }}>
          {questions.map((q, i) => (
            <QuestionInput
              key={q.id}
              index={i}
              question={q}
              response={answers[q.id] ?? {}}
              recordingUrl={recordings[q.id]}
              onChange={r => setAnswer(q.id, r)}
              onCommit={r => persist(q.id, r)}
              grade={grades[q.id]}
              onGradeChange={patch => setGradeField(q.id, patch)}
              onGradeCommit={(marks, note) => commitGrade(q, marks, note)}
              colors={colors}
              isRTL={isRTL}
              align={align}
              t={t}
            />
          ))}
        </View>

        <View style={{ paddingHorizontal: 20, paddingBottom: 16 }}>
          <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, textAlign: align, marginBottom: 8 }}>
            {t('performanceCommentLabel')}
          </Text>
          <TextInput
            value={comment}
            onChangeText={setComment}
            onBlur={() => commitComment(comment)}
            placeholder={t('performanceCommentPlaceholder')}
            placeholderTextColor={colors.mutedForeground}
            multiline
            style={[styles.commentBox, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card, textAlign: align, fontFamily: 'Almarai_400Regular' }]}
          />
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          <Pressable
            onPress={onSubmit}
            disabled={submitting || questions.length === 0}
            style={[styles.submitBtn, { backgroundColor: ACCENT_FILL, opacity: submitting ? 0.7 : 1 }]}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                {t('submitAndGradeBtn')}
              </Text>
            )}
          </Pressable>
          {nextStudent ? (
            <Pressable
              onPress={() => { void goToNextStudent(); }}
              disabled={submitting}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.submitBtn,
                { marginTop: 10, backgroundColor: 'transparent', borderWidth: 1, borderColor: ACCENT, opacity: pressed ? 0.7 : 1, flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6 },
              ]}
            >
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                {t('nextStudentBtn', nextStudent.displayName)}
              </Text>
              <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color={ACCENT} />
            </Pressable>
          ) : null}
        </View>
        </>
        )}
        </View>
      </ScrollView>
      <Toast visible={toastVisible} message={toastMsg} onHide={() => setToastVisible(false)} />
    </View>
  );
}

function ResultCard({
  result, colors, isRTL, align, t, onCopy, onShare,
}: {
  result: AttemptResult;
  colors: ReturnType<typeof useColors>;
  isRTL: boolean;
  align: 'left' | 'right';
  t: (key: TranslationKey, ...args: any[]) => string;
  onCopy: () => void;
  onShare: () => void;
}) {
  const noMarks = Number(result.totalMarks) <= 0;
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
      <View style={[styles.resultCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.resultTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Text style={[{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 16 }]}>
            {t('resultTitle')}
          </Text>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 14, marginLeft: isRTL ? 0 : 'auto', marginRight: isRTL ? 'auto' : 0 }}>
            <Pressable onPress={onCopy} hitSlop={8} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="copy-outline" size={16} color={ACCENT} />
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>{t('iqraCopyMessage')}</Text>
            </Pressable>
            <Pressable onPress={onShare} hitSlop={8} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="share-outline" size={16} color={ACCENT} />
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>{t('exportShareText')}</Text>
            </Pressable>
          </View>
        </View>

        {noMarks ? (
          <Text style={[{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, marginTop: 10, textAlign: align }]}>
            {t('noGradedQuestionsYet')}
          </Text>
        ) : (
          <>
            <View style={[styles.levelRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {result.levelKey && (
                <View style={[styles.levelPill, { backgroundColor: LEVEL_COLOR[result.levelKey] + '20' }]}>
                  <Text style={{ color: LEVEL_COLOR[result.levelKey], fontFamily: 'ReadexPro_700Bold', fontSize: 14 }}>
                    {t(LEVEL_KEY[result.levelKey])}
                  </Text>
                </View>
              )}
              <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                {t('resultPercentLabel', tidyPercent(result.percent))}
              </Text>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24 }}>
                {result.earnedMarks} / {result.totalMarks}
              </Text>
            </View>
            {result.isProvisional && (
              <Text style={[{ color: palette.warning, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, marginTop: 8, textAlign: align }]}>
                {t('provisionalResultNote')}
              </Text>
            )}
            <View style={{ marginTop: 12, gap: 6 }}>
              {COMPETENCY_ORDER.map(key => {
                const c = result.competencyScores[key];
                const scored = !!c?.sufficient;
                const fill = Math.max(0, Math.min(100, Number(c?.percent) || 0));
                return (
                  <View key={key} style={[styles.competencyRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Text style={{ color: scored ? colors.foreground : colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, width: 130, textAlign: align }}>
                      {t(COMPETENCY_KEY[key])}
                    </Text>
                    {scored ? (
                      <>
                        <View style={[styles.competencyTrack, { backgroundColor: colors.border }]}>
                          <View style={[styles.competencyFill, { width: `${fill}%`, backgroundColor: ACCENT }]} />
                        </View>
                        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13, minWidth: 48, textAlign: isRTL ? 'left' : 'right' }}>
                          {t('resultPercentLabel', tidyPercent(c.percent))}
                        </Text>
                      </>
                    ) : (
                      <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, flex: 1, textAlign: align }}>
                        {t('insufficientEvidence')}
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const KIND_LABEL: Record<RecommendationKind, TranslationKey> = {
  review: 'recKindReview',
  practice: 'recKindPractice',
  activity: 'recKindActivity',
  reassess: 'recKindReassess',
};
const KIND_ICON: Record<RecommendationKind, keyof typeof Ionicons.glyphMap> = {
  review: 'refresh-outline',
  practice: 'create-outline',
  activity: 'bulb-outline',
  reassess: 'repeat-outline',
};

/**
 * What to teach next, from the marks just entered.
 *
 * The generator opens **scoped to this exam's grade and subject**, resolved
 * from the evaluation rather than left at the picker's first entry — a tool
 * that opens offering grade-1 material for a grade-10 gap is worse than one
 * that does not open at all. When the scope cannot be resolved the button is
 * not shown, rather than shown and wrong.
 */
function NextStepsCard({
  recommendations, scope, colors, isRTL, align, lang, t,
}: {
  recommendations: Recommendation[];
  scope: AttemptEvaluationSummary | null;
  colors: ReturnType<typeof useColors>;
  isRTL: boolean;
  align: 'left' | 'right';
  lang: string;
  t: (key: TranslationKey, ...args: any[]) => string;
}) {
  // Indices against the same bare picker lists the worksheet screen rebuilds —
  // see scopePickerParams: a grade-filtered list here would drift from the
  // receiver the day INVESTOR_MVP_CURRICULUM stops flattening the argument.
  const pickerParams = scope ? scopePickerParams(scope.gradeId, scope.subjectId) : null;
  const canGenerate = pickerParams !== null;

  const openWorksheet = (topic: string) => {
    router.push({
      pathname: '/ai-tools/worksheet',
      params: { topic, ...pickerParams },
    });
  };

  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
      <View style={[styles.resultCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 16, textAlign: align }}>
          {t('nextStepsTitle')}
        </Text>
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, marginTop: 4, textAlign: align }}>
          {t('nextStepsSubtitle')}
        </Text>

        <View style={{ marginTop: 12, gap: 12 }}>
          {recommendations.map(rec => {
            const title =
              (lang === 'ar' ? rec.payload.objectiveTitleAr : rec.payload.objectiveTitle) ||
              rec.payload.objectiveTitleAr ||
              rec.payload.objectiveTitle;
            return (
              <View key={rec.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name={KIND_ICON[rec.kind]} size={16} color={ACCENT} />
                  <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>
                    {t(KIND_LABEL[rec.kind])}
                  </Text>
                  <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21 }}>
                    {t('recEvidence', String(rec.payload.percent), String(rec.payload.marksLost))}
                  </Text>
                </View>
                <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
                  {title}
                </Text>
                {canGenerate && rec.kind !== 'reassess' && title ? (
                  <Pressable
                    onPress={() => openWorksheet(title)}
                    style={[styles.recBtn, { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row', alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}
                  >
                    <Ionicons name="document-text-outline" size={14} color={ACCENT} />
                    <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 12 }}>
                      {t('recBuildWorksheet')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function QuestionInput({
  index, question, response, recordingUrl, onChange, onCommit, grade, onGradeChange, onGradeCommit, colors, isRTL, align, t,
}: {
  index: number;
  question: EvaluationQuestion;
  response: Response;
  recordingUrl?: string;
  onChange: (r: Response) => void;
  onCommit: (r: Response) => void;
  grade: GradeDraft | undefined;
  onGradeChange: (patch: Partial<GradeDraft>) => void;
  onGradeCommit: (marks: string, note: string) => void;
  colors: ReturnType<typeof useColors>;
  isRTL: boolean;
  align: 'left' | 'right';
  t: (key: TranslationKey, ...args: any[]) => string;
}) {
  const body = question.body;

  return (
    <View style={[styles.qCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.qTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View style={[styles.qNum, { backgroundColor: ACCENT_FILL }]}>
          <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: 12 }}>{index + 1}</Text>
        </View>
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21 }}>
          {t('marksAbbrev', question.marks)}
        </Text>
      </View>

      {question.type === 'multiple_choice' && (
        <MultipleChoiceInput body={body} response={response} onChange={r => { onChange(r); onCommit(r); }} colors={colors} isRTL={isRTL} align={align} />
      )}
      {question.type === 'true_false' && (
        <TrueFalseInput body={body} response={response} onChange={r => { onChange(r); onCommit(r); }} colors={colors} isRTL={isRTL} align={align} t={t} />
      )}
      {question.type === 'matching' && (
        <MatchingInput body={body} response={response} onChange={r => { onChange(r); onCommit(r); }} colors={colors} isRTL={isRTL} align={align} t={t} />
      )}
      {question.type === 'fill_blank' && (
        <FillBlankInput body={body} response={response} onChange={onChange} onCommit={onCommit} colors={colors} align={align} t={t} />
      )}
      {/* A dictation transcribed off paper. Both modes reuse the inputs already
          here, because #602 chose the response shapes ({optionIds} and {text})
          to be the ones these two already produce — the choice column is the
          spellings the child was shown, and write mode is a word to type in. */}
      {question.type === 'dictation' && (
        body['mode'] === 'choice' ? (
          <MultipleChoiceInput body={body} response={response} onChange={r => { onChange(r); onCommit(r); }} colors={colors} isRTL={isRTL} align={align} />
        ) : (
          <OpenTextInput body={body} response={response} onChange={onChange} onCommit={onCommit} colors={colors} align={align} t={t} />
        )
      )}
      {question.type === 'read_aloud' && (
        <ReadAloudReview body={body} response={response} recordingUrl={recordingUrl} colors={colors} isRTL={isRTL} align={align} t={t} />
      )}
      {isPaperQuestion(question) ? (
        // A paper exam holds no question text and no answer to transcribe —
        // the paper has both. Only the mark and the comment below apply.
        <Text style={[styles.qText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
          {t('paperQuestionOnSheet')}
        </Text>
      ) : (
        (question.type === 'short_answer' || question.type === 'open_ended' || question.type === 'problem_solving' || question.type === 'practical_task') && (
          <OpenTextInput body={body} response={response} onChange={onChange} onCommit={onCommit} colors={colors} align={align} t={t} />
        )
      )}

      <GradeRow
        question={question}
        grade={grade}
        onChange={onGradeChange}
        onCommit={onGradeCommit}
        colors={colors}
        isRTL={isRTL}
        align={align}
        t={t}
      />
    </View>
  );
}

/**
 * The mark and the comment for one answer.
 *
 * The badge says who produced the mark and is read from the server's `grader`,
 * never inferred from whether the box has a value — an automatic mark and a
 * teacher's mark look identical once they are both numbers in a box, and the
 * difference is the whole reason the override trail exists.
 */
function GradeRow({
  question, grade, onChange, onCommit, colors, isRTL, align, t,
}: {
  question: EvaluationQuestion;
  grade: GradeDraft | undefined;
  onChange: (patch: Partial<GradeDraft>) => void;
  onCommit: (marks: string, note: string) => void;
  colors: ReturnType<typeof useColors>;
  isRTL: boolean;
  align: 'left' | 'right';
  t: (key: TranslationKey, ...args: any[]) => string;
}) {
  const marks = grade?.marks ?? '';
  const note = grade?.note ?? '';
  const byTeacher = grade?.grader === 'teacher';
  const unsaved = isUnsavedMark(grade);

  return (
    <View style={[styles.gradeRow, { borderTopColor: colors.border }]}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>
          {t('markLabel')}
        </Text>
        <TextInput
          value={marks}
          onChangeText={v => onChange({ marks: v })}
          onBlur={() => onCommit(marks, note)}
          keyboardType="decimal-pad"
          style={[styles.markInput, { color: colors.foreground, borderColor: unsaved ? colors.warning : colors.border, borderWidth: unsaved ? 2 : 1, backgroundColor: colors.background }]}
        />
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21 }}>
          {t('markOutOf', question.marks)}
        </Text>
        {grade?.grader ? (
          <Text style={{ color: byTeacher ? ACCENT : colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18, marginLeft: isRTL ? 0 : 'auto', marginRight: isRTL ? 'auto' : 0 }}>
            {t(byTeacher ? 'markedByTeacher' : 'markedAutomatically')}
          </Text>
        ) : null}
      </View>
      <TextInput
        value={note}
        onChangeText={v => onChange({ note: v })}
        onBlur={() => onCommit(marks, note)}
        placeholder={t('answerCommentPlaceholder')}
        placeholderTextColor={colors.mutedForeground}
        multiline
        style={[styles.noteInput, { color: colors.foreground, borderColor: colors.border, textAlign: align, fontFamily: 'Almarai_400Regular' }]}
      />
    </View>
  );
}

function MultipleChoiceInput({
  body, response, onChange, colors, isRTL, align,
}: {
  body: Record<string, unknown>; response: Response; onChange: (r: Response) => void;
  colors: ReturnType<typeof useColors>; isRTL: boolean; align: 'left' | 'right';
}) {
  const stem = (body['stem'] as string) ?? '';
  const options = Array.isArray(body['options']) ? (body['options'] as { id: string; text: string }[]) : [];
  const multi = body['multiSelect'] === true;
  const picked = new Set(Array.isArray(response['optionIds']) ? (response['optionIds'] as string[]) : []);

  const toggle = (id: string) => {
    if (multi) {
      const next = new Set(picked);
      next.has(id) ? next.delete(id) : next.add(id);
      onChange({ optionIds: [...next] });
    } else {
      onChange({ optionIds: [id] });
    }
  };

  return (
    <View>
      <Text style={[
          styles.qText,
          {
            color: colors.foreground,
            fontFamily: 'Almarai_400Regular',
            textAlign: align,
            writingDirection: align === 'right' ? 'rtl' : 'ltr',
            marginBottom: 10,
          },
        ]}>{isolateForeignRuns(stem)}</Text>
      <View style={{ gap: 8 }}>
        {options.map(o => {
          const selected = picked.has(o.id);
          return (
            <Pressable
              key={o.id}
              onPress={() => toggle(o.id)}
              style={[styles.optRow, { borderColor: selected ? ACCENT : colors.controlBorder, backgroundColor: selected ? palette.selected : 'transparent', flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons name={selected ? (multi ? 'checkbox' : 'radio-button-on') : (multi ? 'square-outline' : 'radio-button-off')} size={20} color={selected ? ACCENT : colors.mutedForeground} />
              <Text
                style={{
                  color: colors.foreground,
                  fontFamily: 'Almarai_400Regular',
                  fontSize: TYPE.body, lineHeight: 24,
                  flex: 1,
                  textAlign: align,
                  writingDirection: align === 'right' ? 'rtl' : 'ltr',
                }}
              >
                {isolateForeignRuns(o.text)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TrueFalseInput({
  body, response, onChange, colors, isRTL, align, t,
}: {
  body: Record<string, unknown>; response: Response; onChange: (r: Response) => void;
  colors: ReturnType<typeof useColors>; isRTL: boolean; align: 'left' | 'right'; t: (key: TranslationKey) => string;
}) {
  const statement = (body['statement'] as string) ?? '';
  const value = typeof response['value'] === 'boolean' ? (response['value'] as boolean) : null;

  return (
    <View>
      <Text style={[
          styles.qText,
          {
            color: colors.foreground,
            fontFamily: 'Almarai_400Regular',
            textAlign: align,
            writingDirection: align === 'right' ? 'rtl' : 'ltr',
            marginBottom: 10,
          },
        ]}>{isolateForeignRuns(statement)}</Text>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10 }}>
        {[{ v: true, key: 'trueLabel' as TranslationKey }, { v: false, key: 'falseLabel' as TranslationKey }].map(opt => {
          const selected = value === opt.v;
          return (
            <Pressable
              key={String(opt.v)}
              onPress={() => onChange({ value: opt.v })}
              style={[styles.tfBtn, { borderColor: selected ? ACCENT : colors.controlBorder, backgroundColor: selected ? ACCENT : 'transparent' }]}
            >
              <Text style={{ color: selected ? palette.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 14 }}>{t(opt.key)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * A read-aloud answer, for marking. The automatic mark is how many of the
 * passage's words the transcriber heard, so the teacher gets the passage,
 * what was heard, and the child's own voice to check it against. Read-only:
 * the recording is the answer, and only the student can make one.
 */
function ReadAloudReview({
  body, response, recordingUrl, colors, isRTL, align, t,
}: {
  body: Record<string, unknown>; response: Response; recordingUrl?: string;
  colors: ReturnType<typeof useColors>; isRTL: boolean; align: 'left' | 'right'; t: (key: TranslationKey) => string;
}) {
  const passage = typeof body['passage'] === 'string' ? body['passage'] : '';
  const transcript = typeof response['transcript'] === 'string' ? response['transcript'].trim() : '';
  const recorded = typeof response['audioKey'] === 'string' && response['audioKey'].length > 0;
  const textStyle = { fontFamily: 'Almarai_400Regular', textAlign: align, writingDirection: align === 'right' ? 'rtl' : 'ltr' } as const;

  return (
    <View style={{ gap: 8 }}>
      <Text style={[styles.qText, textStyle, { color: colors.foreground }]}>{isolateForeignRuns(passage)}</Text>
      {!recorded ? (
        <Text style={[textStyle, { color: colors.mutedForeground, fontSize: 13 }]}>{t('readAloudNoRecording')}</Text>
      ) : (
        <>
          <Text style={[textStyle, { color: colors.mutedForeground, fontSize: 13 }]}>
            {t('readAloudHeard')} {transcript ? isolateForeignRuns(transcript) : '—'}
          </Text>
          {recordingUrl ? (
            <Pressable
              onPress={() => { void playUri(recordingUrl); }}
              accessibilityRole="button"
              style={[styles.scanBtn, { paddingHorizontal: 16, borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row', alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}
            >
              <Ionicons name="play-circle-outline" size={20} color={ACCENT} />
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>{t('readAloudListen')}</Text>
            </Pressable>
          ) : (
            <Text style={[textStyle, { color: colors.mutedForeground, fontSize: 12 }]}>{t('readAloudRecordingUnavailable')}</Text>
          )}
        </>
      )}
    </View>
  );
}

function OpenTextInput({
  body, response, onChange, onCommit, colors, align, t,
}: {
  body: Record<string, unknown>; response: Response; onChange: (r: Response) => void; onCommit: (r: Response) => void;
  colors: ReturnType<typeof useColors>; align: 'left' | 'right'; t: (key: TranslationKey) => string;
}) {
  const prompt = (body['prompt'] as string) ?? '';
  const text = typeof response['text'] === 'string' ? (response['text'] as string) : '';

  return (
    <View>
      <Text style={[
          styles.qText,
          {
            color: colors.foreground,
            fontFamily: 'Almarai_400Regular',
            textAlign: align,
            writingDirection: align === 'right' ? 'rtl' : 'ltr',
            marginBottom: 10,
          },
        ]}>{isolateForeignRuns(prompt)}</Text>
      <TextInput
        value={text}
        onChangeText={v => onChange({ text: v })}
        onBlur={() => onCommit({ text })}
        placeholder={t('openAnswerPlaceholder')}
        placeholderTextColor={colors.mutedForeground}
        multiline
        style={[styles.textArea, { color: colors.foreground, borderColor: colors.border, textAlign: align }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 20, paddingBottom: 14, gap: 8 },
  headerTitle: { fontSize: 22, color: '#fff' },
  headerSub: { fontSize: TYPE.body, lineHeight: 24 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
  resultCard: { borderWidth: 1, borderRadius: 14, padding: 16 },
  resultTop: { alignItems: 'center' },
  levelRow: { alignItems: 'center', gap: 12, marginTop: 12 },
  levelPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  competencyRow: { alignItems: 'center', gap: 10 },
  competencyTrack: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  competencyFill: { height: 8, borderRadius: 4 },
  qCard: { borderWidth: 1, borderRadius: 12, padding: 14 },
  qTop: { alignItems: 'center', gap: 8, marginBottom: 10 },
  scanBtn: { alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingVertical: 12 },
  recBtn: { alignSelf: 'flex-start', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  gradeRow: { borderTopWidth: 1, marginTop: 12, paddingTop: 10, gap: 8 },
  markInput: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, minWidth: 64, textAlign: 'center', fontSize: 14 },
  noteInput: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, minHeight: 44, fontSize: TYPE.body },
  commentBox: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 76, fontSize: TYPE.body },
  qNum: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  qText: { fontSize: TYPE.body, lineHeight: 24 },
  optRow: { alignItems: 'center', gap: 10, borderWidth: 1.5, borderRadius: 10, padding: 12 },
  tfBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderRadius: 10, paddingVertical: 12 },
  matchRow: { alignItems: 'center', gap: 8 },
  matchPicker: { alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, minWidth: 120, justifyContent: 'space-between' },
  matchOptions: { borderWidth: 1, borderRadius: 8, marginTop: 4, overflow: 'hidden' },
  textInput: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  textArea: { borderWidth: 1, borderRadius: 8, padding: 12, fontSize: 14, minHeight: 80, textAlignVertical: 'top' },
  submitBtn: { alignItems: 'center', justifyContent: 'center', paddingVertical: 15, borderRadius: 10, marginTop: 4 },
  notStartedCard: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 8 },
});
