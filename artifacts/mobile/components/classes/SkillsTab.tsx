/**
 * «التقويم الشامل» — the class grid: each student's card lists the five skills,
 * and a tap cycles a cell unrated, 1, 2, 3, 4, unrated. Each tap saves at once;
 * a failed save puts the cell back to what the server last confirmed and says
 * so. «قيّم مهارة واحدة» narrows every card to one skill, for rating the whole
 * class after watching an activity.
 *
 * Teacher-only. No overall or average number is ever shown: the skills are
 * separate judgements. A cell's fill is the primary colour at a level-dependent
 * strength (never amber, which means *now*), drawn as one opaque colour so its
 * text is judged against what is really behind it (`textOn`), and its WORDS
 * always say the level, so colour is never the only signal. An unrated cell is
 * unfilled and says «لم يُقيَّم بعد», never a default level. Colours come from
 * `useColors()`, never from `palette` (CLAUDE.md, corners).
 *
 * Ordering lives in `services/studentReportSaves.ts` (tested there), shared with
 * the student page: saves to one cell go out in tap order, so the last tap is
 * the one the server keeps; only the newest tap's failure rolls the cell back,
 * to what the server last confirmed. A cell's lane is keyed by semester too and
 * is never dropped, so flipping semesters mid-save cannot reorder two PUTs; a
 * load waits for saves in flight (so it reads them back) and only the newest
 * load lands. The semester pair and the skill filter are radio groups.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  SKILL_KEYS,
  nextSkillLevel,
  semesterOf,
  type Semester,
  type SkillGrid,
  type SkillKey,
  type SkillLevel,
} from '@workspace/student-report';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { LoadError } from '@/components/ui/LoadError';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { getSkillGrid, putSkillRating } from '@/services/studentReport';
import {
  cellLabel,
  levelFillOpacity,
  responsibilityHintText,
  skillLabel,
  withRating,
} from '@/services/studentReportView';
import { createLatestGate, createSaveLanes } from '@/services/studentReportSaves';
import { textOn, tintOver } from '@/services/readableColor';

const TARGET = 44;

const cellKey = (semester: Semester, studentId: string, skill: SkillKey) => `${semester}:${studentId}:${skill}`;

export function SkillsTab({ classId }: { classId: string }) {
  const colors = useColors();
  const surface = useSurface();
  const { t, lang, isRTL } = useLanguage();
  const isAr = lang === 'ar';
  const [semester, setSemester] = useState<Semester>(() => semesterOf(new Date()));
  const [only, setOnly] = useState<SkillKey | null>(null);
  const [grid, setGrid] = useState<SkillGrid | null>(null);
  const [failed, setFailed] = useState<'load' | 'save' | null>(null);

  // One lane per (semester, student, skill), kept for the life of the tab: a
  // reload never drops a chain, so a save still in flight orders the next one.
  const [gate] = useState(createLatestGate);
  const [lanes] = useState(() => createSaveLanes<SkillLevel | null>());

  const load = useCallback(async () => {
    const token = gate.begin();
    const sem = semester;
    setFailed(null);
    // Saves still in flight belong to the screen being replaced: they finish,
    // never write into this one, and the load waits so it reads them back.
    lanes.reset();
    await lanes.settled();
    if (!gate.isCurrent(token)) return;
    try {
      const g = await getSkillGrid(classId, sem);
      if (!gate.isCurrent(token)) return; // a newer load (another semester) won
      const initial: Array<[string, SkillLevel | null]> = [];
      for (const s of g.students) for (const k of SKILL_KEYS) initial.push([cellKey(sem, s.studentId, k), s.ratings[k] ?? null]);
      lanes.reset(initial);
      setGrid({ ...g, semester: sem });
    } catch {
      if (gate.isCurrent(token)) setFailed('load');
    }
  }, [classId, semester, gate, lanes]);

  useEffect(() => {
    setGrid(null);
    void load();
    return () => gate.invalidate();
  }, [load, gate]);

  // A grid is only shown (and tappable) for the semester it was loaded for.
  const shown = grid && grid.semester === semester ? grid : null;

  const setCell = (sem: Semester, studentId: string, skill: SkillKey, level: SkillLevel | null) =>
    setGrid(g => g && g.semester === sem ? {
      ...g,
      students: g.students.map(s => (s.studentId === studentId ? { ...s, ratings: withRating(s.ratings, skill, level) } : s)),
    } : g);

  const tap = (studentId: string, skill: SkillKey, current: SkillLevel | null) => {
    if (!shown) return;
    const sem = shown.semester;
    const next = nextSkillLevel(current);
    setFailed(null);
    // Optimistic: the cell moves now; only the newest tap's failure puts it back.
    setCell(sem, studentId, skill, next);
    void lanes.save(cellKey(sem, studentId, skill), next, () => putSkillRating(classId, studentId, skill, sem, next)).then(out => {
      if (out.kind !== 'failed') return;
      setCell(sem, studentId, skill, out.confirmed ?? null);
      setFailed('save');
    });
  };

  const skills: readonly SkillKey[] = only ? [only] : SKILL_KEYS;
  const row = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';

  const chip = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="radio"
      aria-checked={selected}
      onPress={() => {
        if (!selected) onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: selected ? colors.primary : colors.controlBorder,
          backgroundColor: selected ? colors.primary : 'transparent',
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Text
        style={{
          color: selected ? colors.primaryForeground : colors.foreground,
          fontFamily: selected ? 'ReadexPro_700Bold' : 'ReadexPro_500Medium',
          fontSize: TYPE.caption,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[styles.content, styles.centered]}
      showsVerticalScrollIndicator={false}
    >
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('reportSemesterLabel')}
        style={[styles.bar, { flexDirection: row }]}
      >
        {([1, 2] as const).map(s => chip(`sem-${s}`, t(s === 1 ? 'reportSemester1' : 'reportSemester2'), semester === s, () => setSemester(s)))}
      </View>

      <Text style={[styles.label, { color: colors.mutedForeground, textAlign: align }]}>{t('reportRateOneSkill')}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[{ paddingBottom: SPACE.md }, isRTL && { minWidth: '100%' }]}
      >
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('reportRateOneSkill')}
          style={[{ flexDirection: row, gap: SPACE.sm }, isRTL && { minWidth: '100%' }]}
        >
          {chip('all', t('reportAllSkills'), only === null, () => setOnly(null))}
          {SKILL_KEYS.map(k => chip(k, skillLabel(k, isAr), only === k, () => setOnly(k)))}
        </View>
      </ScrollView>

      {failed === 'load' ? <LoadError message={t('reportLoadFailed')} onRetry={() => void load()} /> : null}
      {failed === 'save' ? (
        <View accessibilityRole="alert" style={[styles.saveError, { flexDirection: row, borderColor: colors.destructive }]}>
          <Ionicons name="alert-circle" size={ICON.lg} color={colors.destructive} />
          <Text style={[styles.body, { color: colors.destructive, flex: 1, textAlign: align }]}>{t('reportSaveFailed')}</Text>
          <Pressable onPress={() => setFailed(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Ionicons name="close" size={ICON.md} color={colors.destructive} />
          </Pressable>
        </View>
      ) : null}
      {!shown && failed !== 'load' ? <ActivityIndicator color={colors.primary} style={{ marginTop: SPACE.xl }} /> : null}

      {shown && shown.students.length === 0 ? (
        <Text style={[styles.body, { color: colors.mutedForeground, textAlign: 'center', marginTop: SPACE.xl }]}>{t('noStudentsYet')}</Text>
      ) : null}

      {shown?.students.map(s => (
        <View key={s.studentId} style={[surface, styles.student]}>
          <Text style={[styles.name, { color: colors.foreground, textAlign: align }]} numberOfLines={1}>
            {s.displayName}
          </Text>
          {skills.map(k => {
            const level = s.ratings[k] ?? null;
            const fill = level === null ? colors.card : tintOver(colors.primary, levelFillOpacity(level), colors.card);
            const ink = level === null ? colors.foreground : textOn(fill);
            const words = cellLabel(level, isAr);
            const hint = k === 'responsibility' ? responsibilityHintText(s.responsibility, isAr) : '';
            return (
              <View key={k} style={{ gap: SPACE.xs }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${s.displayName}${isAr ? '، ' : ', '}${skillLabel(k, isAr)}: ${words}`}
                  onPress={() => tap(s.studentId, k, level)}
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
                {hint ? (
                  <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>{hint}</Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.xl, paddingBottom: SPACE.hero, gap: SPACE.sm },
  centered: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  bar: { gap: SPACE.sm, marginBottom: SPACE.xs },
  label: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
  chip: {
    minHeight: TARGET,
    paddingHorizontal: SPACE.lg,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveError: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, alignItems: 'center', gap: SPACE.sm },
  student: { padding: SPACE.md, gap: SPACE.sm },
  name: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.body },
  body: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
  hint: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.micro, paddingHorizontal: SPACE.xs },
  cell: {
    minHeight: TARGET,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACE.md,
    alignItems: 'center',
    gap: SPACE.sm,
  },
});
