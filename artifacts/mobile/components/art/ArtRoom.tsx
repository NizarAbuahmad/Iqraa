import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ART_LESSONS, toysForGrade, type ArtLesson } from '@workspace/curriculum/art';
import { getVisibleGrades } from '@workspace/curriculum';
import { useAuth } from '@/context/AuthContext';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useArtProgress } from '@/hooks/useArtProgress';
import { getLessonById } from '@/services/knowledgeBase';
import { artLessonStars, emptyMade } from '@/services/art/progress';
import { MakeShelf } from './MakeShelf';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { CornerGrid } from '@/components/corners/CornerGrid';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';

const gradeNumber = (id: string) => Number(id.replace('grade-', ''));
const GRADE_IDS = [...new Set(ART_LESSONS.map(l => l.gradeId))].sort((a, b) => gradeNumber(a) - gradeNumber(b));
const VISIBLE_GRADES = getVisibleGrades();
const lessonNo = (id: string) => Number(/_l(\d+)$/.exec(id)?.[1] ?? 0);

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      aria-selected={on}
      style={[styles.chip, { backgroundColor: on ? colors.primary : colors.muted }]}
    >
      <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption }}>{label}</Text>
    </Pressable>
  );
}

function LessonRow({ lesson, earned, possible }: { lesson: ArtLesson; earned: number; possible: number }) {
  const colors = useColors();
  const surface = useSurface();
  const { lang, isRTL, t } = useLanguage();
  const kb = getLessonById(lesson.lessonId);
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('artTitle');
  return (
    <PressableScale
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/curriculum/arts/art/${lesson.lessonId}` as never);
      }}
      accessibilityRole="button"
      style={[styles.row, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.secondary }]}>
        <Ionicons name="color-palette-outline" size={24} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, marginTop: SPACE.xxs, textAlign: isRTL ? 'right' : 'left' }}>
          {t('artLessonStars', earned, possible)}
        </Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </PressableScale>
  );
}

/** The art room's front door: grade chips, then the lessons that have activities, with the stars earned in each. */
export function ArtRoom({ switcher }: { switcher: React.ReactNode }) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const { user } = useAuth();
  const { progress, ready, reload } = useArtProgress();
  // Coming back from a lesson re-reads the store, or the hub would keep showing the stars it had on first mount.
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  const mine = GRADE_IDS.find(id => user?.gradeIds?.includes(id));
  const [picked, setPicked] = useState<string | null>(null);
  const gradeId = picked ?? mine ?? GRADE_IDS[0]!;
  const gradeName = (id: string) => {
    const g = VISIBLE_GRADES.find(x => x.id === id);
    return g ? (lang === 'ar' ? g.nameAr : g.name) : t('grade');
  };
  const shown = ART_LESSONS.filter(l => l.gradeId === gradeId).sort((a, b) => lessonNo(a.lessonId) - lessonNo(b.lessonId));

  return (
    <CornerFrame title={t('artTitle')} subtitle={t('artIntro')}>
      {switcher}
      <View style={[styles.chips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {GRADE_IDS.map(id => (
          <Chip key={id} label={gradeName(id)} on={gradeId === id} onPress={() => setPicked(id)} />
        ))}
      </View>
      <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, textAlign: isRTL ? 'right' : 'left' }}>
        {t('artGradesNote')}
      </Text>
      <CornerGrid>
        {shown.map(lesson => {
          const { earned, possible } = ready ? artLessonStars(progress, lesson.activityIds) : { earned: 0, possible: lesson.activityIds.length * 3 };
          return <LessonRow key={lesson.lessonId} lesson={lesson} earned={earned} possible={possible} />;
        })}
      </CornerGrid>
      {toysForGrade(gradeNumber(gradeId)).length > 0 ? <MakeShelf gradeNumber={gradeNumber(gradeId)} made={ready ? progress.made : emptyMade()} /> : null}
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  chips: { flexWrap: 'wrap', gap: SPACE.sm, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, borderRadius: RADIUS.pill },
  row: { flexGrow: 1, alignItems: 'center', gap: SPACE.md, padding: SPACE.md },
  icon: { width: 44, height: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
});
