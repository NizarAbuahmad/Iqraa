/**
 * The arts corner's front door: today the music room (docs/superpowers/specs/2026-12-04-music-room-design.md).
 * It lists the lessons that have activities, by grade. Student-reachable with no
 * gating change: `/curriculum` is already on the non-teacher allowlist and
 * matches by prefix (routeGating.test.ts).
 */
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MUSIC_LESSONS, type MusicLesson } from '@workspace/curriculum/music';
import { getVisibleGrades } from '@workspace/curriculum';
import { useAuth } from '@/context/AuthContext';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useMusicProgress } from '@/hooks/useMusicProgress';
import { getLessonById } from '@/services/knowledgeBase';
import { lessonStars } from '@/services/music/progress';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { CornerGrid } from '@/components/corners/CornerGrid';
import { ArtRoom } from '@/components/art/ArtRoom';
import { RoomSwitch, type ArtsRoom } from '@/components/art/RoomSwitch';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { TYPE } from '@/constants/theme';

const gradeNumber = (id: string) => Number(id.replace('grade-', ''));
const GRADE_IDS = [...new Set(MUSIC_LESSONS.map(l => l.gradeId))].sort((a, b) => gradeNumber(a) - gradeNumber(b));
const VISIBLE_GRADES = getVisibleGrades();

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

function LessonRow({ lesson, earned, possible }: { lesson: MusicLesson; earned: number; possible: number }) {
  const colors = useColors();
  const surface = useSurface();
  const { lang, isRTL, t } = useLanguage();
  const kb = getLessonById(lesson.lessonId);
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('musicTitle');
  return (
    <PressableScale
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/curriculum/arts/${lesson.lessonId}` as never);
      }}
      accessibilityRole="button"
      style={[styles.row, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.secondary }]}>
        <Ionicons name="musical-notes-outline" size={24} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
          {t('musicLessonStars', earned, possible)}
        </Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </PressableScale>
  );
}

function MusicHub({ switcher }: { switcher: React.ReactNode }) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const { user } = useAuth();
  const { progress, ready, reload } = useMusicProgress();
  // Coming back from a lesson re-reads the store, or the hub would keep showing the stars it had on first mount.
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  const mine = GRADE_IDS.find(id => user?.gradeIds?.includes(id));
  const [picked, setPicked] = useState<string | null>(null);
  const gradeId = picked ?? mine ?? GRADE_IDS[0]!;
  const gradeName = (id: string) => {
    const g = VISIBLE_GRADES.find(x => x.id === id);
    return g ? (lang === 'ar' ? g.nameAr : g.name) : t('grade');
  };
  // Book order: `MUSIC_LESSONS` follows the order activities were added, so a later slice's lesson 5 comes after lesson 6.
  const lessonNo = (id: string) => Number(/_l(\d+)$/.exec(id)?.[1] ?? 0);
  const shown = MUSIC_LESSONS.filter(l => l.gradeId === gradeId).sort((a, b) => lessonNo(a.lessonId) - lessonNo(b.lessonId));

  return (
    <CornerFrame title={t('musicTitle')} subtitle={t('musicIntro')}>
      {switcher}
      <View style={[styles.chips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {GRADE_IDS.map(id => (
          <Chip key={id} label={gradeName(id)} on={gradeId === id} onPress={() => setPicked(id)} />
        ))}
      </View>
      <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, paddingHorizontal: 16, paddingTop: 8, textAlign: isRTL ? 'right' : 'left' }}>
        {t('musicGradesNote')}
      </Text>
      <CornerGrid>
        {shown.map(lesson => {
          const { earned, possible } = ready ? lessonStars(progress, lesson.activityIds) : { earned: 0, possible: lesson.activityIds.length * 3 };
          return <LessonRow key={lesson.lessonId} lesson={lesson} earned={earned} possible={possible} />;
        })}
      </CornerGrid>
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  chips: { flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  row: { flexGrow: 1, alignItems: 'center', gap: 12, padding: 12 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

/** The arts corner's front door: a switch between its two rooms, music (the original hub) and art. */
export default function ArtsCornerScreen() {
  const [room, setRoom] = useState<ArtsRoom>('music');
  const switcher = <RoomSwitch room={room} onChange={setRoom} />;
  return room === 'art' ? <ArtRoom switcher={switcher} /> : <MusicHub switcher={switcher} />;
}
