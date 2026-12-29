/**
 * Lesson Flow Engine
 * Generates a complete, coherent lesson journey in one tap:
 * Objectives → Warm-up → Activity → Guided Practice → Worksheet → Exit Ticket
 */

import { TYPE } from '@/constants/theme';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { getT } from '@/services/i18n';
import { contentLang, topicInLang } from '@/services/contentLanguage';
import { remoteAIService as aiService } from '@/services/ai/RemoteAIService';
import { groundingRequestFields, resolveGeneratorGrounding } from '@/services/kbContext';
import { isolateForeignRuns } from '@/services/mathRender';
import {
  ActivityOutput,
  AIRequest,
  LessonFlowOutput,
  LessonPlanOutput,
  QuizOutput,
  WorksheetOutput } from '@/services/ai/AIService';
import {
  runLessonFlowFrom,
  LessonFlowStepError,
  type LessonFlowPrior,
  type StepKey } from '@/services/ai/lessonFlowRunner';
import { getPickerGrades, getPickerSubjects } from '@/services/curriculumData';
import { groundedSubjectConflict, scopeWithoutCurriculum, scopeFromParams, topicForScope, subjectPickerLabels } from '@/services/lessonPrep';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { TopicSelector } from '@/components/ui/TopicSelector';
import { StrandedSelectionNote } from '@/components/ui/StrandedSelectionNote';
import { DrawnFigure } from '@/components/ui/QuestionVisual';
import { Button } from '@/components/ui/Button';
import { IconTile } from '@/components/ui/IconTile';
import { conceptOf } from '@/constants/icons';
import { FLOW_STEP, flowStepColor } from '@/constants/lessonFlowSteps';
import { readableOn } from '@/services/readableColor';
import { saveItem, updateItem } from '@/services/workspace';
import { MaterialClassField } from '@/components/ui/MaterialClassField';
import { Toast } from '@/components/ui/Toast';
import { AiSourceBadge } from '@/components/ui/AiSourceBadge';
import { FeedbackWidget } from '@/components/ui/FeedbackWidget';
import { buildLessonFlowHTML, exportAsPDF } from '@/services/share';
import { failedStepHint, lessonFlowFailure } from '@/services/lessonFlowError';
import { bookFigureRefsForLesson } from '@/services/bookFigureUri';
import { goBack } from '@/services/navigation';
import { palette } from '@/constants/colors';
import { useWideScope } from '@/hooks/useWideScope';
import { usePickedLesson } from '@/hooks/usePickedLesson';
import { carriedLessonTopic } from '@/services/pickedLesson';
import { scopeLabel, type ScopeSelection } from '@/services/scopeSelection';
import { buildScopeRequest, scopeFormState, type ScopeRequest } from '@/services/wideScopeRequest';

// ─── Constants ────────────────────────────────────────────────────────────────

const ACCENT = palette.primary;
/** Solid fills carry white text: `hero` stays deep enough for that in dark mode. */
const ACCENT_FILL = palette.hero;
const NAVY = '#1E1B5E';
const DURATION_VALUES = [45, 60, 90];

type Phase = 'form' | 'building' | 'done';
// StepKey is imported from lessonFlowRunner
type StepStatus = 'pending' | 'loading' | 'done' | 'error';

interface StepState {
  objectives: StepStatus;
  warmup: StepStatus;
  activity: StepStatus;
  guided: StepStatus;
  worksheet: StepStatus;
  exitTicket: StepStatus;
}

const INITIAL_STEP_STATE: StepState = {
  objectives: 'pending',
  warmup: 'pending',
  activity: 'pending',
  guided: 'pending',
  worksheet: 'pending',
  exitTicket: 'pending',
};

// ─── Main Component ───────────────────────────────────────────────────────────

