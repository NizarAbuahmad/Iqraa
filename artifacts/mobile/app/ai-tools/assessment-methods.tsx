/**
 * «طرق التقويم» — one lesson objective or two plus one assessment method make one printable sheet: a short task and
 * the instrument that scores it. The methods, their counts and their instruments come from
 * `@workspace/assessment-methods`, which the API's prompt and the offline generator read too.
 *
 * Built like the other generator screens (`components/generator/`), with three things left out on purpose in v1:
 * no Save, no shared pool, and so no «بلّغ عن مشكلة». Edits live on the open sheet and leave with the export.
 * Design: docs/superpowers/specs/2026-12-25-assessment-methods-design.md.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  ASSESSMENT_METHOD_IDS, CHECK_LABELS, LEVELS, METHODS, methodRow, usesLevels,
  type AssessmentMethodId, type AssessmentSheet, type SheetCriterion,
} from '@workspace/assessment-methods';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { getT } from '@/services/i18n';
import { contentLang, topicInLang } from '@/services/contentLanguage';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { ICON, conceptOf } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { remoteAIService as aiService } from '@/services/ai/RemoteAIService';
import { aiErrorText, isAbortError } from '@/services/ai/aiProvenance';
import { curriculumObjectivesFor, resolveGeneratorGrounding } from '@/services/kbContext';
import { getPickerGrades, getPickerSubjects } from '@/services/curriculumData';
import { groundedSubjectConflict, scopeFromParams, scopeWithoutCurriculum, subjectPickerLabels, topicForScope } from '@/services/lessonPrep';
import { captureGenerationScope, materialScope, type GenerationScope } from '@/services/generationScope';
import { buildAssessmentMethodRequest } from '@/services/generatorRequests';
import {
  assessmentExportTitle, assessmentPreviewRows, assessmentPreviewShape, assessmentSummary, chosenObjectives,
  objectiveChipLabel, withSheetCriterion, withSheetItem, withSheetNote, withSheetReteach,
} from '@/services/assessmentSheetView';
import { buildAssessmentDocx, buildAssessmentHTML, formatAssessmentText } from '@/services/share';
import { readIndexParam } from '@/services/materialParams';
import { carriedLessonTopic } from '@/services/pickedLesson';
import { nextFrame } from '@/services/nextFrame';
import { generationPhase } from '@/services/generationPhase';
import { readableOn, selectedRow, textOn } from '@/services/readableColor';
import { toastLift } from '@/services/dockedBar';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { useWarmGrounding } from '@/hooks/useWarmGrounding';
import { usePickedLesson } from '@/hooks/usePickedLesson';
import { useAbortOnUnmount } from '@/hooks/useAbortOnUnmount';
import { useGeneratorExport } from '@/hooks/useGeneratorExport';
import { usePrintStyle } from '@/hooks/usePrintStyle';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { ToolHeader } from '@/components/ui/ToolHeader';
import { TopicSelector } from '@/components/ui/TopicSelector';
import { PickerField as SharedPickerField } from '@/components/ui/PickerField';
import { StrandedSelectionNote } from '@/components/ui/StrandedSelectionNote';
import { GroundingNotice } from '@/components/ui/GroundingNotice';
import { GenerationStatus } from '@/components/ui/GenerationStatus';
import { AiFallbackNotice } from '@/components/ui/AiFallbackNotice';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { PressableScale } from '@/components/ui/PressableScale';
import { Toast } from '@/components/ui/Toast';
import { useSurface } from '@/components/ui/Surface';
import { ChipGroup } from '@/components/generator/ChipGroup';
import { Stepper } from '@/components/generator/Stepper';
import { LessonCard } from '@/components/generator/LessonCard';
import { DockedAction, DOCKED_BAR_HEIGHT } from '@/components/generator/DockedAction';
import { GeneratorLayout, useIsDesktopGenerator } from '@/components/generator/GeneratorLayout';
import { PaperPreview } from '@/components/generator/PaperPreview';

/** The tool's own colour: a solid fill (label in `textOn`), or through `readableOn` for text on a card. */
const ACCENT = conceptOf('assessment-methods').color;
/** The API takes one or two objectives, each up to 400 characters (`parseAssessmentRequest`). */
const MAX_OBJECTIVES = 2;
const MAX_OBJECTIVE_CHARS = 400;

