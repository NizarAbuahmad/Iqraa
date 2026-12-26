import { TYPE } from '@/constants/theme';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { getT } from '@/services/i18n';
import { contentLang, topicInLang } from '@/services/contentLanguage';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { TopicSelector } from '@/components/ui/TopicSelector';
import { PillSelector } from '@/components/ui/PillSelector';
import { StrandedSelectionNote } from '@/components/ui/StrandedSelectionNote';
import { Button } from '@/components/ui/Button';
import {
  getPickerGrades, getPickerSubjects,
} from '@/services/curriculumData';
import { remoteAIService as aiService } from '@/services/ai/RemoteAIService';
import { ClassroomActivity } from '@/services/ai/AIService';
import { isolateForeignRuns } from '@/services/mathRender';
import { regenerationFields } from '@/services/ai/regeneration';
import { groundingRequestFields, resolveGeneratorGrounding } from '@/services/kbContext';
import { usePickedLesson } from '@/hooks/usePickedLesson';
import { groundedSubjectConflict, scopeWithoutCurriculum, scopeFromParams, topicForScope, subjectPickerLabels } from '@/services/lessonPrep';
import { carriedLessonTopic } from '@/services/pickedLesson';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { aiErrorText, isAbortError } from '@/services/ai/aiProvenance';
import { GenerationStatus } from '@/components/ui/GenerationStatus';
import { useAbortOnUnmount } from '@/hooks/useAbortOnUnmount';
import { setPendingClassroomActivity } from '@/services/classroomStore';
import { ACTIVITY_CARDS, cardMetaLabel, ClassroomSetup, resolveActivityType } from '@/services/classroomRouting';
import { useWideScope } from '@/hooks/useWideScope';
import { buildScopeRequest } from '@/services/wideScopeRequest';
import { ToolHeader } from '@/components/ui/ToolHeader';
import { palette } from '@/constants/colors';
import { trackClassroomActivityStarted } from '@/services/classUsage';

const ACCENT = palette.primary;
/** Solid fills carry white text: `hero` stays deep enough for that in dark mode. */
const ACCENT_FILL = palette.hero;

type Difficulty = 'easy' | 'standard' | 'advanced';
type GroupType = 'individual' | 'pairs' | 'groups' | 'whole-class';
type TeachingGoal = 'warm-up' | 'practice' | 'revision' | 'assessment' | 'critical-thinking';

const DURATIONS = [10, 20, 30];