export default function LessonFlowScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang: uiLang } = useLanguage();
  const scrollRef = useRef<ScrollView>(null);
  const params = useLocalSearchParams<{
    topic?: string; gradeIdx?: string; subjectIdx?: string;
    // A saved wide flow's scope (`scopeFormState`), restored by «تعديل».
    scope?: string;
    // The lesson itself (a lesson page, the lesson bar, a saved flow) — `usePickedLesson`.
    lessonId?: string;
  }>();

  const grades = getPickerGrades();
  const subjects = getPickerSubjects();

  // Form state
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
  // The picked subject's material language — English is taught in English.
  // The form is gone once building starts, so this cannot move under a flow.
  const lang = contentLang(subjects[subjectIdx].id, uiLang);
  const wideScope = useWideScope(params, { gradeId: grades[gradeIdx]?.id ?? '', subjectId: subjects[subjectIdx]?.id ?? '' });
  const [topic, setTopic] = useState(() => {
    const routed = topicForScope(params, uiLang, teacherScope.defaultScope, teacherScope);
    // A reopened wide flow's topic is its scope's label, saved in the material's
    // own language: restating it would look it up as a lesson title.
    if (wideScope.isWide) return routed;
    const initialLang = contentLang(subjects[initialScope.subjectIdx].id, uiLang);
    return (routed.trim() && carriedLessonTopic(params.lessonId, initialLang)) || topicInLang(
      routed, uiLang, initialLang,
      { gradeId: grades[initialScope.gradeIdx].id, subjectId: subjects[initialScope.subjectIdx].id },
    );
  });
  const kbScope = { gradeId: grades[gradeIdx]?.id ?? '', subjectId: subjects[subjectIdx]?.id ?? '' };
  const pickedLesson = usePickedLesson(params.lessonId, topic, kbScope);
  /** Grounded once on the picked lesson when there is one — every request field and the figures come from it. */
  const groundTopic = (text: string) =>
    resolveGeneratorGrounding(text, lang === 'ar' ? 'ar' : 'en', { scope: kbScope, lessonId: pickedLesson.lessonId });
  const [durationIdx, setDurationIdx] = useState(0);
  /** The unit / semester / book the flow on screen was built for; null for a lesson flow. Save records it. */
  const [wideFrozen, setWideFrozen] = useState<ScopeSelection | null>(null);
  /**
   * The wide fields every step is built from, and the scope's label in the material's
   * language, held for a Retry (state would be stale inside `executeFlow`). The label is
   * derived from the scope, not read from the saved topic: a flow reopened after the
   * interface language changed would otherwise print the other language's label.
   */
  const wideRef = useRef<{ request: ScopeRequest; label: string } | null>(null);

  // Generation state
  const [phase, setPhase] = useState<Phase>('form');
  const [stepStatus, setStepStatus] = useState<StepState>(INITIAL_STEP_STATE);
  const [error, setError] = useState('');
  const [failedStep, setFailedStep] = useState<StepKey | null>(null);
  /** False when a second try cannot help (no question bank for the subject): the banner then offers no Retry. */
  const [retryable, setRetryable] = useState(true);

  // Holds the raw LessonPlanOutput across steps so guided-practice can reuse it on retry
  const planRef = React.useRef<LessonPlanOutput | null>(null);

  // Result state (built incrementally)
  const [objectives, setObjectives] = useState<string[] | null>(null);
  const [warmup, setWarmup] = useState<ActivityOutput | null>(null);
  const [activity, setActivity] = useState<ActivityOutput | null>(null);
  const [guidedPractice, setGuidedPractice] = useState<string | null>(null);
  const [worksheet, setWorksheet] = useState<WorksheetOutput | null>(null);
  const [exitTicket, setExitTicket] = useState<QuizOutput | null>(null);

  // Collapsed card state
  const [collapsed, setCollapsed] = useState<Record<StepKey, boolean>>({
    objectives: false,
    warmup: false,
    activity: false,
    guided: false,
    worksheet: false,
    exitTicket: false,
  });

  // Action state
  const [loadingPDF, setLoadingPDF] = useState(false);
  const [savedId, setSavedId] = useState<string | undefined>();
  const [saveLabel, setSaveLabel] = useState<'save' | 'saved' | 'updated'>('save');
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);

  const gradeNames = grades.map(g => uiLang === 'ar' ? g.nameAr : g.name);
  const contentT = getT(lang);
  const durationLabels = DURATION_VALUES.map(d => `${d} ${t('min')}`);

  const showToast = (msg: string) => { setToastMsg(msg); setToastVisible(true); };

  const setStep = (key: StepKey, status: StepStatus) =>
    setStepStatus(prev => ({ ...prev, [key]: status }));

  // ── Build flow ──────────────────────────────────────────────────────────────

  const handleBuild = async () => {
    if (!topic.trim()) return;
    // A topic that grounds to another subject's lesson cannot make an honest
    // flow — the KB serves that lesson's own content while the header claims
    // the picked subject. Refuse and name the real subject instead.
    const scope = scopeWithoutCurriculum(grades[gradeIdx].id, subjects[subjectIdx].id, uiLang);
    if (scope) { setError(t('scopeNoCurriculum', scope.grade, scope.subject)); return; }
    // A wide scope's topic is a label («الفصل الأول كاملًا»), not a lesson: the
    // subject-conflict check reads a lesson, so it applies to a single lesson
    // only. A wide scope that cannot be grounded is refused, never built mislabeled.
    const wideSel = wideScope.isWide ? wideScope.scopeSel! : null;
    const wide = wideSel ? buildScopeRequest(wideSel, lang) : null;
    if (wideSel && !wide) { setError(t('wideScopeUngrounded')); return; }
    if (!wide) {
      const conflict = groundedSubjectConflict(topic.trim(), lang, subjects[subjectIdx].id, grades[gradeIdx].id);
      if (conflict) { setError(t('subjectTopicMismatch', uiLang === 'ar' ? conflict.nameAr : conflict.name)); return; }
    }
    // Frozen for the whole flow: a Retry runs from the same request.
    wideRef.current = wide && wideSel ? { request: wide, label: scopeLabel(wideSel, lang) } : null;
    setWideFrozen(wideSel);
    // The form is gone from here on; Save and the PDF read `topic`.
    if (wideSel) setTopic(scopeLabel(wideSel, lang));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setPhase('building');
    setError('');
    setFailedStep(null);
    setRetryable(true);
    setStepStatus(INITIAL_STEP_STATE);
    setObjectives(null); setWarmup(null); setActivity(null);
    setGuidedPractice(null); setWorksheet(null); setExitTicket(null);
    planRef.current = null;
    await executeFlow('objectives', {});
  };

  const handleRetry = () => {
    if (!failedStep) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setError('');
    setStep(failedStep, 'pending');
    setFailedStep(null);
    setRetryable(true);
    const prior: LessonFlowPrior = {
      plan: planRef.current ?? undefined,
      objectives: objectives ?? undefined,
      warmup: warmup ?? undefined,
      activity: activity ?? undefined,
      guidedPractice: guidedPractice ?? undefined,
      worksheet: worksheet ?? undefined,
      exitTicket: exitTicket ?? undefined,
    };
    executeFlow(failedStep, prior);
  };

  const executeFlow = async (startKey: StepKey, prior: LessonFlowPrior) => {
    const grade = grades[gradeIdx]?.name ?? '';
    const subject = subjects[subjectIdx]?.name ?? '';
    const language = (lang === 'ar' ? 'arabic' : 'english') as 'arabic' | 'english';
    const duration = DURATION_VALUES[durationIdx];

    try {
      const wide = wideRef.current;
      let req: AIRequest;
      if (wide) {
        // A unit / semester / book flow is built from the scope's ids. Its topic
        // is a label and the lookups below are unscoped: a unit title grounds to
        // some lesson, possibly another grade's. The runner keeps the two
        // question steps off any slot plan (`questionStepFields`).
        req = { grade, subject, topic: wide.label, language, duration, ...wide.request.fields };
      } else {
        req = {
          grade, subject, topic, language, duration,
          ...groundingRequestFields(groundTopic(topic)),
          // Every step of the flow is built from the lesson alone, so each one
          // can be served from — and fill — the shared pool.
          contextSource: 'curriculum' as const,
        };
      }

      await runLessonFlowFrom(startKey, req, aiService, prior, {
        onStepStart: (key) => setStep(key, 'loading'),
        onStepDone: (key, partial) => {
          if (partial.plan) planRef.current = partial.plan as LessonPlanOutput;
          if (partial.objectives) setObjectives(partial.objectives);
          if (partial.warmup) setWarmup(partial.warmup);
          if (partial.activity) setActivity(partial.activity);
          if (partial.guidedPractice) setGuidedPractice(partial.guidedPractice);
          if (partial.worksheet) setWorksheet(partial.worksheet);
          if (partial.exitTicket) setExitTicket(partial.exitTicket);
          setStep(key, 'done');
          setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
        },
        onScroll: () => scrollRef.current?.scrollToEnd({ animated: true }),
      });

      setPhase('done');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 200);
    } catch (err: unknown) {
      if (err instanceof LessonFlowStepError) {
        setStep(err.stepKey, 'error');
        setFailedStep(err.stepKey);
      }
      const failure = lessonFlowFailure(err, t);
      setError(failure.message);
      setRetryable(failure.retryable);
      // Stay on 'building' phase — completed steps remain visible
    }
  };

  // ── Save ────────────────────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!objectives || !warmup || !activity || !guidedPractice || !worksheet || !exitTicket) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const grade = grades[gradeIdx]?.name ?? '';
    const subject = subjects[subjectIdx]?.name ?? '';
    const duration = DURATION_VALUES[durationIdx];

    const flow: LessonFlowOutput = {
      topic,
      grade,
      subject,
      duration,
      objectives,
      warmup,
      activity,
      guidedPractice,
      worksheet,
      exitTicket,
    };

    // A wide flow is a revision session, not one lesson's path.
    const title = wideFrozen
      ? (lang === 'ar' ? `مسار مراجعة: ${topic}` : `Revision Flow: ${topic}`)
      : lang === 'ar'
        ? `مسار درس: ${topic}`
        : `Lesson Flow: ${topic}`;

    if (savedId) {
      // TODO: updateItem is imported from workspace when needed
      showToast(t('updatedSuccess'));
      setSaveLabel('updated');
    } else {
      const newMat = await saveItem({
        title,
        type: 'flow',
        grade,
        subject,
        topic,
        language: lang === 'ar' ? 'ar' : 'en',
        content: JSON.stringify(flow),
        formState: {
          grade, subject, topic, language: lang === 'ar' ? 'arabic' : 'english', duration,
          // A wide flow reopens on its scope. Its label grounds to no lesson (or to
          // another grade's), so «تعديل» could not recover the pickers from it:
          // their positions are saved with the scope. A lesson flow saves what it
          // always did, plus the lesson it was built from, so the save is filed under
          // that lesson and not whichever its title finds. With `scope` present,
          // `withLessonId` stamps no lesson id.
          ...(wideFrozen
            ? { gradeIdx, subjectIdx, ...scopeFormState(wideFrozen, 'balanced') }
            : pickedLesson.lessonId ? { lessonId: pickedLesson.lessonId } : {}),
        },
      });
      setSavedId(newMat.id);
      setSaveLabel('saved');
      showToast(t('savedSuccess'));
    }
  };


  // ── Export PDF ──────────────────────────────────────────────────────────────

  const handleExportPDF = async () => {
    if (!objectives || !warmup || !activity || !guidedPractice || !worksheet || !exitTicket) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLoadingPDF(true);
    try {
      const grade = grades[gradeIdx]?.name ?? '';
      const subject = subjects[subjectIdx]?.name ?? '';
      const duration = DURATION_VALUES[durationIdx];
      const flow: LessonFlowOutput = {
        topic, grade, subject, duration,
        objectives, warmup, activity, guidedPractice, worksheet, exitTicket,
      };
      const html = buildLessonFlowHTML(
        flow,
        lang === 'ar',
        // A wide flow has no single lesson, so no figure appendix: its label
        // would ground (unscoped) to some lesson, possibly another grade's.
        wideFrozen
          ? []
          : bookFigureRefsForLesson(
            groundTopic(topic.trim()).lesson?.id,
            lang === 'ar',
          ),
        { revision: wideFrozen !== null },
      );
      await exportAsPDF(html, `lesson-flow-${topic}`);
    } catch {
      showToast(t('generationFailed'));
    } finally {
      setLoadingPDF(false);
    }
  };

  // ── Launch Classroom ────────────────────────────────────────────────────────

  const handleLaunchClassroom = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: '/ai-tools/classroom',
      params: {
        topic,
        gradeIdx: String(gradeIdx),
        subjectIdx: String(subjectIdx),
      },
    } as any);
  };

  // ── Rendering ───────────────────────────────────────────────────────────────

  const topPad = insets.top + (insets.top === 0 ? 16 : 0);

  // Icon and colour per step come from constants/lessonFlowSteps.ts (the viewer in workspace/view.tsx reads the same table).
  const STEPS: Array<{ key: StepKey; labelKey: string; icon: keyof typeof Ionicons.glyphMap; color: string }> = [
    { key: 'objectives', labelKey: 'lessonFlowStepObjectives', icon: FLOW_STEP.objectives.icon, color: flowStepColor('objectives', palette.foreground) },
    { key: 'warmup',     labelKey: 'lessonFlowStepWarmup',     icon: FLOW_STEP.warmup.icon,     color: flowStepColor('warmup', palette.foreground) },
    { key: 'activity',   labelKey: 'lessonFlowStepActivity',   icon: FLOW_STEP.activity.icon,   color: flowStepColor('activity', palette.foreground) },
    { key: 'guided',     labelKey: 'lessonFlowStepGuided',     icon: FLOW_STEP.guided.icon,     color: flowStepColor('guided', palette.foreground) },
    { key: 'worksheet',  labelKey: 'lessonFlowStepWorksheet',  icon: FLOW_STEP.worksheet.icon,  color: flowStepColor('worksheet', palette.foreground) },
    { key: 'exitTicket', labelKey: 'lessonFlowStepExitTicket', icon: FLOW_STEP.exitTicket.icon, color: flowStepColor('exitTicket', palette.foreground) },
  ];

  const isDone = phase === 'done';
  const isBuilding = phase === 'building';

  const completedCount = Object.values(stepStatus).filter(s => s === 'done').length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Header ── */}
        <View style={[styles.header, { paddingTop: topPad + 8, backgroundColor: NAVY, borderBottomColor: NAVY }]}>
          <View style={[styles.headerRow, isRTL && { flexDirection: 'row-reverse' }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('back')}
              onPress={() => goBack()}
              style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.6 : 1 }]}
              hitSlop={12}
            >
              <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color="#fff" />
            </Pressable>
            <IconTile icon={conceptOf('lesson-flow').icon} glyph={conceptOf('lesson-flow').glyph} color={conceptOf('lesson-flow').color} size={36} tone="onBand" />
            <View style={{ flex: 1 }}>
              <View style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }]}>
                <Text style={[styles.headerTitle, { color: '#fff', fontFamily: 'ReadexPro_700Bold', textAlign: isRTL ? 'right' : 'left' }]}>
                  {t('toolLessonFlowTitle')}
                </Text>
                <View style={{ backgroundColor: ACCENT_FILL, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}>
                  <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: 9 }}>NEW</Text>
                </View>
              </View>
              <Text style={[styles.headerSub, { color: 'rgba(255,255,255,0.8)', fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
                {t('toolLessonFlowSub')}
              </Text>
              <AiSourceBadge onDark isRTL={isRTL} />
            </View>
          </View>

          {/* Progress bar shown while building */}
          {(isBuilding || isDone) && (
            <View style={styles.progressContainer}>
              <View style={[styles.progressBg, { backgroundColor: '#1E3A5F' }]}>
                <View style={[styles.progressFill, {
                  width: `${(completedCount / 6) * 100}%`,
                  backgroundColor: ACCENT_FILL,
                }]} />
              </View>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4, marginTop: 6 }}>
                {isDone ? <Ionicons name="checkmark-circle" size={14} color="rgba(255,255,255,0.8)" /> : null}
                <Text style={{ color: 'rgba(255,255,255,0.8)', fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18, textAlign: isRTL ? 'right' : 'left' }}>
                  {isDone
                    ? (uiLang === 'ar' ? 'جاهز' : 'Ready')
                    : `${uiLang === 'ar' ? 'خطوة' : 'Step'} ${completedCount + 1} ${uiLang === 'ar' ? 'من' : 'of'} 6`}
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* ── Form ── */}
        {phase === 'form' && (
          <View style={styles.formSection}>
            {/* Topic */}
            <Text style={[styles.label, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: isRTL ? 'right' : 'left' }]}>
              {uiLang === 'ar' ? 'موضوع الدرس' : 'Lesson Topic'}
            </Text>
            <TopicSelector
              gradeId={grades[gradeIdx]?.id ?? ''}
              subjectId={subjects[subjectIdx]?.id ?? ''}
              value={topic}
              onChange={setTopic}
              onSelectionDetail={pickedLesson.onSelectionDetail}
              allowedKinds={['lesson', 'unit', 'semester', 'book']}
              onScopeChange={wideScope.setScopeSel}
              offlineWideScope
              lang={lang}
              isRTL={isRTL}
              colors={colors}
              accent={ACCENT}
              t={t as any}
            />

            {/* Grade */}
            <Text style={[styles.label, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', marginTop: 16, textAlign: isRTL ? 'right' : 'left' }]}>
              {t('grade')}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', gap: 8 }}>
              {gradeNames.map((g, i) => teacherScope.gradeHidden[i] ? null : (
                <Pressable key={i} onPress={() => setGradeIdx(i)}
                  style={[styles.chip, { flexShrink: 0, backgroundColor: gradeIdx === i ? colors.primary : colors.muted, borderColor: gradeIdx === i ? colors.primary : colors.controlBorder }]}>
                  <Text style={[styles.chipText, { color: gradeIdx === i ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium' }]}>{g}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <StrandedSelectionNote hidden={subjectHidden} index={subjectIdx} message={t(teacherScope.strandedNoteKey(grades[gradeIdx].id, subjectIdx))} isRTL={isRTL} colors={colors} />

            {/* Subject */}
            <Text style={[styles.label, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', marginTop: 16, textAlign: isRTL ? 'right' : 'left' }]}>
              {t('subject')}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', gap: 8 }}>
              {/* `i` survives the filter on purpose — it is the index stored as
                  subjectIdx, not the chip's position in the visible row. */}
              {subjectNames
                .map((s, i) => ({ s, i }))
                .filter(({ i }) => !subjectHidden[i])
                .map(({ s, i }) => {
                  const active = subjectIdx === i;
                  return (
                    <Pressable key={i} aria-selected={active}
                      onPress={() => setSubjectIdx(i)}
                      style={[styles.chip, { flexShrink: 0, backgroundColor: active ? colors.primary : colors.muted, borderColor: active ? colors.primary : colors.controlBorder }]}>
                      <Text style={[styles.chipText, { color: active ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium' }]}>{s}</Text>
                    </Pressable>
                  );
                })}
            </ScrollView>

            {/* Duration */}
            <Text style={[styles.label, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', marginTop: 16, textAlign: isRTL ? 'right' : 'left' }]}>
              {t('lessonFlowDurationLabel')}
            </Text>
            <View style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }]}>
              {durationLabels.map((d, i) => (
                <Pressable key={i} onPress={() => setDurationIdx(i)}
                  style={[styles.chip, { flex: 1, justifyContent: 'center', backgroundColor: durationIdx === i ? palette.selected : colors.muted, borderColor: durationIdx === i ? ACCENT : colors.controlBorder }]}>
                  <Text style={[styles.chipText, { color: durationIdx === i ? ACCENT : colors.foreground, fontFamily: durationIdx === i ? 'ReadexPro_700Bold' : 'ReadexPro_500Medium', textAlign: 'center' }]}>{d}</Text>
                </Pressable>
              ))}
            </View>

            {error ? (
              <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, marginTop: 12, textAlign: isRTL ? 'right' : 'left' }}>{error}</Text>
            ) : null}

            <View style={{ marginTop: 24 }}>
              <Button
                label={t('lessonFlowBuildBtn')}
                onPress={handleBuild}
                disabled={!topic.trim()}
              />
              {/*
                A greyed-out primary button with nothing next to it reads as a
                broken product rather than an unmet precondition. It says which.
              */}
              {!topic.trim() ? (
                <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, marginTop: 6, textAlign: isRTL ? 'right' : 'left' }}>
                  {t('needTopicHint')}
                </Text>
              ) : null}
            </View>
          </View>
        )}

        {/* ── Building / Done: step cards ── */}
        {(isBuilding || isDone) && (
          <View style={styles.stepsContainer}>
            {STEPS.map((step, idx) => {
              const status = stepStatus[step.key];
              return (
                <StepCard
                  key={step.key}
                  stepNum={idx + 1}
                  // «غلق الدرس» claims one lesson; a wide flow closes the session.
                  label={contentT((wideFrozen && step.key === 'exitTicket' ? 'lessonFlowStepExitTicketRevision' : step.labelKey) as any)}
                  icon={step.icon}
                  color={step.color}
                  status={status}
                  isRTL={lang === 'ar'}
                  lang={uiLang}
                  colors={colors}
                  collapsed={collapsed[step.key]}
                  onToggleCollapse={() => setCollapsed(prev => ({ ...prev, [step.key]: !prev[step.key] }))}
                  retryable={retryable}
                >
                  {status === 'done' && (
                    <StepContent
                      stepKey={step.key}
                      objectives={objectives}
                      warmup={warmup}
                      activity={activity}
                      guidedPractice={guidedPractice}
                      worksheet={worksheet}
                      exitTicket={exitTicket}
                      isRTL={lang === 'ar'}
                      colors={colors}
                      lang={lang}
                    />
                  )}
                </StepCard>
              );
            })}
          </View>
        )}

        {/* ── Error banner with Retry ── */}
        {isBuilding && error && failedStep && (
          <View style={[styles.errorBanner, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="alert-circle" size={16} color="#D92D20" style={{ marginTop: 1 }} />
            <Text style={{ flex: 1, color: palette.destructive, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: isRTL ? 'right' : 'left' }}>
              {error}
            </Text>
            {retryable ? (
              <Pressable
                onPress={handleRetry}
                style={({ pressed }) => ({ backgroundColor: '#D92D20', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, opacity: pressed ? 0.8 : 1 })}
              >
                <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>
                  {uiLang === 'ar' ? 'أعد المحاولة' : 'Retry'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {/* ── Done: action buttons ── */}
        {isDone && (
          <View style={[styles.actionBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {/* Launch Classroom. Not for a wide flow: it hands the topic to the
                classroom builder as a bare label, which that screen would ground
                to one lesson (possibly another grade's). */}
            {!wideFrozen && (
              <Pressable
                onPress={handleLaunchClassroom}
                style={({ pressed }) => [styles.actionBtn, { backgroundColor: '#4F46E5', opacity: pressed ? 0.85 : 1, flex: 1 }]}
              >
                <Ionicons name="tv-outline" size={16} color="#fff" />
                <Text style={[styles.actionBtnText, { fontFamily: 'ReadexPro_600SemiBold' }]} numberOfLines={1}>
                  {t('lessonFlowLaunchClassroom')}
                </Text>
              </Pressable>
            )}

            {/* Export PDF */}
            <Pressable
              onPress={handleExportPDF}
              disabled={loadingPDF}
              style={({ pressed }) => [styles.actionBtn, { backgroundColor: NAVY, opacity: pressed || loadingPDF ? 0.75 : 1, flex: 1 }]}
            >
              {loadingPDF
                ? <ActivityIndicator size="small" color="#fff" />
                : <Ionicons name="document-outline" size={16} color="#fff" />}
              <Text style={[styles.actionBtnText, { fontFamily: 'ReadexPro_600SemiBold' }]} numberOfLines={1}>
                {t('lessonFlowExportAll')}
              </Text>
            </Pressable>

            {/* Save */}
            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [styles.actionBtnSave, { backgroundColor: ACCENT + '18', borderColor: ACCENT, opacity: pressed ? 0.75 : 1 }]}
            >
              <Ionicons
                name={saveLabel === 'save' ? 'bookmark-outline' : 'bookmark'}
                size={20}
                color={ACCENT}
              />
            </Pressable>
          </View>
        )}

        {/* Which class this flow is for — nothing until it is saved. */}
        {isDone && (
          <View style={{ marginHorizontal: 20, marginTop: 12 }}>
            <MaterialClassField materialId={savedId ?? null} onToast={showToast} />
          </View>
        )}

        {isDone && <FeedbackWidget materialType="flow" toolId="lesson-flow" />}
      </ScrollView>

      <Toast
        message={toastMsg}
        visible={toastVisible}
        onHide={() => setToastVisible(false)}
      />
    </View>
  );
}

// ─── StepCard ─────────────────────────────────────────────────────────────────

interface StepCardProps {
  stepNum: number;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  status: StepStatus;
  isRTL: boolean;
  lang: string;
  colors: ReturnType<typeof import('@/hooks/useColors').useColors>;
  collapsed: boolean;
  onToggleCollapse: () => void;
  /** False when the banner offers no Retry, so the card must not tell the teacher to tap it. */
  retryable: boolean;
  children?: React.ReactNode;
}

function StepCard({ stepNum, label, icon, color, status, isRTL, lang, colors, collapsed, onToggleCollapse, retryable, children }: StepCardProps) {
  const borderColor =
    status === 'done' ? color + '40' :
    status === 'error' ? '#EF444450' :
    colors.border;

  const badgeBg =
    status === 'done' ? color + '18' :
    status === 'error' ? '#FEE2E2' :
    colors.muted;

  return (
    <View style={[styles.stepCard, { backgroundColor: colors.card, borderColor }]}>
      {/* Header row */}
      <Pressable
        onPress={status === 'done' ? onToggleCollapse : undefined}
        style={[styles.stepHeader, isRTL && { flexDirection: 'row-reverse' }]}
      >
        <View style={[styles.stepBadge, { backgroundColor: badgeBg }]}>
          {status === 'loading' ? (
            <ActivityIndicator size="small" color={readableOn(color, colors.card, 3)} />
          ) : status === 'done' ? (
            <Ionicons name={icon} size={20} color={readableOn(color, colors.card, 3)} />
          ) : status === 'error' ? (
            <Ionicons name="warning" size={20} color="#D92D20" />
          ) : (
            <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>{stepNum}</Text>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.stepLabel, {
            color: status === 'done' ? colors.foreground : status === 'error' ? palette.destructive : colors.mutedForeground,
            fontFamily: 'ReadexPro_600SemiBold',
            textAlign: isRTL ? 'right' : 'left',
          }]}>
            {label}
          </Text>
          {status === 'loading' && (
            <Text style={{ color: readableOn(color, colors.card), fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 20, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
              Generating…
            </Text>
          )}
          {status === 'error' && (
            <Text style={{ color: palette.destructive, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 20, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
              {failedStepHint(lang, retryable)}
            </Text>
          )}
        </View>
        {status === 'done' && (
          <Ionicons
            name={collapsed ? (isRTL ? 'chevron-back' : 'chevron-forward') : 'chevron-down'}
            size={16}
            color={colors.mutedForeground}
          />
        )}
      </Pressable>

      {/* Content (visible when done and not collapsed) */}
      {status === 'done' && !collapsed && (
        <View style={{ paddingBottom: 4 }}>{children}</View>
      )}
    </View>
  );
}

// ─── StepContent ──────────────────────────────────────────────────────────────

interface StepContentProps {
  stepKey: StepKey;
  objectives: string[] | null;
  warmup: ActivityOutput | null;
  activity: ActivityOutput | null;
  guidedPractice: string | null;
  worksheet: WorksheetOutput | null;
  exitTicket: QuizOutput | null;
  isRTL: boolean;
  colors: ReturnType<typeof import('@/hooks/useColors').useColors>;
  lang: string;
}

function StepContent({ stepKey, objectives, warmup, activity, guidedPractice, worksheet, exitTicket, isRTL, colors, lang }: StepContentProps) {
  switch (stepKey) {
    case 'objectives':
      return (
        <View style={{ paddingHorizontal: 14, paddingBottom: 8, gap: 5 }}>
          {(objectives ?? []).map((obj, i) => (
            <View key={i} style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, alignItems: 'flex-start' }]}>
              <View style={[styles.bullet, { backgroundColor: palette.foreground }]} />
              <Text style={{ flex: 1, color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 23, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }}>{isolateForeignRuns(obj)}</Text>
            </View>
          ))}
        </View>
      );

    case 'warmup':
    case 'activity': {
      const act = stepKey === 'warmup' ? warmup : activity;
      if (!act) return null;
      return (
        <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
          <Text style={[{ color: colors.primary, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13, marginBottom: 8, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }]}>{isolateForeignRuns(act.title)}</Text>
          {act.steps.map((step, i) => (
            <View key={i} style={[styles.activityStep, { backgroundColor: colors.muted }]}>
              <View style={[styles.stepNum, { backgroundColor: stepKey === 'warmup' ? flowStepColor('warmup', palette.foreground) : flowStepColor('activity', palette.foreground) }]}>
                <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: 10 }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }}>{isolateForeignRuns(step.title)}</Text>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, marginTop: 2, lineHeight: 21, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }}>{isolateForeignRuns(step.description)}</Text>
              </View>
            </View>
          ))}
        </View>
      );
    }

    case 'guided':
      return (
        <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
          <View style={[styles.guidedBox, { backgroundColor: flowStepColor('guided', palette.foreground) + '10', borderColor: flowStepColor('guided', palette.foreground) + '30' }]}>
            <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: isRTL ? 'right' : 'left' }}>
              {guidedPractice}
            </Text>
          </View>
        </View>
      );

    case 'worksheet': {
      if (!worksheet) return null;
      const allQs = worksheet.sections.flatMap((s: { questions: Array<{ text: string; points: number }> }) => s.questions);
      return (
        <View style={{ paddingHorizontal: 14, paddingBottom: 8, gap: 6 }}>
          {allQs.slice(0, 5).map((q, i) => (
            <View key={i} style={[styles.qBlock, { backgroundColor: colors.muted }]}>
              <View style={[styles.qNum, { backgroundColor: flowStepColor('worksheet', palette.foreground) }]}>
                <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: 10 }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 23, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }}>{isolateForeignRuns(q.text)}</Text>
                {'visual' in q && q.visual ? <DrawnFigure figure={q.visual} lang={isRTL ? 'ar' : 'en'} /> : null}
              </View>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18 }}>{q.points}pt</Text>
            </View>
          ))}
        </View>
      );
    }

    case 'exitTicket': {
      if (!exitTicket) return null;
      const allQs = exitTicket.questions;
      return (
        <View style={{ paddingHorizontal: 14, paddingBottom: 8, gap: 6 }}>
          {allQs.slice(0, 3).map((q, i) => (
            <View key={i} style={[styles.qBlock, { backgroundColor: colors.muted }]}>
              <View style={[styles.qNum, { backgroundColor: flowStepColor('exitTicket', palette.foreground) }]}>
                <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: 10 }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 23, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }}>{isolateForeignRuns(q.text)}</Text>
                {'visual' in q && q.visual ? <DrawnFigure figure={q.visual} lang={isRTL ? 'ar' : 'en'} /> : null}
              </View>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18 }}>{q.points}pt</Text>
            </View>
          ))}
        </View>
      );
    }

    default:
      return null;
  }
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: TYPE.bodyLg,
  },
  headerSub: {
    fontSize: 13, lineHeight: 20,
    marginTop: 2,
  },
  progressContainer: {
    marginTop: 14,
  },
  progressBg: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  formSection: {
    padding: 16,
  },
  label: {
    fontSize: 14,
    marginBottom: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
  },
  stepsContainer: {
    padding: 16,
    gap: 10,
  },
  stepCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  stepBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepLabel: {
    fontSize: 14,
  },
  activityStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  guidedBox: {
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 7,
    flexShrink: 0,
  },
  qBlock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 10,
    padding: 10,
  },
  qNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  actionBar: {
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 16,
    gap: 8,
    alignItems: 'center',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  actionBtnText: {
    color: '#fff',
    fontSize: 13,
  },
  actionBtnSave: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    gap: 10,
    alignItems: 'center',
  },
});
