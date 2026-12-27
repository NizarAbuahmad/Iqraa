/**
 * TopicSelector
 *
 * Replaces the free-text topic <TextInput> on the three AI-tool screens.
 *
 * • When the KB has content for the chosen subject + grade, it shows a
 *   two-level cascade (الوحدة → الدرس):
 *     1. Unit picker  (first option = "Entire Book", then units grouped by semester)
 *     2. Lesson picker (first option = "Entire Unit", shown once a unit is picked)
 *   Topic is set only after a lesson (or entire-unit / entire-book) is chosen.
 * • When there is no KB content it falls back to a plain TextInput.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NationalBookBanner } from '@/components/ui/NationalBookBanner';
import {
  getLessonsForUnit, getUnitsForSubjectGrade, hasKBContent, trackOfUnit,
  type KBUnit,
} from '@/services/knowledgeBase';
import { DEMO_MODE } from '@/services/ai/demoMode';
import { initialTopicSelection } from '@/services/pickedLesson';
import { TYPE } from '@/constants/theme';
import {
  availableKinds, groupUnitsForPicker, scopeLabel, semestersAvailable,
  type ScopeKind, type ScopeSelection, type Semester,
} from '@/services/scopeSelection';

const ENTIRE_BOOK = '__entire_book__';
const ENTIRE_UNIT = '__entire_unit__';
/** Pseudo unit ids for «الفصل كاملًا»; they never reach getLessonsForUnit. */
const entireSemesterId = (s: Semester) => `__entire_sem_${s}__`;
const semesterFromId = (id: string | null): Semester | null =>
  id === entireSemesterId(1) ? 1 : id === entireSemesterId(2) ? 2 : null;
/** Pseudo unit ids for «المسار كاملًا» — one per track book (`KBBook.track`). */
const TRACK_PREFIX = '__entire_track_';
const entireTrackId = (bookId: string) => `${TRACK_PREFIX}${bookId}__`;
const trackFromId = (id: string | null): string | null =>
  id?.startsWith(TRACK_PREFIX) && id.endsWith('__') ? id.slice(TRACK_PREFIX.length, -2) : null;

type UnitSemesterGroup = {
  key: string;
  label: string;
  units: KBUnit[];
  /** A track's group: its book, for «المسار كاملًا». */
  trackBookId?: string;
};

/**
 * Group units under non-selectable headers: each semester of the subject's own
 * book, then each track book (`KBBook.track`, Grade 10's vocational English)
 * under «الفصل الأول · القطاع التجاري» — see `groupUnitsForPicker`.
 */
function groupUnitsBySemester(
  units: KBUnit[],
  t: (key: any) => string,
  lang: 'ar' | 'en',
): UnitSemesterGroup[] {
  return groupUnitsForPicker(units).map(g => {
    const sem = g.semester === 1 ? t('semester1Short') : t('semester2Short');
    const track = g.track ? (lang === 'ar' ? g.track.titleAr : g.track.titleEn) : null;
    return {
      key: track ? `sem-${g.semester}-${g.units[0]!.bookId}` : `sem-${g.semester}`,
      label: track ? `${sem} · ${track}` : sem,
      units: g.units,
      trackBookId: track ? g.units[0]!.bookId : undefined,
    };
  });
}

export type TopicSelectionDetail = {
  /** KB unit order (e.g. 5 for الوحدة 5); null for entire-book / nothing chosen. */
  unitOrder: number | null;
  unitTitle: string | null;
  lessonTitle: string | null;
  /**
   * The KB id of the lesson that was actually tapped — null for entire-unit
   * and entire-book, which are not a single lesson.
   *
   * The title string alone is not enough to identify it again: re-deriving
   * the lesson with `searchKBSemantic(lessonTitle)` — what the chat's
   * change-lesson sheet did — returns a *different* lesson for 16 of the
   * picker's 63 entries («قانون الجيوب» comes back as «قانون جيب التمام»), so
   * the teacher picked one lesson and the session pinned another. Pass the id
   * through and there is nothing to re-derive.
   */
  lessonId: string | null;
};