export default function AssessmentMethodsScreen() {
  const colors = useColors();
  const surface = useSurface();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang: uiLang } = useLanguage();
  const params = useLocalSearchParams<{
    topic?: string; lessonId?: string; gradeIdx?: string; subjectIdx?: string; methodIdx?: string; levelIdx?: string;
  }>();
  const scrollRef = useRef<ScrollView>(null);
  const isDesktop = useIsDesktopGenerator();
  const accentInk = readableOn(ACCENT, colors.card);
  const align = isRTL ? 'right' : 'left';

  const grades = getPickerGrades();
  const subjects = getPickerSubjects();
  const gradeNames = grades.map(g => (uiLang === 'ar' ? g.nameAr : g.name));

  // Grade, subject and lesson, seeded the way every generator screen seeds them (see activity.tsx).
  const teacherScope = useTeacherScope();
  const [initialScope] = useState(() => scopeFromParams(params, uiLang, teacherScope.defaultScope, teacherScope));
  const [gradeIdx, setGradeIdx] = useState(initialScope.gradeIdx);
  const [subjectIdx, setSubjectIdx] = useState(initialScope.subjectIdx);
  const subjectHidden = teacherScope.subjectHiddenFor(grades[gradeIdx].id);
  const subjectNames = subjectPickerLabels(grades[gradeIdx].id, uiLang);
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

  // A position in the append-only method list, like every picker's.
  const [methodIdx, setMethodIdx] = useState(readIndexParam(params.methodIdx, ASSESSMENT_METHOD_IDS.length, 0));
  // Position 0 is the lesson's own grade; the grade list follows it, so its positions move only if that list does.
  const levelLabels = [t('assessmentSameGrade'), ...gradeNames];
  const [levelIdx, setLevelIdx] = useState(readIndexParam(params.levelIdx, grades.length + 1, 0));
  const [pickedObjectives, setPickedObjectives] = useState<Set<string>>(() => new Set());
  const [typedObjective, setTypedObjective] = useState('');

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AssessmentSheet | null>(null);
  const [generated, setGenerated] = useState<GenerationScope | null>(null);
  const [error, setError] = useState('');
  const [cancelled, setCancelled] = useState(false);
  // Counts presses of generate, so a repeated refusal scrolls into view again.
  const [attempt, setAttempt] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  useAbortOnUnmount(abortRef);
  const [lessonOpen, setLessonOpen] = useState(() => !topic.trim());
  useEffect(() => { if (!topic.trim()) setLessonOpen(true); }, [topic]);
  const [showExport, setShowExport] = useState(false);
  const [printStyle, setPrintStyle] = usePrintStyle();
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const showToast = (msg: string) => { setToastMsg(msg); setToastVisible(true); };

  // Changing the grade or subject clears the lesson, and any refusal or stop that was about the old pair.
  const prevGradeRef = useRef(gradeIdx);
  const prevSubjectRef = useRef(subjectIdx);
  useEffect(() => {
    if (prevGradeRef.current === gradeIdx && prevSubjectRef.current === subjectIdx) return;
    prevGradeRef.current = gradeIdx;
    prevSubjectRef.current = subjectIdx;
    setTopic('');
    setError('');
    setCancelled(false);
  }, [gradeIdx, subjectIdx]);

  // The lesson on the form, for its objectives. Many books list none, and then the text box is the only way in.
  const lesson = useMemo(
    () => (topic.trim() ? resolveGeneratorGrounding(topic.trim(), lang, { scope: kbScope, lessonId: pickedLesson.lessonId }).lesson : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [topic, lang, gradeIdx, subjectIdx, pickedLesson.lessonId],
  );
  const lessonObjectives = useMemo(() => (lesson ? curriculumObjectivesFor(lesson) : []), [lesson]);
  // Ticks are positions in one lesson's list, so they do not survive a change of lesson. The typed text does.
  useEffect(() => { setPickedObjectives(new Set()); }, [lesson?.id]);
  const objectives = chosenObjectives(lessonObjectives, pickedObjectives, typedObjective, MAX_OBJECTIVES, MAX_OBJECTIVE_CHARS);
  const objectiveCount = objectives.length;

  const toggleObjective = (id: string) => {
    setError('');
    setPickedObjectives(prev => {
      const next = new Set(prev);
      if (next.delete(id)) return next;
      // A third one is ignored: the line under the chips already says two is the most.
      if (next.size >= MAX_OBJECTIVES) return prev;
      return next.add(id);
    });
  };

  const generate = async (opts?: { regenerate?: boolean }) => {
    // Before any refusal returns: the status scroll depends on both.
    setAttempt(n => n + 1);
    setCancelled(false);
    if (!topic.trim()) { setError(t('topicRequired')); return; }
    if (objectiveCount === 0) { setError(t('assessmentNeedObjective')); return; }
    const missing = scopeWithoutCurriculum(grades[gradeIdx].id, subjects[subjectIdx].id, uiLang);
    if (missing) { setError(t('scopeNoCurriculum', missing.grade, missing.subject)); return; }
    const conflict = groundedSubjectConflict(topic.trim(), lang, subjects[subjectIdx].id, grades[gradeIdx].id);
    if (conflict) { setError(t('subjectTopicMismatch', uiLang === 'ar' ? conflict.nameAr : conflict.name)); return; }

    setError('');
    // A failed or cancelled run hands this back, the teacher's edits included.
    const held = result;
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setResult(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await nextFrame();
    try {
      const grounding = resolveGeneratorGrounding(topic.trim(), lang, { scope: kbScope, lessonId: pickedLesson.lessonId });
      const gradeIn = (i: number) => (lang === 'ar' ? grades[i].nameAr : grades[i].name);
      // Private by design: the builder always declares `contextSource: 'teacher'`, because the objectives are this
      // teacher's choice or own words. Nothing from this screen enters the shared pool in v1.
      const sheet = await aiService.generateAssessmentMethod(
        buildAssessmentMethodRequest({
          methodId: ASSESSMENT_METHOD_IDS[methodIdx]!,
          gradeName: gradeIn(gradeIdx),
          subjectName: subjects[subjectIdx].name,
          topic,
          objectives,
          lang: lang === 'ar' ? 'arabic' : 'english',
          gradeLevel: levelIdx > 0 ? gradeIn(levelIdx - 1) : undefined,
          regenerate: opts?.regenerate === true,
          previous: held,
        }, grounding),
        { signal: controller.signal },
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setGenerated(captureGenerationScope({ gradeIdx, subjectIdx, topic }, grounding));
      setResult(sheet);
      // To the top of the sheet, which starts where the spinner was, once it is laid out.
      setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, statusY.current - SPACE.lg), animated: !reduceMotion }), 200);
    } catch (e) {
      if (isAbortError(e)) setCancelled(true);
      else setError(aiErrorText(e, t));
      if (held) setResult(held);
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  // What is on screen keeps the lesson, language and method it was made with; the pickers may have moved on.
  const scope = materialScope(generated, { gradeIdx, subjectIdx, topic });
  const outLang = contentLang(subjects[scope.subjectIdx].id, uiLang);

  const { handleShareText, handleCopy, handlePDF, handleWord, loadingPDF, loadingWord } = useGeneratorExport({
    result,
    topic: scope.topic,
    // The sheet prints no book figures.
    noFigures: true,
    lang: outLang,
    getTitle: () => assessmentExportTitle(result?.methodId ?? '', scope.topic, outLang === 'ar'),
    getMeta: () => ({
      subject: subjectPickerLabels(grades[scope.gradeIdx].id, outLang)[scope.subjectIdx]!,
      grade: outLang === 'ar' ? grades[scope.gradeIdx].nameAr : grades[scope.gradeIdx].name,
    }),
    formatText: formatAssessmentText,
    buildHTML: (sheet, title, meta, isAr) => buildAssessmentHTML(sheet, title, meta, isAr, printStyle),
    buildWord: buildAssessmentDocx,
    onError: key => showToast(t(key)),
    onCopied: key => showToast(t(key)),
  });

  const methodId = ASSESSMENT_METHOD_IDS[methodIdx]!;
  const method = METHODS.find(m => m.id === methodId)!;
  const methodDescription = uiLang === 'ar' ? method.descAr : method.descEn;
  const summary = assessmentSummary(methodId, objectiveCount, uiLang === 'ar');
  const previewRows = result?.methodId === methodId
    ? assessmentPreviewRows(result, lang === 'ar')
    : assessmentPreviewShape(methodId, lang === 'ar');
  const stranded = subjectHidden?.[subjectIdx] === true;

  // A refusal, an error or the spinner sits under the form, out of sight of a docked button: bring it into view.
  const statusPhase = generationPhase({ loading, cancelled, failed: !!(error && topic.trim()) });
  const statusY = useRef(0);
  const reduceMotion = useReduceMotion();
  useLayoutEffect(() => {
    if (isDesktop || statusPhase === 'idle') return;
    scrollRef.current?.scrollTo({ y: Math.max(0, statusY.current - SPACE.lg), animated: !reduceMotion });
  }, [statusPhase, attempt]);
  const keyboardOpen = useKeyboardVisible();

  const action = (docked: boolean) => (
    <DockedAction
      summary={summary}
      label={loading ? t('assessmentGenerating') : t('assessmentGenerate')}
      onPress={() => generate()}
      loading={loading}
      disabled={!topic.trim() || objectiveCount === 0}
      hint={topic.trim() ? t('assessmentNeedObjective') : t('genNeedLessonHint')}
      accent={ACCENT}
      docked={docked}
    />
  );

  const form = (
    <>
      <LessonCard
        gradeLabel={gradeNames[gradeIdx]!}
        subjectLabel={subjectNames[subjectIdx]!}
        subjectId={subjects[subjectIdx].id}
        topic={topic}
        grounded={!!pickedLesson.lessonId}
        expanded={lessonOpen || stranded}
        locked={!topic.trim() || stranded}
        onToggle={() => setLessonOpen(open => !open)}
      >
        <PickerField label={t('grade')} value={gradeNames[gradeIdx]} options={gradeNames} onChange={setGradeIdx} hidden={teacherScope.gradeHidden} colors={colors} isRTL={isRTL} accent={accentInk} />
        <StrandedSelectionNote hidden={subjectHidden} index={subjectIdx} message={t(teacherScope.strandedNoteKey(grades[gradeIdx].id, subjectIdx))} isRTL={isRTL} colors={colors} />
        <PickerField label={t('subjects')} value={subjectNames[subjectIdx]} options={subjectNames} onChange={setSubjectIdx} colors={colors} isRTL={isRTL} accent={accentInk} hidden={subjectHidden} />
        {/* Single lessons only: an objective belongs to a lesson, not to a unit or a semester. */}
        <TopicSelector
          subjectId={subjects[subjectIdx].id}
          gradeId={grades[gradeIdx].id}
          value={topic}
          onChange={text => { setTopic(text); setError(''); }}
          onSelectionDetail={pickedLesson.onSelectionDetail}
          allowedKinds={['lesson']}
          lang={lang}
          isRTL={isRTL}
          colors={colors}
          accent={accentInk}
          hasError={!!error && !topic}
          t={t}
        />
        {error && !topic.trim() ? <Text style={[styles.note, { color: colors.destructive, textAlign: align }]}>{error}</Text> : null}
      </LessonCard>

      <View style={styles.field}>
        <ChipGroup
          single
          label={t('assessmentMethodLabel')}
          options={METHODS.map(m => ({ id: m.id, label: uiLang === 'ar' ? m.ar : m.en }))}
          selected={new Set<AssessmentMethodId>([methodId])}
          onToggle={id => setMethodIdx(ASSESSMENT_METHOD_IDS.indexOf(id))}
          accent={ACCENT}
        />
        <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{methodDescription}</Text>
      </View>

      <View style={styles.field}>
        {lessonObjectives.length > 0 ? (
          <>
            <ChipGroup
              label={t('assessmentObjectivesLabel')}
              options={lessonObjectives.map((text, i) => ({ id: String(i), label: objectiveChipLabel(text) }))}
              selected={pickedObjectives}
              onToggle={toggleObjective}
              accent={ACCENT}
            />
            <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]} aria-live="polite">
              {t(pickedObjectives.size >= MAX_OBJECTIVES ? 'assessmentObjectivesMax' : 'assessmentObjectivesHint')}
            </Text>
          </>
        ) : null}
        <View style={[surface, styles.typedCard]}>
          <Text style={[styles.fieldLabel, { color: colors.foreground, textAlign: align }]}>
            {t(lessonObjectives.length > 0 ? 'assessmentObjectiveTyped' : 'assessmentObjectivesLabel')}
          </Text>
          {lesson && lessonObjectives.length === 0 ? (
            <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('assessmentObjectiveOnlyTyped')}</Text>
          ) : null}
          <TextInput
            accessibilityLabel={t(lessonObjectives.length > 0 ? 'assessmentObjectiveTyped' : 'assessmentObjectivesLabel')}
            style={[styles.input, { color: colors.foreground, backgroundColor: colors.muted, borderColor: colors.controlBorder, textAlign: align }]}
            placeholder={t('assessmentObjectivePlaceholder')}
            placeholderTextColor={colors.mutedForeground}
            value={typedObjective}
            onChangeText={text => { setTypedObjective(text); setError(''); }}
            maxLength={MAX_OBJECTIVE_CHARS}
            multiline
          />
        </View>
      </View>

      <Stepper label={t('assessmentLevelLabel')} options={levelLabels} index={levelIdx} onChange={setLevelIdx} accent={ACCENT} />
    </>
  );

  const side = (
    <>
      <PaperPreview
        title={uiLang === 'ar' ? method.ar : method.en}
        subtitle={`${topic.trim() || t('selectLesson')} · ${gradeNames[gradeIdx]}`}
        rows={previewRows}
        more=""
        footer={[lang === 'ar' ? method.instrumentHeadingAr : method.instrumentHeadingEn, '']}
        note={t('assessmentPreviewNote')}
        accent={ACCENT}
        nameLine={false}
      />
      {action(false)}
    </>
  );

  const topPad = insets.top + (insets.top === 0 ? 16 : 0);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{ paddingBottom: DOCKED_BAR_HEIGHT + SPACE.xxl + insets.bottom, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ToolHeader topPad={topPad} isRTL={isRTL} title={t('toolAssessmentMethodsTitle')} concept="assessment-methods" eyebrow={{ icon: conceptOf('assessment-methods').icon, label: t('assessmentMethodsBadge') }} />

        <View style={{ padding: isDesktop ? SPACE.xxl : SPACE.xl }}>
          <GeneratorLayout form={form} side={side} isDesktop={isDesktop} />
        </View>

        <View onLayout={e => { statusY.current = e.nativeEvent.layout.y; }}>
          <GenerationStatus
            phase={statusPhase}
            loadingLabel={t('assessmentGenerating')}
            errorDetail={error}
            onCancel={() => abortRef.current?.abort()}
            onRetry={() => generate()}
            colors={colors}
            isRTL={isRTL}
            lang={uiLang}
            accent={accentInk}
            t={t}
          />
        </View>

        {result && !loading ? (
          <>
            <AiFallbackNotice kinds={['assessment-method']} onRetry={() => generate()} isRTL={isRTL} />
            <View style={styles.result}>
              {generated ? (
                <GroundingNotice
                  grounded={generated.grounded}
                  lessonTitle={generated.lesson ? (outLang === 'ar' ? generated.lesson.titleAr : generated.lesson.titleEn) : null}
                  isRTL={isRTL}
                  colors={colors}
                  labels={{
                    grounded: (l: string) => t('groundedInCurriculum', l),
                    generic: t('notGroundedTitle'),
                    genericHint: t('notGroundedHint'),
                  }}
                />
              ) : null}
              <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('assessmentDraftNote')}</Text>
              <AssessmentSheetView sheet={result} onChange={setResult} isAr={outLang === 'ar'} wide={isDesktop} />
              <View style={[styles.actions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <PressableScale
                  onPress={() => setShowExport(true)}
                  style={[styles.actionBtn, { backgroundColor: ACCENT, borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                >
                  <Ionicons name="share-outline" size={ICON.md} color={textOn(ACCENT)} />
                  <Text style={[styles.actionText, { color: textOn(ACCENT) }]}>{t('exportBtn')}</Text>
                </PressableScale>
                <PressableScale
                  onPress={() => generate({ regenerate: true })}
                  style={[styles.actionBtn, { backgroundColor: colors.card, borderColor: accentInk, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                >
                  <Ionicons name="refresh-outline" size={ICON.md} color={accentInk} />
                  <Text style={[styles.actionText, { color: accentInk }]}>{t('assessmentRegenerate')}</Text>
                </PressableScale>
              </View>
            </View>
          </>
        ) : null}
      </ScrollView>
      {isDesktop ? null : action(true)}

      <ExportMenu
        visible={showExport}
        onClose={() => setShowExport(false)}
        onShare={handleShareText}
        onCopy={handleCopy}
        onPDF={handlePDF}
        onWord={handleWord}
        printStyle={{ value: printStyle, onChange: setPrintStyle }}
        isRTL={isRTL}
        loadingPDF={loadingPDF}
        loadingWord={loadingWord}
        labels={{
          title: t('exportTitle'),
          shareLabel: t('exportShareText'), shareSub: t('exportShareTextSub'),
          copyLabel: t('exportCopy'), copySub: t('exportCopySub'),
          pdfLabel: t('exportPDF'), pdfSub: t('exportPDFSub'),
          wordLabel: t('exportWord'), wordSub: t('exportWordSub'),
          cancel: t('cancel'),
        }}
      />
      <Toast visible={toastVisible} message={toastMsg} onHide={() => setToastVisible(false)} bottomOffset={toastLift({ isDesktop, barHidden: false, keyboardOpen })} />
    </View>
  );
}

/**
 * The sheet, in the language it was written in: the task, then the instrument. `wide` draws a levelled instrument as
 * the printed table; on a phone five columns of sentences are unreadable, so each criterion lists its levels instead.
 */
function AssessmentSheetView({ sheet, onChange, isAr, wide }: {
  sheet: AssessmentSheet;
  onChange: (sheet: AssessmentSheet) => void;
  isAr: boolean;
  wide: boolean;
}) {
  const colors = useColors();
  const surface = useSurface();
  const t = getT(isAr ? 'ar' : 'en');
  const ink = readableOn(ACCENT, colors.card);
  const row = { flexDirection: isAr ? 'row-reverse' : 'row' } as const;
  const align = { textAlign: isAr ? 'right' : 'left', writingDirection: isAr ? 'rtl' : 'ltr' } as const;
  const method = methodRow(sheet.methodId);
  const { kind, criteria, reteach } = sheet.instrument;
  const levels = LEVELS.map(l => (isAr ? l.ar : l.en));
  const checks = CHECK_LABELS[isAr ? 'ar' : 'en'];

  const heading = (text: string | undefined) => (
    <Text accessibilityRole="header" style={[styles.heading, align, { color: ink }]}>{text}</Text>
  );
  const answer = (i: number) => (
    <View style={styles.answer}>
      <Text style={[styles.smallLabel, align, { color: colors.mutedForeground }]}>{t('assessmentModelAnswer')}</Text>
      <EditableText
        value={sheet.task.items[i]!.modelAnswer ?? ''}
        onChange={modelAnswer => onChange(withSheetItem(sheet, i, { modelAnswer }))}
        label={t('assessmentAnswerEdit', i + 1)}
        isAr={isAr}
        muted
      />
    </View>
  );
  const criterionText = (c: SheetCriterion, i: number) => (
    <EditableText
      value={c.text}
      onChange={text => onChange(withSheetCriterion(sheet, i, { text }))}
      label={t('assessmentCriterionEdit', i + 1)}
      isAr={isAr}
    />
  );
  const levelText = (c: SheetCriterion, i: number, level: number) => (
    <EditableText
      value={c.levels?.[level] ?? ''}
      onChange={text => onChange(withSheetCriterion(sheet, i, { levels: levels.map((_, k) => (k === level ? text : c.levels?.[k] ?? '')) }))}
      label={`${levels[level]}: ${t('assessmentCriterionEdit', i + 1)}`}
      isAr={isAr}
      muted
    />
  );
  /** The table's head: the criterion column, then one narrow or equal column per level or tick. */
  const tableHead = (columns: readonly string[], cell: object) => (
    <View style={[styles.tableRow, row, { backgroundColor: ACCENT }]}>
      <Text style={[styles.th, styles.criterionCell, align, { color: textOn(ACCENT) }]}>{t('assessmentCriterion')}</Text>
      {columns.map(c => <Text key={c} style={[styles.th, cell, { color: textOn(ACCENT) }]}>{c}</Text>)}
    </View>
  );

  return (
    <>
      <View style={[surface, styles.card]}>
        {heading(isAr ? method?.taskHeadingAr : method?.taskHeadingEn)}
        <View style={styles.answer}>
          <Text style={[styles.smallLabel, align, { color: colors.mutedForeground }]}>{t('assessmentTaskNote')}</Text>
          <EditableText
            value={sheet.task.teacherNote}
            onChange={note => onChange(withSheetNote(sheet, note))}
            label={t('assessmentNoteEdit')}
            isAr={isAr}
          />
        </View>
        {sheet.task.items.map((item, i) => (
          <View key={i} style={[styles.item, row]}>
            <Text style={[styles.itemNumber, { color: ink }]}>{i + 1}</Text>
            <View style={styles.itemBody}>
              <EditableText
                value={item.text}
                onChange={text => onChange(withSheetItem(sheet, i, { text }))}
                label={t('assessmentItemEdit', i + 1)}
                isAr={isAr}
              />
              {/* An exit ticket's answers are its instrument, so they are drawn below, once. */}
              {item.modelAnswer !== undefined && kind !== 'answer-key' ? answer(i) : null}
            </View>
          </View>
        ))}
      </View>

      <View style={[surface, styles.card]}>
        {heading(isAr ? method?.instrumentHeadingAr : method?.instrumentHeadingEn)}
        {kind === 'answer-key' ? (
          <>
            {sheet.task.items.map((_, i) => (
              <View key={i} style={[styles.item, row]}>
                <Text style={[styles.itemNumber, { color: ink }]}>{i + 1}</Text>
                <View style={styles.itemBody}>{answer(i)}</View>
              </View>
            ))}
            {/* Present, not non-empty: a line cleared to be rewritten keeps its box. */}
            {reteach !== undefined ? (
              <View style={[styles.reteach, { backgroundColor: colors.muted }]}>
                <EditableText
                  value={reteach}
                  onChange={line => onChange(withSheetReteach(sheet, line))}
                  label={t('assessmentReteachEdit')}
                  isAr={isAr}
                />
              </View>
            ) : null}
          </>
        ) : !usesLevels(kind) ? (
          <View style={[styles.table, { borderColor: colors.border }]}>
            {tableHead(checks, styles.tickCell)}
            {criteria.map((c, i) => (
              <View key={i} style={[styles.tableRow, row, styles.ruled, { borderTopColor: colors.border }]}>
                <View style={styles.criterionCell}>{criterionText(c, i)}</View>
                {checks.map(label => (
                  <View key={label} style={styles.tickCell}>
                    <View style={[styles.tickBox, { borderColor: colors.controlBorder }]} />
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : wide ? (
          <View style={[styles.table, { borderColor: colors.border }]}>
            {tableHead(levels, styles.levelCell)}
            {criteria.map((c, i) => (
              <View key={i} style={[styles.tableRow, row, styles.ruled, { borderTopColor: colors.border }]}>
                <View style={styles.criterionCell}>{criterionText(c, i)}</View>
                {levels.map((label, k) => <View key={label} style={styles.levelCell}>{levelText(c, i, k)}</View>)}
              </View>
            ))}
          </View>
        ) : (
          criteria.map((c, i) => (
            <View key={i} style={[styles.criterion, i > 0 ? styles.ruled : null, { borderTopColor: colors.border }]}>
              {criterionText(c, i)}
              {levels.map((label, k) => (
                <View key={label} style={styles.answer}>
                  <Text style={[styles.smallLabel, align, { color: ink }]}>{label}</Text>
                  {levelText(c, i, k)}
                </View>
              ))}
            </View>
          ))
        )}
      </View>
    </>
  );
}

/** Text the teacher can change where it stands. It grows with what it holds: a web textarea does not by itself. */
function EditableText({ value, onChange, label, isAr, muted = false }: {
  value: string; onChange: (text: string) => void; label: string; isAr: boolean; muted?: boolean;
}) {
  const colors = useColors();
  const [height, setHeight] = useState(0);
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChange}
      // Plus the 1px border on both edges, which the content's height leaves out.
      onContentSizeChange={e => setHeight(Math.ceil(e.nativeEvent.contentSize.height) + 2)}
      multiline
      // A web textarea is two rows tall unless told otherwise.
      {...(Platform.OS === 'web' ? { rows: 1 } : null)}
      scrollEnabled={false}
      style={[
        styles.editable,
        {
          minHeight: Math.max(44, height),
          color: muted ? colors.mutedForeground : colors.foreground,
          borderColor: colors.border,
          textAlign: isAr ? 'right' : 'left',
          writingDirection: isAr ? 'rtl' : 'ltr',
        },
      ]}
    />
  );
}

/** The shared dropdown, its selected row tinted with the tool's ink (as on the other generator screens). */
function PickerField(props: React.ComponentProps<typeof SharedPickerField>) {
  const picked = selectedRow(props.accent, props.colors.card);
  return <SharedPickerField selectedTint={picked.fill} {...props} accent={picked.ink} />;
}

const styles = StyleSheet.create({
  field: { gap: SPACE.sm },
  fieldLabel: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 22 },
  typedCard: { padding: SPACE.md, gap: SPACE.sm },
  input: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, minHeight: 72, padding: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md },
  result: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.md, gap: SPACE.lg },
  card: { padding: SPACE.lg, gap: SPACE.md },
  heading: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  smallLabel: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption },
  item: { gap: SPACE.sm, alignItems: 'flex-start' },
  itemNumber: { minWidth: 20, textAlign: 'center', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, lineHeight: 44 },
  itemBody: { flex: 1, minWidth: 0, gap: SPACE.sm },
  answer: { gap: SPACE.xs },
  reteach: { padding: SPACE.md, borderRadius: RADIUS.sm },
  table: { borderWidth: 1, borderRadius: RADIUS.sm },
  tableRow: { alignItems: 'stretch' },
  ruled: { borderTopWidth: 1 },
  th: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption, textAlign: 'center' },
  criterionCell: { flex: 1.2, minWidth: 0, padding: SPACE.sm },
  levelCell: { flex: 1, minWidth: 0, padding: SPACE.sm },
  tickCell: { width: 72, paddingVertical: SPACE.sm, alignItems: 'center', justifyContent: 'center' },
  tickBox: { width: 20, height: 20, borderWidth: 1.5, borderRadius: RADIUS.xs },
  criterion: { gap: SPACE.sm, paddingTop: SPACE.md },
  editable: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 26, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.sm },
  actions: { gap: SPACE.sm },
  actionBtn: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md },
  actionText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label, flexShrink: 1, textAlign: 'center' },
});