export default function ClassroomBuilderScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang: uiLang } = useLanguage();
  const params = useLocalSearchParams<{
    activityType?: string;
    // Today's lesson, when a card that carries it opens this screen (the Create
    // tools grid's «غلق الدرس»). The classroom hub's cards carry none.
    topic?: string; gradeIdx?: string; subjectIdx?: string; lessonId?: string;
  }>();
  // Header reflects the card the teacher picked (falls back to escape-challenge).
  const selectedCard = ACTIVITY_CARDS.find(c => c.id === resolveActivityType(params));
  const scrollRef = useRef<ScrollView>(null);
  const topPad = insets.top + (insets.top === 0 ? 16 : 0);

  const grades = getPickerGrades();
  const subjects = getPickerSubjects();

  // Only the grades/subjects this teacher picked on /setup-subjects are offered.
  const teacherScope = useTeacherScope();
  // An index the picker list cannot honour is NOT index 0 — see `scopeFromParams`.
  // With no lesson in the route this is the teacher's own default scope.
  const [initialScope] = useState(() => scopeFromParams(params, uiLang, teacherScope.defaultScope, teacherScope));
  const [gradeIdx, setGradeIdx] = useState(initialScope.gradeIdx);
  // Index-aligned flags rather than a pre-filtered `subjects`: these positions
  // are persisted as subjectIdx, so entries are dropped at render time only.
  const subjectHidden = teacherScope.subjectHiddenFor(grades[gradeIdx].id);
  // Labels are per-grade too: Grade 6's creative-arts book has no music in
  // it, so it must not be offered under the combined name. Same index
  // alignment as the mask above.
  const subjectNames = subjectPickerLabels(grades[gradeIdx].id, uiLang);
  const [subjectIdx, setSubjectIdx] = useState(initialScope.subjectIdx);
  // The picked subject's material language — English is taught in English.
  const lang = contentLang(subjects[subjectIdx].id, uiLang);
  // A carried lesson opens with its own title in the material's language; a bare
  // topic is translated the way the other generator screens do (activity.tsx).
  const [topic, setTopic] = useState(() => {
    const initial = topicForScope(params, uiLang, teacherScope.defaultScope, teacherScope);
    const initialLang = contentLang(subjects[initialScope.subjectIdx].id, uiLang);
    return (initial.trim() && carriedLessonTopic(params.lessonId, initialLang)) || topicInLang(
      initial, uiLang, initialLang,
      { gradeId: grades[initialScope.gradeIdx].id, subjectId: subjects[initialScope.subjectIdx].id },
    );
  });
  // The lesson by id — a title cannot tell one unit's "Vocabulary & Grammar"
  // from the next (see `usePickedLesson`). The route's id holds until the
  // teacher picks another lesson.
  const kbScope = { gradeId: grades[gradeIdx].id, subjectId: subjects[subjectIdx].id };
  const pickedLesson = usePickedLesson(params.lessonId, topic, kbScope);
  // The structured scope the topic picker reports. This screen opens from the
  // activity cards with no saved scope, so it starts empty; the pickers are
  // passed so a scope left over from another grade or subject reads as not wide.
  const wideScope = useWideScope({}, { gradeId: grades[gradeIdx].id, subjectId: subjects[subjectIdx].id });
  const [durationIdx, setDurationIdx] = useState(1); // 20 min default
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [groupType, setGroupType] = useState<GroupType>('groups');
  const [teachingGoal, setTeachingGoal] = useState<TeachingGoal>('practice');
  // Defaults to the projector because that is what the app's own deck assumes;
  // a board-only room is the choice that changes what gets printed.
  const [classroomSetup, setClassroomSetup] = useState<ClassroomSetup>('screen');
  const [loading, setLoading] = useState(false);
  /**
   * Held across renders so Cancel can reach the in-flight request. This
   * screen had no Cancel and passed no signal, so a teacher who picked the
   * wrong lesson could only wait the generation out — and leaving the screen
   * did not stop it either, still billing against AI_BUDGET_USD for a deck
   * nobody would open. Same pattern as quiz.tsx and slides.tsx.
   */
  const abortRef = useRef<AbortController | null>(null);
  useAbortOnUnmount(abortRef);
  const [cancelled, setCancelled] = useState(false);
  const [result, setResult] = useState<ClassroomActivity | null>(null);
  // The activity on screen keeps the language it was generated in, even after
  // the pickers move on.
  const [outLang, setOutLang] = useState(lang);
  const outT = getT(outLang);
  const outRTL = outLang === 'ar';
  const [error, setError] = useState('');

  const prevGradeRef = useRef(gradeIdx);
  const prevSubjectRef = useRef(subjectIdx);
  useEffect(() => {
    if (prevGradeRef.current !== gradeIdx || prevSubjectRef.current !== subjectIdx) {
      setTopic('');
      prevGradeRef.current = gradeIdx;
      prevSubjectRef.current = subjectIdx;
    }
  }, [gradeIdx, subjectIdx]);

  /** `regenerate` is the teacher asking for a replacement, not another copy —
   *  see the matching comment in quiz.tsx. */
  const generate = async (opts?: { regenerate?: boolean }) => {
    // Read before any setState clears it — this is what the teacher is
    // looking at, and what a regeneration must not hand back.
    const previous = result;
    if (!topic.trim()) { setError(t('topicRequired')); return; }
    // A topic that grounds to another subject's lesson cannot make an honest
    // activity — the KB serves that lesson's own content while the header
    // claims the picked subject. Refuse and name the real subject instead.
    const scope = scopeWithoutCurriculum(grades[gradeIdx].id, subjects[subjectIdx].id, uiLang);
    if (scope) { setError(t('scopeNoCurriculum', scope.grade, scope.subject)); return; }
    // A unit, a semester or the whole book is a revision. Its topic is a label
    // («الفصل الأول كاملًا»), not a lesson, and a unit title would ground to some
    // lesson, possibly another grade's. A wide scope skips the grounding and
    // merges the scope's fields last. One that cannot be grounded is refused
    // here, never generated mislabeled.
    const wide = wideScope.isWide ? buildScopeRequest(wideScope.scopeSel!, lang, { contextSource: 'curriculum' }) : null;
    if (wideScope.isWide && !wide) { setError(t('wideScopeUngrounded')); return; }
    if (!wide) {
      const conflict = groundedSubjectConflict(topic.trim(), lang, subjects[subjectIdx].id, grades[gradeIdx].id);
      if (conflict) { setError(t('subjectTopicMismatch', uiLang === 'ar' ? conflict.nameAr : conflict.name)); return; }
    }
    setError(''); setCancelled(false);
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true); setResult(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      // Grounded once — in the picked scope, on the picked lesson when there is
      // one — and every field read off it (`groundingRequestFields`).
      const lessonFields = wide
        ? undefined
        : groundingRequestFields(resolveGeneratorGrounding(topic.trim(), lang, { scope: kbScope, lessonId: pickedLesson.lessonId }));
      const out = await aiService.generateClassroomActivity({
        grade: grades[gradeIdx].name,
        subject: subjects[subjectIdx].name,
        topic: topic.trim(),
        activityType: resolveActivityType(params),
        duration: DURATIONS[durationIdx],
        difficulty,
        groupType,
        teachingGoal,
        classroomSetup,
        language: lang === 'ar' ? 'arabic' : 'english',
        additionalContext: lessonFields?.additionalContext,
        unitId: lessonFields?.unitId,
        lessonId: lessonFields?.lessonId,
        bookFigureCount: lessonFields ? lessonFields.bookFigureCount : 0,
        contextSource: 'curriculum',
        ...regenerationFields(opts?.regenerate === true, previous),
        // Last: the scope's digest, its lesson table and the explicit-undefined
        // lesson ids replace the single-lesson fields.
        ...(wide ? wide.fields : {}),
      }, { signal: controller.signal });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setOutLang(lang);
      setResult(out);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 200);
    } catch (e) {
      // A cancel is the teacher's own doing, so it is reported as a stop, not
      // as a failure to diagnose or retry out of.
      if (isAbortError(e)) setCancelled(true);
      else setError(aiErrorText(e, t));
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  /** Stop the in-flight request and hand the teacher their form back. */
  const cancelGenerate = () => {
    abortRef.current?.abort();
  };

  const handleStartPresentation = () => {
    if (!result) return;
    // The activity's own duration and grouping: the form may have moved since it was generated.
    trackClassroomActivityStarted({
      format: resolveActivityType(params),
      duration: result.duration,
      group: result.groupType,
      setup: classroomSetup,
    });
    setPendingClassroomActivity(result);
    router.push('/ai-tools/classroom/presentation' as any);
  };

  const difficultyOpts: { value: Difficulty; label: string }[] = [
    { value: 'easy', label: t('difficultyEasy') },
    { value: 'standard', label: uiLang === 'ar' ? 'متوسط' : 'Standard' },
    { value: 'advanced', label: uiLang === 'ar' ? 'متقدم' : 'Advanced' },
  ];
  const groupOpts: { value: GroupType; label: string }[] = [
    { value: 'individual', label: t('activityTypeIndividual') },
    { value: 'pairs', label: uiLang === 'ar' ? 'ثنائي' : 'Pairs' },
    { value: 'groups', label: uiLang === 'ar' ? 'مجموعات' : 'Groups' },
    { value: 'whole-class', label: uiLang === 'ar' ? 'كل الصف' : 'Whole class' },
  ];
  const setupOpts: { value: ClassroomSetup; label: string }[] = [
    { value: 'screen', label: uiLang === 'ar' ? 'شاشة عرض' : 'Projector' },
    { value: 'board', label: uiLang === 'ar' ? 'سبورة فقط' : 'Board only' },
  ];
  // Says what the choice changes, because it does not change the questions.
  // Without this the row looked decorative: both options produce the same
  // slides, and the difference lands in «المواد اللازمة» and «تحضير المعلّم».
  const setupHint = classroomSetup === 'screen'
    ? (uiLang === 'ar'
      ? 'الأسئلة تُعرض من الشرائح، فلا يُطلب منك طباعة ما تعرضه الشاشة. تتغيّر المواد اللازمة وتحضير المعلّم — لا الأسئلة نفسها.'
      : 'Questions come off the slides, so you are not asked to print what the screen shows. Changes the materials and teacher prep — not the questions themselves.')
    : (uiLang === 'ar'
      ? 'يُبنى النشاط للسبورة والأوراق المطبوعة، ولا يُذكر جهاز العرض ضمن المواد. تتغيّر المواد اللازمة وتحضير المعلّم — لا الأسئلة نفسها.'
      : 'The activity is built for the board and printed handouts, and no projector is listed. Changes the materials and teacher prep — not the questions themselves.');
  const goalOpts: { value: TeachingGoal; label: string }[] = [
    { value: 'warm-up', label: t('teachingGoalWarmup') },
    { value: 'practice', label: t('teachingGoalPractice') },
    { value: 'revision', label: t('teachingGoalRevision') },
    { value: 'assessment', label: t('teachingGoalAssessment') },
    { value: 'critical-thinking', label: t('teachingGoalCritical') },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={{ paddingBottom: 60, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header */}
      <ToolHeader topPad={topPad} isRTL={isRTL} title={selectedCard ? t(selectedCard.titleKey as any) : t('classroomBuilderSubtitle')} subtitle={t('classroomBuilderTitle')} leading={selectedCard?.emoji} concept={selectedCard ? undefined : 'classroom'} sourceBadge={false} />

      {/* Form */}
      <View style={styles.form}>
        {/* Grade */}
        <PillSelector
          label={t('grade')}
          options={grades.map((g, idx) => ({ value: idx, label: uiLang === 'ar' ? g.nameAr : g.name })).filter(o => !teacherScope.gradeHidden[o.value])}
          value={gradeIdx}
          onChange={setGradeIdx}
          colors={colors}
          isRTL={isRTL}
          accent={ACCENT}
        />
        <StrandedSelectionNote hidden={subjectHidden} index={subjectIdx} message={t(teacherScope.strandedNoteKey(grades[gradeIdx].id, subjectIdx))} isRTL={isRTL} colors={colors} />

        {/* Subject */}
        <PillSelector
          label={t('subjects')}
          options={subjects.map((s, i) => ({ value: i, label: subjectNames[i] })).filter(o => !subjectHidden[o.value])}
          value={subjectIdx}
          onChange={setSubjectIdx}
          colors={colors}
          isRTL={isRTL}
          accent={ACCENT}
        />

        {/* Topic */}
        <TopicSelector
          subjectId={subjects[subjectIdx].id}
          gradeId={grades[gradeIdx].id}
          value={topic}
          onChange={v => { setTopic(v); setError(''); }}
          onSelectionDetail={pickedLesson.onSelectionDetail}
          initialLessonId={params.lessonId}
          allowedKinds={['lesson', 'unit', 'semester', 'book']}
          onScopeChange={wideScope.setScopeSel}
          offlineWideScope
          lang={lang}
          isRTL={isRTL}
          colors={colors}
          accent={ACCENT}
          hasError={!!error && !topic}
          t={t}
        />

        {/* Duration */}
        <PillSelector
          label={t('durationLabel')}
          options={DURATIONS.map((d, i) => ({ value: i, label: `${d} ${t('min')}` }))}
          value={durationIdx}
          onChange={setDurationIdx}
          colors={colors}
          isRTL={isRTL}
          accent={ACCENT}
        />

        <PillSelector label={t('difficultyLabel')} options={difficultyOpts} value={difficulty} onChange={setDifficulty} colors={colors} isRTL={isRTL} accent={ACCENT} />
        <PillSelector label={uiLang === 'ar' ? 'نوع المجموعة' : 'Group type'} options={groupOpts} value={groupType} onChange={setGroupType} colors={colors} isRTL={isRTL} accent={ACCENT} />
        <PillSelector label={t('teachingGoalLabel')} options={goalOpts} value={teachingGoal} onChange={setTeachingGoal} colors={colors} isRTL={isRTL} accent={ACCENT} />
        <PillSelector
          label={uiLang === 'ar' ? 'تجهيزات الصف' : 'Classroom setup'}
          options={setupOpts}
          value={classroomSetup}
          onChange={setClassroomSetup}
          hint={setupHint}
          colors={colors}
          isRTL={isRTL}
          accent={ACCENT}
        />

        {error ? <Text style={[{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, marginBottom: 8, textAlign: isRTL ? 'right' : 'left' }]}>{error}</Text> : null}

        <Button
          label={loading ? t('generatingClassroom') : t('generateClassroomBtn')}
          onPress={() => generate()}
          loading={loading}
          fullWidth
        />
      </View>

      {/* Running / stopped. Failures keep rendering beside the form's button,
          as they did before Cancel existed, so `error` is not passed here and
          no state shows the same message twice. */}
      <GenerationStatus
        phase={loading ? 'loading' : cancelled ? 'cancelled' : 'idle'}
        loadingLabel={t('generatingClassroom')}
        onCancel={cancelGenerate}
        onRetry={() => generate()}
        colors={colors}
        isRTL={isRTL}
        lang={uiLang}
        accent={ACCENT}
        t={t}
      />

      {/* Preview */}
      {result && !loading && (
        <View style={{ marginHorizontal: 20, marginBottom: 20 }}>
          {/* Ready banner */}
          <View style={[styles.readyBanner, { backgroundColor: ACCENT + '12', borderColor: ACCENT + '30', borderRadius: colors.radius, flexDirection: outRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="checkmark-circle" size={20} color={ACCENT} />
            <Text style={[styles.readyText, { color: ACCENT, fontFamily: 'ReadexPro_600SemiBold' }]}>{outT('classroomReady')}</Text>
          </View>

          {/* Activity overview */}
          <View style={[styles.previewCard, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
            <Text
              style={[
                styles.previewTitle,
                {
                  color: colors.foreground,
                  fontFamily: 'ReadexPro_700Bold',
                  textAlign: outRTL ? 'right' : 'left',
                  writingDirection: outRTL ? 'rtl' : 'ltr',
                },
              ]}
            >
              {isolateForeignRuns(result.activityName)}
            </Text>
            <Text
              style={[
                styles.previewObj,
                {
                  color: colors.mutedForeground,
                  fontFamily: 'Almarai_400Regular',
                  textAlign: outRTL ? 'right' : 'left',
                  writingDirection: outRTL ? 'rtl' : 'ltr',
                },
              ]}
            >
              {isolateForeignRuns(result.learningObjective)}
            </Text>

            {/* Stats row */}
            <View style={[styles.statsRow, { flexDirection: outRTL ? 'row-reverse' : 'row', borderTopColor: colors.border }]}>
              <StatItem icon="layers-outline" label={outT('slideCount', result.slides.length)} accent={ACCENT} />
              <StatItem icon="time-outline" label={`${result.duration} ${outT('min')}`} accent={ACCENT} />
              <StatItem icon="people-outline" label={cardMetaLabel(result.groupType, outLang)} accent={ACCENT} />
            </View>
          </View>

          {/* Materials */}
          <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
            <Text style={[styles.sectionLabel, { color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', textAlign: outRTL ? 'right' : 'left' }]}>
              {outLang === 'ar' ? 'المواد اللازمة' : 'Materials'}
            </Text>
            {result.materials.map((m, i) => (
              <View key={i} style={[styles.bullet, { flexDirection: outRTL ? 'row-reverse' : 'row' }]}>
                <View style={[styles.dot, { backgroundColor: ACCENT_FILL }]} />
                <Text style={[styles.bulletText, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: outRTL ? 'right' : 'left' }]}>{m}</Text>
              </View>
            ))}
          </View>

          {/* Teacher prep — the other half of what «تجهيزات الصف» rewrites.
              Generated all along and rendered nowhere, so a teacher who
              switched between projector and board saw one bullet move and
              concluded the setting did nothing. */}
          {result.teacherPreparation ? (
            <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
              <Text style={[styles.sectionLabel, { color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', textAlign: outRTL ? 'right' : 'left' }]}>
                {outLang === 'ar' ? 'تحضير المعلّم' : 'Teacher prep'}
              </Text>
              <Text style={[styles.prepText, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: outRTL ? 'right' : 'left' }]}>
                {result.teacherPreparation}
              </Text>
            </View>
          ) : null}

          {/* CTA */}
          <Pressable
            onPress={handleStartPresentation}
            style={({ pressed }) => [styles.ctaBtn, { backgroundColor: ACCENT_FILL, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row', opacity: pressed ? 0.88 : 1 }]}
          >
            <Ionicons name="play-circle" size={24} color="#fff" />
            <Text style={[styles.ctaText, { fontFamily: 'ReadexPro_700Bold' }]}>{t('startPresentation')}</Text>
          </Pressable>

          <Pressable
            onPress={() => generate({ regenerate: true })}
            style={[styles.regenBtn, { borderColor: ACCENT, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="refresh-outline" size={16} color={ACCENT} />
            <Text style={[styles.regenText, { color: ACCENT, fontFamily: 'ReadexPro_600SemiBold' }]}>{t('regenerateBtn')}</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
    </View>
  );
}

function StatItem({ icon, label, accent }: { icon: keyof typeof Ionicons.glyphMap; label: string; accent: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={icon} size={14} color={accent} />
      <Text style={{ fontSize: 12, color: accent, fontFamily: 'ReadexPro_500Medium' }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { padding: 20 },
  readyBanner: { alignItems: 'center', gap: 8, padding: 14, borderWidth: 1, marginBottom: 14 },
  readyText: { fontSize: 14 },
  previewCard: { borderWidth: 1, padding: 16, marginBottom: 12 },
  previewTitle: { fontSize: TYPE.bodyLg, marginBottom: 6 },
  previewObj: { fontSize: 13, lineHeight: 20, marginBottom: 14 },
  statsRow: { borderTopWidth: 1, paddingTop: 12, flexDirection: 'row', gap: 16 },
  sectionCard: { borderWidth: 1, padding: 14, marginBottom: 12 },
  sectionLabel: { fontSize: 12, textTransform: 'uppercase', marginBottom: 8 },
  bullet: { gap: 8, marginBottom: 5, alignItems: 'flex-start' },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8, flexShrink: 0 },
  bulletText: { flex: 1, fontSize: 13, lineHeight: 20 },
  // No `flex: 1`: this one is a paragraph in a column, not a bullet's second
  // child in a row, and flexing it there collapses its height.
  prepText: { fontSize: 13, lineHeight: 20 },
  ctaBtn: { alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16, marginBottom: 10 },
  ctaText: { color: '#fff', fontSize: 16 },
  regenBtn: { alignItems: 'center', gap: 8, padding: 14, borderWidth: 1.5 },
  regenText: { fontSize: 14 },
});
