/**
 * The Islamic education corner's front door: Grades 1–2, sentences from the book. Lessons are listed in book order,
 * grouped by semester and unit. Student-reachable with no gating change: `/curriculum` is already on the
 * non-teacher allowlist and matches by prefix. The lesson screen (`/curriculum/islamic/<lessonId>`) is a separate file.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ISLAMIC_LESSONS } from '@workspace/curriculum/islamic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { ISLAMIC_GRADE_OPTIONS, gradeIdOf, type IslamicGradeChoice } from '@/services/islamic/grade';
import { loadIslamicGrade, saveIslamicGrade } from '@/services/islamicProgressStorage';
import { useIslamicProgress } from '@/hooks/useIslamicProgress';
import { getLessonById } from '@/services/knowledgeBase';
import { lessonStars } from '@/services/islamic/progress';
import { ISLAMIC_AUDIO_BASE_URL, ISLAMIC_AUDIO_REVIEWED } from '@/services/islamic/audioGate';
import { gradeHasAudibleClip } from '@/services/islamic/gradeAudio';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { CornerGrid } from '@/components/corners/CornerGrid';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { TYPE } from '@/constants/theme';

type Lesson = (typeof ISLAMIC_LESSONS)[number];

const groupsOf = (gradeId: Lesson['gradeId']) => [
  ...new Map(ISLAMIC_LESSONS.filter(l => l.gradeId === gradeId).map(l => [`${l.semester}-${l.unit}`, { semester: l.semester, unit: l.unit }])).values(),
];

function LessonRow({ lesson, earned, possible }: { lesson: Lesson; earned: number; possible: number }) {
  const colors = useColors();
  const surface = useSurface();
  const { lang, isRTL, t } = useLanguage();
  const kb = getLessonById(lesson.lessonId);
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('islamicTitle');
  return (
    <PressableScale
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/curriculum/islamic/${lesson.lessonId}` as never);
      }}
      accessibilityRole="button"
      style={[styles.row, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.secondary }]}>
        <Ionicons name="book-outline" size={24} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
          {t('islamicLessonStars', earned, possible)}
        </Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </PressableScale>
  );
}

export default function IslamicCornerScreen() {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const { progress, ready, reload } = useIslamicProgress();
  // Coming back from a lesson re-reads the store, or the hub would keep showing the stars it had on first mount.
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  const { user } = useAuth();
  const accountId = user?.id ?? 'device';
  const [grade, setGrade] = useState<IslamicGradeChoice>(1);
  // The stored grade is read asynchronously. Until it lands the grade list is not drawn (no Grade 1 flash for a
  // returning Grade 2 child), and a tap made before it lands is never overwritten by it.
  const [gradeReady, setGradeReady] = useState(false);
  const userPicked = useRef(false);
  useEffect(() => {
    let alive = true;
    userPicked.current = false;
    setGradeReady(false);
    void loadIslamicGrade(accountId).then(g => {
      if (!alive) return;
      if (!userPicked.current) setGrade(g);
      setGradeReady(true);
    });
    return () => { alive = false; };
  }, [accountId]);
  const gradeId = gradeIdOf(grade);
  const groups = useMemo(() => groupsOf(gradeId), [gradeId]);
  const gradeSilent = !gradeHasAudibleClip(gradeId, ISLAMIC_AUDIO_REVIEWED, ISLAMIC_AUDIO_BASE_URL);

  return (
    <CornerFrame title={t('islamicTitle')} subtitle={t('islamicIntro')}>
      {gradeReady && gradeSilent && (
        <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, paddingHorizontal: 16, paddingTop: 12, textAlign: isRTL ? 'right' : 'left' }}>
          {t('islamicSilentNote')}
        </Text>
      )}
      {gradeReady && <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <SegmentedControl
          label={t('islamicGradeLabel')}
          options={[t('islamicGrade1'), t('islamicGrade2')]}
          index={ISLAMIC_GRADE_OPTIONS.indexOf(grade)}
          onChange={i => {
            const next = ISLAMIC_GRADE_OPTIONS[i] ?? 1;
            userPicked.current = true;
            setGrade(next);
            void saveIslamicGrade(accountId, next);
          }}
          accent={colors.primary}
        />
      </View>}
      {gradeReady && groups.map(g => (
        <View key={`${g.semester}-${g.unit}`}>
          <Text
            accessibilityRole="header"
            style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption, paddingHorizontal: 16, paddingTop: 16, textAlign: isRTL ? 'right' : 'left' }}
          >
            {t('islamicSemesterUnitN', g.semester, g.unit)}
          </Text>
          <CornerGrid>
            {ISLAMIC_LESSONS.filter(l => l.gradeId === gradeId && l.semester === g.semester && l.unit === g.unit).map(lesson => {
              const { earned, possible } = ready ? lessonStars(progress, lesson.activityIds) : { earned: 0, possible: lesson.activityIds.length * 3 };
              return <LessonRow key={lesson.lessonId} lesson={lesson} earned={earned} possible={possible} />;
            })}
          </CornerGrid>
        </View>
      ))}
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexGrow: 1, alignItems: 'center', gap: 12, padding: 12 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
