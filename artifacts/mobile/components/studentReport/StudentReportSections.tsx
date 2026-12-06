/**
 * The report's three lenses, stacked on the student's page: التحصيل (marks and
 * the competency strip, per semester), الإتقان (per lesson, latest evidence, not
 * per semester) and المهارات (the five teacher-rated skills and the note, per
 * semester). They stand side by side and are never merged into one number.
 *
 * Skills are rated in place with the same cycle and the same look as the class
 * grid (`SkillsTab`): unrated, 1, 2, 3, 4, unrated. A level is always said in
 * words; an unrated skill says «لم يُقيَّم بعد», never a default. A lesson with
 * too little evidence says «أدلة غير كافية», never a level, and a teacher
 * override keeps what the evidence says beside it.
 *
 * Ordering lives in `services/studentReportSaves.ts` (tested there): saves to
 * one control go out in tap order and only the newest one's failure rolls the
 * control back; a load only lands if it is still the newest, and it waits for
 * saves in flight so it reads them back. Changing the semester reloads marks,
 * ratings and the note; the understanding lens stays on screen meanwhile. An
 * unsaved note draft is kept per semester, so switching back restores it.
 *
 * The note here is the REPORT's note, one per semester, labelled «ملاحظة المعلّم
 * في التقرير» so it is not mistaken for the record's own «ملاحظة المعلم» lower on
 * the same page (a different field that stays with the student all year).
 *
 * Colours come from `useColors()` (never `palette`); the semester choice is a
 * radio group (`aria-checked`). The note box sits in the page's ScrollView: the
 * root Stack already lifts it above the keyboard, so no KeyboardAvoidingView.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  COMPETENCY_LABELS,
  REPORT_NOTE_MAX,
  SKILL_KEYS,
  nextSkillLevel,
  semesterOf,
  type LevelName,
  type ReportLesson,
  type Semester,
  type SkillKey,
  type SkillLevel,
  type StudentReport,
} from '@workspace/student-report';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { LoadError } from '@/components/ui/LoadError';
import { PressableScale } from '@/components/ui/PressableScale';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { getStudentReport, putReportNote, putSkillRating } from '@/services/studentReport';
import {
  cellLabel,
  lessonEvidenceLine,
  levelFillOpacity,
  marksLine,
  noteCounter,
  percentText,
  responsibilityHintText,
  skillLabel,
  supportingLine,
  withConfirmed,
  withRating,
} from '@/services/studentReportView';
import { createLatestGate, createSaveLanes } from '@/services/studentReportSaves';
import { LEVEL_LABEL } from '@/services/exportText';
import { formatListDate } from '@/services/evaluationRow';
import { textOn, tintOver } from '@/services/readableColor';
import { toArabicDigits } from '@/services/labFormat';

const TARGET = 44;
const NOTE = 'note';

export function StudentReportSections({
  classId,
  studentId,
  onReport,
  onExport,
}: {
  classId: string;
  studentId: string;
  /** The report on screen, or null while it loads or failed. */
  onReport?: (report: StudentReport | null, semester: Semester) => void;
  /**
   * Prints the report on screen as a PDF. The button shows only once the
   * selected semester's report has loaded; it prints the SAVED note, so an
   * unsaved draft gets a hint beside it. A rejection shows an error here.
   */
  onExport?: (report: StudentReport) => Promise<void>;
}) {
  const colors = useColors();
  const surface = useSurface();
  const { t, lang, isRTL } = useLanguage();
  const isAr = lang === 'ar';
  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';

  const [semester, setSemester] = useState<Semester>(() => semesterOf(new Date()));
  // The last report loaded for this student, whatever its semester: its
  // understanding lens stays up while another semester loads.
  const [report, setReport] = useState<StudentReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveError, setSaveError] = useState<'rating' | 'note' | null>(null);
  const [note, setNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [openLesson, setOpenLesson] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  // State lands a render late; a second tap in the same frame must not print twice.
  const exportBusy = useRef(false);
  // Bumped whenever the screen is replaced (every load) or goes away, so an
  // export waiting on saves can tell its report is no longer the one shown.
  const screenSeq = useRef(0);

  const [gate] = useState(createLatestGate);
  const [ratingLanes] = useState(() => createSaveLanes<SkillLevel | null>());
  const [noteLanes] = useState(() => createSaveLanes<string>());
  const onReportRef = useRef(onReport);
  onReportRef.current = onReport;
  // Unsaved note text per semester, so flipping semesters and back restores what
  // was typed. Cleared for a semester once its note saves; a new student is a
  // new mount (the page keys this component), so it starts empty.
  const drafts = useRef(new Map<Semester, string>());

  const load = useCallback(async () => {
    const token = gate.begin();
    screenSeq.current += 1;
    const sem = semester;
    setLoading(true);
    setLoadFailed(false);
    setSaveError(null);
    setExportFailed(false);
    setSavingNote(false);
    // Saves still in flight belong to the screen being replaced: they finish,
    // but never write into this one; and the load reads them back.
    ratingLanes.reset();
    noteLanes.reset();
    await Promise.all([ratingLanes.settled(), noteLanes.settled()]);
    if (!gate.isCurrent(token)) return;
    try {
      const r = await getStudentReport(classId, studentId, sem);
      if (!gate.isCurrent(token)) return; // a newer load (another semester) won
      ratingLanes.reset(SKILL_KEYS.map(k => [k, r.skills.ratings[k] ?? null] as [string, SkillLevel | null]));
      noteLanes.reset([[NOTE, r.note]]);
      setReport(r);
      setNote(drafts.current.get(sem) ?? r.note);
    } catch {
      if (gate.isCurrent(token)) setLoadFailed(true);
    } finally {
      if (gate.isCurrent(token)) setLoading(false);
    }
  }, [classId, studentId, semester, gate, ratingLanes, noteLanes]);

  useEffect(() => {
    void load();
    return () => {
      gate.invalidate();
      screenSeq.current += 1;
    };
  }, [load, gate]);

  // Marks, ratings and the note are only shown for the semester they belong to.
  const current = report && !loading && !loadFailed && report.semester === semester ? report : null;

  useEffect(() => {
    onReportRef.current?.(current, semester);
  }, [current, semester]);

  const setRating = (sem: Semester, skill: SkillKey, level: SkillLevel | null) =>
    setReport(r =>
      r && r.semester === sem ? { ...r, skills: { ...r.skills, ratings: withRating(r.skills.ratings, skill, level) } } : r,
    );

  const rate = (skill: SkillKey, shown: SkillLevel | null) => {
    if (!current) return;
    const next = nextSkillLevel(shown);
    const sem = semester;
    setSaveError(null);
    setRating(sem, skill, next); // optimistic; a failed save puts it back
    void ratingLanes.save(skill, next, () => putSkillRating(classId, studentId, skill, sem, next)).then(out => {
      if (out.kind !== 'failed') return;
      setRating(sem, skill, out.confirmed ?? null);
      setSaveError('rating');
    });
  };

  const saveNote = () => {
    if (!current || savingNote) return;
    const draft = note;
    const stored = draft.trim(); // the server trims; an empty note clears it
    const sem = semester;
    setSavingNote(true);
    setSaveError(null);
    void noteLanes.save(NOTE, stored, () => putReportNote(classId, studentId, sem, draft)).then(out => {
      if (out.kind === 'stale') return;
      setSavingNote(false);
      if (out.kind === 'saved') {
        setReport(r => (r && r.semester === sem ? { ...r, note: stored } : r));
        if (drafts.current.get(sem) === draft) drafts.current.delete(sem);
        // Keep what the teacher typed since; otherwise settle on what was stored.
        setNote(cur => (cur === draft ? stored : cur));
      } else if (out.kind === 'failed') {
        setSaveError('note'); // the draft stays, so nothing typed is lost
      }
    });
  };

  const exportPdf = async () => {
    if (!current || !onExport || exportBusy.current) return;
    exportBusy.current = true;
    setExporting(true);
    setExportFailed(false);
    // Print what the server holds: a rating or the note still saving is waited
    // for, and the paper takes the lanes' confirmed values, so a save that fails
    // cannot leave the PDF disagreeing with the record.
    const screen = screenSeq.current;
    const shown = current;
    try {
      await Promise.all([ratingLanes.settled(), noteLanes.settled()]);
      // A load (another semester, a retry) or leaving the page replaced the
      // screen while we waited: its lanes were reset, so print nothing.
      if (screenSeq.current !== screen) return;
      await onExport(withConfirmed(shown, k => ratingLanes.confirmed(k), noteLanes.confirmed(NOTE)));
    } catch {
      setExportFailed(true);
    } finally {
      exportBusy.current = false;
      setExporting(false);
    }
  };

  const levelWord = (k: LevelName | null) => (k ? LEVEL_LABEL[k][isAr ? 'ar' : 'en'] : '—');
  const dateLabel = (iso: string) => formatListDate(iso, isAr ? 'ar' : 'en') ?? iso.slice(0, 10);
  const competencyLabel = (key: string) =>
    COMPETENCY_LABELS[key as keyof typeof COMPETENCY_LABELS]?.[isAr ? 'ar' : 'en'] ?? key;

  const heading = (key: 'reportMarksTitle' | 'reportUnderstandingTitle' | 'reportSkillsTitle') => (
    <Text accessibilityRole="header" style={[styles.heading, { color: colors.foreground, textAlign: align }]}>
      {t(key)}
    </Text>
  );
  const muted = (text: string) => (
    <Text style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{text}</Text>
  );
  const spinner = <ActivityIndicator color={colors.primary} style={{ marginVertical: SPACE.md }} />;

  const lessonState = (l: ReportLesson) => {
    if (l.state === 'insufficient') return { words: t('reportInsufficient'), quiet: true };
    if (l.state === 'override') return { words: t('reportOverride'), quiet: false };
    return { words: levelWord(l.levelKey), quiet: false };
  };

  const noteChanged = current ? note.trim() !== current.note : false;
  const noteDisabled = !noteChanged || savingNote;

  return (
    <View style={styles.wrap}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('reportSemesterLabel')}
        style={[styles.bar, { flexDirection: row }]}
      >
        {([1, 2] as const).map(s => {
          const on = semester === s;
          return (
            <PressableScale
              key={s}
              accessibilityRole="radio"
              aria-checked={on}
              onPress={() => {
                if (!on) setSemester(s);
              }}
              style={[
                styles.chip,
                { borderColor: on ? colors.primary : colors.controlBorder, backgroundColor: on ? colors.primary : 'transparent' },
              ]}
            >
              <Text
                style={{
                  color: on ? colors.primaryForeground : colors.foreground,
                  fontFamily: on ? 'ReadexPro_700Bold' : 'ReadexPro_500Medium',
                  fontSize: TYPE.caption,
                }}
              >
                {t(s === 1 ? 'reportSemester1' : 'reportSemester2')}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      {current && onExport ? (
        <View style={{ gap: SPACE.xs }}>
          <View style={[styles.line, { flexDirection: row }]}>
            <PressableScale
              onPress={() => void exportPdf()}
              disabled={exporting}
              accessibilityRole="button"
              aria-disabled={exporting}
              aria-busy={exporting}
              style={[styles.save, styles.exportButton, { flexDirection: row, backgroundColor: colors.primary, opacity: exporting ? 0.6 : 1 }]}
            >
              {exporting ? (
                <ActivityIndicator size="small" color={colors.primaryForeground} />
              ) : (
                <Ionicons name="document-outline" size={ICON.md} color={colors.primaryForeground} />
              )}
              <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.label }}>
                {t('reportExportPdf')}
              </Text>
            </PressableScale>
            {noteChanged ? (
              <Text style={[styles.hint, { color: colors.mutedForeground, flex: 1, textAlign: align }]}>
                {t('reportExportNoteUnsaved')}
              </Text>
            ) : null}
          </View>
          {exportFailed ? (
            <View accessibilityRole="alert" style={[styles.line, { flexDirection: row }]}>
              <Ionicons name="alert-circle" size={ICON.md} color={colors.destructive} />
              <Text style={[styles.body, { color: colors.destructive, flex: 1, textAlign: align }]}>{t('reportExportFailed')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {loadFailed ? <LoadError message={t('reportLoadFailed')} onRetry={() => void load()} /> : null}
      {saveError ? (
        <View accessibilityRole="alert" style={[styles.saveError, { flexDirection: row, borderColor: colors.destructive }]}>
          <Ionicons name="alert-circle" size={ICON.lg} color={colors.destructive} />
          <Text style={[styles.body, { color: colors.destructive, flex: 1, textAlign: align }]}>
            {t(saveError === 'note' ? 'reportNoteSaveFailed' : 'reportSaveFailed')}
          </Text>
          <Pressable
            onPress={() => setSaveError(null)}
            accessibilityRole="button"
            accessibilityLabel={t('close')}
            style={styles.iconButton}
          >
            <Ionicons name="close" size={ICON.md} color={colors.destructive} />
          </Pressable>
        </View>
      ) : null}

      {/* التحصيل — per semester */}
      {heading('reportMarksTitle')}
      {current ? (
        <View style={[surface, styles.card]}>
          {current.marks.percent === null ? (
            muted(t('reportNoMarks'))
          ) : (
            <>
              <Text style={[styles.figure, { color: colors.foreground, textAlign: align }]}>
                {marksLine({ earned: current.marks.earned, total: current.marks.total, percent: current.marks.percent }, isAr)}
              </Text>
              <Text style={[styles.body, { color: colors.foreground, textAlign: align }]}>{levelWord(current.marks.levelKey)}</Text>
              {current.marks.competencies.map(c => (
                <View key={c.key} style={{ gap: SPACE.xs }}>
                  <View style={[styles.line, { flexDirection: row }]}>
                    <Text style={[styles.body, { color: colors.foreground, flex: 1, textAlign: align }]}>{competencyLabel(c.key)}</Text>
                    <Text style={[styles.body, { color: c.percent === null ? colors.mutedForeground : colors.foreground }]}>
                      {c.percent === null ? t('reportCompetencyInsufficient') : percentText(c.percent, isAr)}
                    </Text>
                  </View>
                  {c.percent !== null ? (
                    <View style={[styles.track, { backgroundColor: colors.muted }]}>
                      <View
                        style={[
                          styles.trackFill,
                          {
                            width: `${Math.max(2, Math.min(100, c.percent))}%`,
                            backgroundColor: colors.primary,
                            alignSelf: isRTL ? 'flex-end' : 'flex-start',
                          },
                        ]}
                      />
                    </View>
                  ) : null}
                </View>
              ))}
              {current.marks.exams.length > 0 ? (
                <View style={[styles.exams, { borderColor: colors.border }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground, textAlign: align }]}>{t('reportExams')}</Text>
                  {current.marks.exams.map(e => (
                    <View key={e.evaluationId} style={[styles.line, { flexDirection: row }]}>
                      <Text style={[styles.body, { color: colors.foreground, flex: 1, textAlign: align }]} numberOfLines={2}>
                        {e.title}
                        <Text style={{ color: colors.mutedForeground }}>{` · ${dateLabel(e.submittedAt)}`}</Text>
                      </Text>
                      <Text style={[styles.body, { color: colors.foreground }]}>{percentText(e.percent, isAr)}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          )}
          {current.marks.heldBackProvisional > 0 ? (
            <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>
              {`${t('reportHeldBack')}: ${isAr ? toArabicDigits(String(current.marks.heldBackProvisional)) : current.marks.heldBackProvisional}`}
            </Text>
          ) : null}
        </View>
      ) : loading ? (
        spinner
      ) : null}

      {/* الإتقان — not per semester: stays while another semester loads */}
      {heading('reportUnderstandingTitle')}
      {report ? (
        <View style={[surface, styles.card]}>
          {report.understanding.lessons.length === 0
            ? muted(t('reportNoLessons'))
            : report.understanding.lessons.map((l, i) => {
                const key = l.lessonId ?? '__other__';
                const open = openLesson === key;
                const state = lessonState(l);
                const support = supportingLine(l.supporting, isAr);
                const evidence =
                  l.state === 'override'
                    ? `${t('reportEvidenceLevel')}: ${l.computedLevelKey ? levelWord(l.computedLevelKey) : t('reportInsufficient')}`
                    : '';
                return (
                  <View
                    key={key}
                    style={[styles.lesson, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      aria-expanded={open}
                      accessibilityLabel={`${l.titleAr}: ${state.words}`}
                      onPress={() => setOpenLesson(open ? null : key)}
                      style={({ pressed }) => [styles.line, { flexDirection: row, minHeight: TARGET, opacity: pressed ? 0.8 : 1 }]}
                    >
                      <Text style={[styles.body, { color: colors.foreground, flex: 1, textAlign: align }]}>{l.titleAr}</Text>
                      <Text
                        style={{
                          color: state.quiet ? colors.mutedForeground : colors.foreground,
                          fontFamily: state.quiet ? 'Almarai_400Regular' : 'ReadexPro_600SemiBold',
                          fontSize: TYPE.caption,
                        }}
                      >
                        {state.words}
                      </Text>
                      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={ICON.md} color={colors.mutedForeground} />
                    </Pressable>
                    <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>
                      {[lessonEvidenceLine(l, isAr, dateLabel), evidence, support].filter(Boolean).join(' · ')}
                    </Text>
                    {open
                      ? l.objectives.map(o => (
                          <View key={o.objectiveId} style={[styles.line, { flexDirection: row, paddingHorizontal: SPACE.sm }]}>
                            <Text style={[styles.body, { color: colors.foreground, flex: 1, textAlign: align }]}>
                              {o.titleAr || o.objectiveId}
                            </Text>
                            <Text style={[styles.body, { color: colors.foreground }]}>{percentText(o.percent, isAr)}</Text>
                          </View>
                        ))
                      : null}
                  </View>
                );
              })}
        </View>
      ) : loading ? (
        spinner
      ) : null}

      {/* المهارات — per semester */}
      {heading('reportSkillsTitle')}
      {current ? (
        <View style={[surface, styles.card]}>
          {SKILL_KEYS.map(k => {
            const level = current.skills.ratings[k] ?? null;
            const fill = level === null ? colors.card : tintOver(colors.primary, levelFillOpacity(level), colors.card);
            const ink = level === null ? colors.foreground : textOn(fill);
            const words = cellLabel(level, isAr);
            const hint = k === 'responsibility' ? responsibilityHintText(current.skills.responsibility, isAr) : '';
            return (
              <View key={k} style={{ gap: SPACE.xs }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${skillLabel(k, isAr)}: ${words}`}
                  onPress={() => rate(k, level)}
                  style={({ pressed }) => [
                    styles.cell,
                    {
                      flexDirection: row,
                      backgroundColor: fill,
                      borderColor: level === null ? colors.border : fill,
                      borderStyle: level === null ? 'dashed' : 'solid',
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.body, { color: ink, flex: 1, textAlign: align }]} numberOfLines={1}>
                    {skillLabel(k, isAr)}
                  </Text>
                  <Text
                    style={{
                      color: level === null ? colors.mutedForeground : ink,
                      fontFamily: level === null ? 'Almarai_400Regular' : 'ReadexPro_700Bold',
                      fontSize: TYPE.caption,
                    }}
                  >
                    {words}
                  </Text>
                </Pressable>
                {hint ? <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>{hint}</Text> : null}
              </View>
            );
          })}

          <Text style={[styles.label, { color: colors.foreground, textAlign: align, marginTop: SPACE.sm }]}>
            {t('reportNoteLabel')}
          </Text>
          <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>{t('reportNoteHint')}</Text>
          <TextInput
            value={note}
            onChangeText={v => {
              setNote(v);
              drafts.current.set(semester, v);
              if (saveError === 'note') setSaveError(null);
            }}
            multiline
            maxLength={REPORT_NOTE_MAX}
            aria-label={t('reportNoteLabel')}
            style={[
              styles.input,
              { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background, textAlign: align },
            ]}
          />
          <View style={[styles.line, { flexDirection: row }]}>
            <Text style={[styles.hint, { color: colors.mutedForeground, flex: 1, textAlign: align }]}>
              {noteCounter(note.length, REPORT_NOTE_MAX, isAr)}
            </Text>
            <PressableScale
              onPress={saveNote}
              disabled={noteDisabled}
              aria-disabled={noteDisabled}
              aria-busy={savingNote}
              style={[styles.save, { backgroundColor: colors.primary, opacity: noteDisabled ? 0.5 : 1 }]}
            >
              <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.label }}>
                {t('reportNoteSave')}
              </Text>
            </PressableScale>
          </View>
        </View>
      ) : loading ? (
        spinner
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACE.sm },
  bar: { gap: SPACE.sm, flexWrap: 'wrap' },
  chip: {
    minHeight: TARGET,
    paddingHorizontal: SPACE.lg,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveError: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, alignItems: 'center', gap: SPACE.sm },
  iconButton: { minWidth: TARGET, minHeight: TARGET, alignItems: 'center', justifyContent: 'center' },
  heading: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, marginTop: SPACE.sm },
  card: { padding: SPACE.md, gap: SPACE.sm },
  figure: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.title },
  line: { alignItems: 'center', gap: SPACE.sm },
  track: { height: SPACE.xs + SPACE.xxs, borderRadius: RADIUS.xs, overflow: 'hidden' },
  trackFill: { height: SPACE.xs + SPACE.xxs, borderRadius: RADIUS.xs },
  exams: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: SPACE.sm, gap: SPACE.xs },
  lesson: { gap: SPACE.xs, paddingVertical: SPACE.xs },
  label: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption },
  body: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
  hint: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.micro },
  cell: {
    minHeight: TARGET,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACE.md,
    alignItems: 'center',
    gap: SPACE.sm,
  },
  input: {
    minHeight: 88,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: SPACE.md,
    textAlignVertical: 'top',
    fontFamily: 'Almarai_400Regular',
    fontSize: TYPE.label,
  },
  save: {
    minHeight: TARGET,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportButton: { gap: SPACE.sm },
});