interface Props {
  subjectId: string;
  gradeId: string;
  /** Controlled topic string – parent owns this value. */
  value: string;
  onChange: (topic: string) => void;
  /** Optional structured selection info alongside the topic string. */
  onSelectionDetail?: (detail: TopicSelectionDetail) => void;
  /**
   * Which scopes to offer. Absent = what the picker has always offered (lesson,
   * entire unit, entire book). `'semester'` is opt-in, and is dropped when
   * there is only one semester or DEMO_MODE is on — see `availableKinds`.
   */
  allowedKinds?: readonly ScopeKind[];
  /** The structured selection (ids, not a title); null when nothing complete is picked. */
  onScopeChange?: (selection: ScopeSelection | null) => void;
  /**
   * The screen's offline generators can honour a unit / semester / book scope,
   * so `availableKinds` need not drop `semester` under DEMO_MODE (the offline
   * path is exactly what DEMO_MODE runs). Quiz, worksheet, homework and game
   * pass it; every other screen keeps today's behaviour until piece 3.
   */
  offlineWideScope?: boolean;
  /**
   * The lesson the screen was opened with, by id (a tool card carrying today's
   * lesson). Read once, on mount, and only while `value` holds a topic: the unit
   * and lesson pickers then open on it rather than on their placeholders.
   */
  initialLessonId?: string;
  lang: 'ar' | 'en';
  isRTL: boolean;
  colors: any;
  accent: string;
  hasError?: boolean;
  t: (key: any) => string;
}

