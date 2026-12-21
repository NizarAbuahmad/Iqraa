import { TYPE } from '@/constants/theme';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { BackButton } from '@/components/ui/BackButton';
import { getLessonsInScope } from '@/services/knowledgeBase';
import { MVP_SUBJECT_IDS } from '@/services/curriculumData';
import { subjectLabel } from '@/services/classSubjects';
import { Ionicons } from '@expo/vector-icons';
import { ICON } from '@/constants/icons';
import { getAvailableLessonIds } from '@/services/lessonExplanation';
import { buildSummaryRows } from '@/services/lessonSummaryList';
import { getLessonsForUnit } from '@/services/curriculumData';
import { lockState } from '@/services/lessonLock';
import { useMasteryProgress } from '@/hooks/useMasteryProgress';

type Phase = 'loading' | 'ready' | 'error';

/**
 * «ملخصات الدروس»: the grade's lessons that have a summary to open. Read-only;
 * one availability call per 100 lessons, never one per row.
 */
export default function SummariesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const { gradeId } = useLocalSearchParams<{ gradeId?: string }>();
  const align = { textAlign: isRTL ? 'right' : 'left' } as const;
  const uiLang = lang === 'ar' ? 'ar' : 'en';

  const groups = useMemo(
    () => (gradeId ? MVP_SUBJECT_IDS.map(subjectId => ({ subjectId, lessons: getLessonsInScope(gradeId, subjectId) })).filter(g => g.lessons.length > 0) : []),
    [gradeId],
  );
  const [phase, setPhase] = useState<Phase>('loading');
  const [available, setAvailable] = useState<ReadonlySet<string>>(new Set());
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latestLoad.current;
    setPhase('loading');
    try {
      const found = await getAvailableLessonIds(groups.flatMap(g => g.lessons.map(l => l.id)), uiLang);
      if (mine !== latestLoad.current) return;
      setAvailable(found);
      setPhase('ready');
    } catch {
      if (mine !== latestLoad.current) return;
      setPhase('error');
    }
  }, [groups, uiLang]);

  useEffect(() => {
    void load();
    return () => { latestLoad.current += 1; };
  }, [load]);

  // The lesson page's own lock (`lockState`, per unit): a locked row is shown as
  // such and does not open. The summary screen enforces the same lock, so a
  // row that is missed here still cannot be read.
  const masteryProgress = useMasteryProgress();
  const lockedIds = useMemo(() => {
    const locked = new Set<string>();
    const units = new Set(groups.flatMap(g => g.lessons.map(l => l.unitId)));
    for (const unitId of units) {
      for (const id of lockState(getLessonsForUnit(unitId).map(l => l.id), masteryProgress).locked) locked.add(id);
    }
    return locked;
  }, [groups, masteryProgress]);

  const sections = groups
    .map(g => ({ subjectId: g.subjectId, rows: buildSummaryRows(g.lessons, available, uiLang) }))
    .filter(s => s.rows.some(r => r.available));

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { backgroundColor: colors.card, paddingTop: insets.top + 12, borderBottomColor: colors.border }]}>
        <BackButton color={colors.foreground} style={[styles.backBtn, { alignSelf: isRTL ? 'flex-end' : 'flex-start' }]} />
        <Text style={[styles.title, align, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>{t('summariesTileTitle')}</Text>
      </View>

      {phase === 'loading' ? (
        <View style={styles.center} aria-busy><ActivityIndicator color={colors.primary} /></View>
      ) : phase === 'error' ? (
        <View style={styles.center}>
          <Text style={[styles.notice, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('summariesError')}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load()} style={[styles.retry, { backgroundColor: colors.primary, borderRadius: colors.radius }]}>
            <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>{t('lessonExplainRetry')}</Text>
          </Pressable>
        </View>
      ) : sections.length === 0 ? (
        <View style={styles.center}>
          <Text style={[styles.notice, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('summariesEmpty')}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 48 + insets.bottom }]} showsVerticalScrollIndicator={false}>
          {sections.map(s => (
            <View key={s.subjectId} style={styles.section}>
              <Text style={[styles.sectionTitle, align, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>{subjectLabel(s.subjectId, lang)}</Text>
              {s.rows.map(row => (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  aria-disabled={!row.available || lockedIds.has(row.id)}
                  disabled={!row.available || lockedIds.has(row.id)}
                  onPress={() => router.push({ pathname: '/curriculum/lesson-summary', params: { lessonId: row.id } } as never)}
                  style={[
                    styles.row,
                    { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row', opacity: row.available && !lockedIds.has(row.id) ? 1 : 0.6 },
                  ]}
                >
                  <Text style={[styles.rowTitle, align, { color: colors.foreground, fontFamily: 'Almarai_400Regular' }]}>{row.title}</Text>
                  {row.available && lockedIds.has(row.id) ? (
                    <View style={[styles.lockedTag, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                      <Ionicons name="lock-closed" size={ICON.sm} color={colors.mutedForeground} />
                      <Text style={[styles.soon, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('summariesRowLocked')}</Text>
                    </View>
                  ) : row.available ? null : (
                    <Text style={[styles.soon, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('summariesRowSoon')}</Text>
                  )}
                </Pressable>
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: 1 },
  backBtn: { padding: 4, marginBottom: 4 },
  title: { fontSize: 24, marginBottom: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },
  notice: { fontSize: TYPE.body, lineHeight: 24, textAlign: 'center' },
  retry: { paddingHorizontal: 24, paddingVertical: 12, minHeight: 44, justifyContent: 'center' },
  scroll: { padding: 20, gap: 24 },
  section: { gap: 8 },
  sectionTitle: { fontSize: TYPE.bodyLg, lineHeight: 26 },
  row: { borderWidth: 1, paddingVertical: 12, paddingHorizontal: 16, minHeight: 44, alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rowTitle: { flex: 1, fontSize: TYPE.body, lineHeight: 24 },
  soon: { fontSize: TYPE.dense },
  lockedTag: { alignItems: 'center', gap: 4 },
});