export function TopicSelector({
  subjectId, gradeId, value, onChange, onSelectionDetail,
  allowedKinds, onScopeChange, offlineWideScope, initialLessonId,
  lang, isRTL, colors, accent, hasError, t,
}: Props) {
  const units = getUnitsForSubjectGrade(subjectId, gradeId);
  const kbAvailable = hasKBContent(subjectId, gradeId);
  const unitGroups = useMemo(() => groupUnitsBySemester(units, t, lang), [units, t, lang]);
  const kinds = availableKinds(gradeId, subjectId, allowedKinds, DEMO_MODE && !offlineWideScope);
  const semesters = kinds.includes('semester') ? semestersAvailable(gradeId, subjectId) : [];

  // Whether the teacher has picked anything in *this* component yet. On mount
  // nothing is selected, which is not the same as a selection being cleared —
  // and only the second should reach back and clear the parent's topic.
  const touched = React.useRef(false);
  // A carried lesson opens the pickers on itself. The derive effect below then
  // reports that lesson's own title and id, which is what the screen holds already.
  const [seed] = useState(() => (value.trim() ? initialTopicSelection(initialLessonId, gradeId, subjectId) : null));
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(seed?.unitId ?? null);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(seed?.lessonId ?? null);
  const [unitOpen, setUnitOpen] = useState(false);
  const [lessonOpen, setLessonOpen] = useState(false);

  const pickedSemester = semesterFromId(selectedUnitId);
  const pickedTrack = trackFromId(selectedUnitId);
  // «الكتاب كاملًا», «الفصل كاملًا» and «المسار كاملًا» pick no single unit, so no lesson picker follows.
  const isWide = selectedUnitId === ENTIRE_BOOK || pickedSemester !== null || pickedTrack !== null;
  const lessons = selectedUnitId && !isWide ? getLessonsForUnit(selectedUnitId) : [];

  // Reset selections when subject/grade changes.
  //
  // The guard is the point: a bare effect on [subjectId, gradeId] also runs on
  // mount, and `onChange('')` then wiped any topic the screen was opened with.
  // Every prefill path fed this — the AI Tools tab's `pick.topic`, «خطة درس
  // لهذا الدرس» from a curriculum lesson, the Smart Templates — so a tool
  // opened with a topic always came up empty. Only an actual change resets.
  //
  // The pickers still show their placeholder when a topic arrives as a bare
  // title; resolving one back to unit + lesson needs a by-title KB lookup, which
  // is exactly what drifts. A screen that holds the lesson's id passes
  // `initialLessonId` instead, and the pickers open on it.
  const prevSubjectId = React.useRef(subjectId);
  const prevGradeId = React.useRef(gradeId);
  useEffect(() => {
    if (prevSubjectId.current === subjectId && prevGradeId.current === gradeId) return;
    prevSubjectId.current = subjectId;
    prevGradeId.current = gradeId;
    touched.current = false;
    setSelectedUnitId(null);
    setSelectedLessonId(null);
    onChange('');
    onScopeChange?.(null);
  }, [subjectId, gradeId]);

  // Derive the topic string whenever selections change.
  // Require a lesson (or entire-unit / entire-book) before setting topic —
  // unit-only selection used to set the unit title (e.g. wrong "المعادلات").
  useEffect(() => {
    const noDetail: TopicSelectionDetail = { unitOrder: null, unitTitle: null, lessonTitle: null, lessonId: null };
    const base = { gradeId, subjectId };
    if (!kbAvailable) return;
    if (!selectedUnitId) {
      // Mount with a topic already passed in: leave it alone. Only a selection
      // the teacher actually made and then cleared should empty the field.
      if (!touched.current) return;
      onChange('');
      onSelectionDetail?.(noDetail);
      onScopeChange?.(null);
      return;
    }

    if (selectedUnitId === ENTIRE_BOOK) {
      // The topic is in the subject's language (`lang`), like the semester's and
      // the unit's; `t` is the interface language, which an English-subject
      // teacher on an Arabic interface does not share («Activity: الكتاب كاملًا»).
      const sel: ScopeSelection = { kind: 'book', ...base };
      onChange(scopeLabel(sel, lang));
      onSelectionDetail?.(noDetail);
      onScopeChange?.(sel);
      return;
    }

    const trackBookId = trackFromId(selectedUnitId);
    if (trackBookId) {
      const sel: ScopeSelection = { kind: 'book', ...base, bookId: trackBookId };
      onChange(scopeLabel(sel, lang));
      onSelectionDetail?.(noDetail);
      onScopeChange?.(sel);
      return;
    }

    const semester = semesterFromId(selectedUnitId);
    if (semester) {
      const sel: ScopeSelection = { kind: 'semester', ...base, semester };
      onChange(scopeLabel(sel, lang));
      onSelectionDetail?.(noDetail);
      onScopeChange?.(sel);
      return;
    }

    const unit = units.find(u => u.id === selectedUnitId);
    if (!unit) return;
    const unitTitle = lang === 'ar' ? unit.titleAr : unit.titleEn;

    // Unit chosen but no lesson yet → wait for lesson picker
    if (!selectedLessonId) {
      onChange('');
      onSelectionDetail?.({ unitOrder: unit.order, unitTitle, lessonTitle: null, lessonId: null });
      onScopeChange?.(null);
      return;
    }

    if (selectedLessonId === ENTIRE_UNIT) {
      onChange(unitTitle);
      onSelectionDetail?.({ unitOrder: unit.order, unitTitle, lessonTitle: unitTitle, lessonId: null });
      onScopeChange?.({ kind: 'unit', ...base, unitId: unit.id });
      return;
    }

    const lesson = lessons.find(l => l.id === selectedLessonId);
    if (lesson) {
      // Lesson title alone for precise KB / NCCD matching
      const lessonTitle = lang === 'ar' ? lesson.titleAr : lesson.titleEn;
      onChange(lessonTitle);
      onSelectionDetail?.({ unitOrder: unit.order, unitTitle, lessonTitle, lessonId: lesson.id });
      onScopeChange?.({ kind: 'lesson', ...base, lessonId: lesson.id });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUnitId, selectedLessonId, lang]);

  const handleUnitSelect = (id: string) => {
    touched.current = true;
    setSelectedUnitId(id);
    setSelectedLessonId(null);
    setUnitOpen(false);
  };

  // ── Fallback: no KB for this subject/grade ───────────────────────────────
  if (!kbAvailable) {
    return (
      <View style={{ marginBottom: 16 }}>
        <Text style={[s.label, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left' }]}>
          {t('topicLabel')}
        </Text>
        <View style={[s.inputBox, {
          backgroundColor: colors.card,
          borderColor: hasError && !value ? colors.destructive : colors.border,
          borderRadius: colors.radius,
        }]}>
          <TextInput
            style={[s.textInput, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}
            placeholder={t('topicPlaceholder')}
            placeholderTextColor={colors.mutedForeground}
            value={value}
            onChangeText={onChange}
            multiline
          />
        </View>
      </View>
    );
  }

  // ── KB cascade ────────────────────────────────────────────────────────────
  const selectedUnit = selectedUnitId && !isWide
    ? units.find(u => u.id === selectedUnitId)
    : undefined;
  const selectedSemesterLabel = selectedUnit
    ? unitGroups.find(g => g.units.some(u => u.id === selectedUnit.id))?.label
    : null;

  // English books print English titles only; `titleAr` there is our gloss.
  // Display-only: the topic string sent via onChange above stays as it was,
  // since grounding matches on it.
  const shownTitle = (x: { titleAr: string; titleEn: string }) =>
    (subjectId === 'english' || lang !== 'ar') ? (x.titleEn || x.titleAr) : x.titleAr;

  // A track's unit (Grade 10 vocational English) says which track it is from.
  const selectedTrack = selectedUnit ? trackOfUnit(selectedUnit) : undefined;
  const unitTitle = selectedUnit
    ? (selectedTrack ? `${lang === 'ar' ? selectedTrack.titleAr : selectedTrack.titleEn} · ` : '') + shownTitle(selectedUnit)
    : '';
  const unitDisplayValue = selectedUnitId === ENTIRE_BOOK
    ? t('entireBook')
    : pickedSemester
      ? scopeLabel({ kind: 'semester', gradeId, subjectId, semester: pickedSemester }, lang)
      : pickedTrack
        ? scopeLabel({ kind: 'book', gradeId, subjectId, bookId: pickedTrack }, lang)
      : selectedUnit
        ? (selectedSemesterLabel ? `${selectedSemesterLabel} · ${unitTitle}` : unitTitle)
        : '';

  const lessonDisplayValue = selectedLessonId === ENTIRE_UNIT
    ? t('entireUnit')
    : selectedLessonId
      ? (() => { const l = lessons.find(x => x.id === selectedLessonId); return l ? shownTitle(l) : ''; })()
      : '';

  const unitBorderColor = hasError && !selectedUnitId
    ? colors.destructive
    : unitOpen ? accent : colors.border;

  return (
    <View style={{ marginBottom: 8 }}>
      {/* English is the Ministry's national book — say so as soon as it is picked. */}
      <View style={{ marginBottom: 10 }}>
        <NationalBookBanner
          subjectId={subjectId}
          color={accent}
          background={colors.card}
          borderColor={accent}
        />
      </View>
      {/* ── Unit picker ─────────────────────────── */}
      <Text style={[s.label, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left' }]}>
        {t('topicLabel')}
      </Text>
      <Pressable
        onPress={() => { setUnitOpen(o => !o); setLessonOpen(false); }}
        style={[s.pickerBtn, {
          backgroundColor: colors.card,
          borderColor: unitBorderColor,
          borderRadius: colors.radius,
          flexDirection: isRTL ? 'row-reverse' : 'row',
        }]}
      >
        <Text style={[s.pickerText, {
          color: unitDisplayValue ? colors.foreground : colors.mutedForeground,
          fontFamily: 'Almarai_400Regular',
          textAlign: isRTL ? 'right' : 'left',
        }]}>
          {unitDisplayValue || t('selectUnit')}
        </Text>
        <Ionicons name={unitOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.mutedForeground} />
      </Pressable>

      {unitOpen && (
        <View style={[s.dropdown, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
          <ScrollView nestedScrollEnabled style={{ maxHeight: 280 }}>
            {kinds.includes('book') && (
              <DropdownItem
                label={t('entireBook')}
                icon="library-outline"
                selected={selectedUnitId === ENTIRE_BOOK}
                onPress={() => handleUnitSelect(ENTIRE_BOOK)}
                accent={accent} colors={colors} isRTL={isRTL}
              />
            )}
            {semesters.map(semester => (
              <DropdownItem
                key={`entire-sem-${semester}`}
                label={scopeLabel({ kind: 'semester', gradeId, subjectId, semester }, lang)}
                icon="calendar-outline"
                selected={selectedUnitId === entireSemesterId(semester)}
                onPress={() => handleUnitSelect(entireSemesterId(semester))}
                accent={accent} colors={colors} isRTL={isRTL}
              />
            ))}
            {unitGroups.map(group => (
              <View key={group.key}>
                <SemesterSectionHeader
                  label={group.label}
                  colors={colors}
                  isRTL={isRTL}
                />
                {group.trackBookId && kinds.includes('book') && (
                  <DropdownItem
                    label={scopeLabel({ kind: 'book', gradeId, subjectId, bookId: group.trackBookId }, lang)}
                    icon="library-outline"
                    selected={selectedUnitId === entireTrackId(group.trackBookId)}
                    onPress={() => handleUnitSelect(entireTrackId(group.trackBookId!))}
                    accent={accent} colors={colors} isRTL={isRTL}
                  />
                )}
                {group.units.map(unit => (
                  <DropdownItem
                    key={unit.id}
                    label={shownTitle(unit)}
                    selected={selectedUnitId === unit.id}
                    onPress={() => handleUnitSelect(unit.id)}
                    accent={accent} colors={colors} isRTL={isRTL}
                  />
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {/* ── Lesson picker (only when a specific unit is chosen) ─────────── */}
      {selectedUnitId && !isWide && (
        <View style={{ marginTop: 4, marginBottom: 8 }}>
          <Text style={[s.label, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left' }]}>
            {t('selectLesson')}
          </Text>
          <Pressable
            onPress={() => { setLessonOpen(o => !o); setUnitOpen(false); }}
            style={[s.pickerBtn, {
              backgroundColor: colors.card,
              borderColor: lessonOpen ? accent : colors.controlBorder,
              borderRadius: colors.radius,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            }]}
          >
            <Text style={[s.pickerText, {
              color: lessonDisplayValue ? colors.foreground : colors.mutedForeground,
              fontFamily: 'Almarai_400Regular',
              textAlign: isRTL ? 'right' : 'left',
            }]}>
              {lessonDisplayValue || t('selectLesson')}
            </Text>
            <Ionicons name={lessonOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.mutedForeground} />
          </Pressable>

          {lessonOpen && (
            <View style={[s.dropdown, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
              <ScrollView nestedScrollEnabled style={{ maxHeight: 230 }}>
                {kinds.includes('unit') && (
                  <DropdownItem
                    label={t('entireUnit')}
                    icon="book-outline"
                    selected={selectedLessonId === ENTIRE_UNIT}
                    onPress={() => { setSelectedLessonId(ENTIRE_UNIT); setLessonOpen(false); }}
                    accent={accent} colors={colors} isRTL={isRTL}
                  />
                )}
                {lessons.map(lesson => (
                  <DropdownItem
                    key={lesson.id}
                    label={shownTitle(lesson)}
                    selected={selectedLessonId === lesson.id}
                    onPress={() => { setSelectedLessonId(lesson.id); setLessonOpen(false); }}
                    accent={accent} colors={colors} isRTL={isRTL}
                  />
                ))}
              </ScrollView>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// ── Internal helpers ───────────────────────────────────────────────────────────

function SemesterSectionHeader({ label, colors, isRTL }: {
  label: string; colors: any; isRTL: boolean;
}) {
  return (
    <View
      style={{
        paddingHorizontal: 14,
        paddingTop: 10,
        paddingBottom: 6,
        backgroundColor: colors.muted,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
      accessibilityRole="header"
    >
      <Text style={{
        color: colors.mutedForeground,
        fontFamily: 'ReadexPro_600SemiBold',
        fontSize: TYPE.caption,
        textAlign: isRTL ? 'right' : 'left',
      }}>
        {label}
      </Text>
    </View>
  );
}

function DropdownItem({ label, icon, selected, onPress, accent, colors, isRTL }: {
  label: string; icon?: keyof typeof Ionicons.glyphMap; selected: boolean; onPress: () => void;
  accent: string; colors: any; isRTL: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[{
        paddingHorizontal: 14, paddingVertical: 12,
        borderBottomWidth: 1, borderBottomColor: colors.border,
        backgroundColor: selected ? accent + '18' : 'transparent',
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center', justifyContent: 'space-between',
      }]}
    >
      {icon ? <Ionicons name={icon} size={16} color={selected ? accent : colors.mutedForeground} style={{ marginHorizontal: 8 }} /> : null}
      <Text style={[{
        flex: 1,
        color: selected ? accent : colors.foreground,
        fontFamily: selected ? 'ReadexPro_500Medium' : 'Almarai_400Regular',
        fontSize: 14,
        textAlign: isRTL ? 'right' : 'left',
      }]}>
        {label}
      </Text>
      {selected && <Ionicons name="checkmark" size={16} color={accent} />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  label:      { fontSize: TYPE.caption, marginBottom: 6 },
  inputBox:   { borderWidth: 1.5, padding: 14, marginBottom: 16 },
  textInput:  { fontSize: TYPE.body, padding: 0, minHeight: 44 },
  pickerBtn:  { alignItems: 'center', borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 13, marginBottom: 8 },
  pickerText: { flex: 1, fontSize: TYPE.body },
  dropdown:   { borderWidth: 1, marginBottom: 12, overflow: 'hidden' },
});
